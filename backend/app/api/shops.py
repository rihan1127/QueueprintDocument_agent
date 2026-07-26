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
    shop = get_or_create_shop(shop_id, db)
    printers = db.query(Printer).filter(Printer.shop_id == shop.id).all()
    # If no printers exist and this is 'test-shop', let's seed one default printer
    if not printers and shop.shop_code == "test-shop":
        default_printer = Printer(
            id="7a0c5ba5-b702-4fae-be5a-c0e7c035009e",  # Matches agent.py default PRINTER_ID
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

    return [{
        "id": p.id,
        "name": p.name,
        "status": p.status,
        "supports_color": p.supports_color,
        "supports_duplex": p.supports_duplex,
        "paper_sizes": p.paper_sizes,
        "last_heartbeat": p.last_heartbeat.isoformat() if p.last_heartbeat else None,
        "queue_length": 0,
        "estimated_wait_minutes": 0
    } for p in printers]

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
    shop = get_or_create_shop(shop_id, db)
    printers = db.query(Printer).filter(Printer.shop_id == shop.id).all()
    online_count = sum(1 for p in printers if p.status == "ONLINE")
    offline_count = len(printers) - online_count

    return {
        "today_revenue": 0.0,
        "today_jobs": 0,
        "waiting_jobs": 0,
        "completed_jobs": 0,
        "failed_jobs": 0,
        "paper_pages_used": 0,
        "printers_online": online_count,
        "printers_offline": offline_count,
        "avg_waiting_time_seconds": 0,
        "most_used_printer": None
    }

@router.get("/dashboard/shops/{shop_id}/queue")
def get_queue_jobs(shop_id: str, db: Session = Depends(get_db)):
    return []
