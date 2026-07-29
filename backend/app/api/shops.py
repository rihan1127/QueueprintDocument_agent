from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from typing import List, Dict, Any, Optional
from app.db.session import get_db
from app.models.core import Shop, Printer

router = APIRouter(tags=["shops"])

# Helper to ensure a shop exists (like 'test-shop')
def get_or_create_shop(shop_id: str, db: Session) -> Shop:
    shop = db.query(Shop).filter(Shop.shop_code == shop_id).first()
    if not shop:
        shop = db.query(Shop).filter(Shop.id == shop_id).first()
    if not shop:
        # Create a default user and shop for dev purposes
        from app.models.core import User
        user = db.query(User).filter(User.email == "admin@printflow.ai").first()
        if not user:
            user = User(email="admin@printflow.ai", password_hash="hash", role="SHOP_ADMIN")
            db.add(user)
            db.commit()
            db.refresh(user)

        shop = Shop(id=shop_id, owner_id=user.id, name="Test Xerox Shop", shop_code=shop_id, address="123 Dev Street")
        db.add(shop)
        db.commit()
        db.refresh(shop)
    return shop

@router.get("/shops/{shop_id}")
def get_shop(shop_id: str, db: Session = Depends(get_db)):
    shop = get_or_create_shop(shop_id, db)
    return {
        "id": shop.id,
        "name": shop.name,
        "shop_code": shop.shop_code,
        "address": shop.address,
        "qr_code_url": shop.qr_code_url,
        "is_active": shop.is_active,
        "created_at": shop.created_at
    }

@router.put("/shops/{shop_id}")
def update_shop(shop_id: str, payload: Dict[str, Any], db: Session = Depends(get_db)):
    shop = get_or_create_shop(shop_id, db)
    if "name" in payload:
        shop.name = payload["name"]
    if "address" in payload:
        shop.address = payload["address"]
    db.commit()
    db.refresh(shop)
    return {"status": "success"}

@router.get("/shops/{shop_id}/printers")
def get_printers(shop_id: str, db: Session = Depends(get_db)):
    from app.models.core import PrintJob
    shop = get_or_create_shop(shop_id, db)
    printers = db.query(Printer).filter(Printer.shop_id == shop.id).all()
    if not printers and shop.shop_code == "test-shop":
        default_printer = Printer(
            id="7a0c5ba5-b702-4fae-be5a-c0e7c035009e",
            shop_id=shop.id,
            name="RICOH MP 2001",
            supports_color=False,
            supports_duplex=True,
            paper_sizes=["A4"],
            status="OFFLINE"
        )
        db.add(default_printer)
        db.commit()
        printers = [default_printer]

    result = []
    for p in printers:
        queue_len = db.query(PrintJob).filter(
            PrintJob.printer_id == p.id,
            PrintJob.status.in_(["QUEUED", "PRINTING"])
        ).count()
        # Estimate: 5 pages avg per job * 8 sec/page = 40 sec/job
        estimated_wait_minutes = round((queue_len * 40) / 60, 1) if queue_len > 0 else 0
        result.append({
            "id": p.id,
            "name": p.name,
            "status": p.status,
            "supports_color": p.supports_color,
            "supports_duplex": p.supports_duplex,
            "paper_sizes": p.paper_sizes,
            "last_heartbeat": p.last_heartbeat.isoformat() if p.last_heartbeat else None,
            "queue_length": queue_len,
            "estimated_wait_minutes": estimated_wait_minutes,
        })
    return result

@router.post("/shops/{shop_id}/printers")
def add_printer(shop_id: str, payload: Dict[str, Any], db: Session = Depends(get_db)):
    shop = get_or_create_shop(shop_id, db)
    printer = Printer(
        shop_id=shop.id,
        name=payload["name"],
        supports_color=payload.get("supports_color", True),
        supports_duplex=payload.get("supports_duplex", True),
        paper_sizes=payload.get("paper_sizes", ["A4"]),
        is_large_format=payload.get("is_large_format", False),
        status="OFFLINE"
    )
    db.add(printer)
    db.commit()
    db.refresh(printer)
    return {"status": "success", "id": printer.id}

@router.put("/shops/{shop_id}/printers/{printer_id}")
def update_printer(shop_id: str, printer_id: str, payload: Dict[str, Any], db: Session = Depends(get_db)):
    printer = db.query(Printer).filter(Printer.id == printer_id).first()
    if not printer:
        raise HTTPException(status_code=404, detail="Printer not found")
    for key, val in payload.items():
        if hasattr(printer, key):
            setattr(printer, key, val)
    db.commit()
    return {"status": "success"}

