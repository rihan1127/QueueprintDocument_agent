"""
Central Socket.io manager.
Import `sio` anywhere in the backend to emit real-time events to clients.
"""
import socketio

# Async Socket.io server — CORS open for local dev; tighten in production
sio = socketio.AsyncServer(
    async_mode="asgi",
    cors_allowed_origins="*",
    logger=False,
    engineio_logger=False,
)

# ASGI app to mount alongside FastAPI
socket_app = socketio.ASGIApp(sio, socketio_path="/ws/socket.io")


@sio.event
async def connect(sid, environ):
    print(f"[socket] client connected: {sid}")


@sio.event
async def disconnect(sid):
    print(f"[socket] client disconnected: {sid}")


@sio.event
async def subscribe_job(sid, data):
    """Client sends {job_id} to join a room for that job's updates."""
    job_id = data.get("job_id") if isinstance(data, dict) else str(data)
    if job_id:
        await sio.enter_room(sid, f"job:{job_id}")
        print(f"[socket] {sid} subscribed to job:{job_id}")


@sio.event
async def subscribe_shop(sid, data):
    """Admin dashboard subscribes to all events for a shop."""
    shop_id = data.get("shop_id") if isinstance(data, dict) else str(data)
    if shop_id:
        await sio.enter_room(sid, f"shop:{shop_id}")
        print(f"[socket] {sid} subscribed to shop:{shop_id}")


# ── Helpers called by API routes ─────────────────────────────────────────────

async def emit_job_queued(job_id: str, shop_id: str, queue_position: int, estimated_wait_seconds: int):
    payload = {
        "job_id": job_id,
        "queue_position": queue_position,
        "estimated_wait_seconds": estimated_wait_seconds,
    }
    await sio.emit("job:queued", payload, room=f"job:{job_id}")
    await sio.emit("job:queued", payload, room=f"shop:{shop_id}")


async def emit_job_printing(job_id: str, shop_id: str, printer_name: str):
    payload = {"job_id": job_id, "printer_name": printer_name}
    await sio.emit("job:printing", payload, room=f"job:{job_id}")
    await sio.emit("job:printing", payload, room=f"shop:{shop_id}")


async def emit_job_completed(job_id: str, shop_id: str):
    payload = {"job_id": job_id}
    await sio.emit("job:completed", payload, room=f"job:{job_id}")
    await sio.emit("job:completed", payload, room=f"shop:{shop_id}")


async def emit_job_failed(job_id: str, shop_id: str, error: str = "Print failed"):
    payload = {"job_id": job_id, "error": error}
    await sio.emit("job:failed", payload, room=f"job:{job_id}")
    await sio.emit("job:failed", payload, room=f"shop:{shop_id}")


async def emit_printer_status(printer_id: str, shop_id: str, is_occupied: bool, queue_length: int):
    payload = {
        "printer_id": printer_id,
        "is_occupied": is_occupied,
        "queue_length": queue_length,
    }
    await sio.emit("printer:status", payload, room=f"shop:{shop_id}")
