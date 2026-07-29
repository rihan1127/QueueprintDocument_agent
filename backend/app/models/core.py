import uuid
from sqlalchemy import Column, String, Boolean, ForeignKey, DateTime, Enum, JSON, Integer, Float, LargeBinary
from sqlalchemy.orm import relationship
from datetime import datetime
from app.db.session import Base

class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    email = Column(String(255), unique=True, index=True, nullable=False)
    phone = Column(String(50), nullable=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(50), default="CUSTOMER")  # SUPER_ADMIN, SHOP_ADMIN, CUSTOMER
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    shops = relationship("Shop", back_populates="owner")


class Shop(Base):
    __tablename__ = "shops"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    owner_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    name = Column(String(255), nullable=False)
    shop_code = Column(String(50), unique=True, index=True, nullable=False)
    qr_code_url = Column(String(500), nullable=True)
    address = Column(String(500), nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    owner = relationship("User", back_populates="shops")
    printers = relationship("Printer", back_populates="shop")


class Printer(Base):
    __tablename__ = "printers"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    shop_id = Column(String(36), ForeignKey("shops.id"), nullable=False)
    name = Column(String(255), nullable=False)
    supports_color = Column(Boolean, default=True)
    supports_duplex = Column(Boolean, default=True)
    paper_sizes = Column(JSON, default=list)  # list of strings: ["A4", "A3", etc.]
    is_large_format = Column(Boolean, default=False)
    status = Column(String(50), default="OFFLINE")  # ONLINE, OFFLINE, PAUSED, MAINTENANCE
    last_heartbeat = Column(DateTime, nullable=True)

    shop = relationship("Shop", back_populates="printers")


class Document(Base):
    __tablename__ = "documents"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    storage_key = Column(String(500), nullable=False)
    original_filename = Column(String(255), nullable=False)
    page_count = Column(Integer, default=1)
    file_size_bytes = Column(Integer, default=0)
    file_data = Column(LargeBinary, nullable=True)
    uploaded_at = Column(DateTime, default=datetime.utcnow)


class PrintJob(Base):
    __tablename__ = "print_jobs"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    shop_id = Column(String(36), ForeignKey("shops.id"), nullable=False)
    printer_id = Column(String(36), ForeignKey("printers.id"), nullable=True)
    document_id = Column(String(36), ForeignKey("documents.id"), nullable=False)
    copies = Column(Integer, default=1)
    color_mode = Column(String(50), default="BW")  # BW, COLOR
    sided_mode = Column(String(50), default="SINGLE")  # SINGLE, DUPLEX
    paper_size = Column(String(50), default="A4")
    page_range = Column(String(100), default="all")
    total_price = Column(Float, default=0.0)
    status = Column(String(50), default="PENDING_PAYMENT")  # PENDING_PAYMENT, QUEUED, PRINTING, COMPLETED, FAILED
    queue_position = Column(Integer, nullable=True)
    idempotency_key = Column(String(255), unique=True, index=True, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)


class Payment(Base):
    __tablename__ = "payments"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    print_job_id = Column(String(36), ForeignKey("print_jobs.id"), nullable=False)
    gateway_order_id = Column(String(255), nullable=True)
    gateway_payment_id = Column(String(255), nullable=True)
    amount = Column(Float, default=0.0)
    status = Column(String(50), default="CREATED")  # CREATED, SUCCESS, FAILED