@router.delete("/shops/{shop_id}/printers/{printer_id}")
def delete_printer(shop_id: str, printer_id: str, db: Session = Depends(get_db)):
    printer = db.query(Printer).filter(Printer.id == printer_id).first()
    if printer:
        db.delete(printer)
        db.commit()
    return {"status": "success"}

@router.get("/shops/{shop_id}/pricing")
def list_pricing_rules(shop_id: str, db: Session = Depends(get_db)):
    # Return simple default/mock pricing rules
    return [
        {"color_mode": "BW", "sided_mode": "SINGLE", "paper_size": "A4", "price_per_page": 1.0},
        {"color_mode": "BW", "sided_mode": "DUPLEX", "paper_size": "A4", "price_per_page": 1.8},
        {"color_mode": "COLOR", "sided_mode": "SINGLE", "paper_size": "A4", "price_per_page": 5.0},
        {"color_mode": "COLOR", "sided_mode": "DUPLEX", "paper_size": "A4", "price_per_page": 9.0}
    ]

@router.post("/shops/{shop_id}/pricing")
def upsert_pricing_rule(shop_id: str, payload: Dict[str, Any], db: Session = Depends(get_db)):
    return {"status": "success"}

# Dashboard endpoints
@router.get("/dashboard/shops/{shop_id}/summary")
def get_dashboard_summary(shop_id: str, db: Session = Depends(get_db)):
    from datetime import datetime, date
    from app.models.core import PrintJob, Document
    shop = get_or_create_shop(shop_id, db)
    printers = db.query(Printer).filter(Printer.shop_id == shop.id).all()
    online_count = sum(1 for p in printers if p.status == "ONLINE")
    offline_count = len(printers) - online_count

    today_start = datetime.combine(date.today(), datetime.min.time())
    today_jobs = db.query(PrintJob).filter(
        PrintJob.shop_id == shop.id,
        PrintJob.created_at >= today_start
    ).all()

    completed = [j for j in today_jobs if j.status == "COMPLETED"]
    failed = [j for j in today_jobs if j.status == "FAILED"]
    waiting = [j for j in today_jobs if j.status in ("QUEUED", "PRINTING")]
    revenue = sum(j.total_price for j in completed)

    # Pages used: sum of copies * page_count for completed jobs
    pages_used = 0
    for j in completed:
        doc = db.query(Document).filter(Document.id == j.document_id).first()
        if doc:
            pages_used += doc.page_count * j.copies

    # Most used printer
    from collections import Counter
    printer_counts = Counter(j.printer_id for j in completed if j.printer_id)
    most_used_printer = None
    if printer_counts:
        top_id = printer_counts.most_common(1)[0][0]
        top_printer = db.query(Printer).filter(Printer.id == top_id).first()
        if top_printer:
            most_used_printer = top_printer.name

    return {
        "today_revenue": round(revenue, 2),
        "today_jobs": len(today_jobs),
        "waiting_jobs": len(waiting),
        "completed_jobs": len(completed),
        "failed_jobs": len(failed),
        "paper_pages_used": pages_used,
        "printers_online": online_count,
        "printers_offline": offline_count,
        "avg_waiting_time_seconds": None,
        "most_used_printer": most_used_printer
    }

@router.get("/dashboard/shops/{shop_id}/queue")
def get_queue_jobs(shop_id: str, db: Session = Depends(get_db)):
    from app.models.core import PrintJob, Document
    shop = get_or_create_shop(shop_id, db)
    jobs = db.query(PrintJob).filter(
        PrintJob.shop_id == shop.id
    ).order_by(PrintJob.created_at.desc()).limit(50).all()

    result = []
    for job in jobs:
        printer_name = None
        if job.printer_id:
            p = db.query(Printer).filter(Printer.id == job.printer_id).first()
            if p:
                printer_name = p.name
        doc = db.query(Document).filter(Document.id == job.document_id).first()
        effective_pages = (doc.page_count if doc else 1) * job.copies
        result.append({
            "job_id": job.id,
            "status": job.status,
            "printer_id": job.printer_id,
            "printer_name": printer_name,
            "queue_position": job.queue_position,
            "total_price": job.total_price,
            "effective_pages": effective_pages,
            "created_at": job.created_at.isoformat() if job.created_at else None,
            "estimated_wait_minutes": None,
        })
    return result
