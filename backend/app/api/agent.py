import asyncio
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session
from datetime import datetime
from app.db.session import get_db
from app.models.core import Printer, PrintJob, Document
from app.core.socket_manager import (
    emit_job_printing, emit_job_completed, emit_job_failed, emit_printer_status
)

router = APIRouter(prefix="/agent", tags=["agent"])

SECONDS_PER_PAGE = 8


@router.post("/printers/register")
def register_printer(payload: dict, db: Session = Depends(get_db)):
    """
    Called by agent when it discovers a new Windows printer.
    Finds or creates a DB Printer entry for this shop+name.
    Returns the printer_id so the agent can use it for heartbeats.
    """
    from app.api.shops import get_or_create_shop
    shop_id      = payload.get("shop_id", "test-shop")
    windows_name = payload.get("windows_name", "").strip()
    if not windows_name:
        raise HTTPException(status_code=400, detail="windows_name is required")

    shop = get_or_create_shop(shop_id, db)

    # Find existing printer by name in this shop
    printer = db.query(Printer).filter(
        Printer.shop_id == shop.id,
        Printer.name == windows_name
    ).first()

    if not printer:
        printer = Printer(
            shop_id=shop.id,
            name=windows_name,
            status="OFFLINE",
            last_heartbeat=None
        )
        db.add(printer)
        db.commit()
        db.refresh(printer)
        print(f"[register] Created new printer '{windows_name}' → {printer.id}")
    else:
        print(f"[register] Found existing printer '{windows_name}' → {printer.id}")

    return {"printer_id": printer.id, "name": printer.name}


def _fire(coro):
    """Run an async coroutine from a sync context (FastAPI sync route)."""
    try:
        loop = asyncio.get_event_loop()
        if loop.is_running():
            asyncio.ensure_future(coro)
        else:
            loop.run_until_complete(coro)
    except Exception as e:
        print(f"[socket emit error] {e}")

@router.post("/printers/{printer_id}/heartbeat")
def printer_heartbeat(printer_id: str, payload: dict = None, db: Session = Depends(get_db)):
    printer = db.query(Printer).filter(Printer.id == printer_id).first()
    if not printer:
        raise HTTPException(status_code=404, detail=f"Printer {printer_id} not found — use /register first")
    printer.status = "ONLINE"
    printer.last_heartbeat = datetime.utcnow()
    db.commit()
    return {"status": "success", "printer_status": "ONLINE"}

@router.post("/printers/{printer_id}/report-offline")
def printer_report_offline(printer_id: str, db: Session = Depends(get_db)):
    printer = db.query(Printer).filter(Printer.id == printer_id).first()
    if printer:
        printer.status = "OFFLINE"
        db.commit()
    return {"status": "success", "printer_status": "OFFLINE"}


# ── Job status reporting (called by the print agent after physical printing) ──

@router.post("/jobs/{job_id}/report-status")
def report_job_status(
    job_id: str,
    status: str = Query(..., description="COMPLETED or FAILED or PRINTING"),
    db: Session = Depends(get_db),
):
    job = db.query(PrintJob).filter(PrintJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    status = status.upper()
    if status not in ("COMPLETED", "FAILED", "PRINTING"):
        raise HTTPException(status_code=400, detail=f"Invalid status: {status}")

    job.status = status
    if status == "COMPLETED":
        job.queue_position = 0
    db.commit()

    print(f"[agent] Job {job_id} status updated to {status}")

    # Emit real-time socket event to the waiting user
    if status == "PRINTING":
        printer_name = ""
        if job.printer_id:
            p = db.query(Printer).filter(Printer.id == job.printer_id).first()
            printer_name = p.name if p else ""
        _fire(emit_job_printing(job_id, job.shop_id, printer_name))

    elif status == "COMPLETED":
        _fire(emit_job_completed(job_id, job.shop_id))
        # Update printer occupied status
        if job.printer_id:
            queue_len = db.query(PrintJob).filter(
                PrintJob.printer_id == job.printer_id,
                PrintJob.status.in_(["QUEUED", "PRINTING"])
            ).count()
            _fire(emit_printer_status(job.printer_id, job.shop_id, queue_len > 0, queue_len))

    elif status == "FAILED":
        _fire(emit_job_failed(job_id, job.shop_id))

    # When a job finishes, auto-dispatch the next queued job for the same printer
    if status in ("COMPLETED", "FAILED") and job.printer_id:
        from app.api.payments import dispatch_next_queued
        dispatch_next_queued(job.printer_id, db)

    return {"status": "success", "job_status": status}


# ── Pending jobs polling (agent pulls QUEUED jobs every 5s) ─────────────────

@router.get("/pending-jobs")
def get_pending_jobs(printer_ids: str = Query(...), db: Session = Depends(get_db)):
    ids = [pid.strip() for pid in printer_ids.split(",") if pid.strip()]
    if not ids:
        return []
    jobs = db.query(PrintJob).filter(
        PrintJob.printer_id.in_(ids),
        PrintJob.status == "QUEUED",
        PrintJob.queue_position == 1
    ).all()
    result = []
    for job in jobs:
        printer = db.query(Printer).filter(Printer.id == job.printer_id).first()
        file_url = f"https://queueprintdocument-agent-1.onrender.com/api/v1/agent/jobs/{job.id}/file"
        result.append({
            "job_id":       job.id,
            "file_url":     file_url,
            "color_mode":   job.color_mode,
            "sided_mode":   job.sided_mode,
            "copies":       job.copies,
            "page_range":   job.page_range,
            "printer_name": printer.name if printer else "",
        })
    return result


# ── File download (agent fetches the PDF to print) ───────────────────────────

@router.get("/jobs/{job_id}/file")
def download_job_file(job_id: str, db: Session = Depends(get_db)):
    job = db.query(PrintJob).filter(PrintJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    doc = db.query(Document).filter(Document.id == job.document_id).first()
    if not doc or not doc.file_data:
        raise HTTPException(status_code=404, detail="File not found in database")

    return Response(
        content=doc.file_data,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{doc.original_filename}"'}
    )
