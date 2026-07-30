import asyncio
import threading
import requests as http_requests
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session
from typing import Dict, Any
from app.db.session import get_db
from app.models.core import PrintJob, Printer, Payment, Shop
from app.core.socket_manager import emit_job_queued, emit_printer_status


def _fire(coro):
    try:
        loop = asyncio.get_event_loop()
        if loop.is_running():
            asyncio.ensure_future(coro)
        else:
            loop.run_until_complete(coro)
    except Exception as e:
        print(f"[socket emit error] {e}")

router = APIRouter(prefix="/payments", tags=["payments"])

AGENT_URL = "http://localhost:9100"  # kept for legacy /print push (only works if agent is local)
BACKEND_URL = "https://queueprintdocument-agent-1.onrender.com"
SECONDS_PER_PAGE = 8


def _get_queue_position(printer_id: str, db: Session) -> int:
    """Count jobs ahead in queue for this printer (QUEUED or PRINTING)."""
    busy_count = db.query(PrintJob).filter(
        PrintJob.printer_id == printer_id,
        PrintJob.status.in_(["QUEUED", "PRINTING"])
    ).count()
    return busy_count + 1  # +1 = this job's position


def assign_printer_and_queue(job: PrintJob, preferred_printer_id: str | None, db: Session):
    """Assign printer to job and set correct queue position."""
    # Try preferred printer first, then any online printer, then any printer
    printer = None
    if preferred_printer_id:
        printer = db.query(Printer).filter(
            Printer.id == preferred_printer_id,
            Printer.shop_id == job.shop_id
        ).first()

    if not printer:
        printer = db.query(Printer).filter(
            Printer.shop_id == job.shop_id,
            Printer.status == "ONLINE"
        ).first()

    if not printer:
        printer = db.query(Printer).filter(Printer.shop_id == job.shop_id).first()

    if printer:
        job.printer_id = printer.id
        job.queue_position = _get_queue_position(printer.id, db)

    job.status = "QUEUED"


def dispatch_to_agent(job_id: str, color_mode: str, sided_mode: str, copies: int = 1, page_range: str = "all", printer_name: str = ""):
    """Fire-and-forget: send job to local print agent on port 9100."""
    file_url = f"{BACKEND_URL}/api/v1/agent/jobs/{job_id}/file"

    def _send():
        try:
            resp = http_requests.post(
                f"{AGENT_URL}/print",
                json={
                    "job_id": job_id,
                    "file_path": file_url,
                    "color_mode": color_mode,
                    "sided_mode": sided_mode,
                    "copies": copies,
                    "page_range": page_range,
                    "printer_name": printer_name,  # exact Windows printer name
                },
                timeout=10,
            )
            print(f"[dispatch] Agent responded {resp.status_code} for job {job_id} -> printer '{printer_name}'")
        except Exception as e:
            print(f"[dispatch] Agent unreachable for job {job_id}: {e}")

    threading.Thread(target=_send, daemon=True).start()


def dispatch_next_queued(printer_id: str, db: Session):
    """After a job completes/fails, dispatch the next QUEUED job for this printer."""
    next_job = db.query(PrintJob).filter(
        PrintJob.printer_id == printer_id,
        PrintJob.status == "QUEUED"
    ).order_by(PrintJob.created_at).first()

    if next_job:
        # Get the exact Windows printer name for this printer
        printer = db.query(Printer).filter(Printer.id == printer_id).first()
        printer_name = printer.name if printer else ""
        dispatch_to_agent(next_job.id, next_job.color_mode, next_job.sided_mode, next_job.copies, next_job.page_range, printer_name)
        print(f"[queue] Auto-dispatched next job {next_job.id} to printer '{printer_name}'")


@router.post("/create-batch-order")
def create_batch_order(payload: Dict[str, Any], db: Session = Depends(get_db)):
    job_ids = payload.get("job_ids", [])
    preferred_printer_id = payload.get("printer_id")  # optional preferred printer
    if not job_ids:
        raise HTTPException(status_code=400, detail="No job ids provided")

    total_price = 0.0
    jobs_to_maybe_dispatch: list[PrintJob] = []

    for j_id in job_ids:
        job = db.query(PrintJob).filter(PrintJob.id == j_id).first()
        if not job:
            raise HTTPException(status_code=404, detail=f"Job {j_id} not found")
        total_price += job.total_price
        assign_printer_and_queue(job, preferred_printer_id, db)
        jobs_to_maybe_dispatch.append(job)

    db.commit()

    # Only dispatch jobs that are first in queue (position 1) — others wait
    for job in jobs_to_maybe_dispatch:
        db.refresh(job)
        # Emit real-time socket event so user sees queue position immediately
        estimated_wait = (job.queue_position - 1) * 5 * SECONDS_PER_PAGE if job.queue_position else 0
        _fire(emit_job_queued(job.id, job.shop_id, job.queue_position or 1, estimated_wait))
        # Emit printer busy status to admin dashboard
        if job.printer_id:
            queue_len = db.query(PrintJob).filter(
                PrintJob.printer_id == job.printer_id,
                PrintJob.status.in_(["QUEUED", "PRINTING"])
            ).count()
            _fire(emit_printer_status(job.printer_id, job.shop_id, True, queue_len))
        if job.queue_position == 1:
            printer = db.query(Printer).filter(Printer.id == job.printer_id).first() if job.printer_id else None
            printer_name = printer.name if printer else ""
            dispatch_to_agent(job.id, job.color_mode, job.sided_mode, job.copies, job.page_range, printer_name)
            print(f"[queue] Dispatched job {job.id} to printer '{printer_name}'")
        else:
            print(f"[queue] Job {job.id} queued at position {job.queue_position} — waiting")

    return {
        "razorpay_order_id": f"order_batch_{job_ids[0][:8]}",
        "razorpay_key_id": "rzp_test_mock_key",
        "amount": int(total_price * 100),
        "currency": "INR",
        "mock_success": True
    }


@router.post("/{job_id}/create-order")
def create_order(job_id: str, db: Session = Depends(get_db)):
    job = db.query(PrintJob).filter(PrintJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    payment = Payment(
        print_job_id=job.id,
        gateway_order_id=f"order_{job.id[:8]}",
        amount=job.total_price,
        status="SUCCESS"
    )
    db.add(payment)
    assign_printer_and_queue(job, None, db)
    db.commit()
    db.refresh(job)

    if job.queue_position == 1:
        dispatch_to_agent(job.id, job.color_mode, job.sided_mode, job.copies, job.page_range)

    return {
        "razorpay_order_id": payment.gateway_order_id,
        "razorpay_key_id": "rzp_test_mock_key",
        "amount": int(job.total_price * 100),
        "currency": "INR",
        "mock_success": True
    }


@router.post("/webhook")
async def webhook(request: Request, db: Session = Depends(get_db)):
    try:
        payload = await request.json()
        order_id = payload.get("payload", {}).get("payment", {}).get("entity", {}).get("order_id")
        if order_id:
            payment = db.query(Payment).filter(Payment.gateway_order_id == order_id).first()
            if payment:
                payment.status = "SUCCESS"
                job = db.query(PrintJob).filter(PrintJob.id == payment.print_job_id).first()
                if job:
                    assign_printer_and_queue(job, None, db)
                    db.commit()
                    db.refresh(job)
                    if job.queue_position == 1:
                        dispatch_to_agent(job.id, job.color_mode, job.sided_mode, job.copies, job.page_range)
                else:
                    db.commit()
    except Exception:
        pass
    return {"status": "ok"}

