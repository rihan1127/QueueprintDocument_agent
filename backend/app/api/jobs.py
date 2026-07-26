import os
import uuid
import re
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.core import Shop, Printer, Document, PrintJob

router = APIRouter(prefix="/jobs", tags=["jobs"])

def count_pdf_pages(file_content: bytes) -> int:
    # A simple regex fallback to parse PDF page count
    try:
        matches = re.findall(b"/Type\s*/Page\b", file_content)
        if matches:
            return len(matches)
        # Try finding /Count in the catalog
        count_match = re.search(b"/Count\s+(\d+)", file_content)
        if count_match:
            return int(count_match.group(1))
    except Exception:
        pass
    return 1  # Default to 1 if unable to parse

@router.post("/quote")
async def get_quote(
    shop_code: str = Query(...),
    copies: int = Query(1),
    color_mode: str = Query("BW"),
    sided_mode: str = Query("SINGLE"),
    paper_size: str = Query("A4"),
    page_range: str = Query("all"),
    idempotency_key: str = Query(None),
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    # Ensure shop exists
    shop = db.query(Shop).filter(Shop.shop_code == shop_code).first()
    if not shop:
        # Fallback to test-shop
        from app.api.shops import get_or_create_shop
        shop = get_or_create_shop("test-shop", db)

    # Check idempotency
    if idempotency_key:
        existing_job = db.query(PrintJob).filter(PrintJob.idempotency_key == idempotency_key).first()
        if existing_job:
            doc = db.query(Document).filter(Document.id == existing_job.document_id).first()
            page_count = doc.page_count if doc else 1
            return {
                "job_id": existing_job.id,
                "document_page_count": page_count,
                "selected_page_count": page_count,
                "effective_pages": existing_job.copies * page_count,
                "price_per_page": existing_job.total_price / (existing_job.copies * page_count) if existing_job.total_price else 1.0,
                "total_price": existing_job.total_price,
                "status": existing_job.status
            }

    # Save file contents & get page count
    file_bytes = await file.read()
    page_count = count_pdf_pages(file_bytes)

    # Create document record
    doc_id = str(uuid.uuid4())
    upload_dir = "./uploads"
    os.makedirs(upload_dir, exist_ok=True)
    storage_key = os.path.join(upload_dir, f"{doc_id}_{file.filename}")
    
    with open(storage_key, "wb") as f:
        f.write(file_bytes)

    document = Document(
        id=doc_id,
        storage_key=storage_key,
        original_filename=file.filename,
        page_count=page_count,
        file_size_bytes=len(file_bytes)
    )
    db.add(document)
    db.commit()

    # Calculate pricing
    price_per_page = 1.0 if color_mode == "BW" else 5.0
    if sided_mode == "DUPLEX":
        price_per_page *= 0.9  # 10% discount for duplex
    
    effective_pages = page_count * copies
    total_price = effective_pages * price_per_page

    # Create PrintJob
    job = PrintJob(
        shop_id=shop.id,
        document_id=document.id,
        copies=copies,
        color_mode=color_mode,
        sided_mode=sided_mode,
        paper_size=paper_size,
        page_range=page_range,
        total_price=total_price,
        status="PENDING_PAYMENT",
        idempotency_key=idempotency_key
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    return {
        "job_id": job.id,
        "document_page_count": page_count,
        "selected_page_count": page_count,
        "effective_pages": effective_pages,
        "price_per_page": price_per_page,
        "total_price": total_price,
        "status": job.status
    }

@router.get("/{job_id}/status")
def get_job_status(job_id: str, db: Session = Depends(get_db)):
    job = db.query(PrintJob).filter(PrintJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    
    # Try finding the assigned printer name
    printer_name = None
    if job.printer_id:
        printer = db.query(Printer).filter(Printer.id == job.printer_id).first()
        if printer:
            printer_name = printer.name

    return {
        "job_id": job.id,
        "status": job.status,
        "printer_id": job.printer_id,
        "printer_name": printer_name,
        "queue_position": job.queue_position or 1,
        "total_price": job.total_price,
        "effective_pages": job.copies * 5  # Estimated/mock or default
    }
