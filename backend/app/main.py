import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from app.db.session import engine, Base
from app.api import auth, shops, agent, jobs, payments
from app.core.socket_manager import socket_app

SECRET_KEY = os.getenv("SECRET_KEY", "abc123xyz789printflow")

# Create DB tables
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="PrintFlow AI Backend",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc"
)

# CORS Configuration
origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
    # Render deployed URLs
    "https://queueprintdocument-agent-1.onrender.com",  # frontend
    "https://queueprintdocument-agent.onrender.com",    # backend
    os.getenv("FRONTEND_URL", ""),
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount Socket.io at /ws
app.mount("/ws", socket_app)

# Root endpoints
@app.get("/")
def read_root():
    return {"message": "PrintFlow AI Backend is running"}

# QR barcode redirect: /print/{shop_code} → frontend
@app.get("/print/{shop_code}")
def redirect_to_frontend(shop_code: str):
    raw = os.getenv("FRONTEND_URL", "http://localhost:5173")
    # Render's fromService host property returns bare hostname without scheme
    frontend_url = raw if raw.startswith("http") else f"https://{raw}"
    return RedirectResponse(url=f"{frontend_url}/print/{shop_code}", status_code=302)

# Include routers
app.include_router(auth.router, prefix="/api/v1")
app.include_router(shops.router, prefix="/api/v1")
app.include_router(agent.router, prefix="/api/v1")
app.include_router(jobs.router, prefix="/api/v1")
app.include_router(payments.router, prefix="/api/v1")
