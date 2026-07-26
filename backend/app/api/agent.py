import os
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from datetime import datetime
from app.db.session import get_db
from app.models.core import Printer, PrintJob, Document

router = APIRouter(prefix="/agent", tags=["agent"])

@router.post("/printers/{printer_id}/heartbeat")
def printer_heartbeat(printer_id: str, db: Session = Depends(get_db)):
    printer = db.query(Printer).filter(Printer.id == printer_id).first()
    if not printer:
        # For development ease, auto-create the default printer if not found
        # (It belongs to test-shop)
        from app.api.shops import get_or_create_shop
        shop = get_or_create_shop("test-shop", db)
        printer = Printer(
            id=printer_id,
            shop_id=shop.id,
            name="RICOH MP 2001",
            status="ONLINE",
            last_heartbeat=datetime.utcnow()
        )
        db.add(printer)
    else:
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
    status: str = Query(..., description="COMPLETED or FAILED"),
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
    return {"status": "success", "job_status": status}


# ── File download (agent fetches the PDF to print) ───────────────────────────

@router.get("/jobs/{job_id}/file")
def download_job_file(job_id: str, db: Session = Depends(get_db)):
    job = db.query(PrintJob).filter(PrintJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    doc = db.query(Document).filter(Document.id == job.document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    file_path = os.path.abspath(doc.storage_key)
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail=f"File not found on disk: {file_path}")

    return FileResponse(
        path=file_path,
        filename=doc.original_filename,
        media_type="application/pdf",
    )
