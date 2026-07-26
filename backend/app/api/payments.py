import threading
import requests as http_requests
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session
from typing import List, Dict, Any
from app.db.session import get_db
from app.models.core import PrintJob, Printer, Payment, Document

router = APIRouter(prefix="/payments", tags=["payments"])

AGENT_URL = "http://localhost:9100"  # Print agent Flask server
BACKEND_URL = "http://localhost:8000"  # Self-reference for file download URL


def assign_printer_and_queue(job: PrintJob, db: Session):
    # Find an online printer for this shop
    printer = db.query(Printer).filter(
        Printer.shop_id == job.shop_id,
        Printer.status == "ONLINE"
    ).first()
    
    # If no printer is ONLINE, fallback to the first printer
    if not printer:
        printer = db.query(Printer).filter(
            Printer.shop_id == job.shop_id
        ).first()

    if printer:
        job.printer_id = printer.id
        # Transition status to QUEUED
        job.status = "QUEUED"
        job.queue_position = 1
    else:
        # No printer found in the database at all
        job.status = "QUEUED"
        job.queue_position = 1


def dispatch_to_agent(job_id: str, color_mode: str, sided_mode: str):
    """
    Fire-and-forget: POST the job to the local print agent on port 9100.
    The agent will download the PDF via the backend file endpoint and
    send it to the physical printer.
    """
    file_url = f"{BACKEND_URL}/api/v1/agent/jobs/{job_id}/file"

    def _send():
        try:
            resp = http_requests.post(
                f"{AGENT_URL}/print",
                json={
                    "job_id": job_id,
                    "file_path": file_url,
                    "color_mode": color_mode,
                    "sided_mode": sided_mode
                },
                timeout=10,
            )
            print(f"[dispatch] Agent responded {resp.status_code} for job {job_id}")
        except Exception as e:
            print(f"[dispatch] ⚠️  Agent unreachable for job {job_id}: {e}")

    threading.Thread(target=_send, daemon=True).start()


@router.post("/create-batch-order")
def create_batch_order(payload: Dict[str, Any], db: Session = Depends(get_db)):
    job_ids = payload.get("job_ids", [])
    if not job_ids:
        raise HTTPException(status_code=400, detail="No job ids provided")

    total_price = 0.0
    jobs_to_dispatch: list[tuple[str, str, str]] = []

    for j_id in job_ids:
        job = db.query(PrintJob).filter(PrintJob.id == j_id).first()
        if not job:
            raise HTTPException(status_code=404, detail=f"Job {j_id} not found")
        total_price += job.total_price
        
        # Mark payment as success and queue/assign printer
        assign_printer_and_queue(job, db)
        jobs_to_dispatch.append((job.id, job.color_mode, job.sided_mode))

    db.commit()

    # Dispatch all jobs to the agent after commit
    for jid, color_mode, sided_mode in jobs_to_dispatch:
        dispatch_to_agent(jid, color_mode, sided_mode)

    return {
        "razorpay_order_id": f"order_batch_{job_ids[0][:8]}",
        "razorpay_key_id": "rzp_test_mock_key",
        "amount": int(total_price * 100),  # In paise
        "currency": "INR",
        "mock_success": True
    }

@router.post("/{job_id}/create-order")
def create_order(job_id: str, db: Session = Depends(get_db)):
    job = db.query(PrintJob).filter(PrintJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    # Create a payment record
    payment = Payment(
        print_job_id=job.id,
        gateway_order_id=f"order_{job.id[:8]}",
        amount=job.total_price,
        status="CREATED"
    )
    db.add(payment)
    db.commit()

    # Automatically complete payment in development to bypass complex webhook flows
    payment.status = "SUCCESS"
    assign_printer_and_queue(job, db)
    db.commit()

    # Dispatch to the agent for physical printing
    dispatch_to_agent(job.id, job.color_mode, job.sided_mode)

    return {
        "razorpay_order_id": payment.gateway_order_id,
        "razorpay_key_id": "rzp_test_mock_key",
        "amount": int(job.total_price * 100),  # In paise
        "currency": "INR",
        "mock_success": True
    }

@router.post("/webhook")
async def webhook(request: Request, db: Session = Depends(get_db)):
    # Standard Razorpay webhook stub
    try:
        payload = await request.json()
        order_id = payload.get("payload", {}).get("payment", {}).get("entity", {}).get("order_id")
        if order_id:
            payment = db.query(Payment).filter(Payment.gateway_order_id == order_id).first()
            if payment:
                payment.status = "SUCCESS"
                job = db.query(PrintJob).filter(PrintJob.id == payment.print_job_id).first()
                if job:
                    assign_printer_and_queue(job, db)
                    db.commit()
                    # Dispatch to the agent for physical printing
                    dispatch_to_agent(job.id, job.color_mode, job.sided_mode)
                else:
                    db.commit()
    except Exception:
        pass
    return {"status": "ok"}

