import os
import subprocess
import time
import threading
import requests
from flask import Flask, request, jsonify

os.environ.setdefault("PYTHONUTF8", "1")
os.environ.setdefault("PYTHONIOENCODING", "utf-8")

_orig_print = print
def print(*args, **kwargs):
    kwargs.setdefault("flush", True)
    try:
        _orig_print(*args, **kwargs)
    except UnicodeEncodeError:
        safe = [str(a).encode("ascii", "backslashreplace").decode("ascii") for a in args]
        _orig_print(*safe, **kwargs)


# ── Configuration ─────────────────────────────────────────────────────────────
BACKEND_URL = "https://queueprintdocument-agent-1.onrender.com"  # Render backend
SHOP_ID     = "test-shop"          # shop_code from DB
AGENT_PORT  = 9100

# Printers to always ignore (virtual/system printers)
IGNORED_PRINTERS = {
    "Microsoft Print to PDF",
    "Microsoft XPS Document Writer",
    "OneNote (Desktop)",
    "OneNote for Windows 10",
    "Fax",
    "Send To OneNote 2016",
    "Adobe PDF",
}

HEARTBEAT_INTERVAL = 30   # seconds between heartbeats
SCAN_INTERVAL      = 15   # seconds between Windows printer scans
# ─────────────────────────────────────────────────────────────────────────────

app = Flask(__name__)

# Thread-safe registry: windows_name -> { "id": str, "status": "ONLINE"|"OFFLINE" }
_registry: dict[str, dict] = {}
_registry_lock = threading.Lock()


# ── 1. Windows printer discovery ─────────────────────────────────────────────

def get_windows_printers() -> list[dict]:
    """
    Query WMI for all installed printers.
    Returns list of { name, status, work_offline } dicts.
    Excludes virtual/ignored printers.
    """
    script = r"""
$printers = Get-WmiObject -Class Win32_Printer
foreach ($p in $printers) {
    Write-Output "$($p.Name)|$($p.PrinterStatus)|$($p.WorkOffline)"
}
"""
    try:
        import tempfile
        with tempfile.NamedTemporaryFile(suffix=".ps1", mode="w", delete=False, encoding="utf-8") as f:
            f.write(script)
            ps1 = f.name

        result = subprocess.run(
            ["powershell", "-NoProfile", "-NonInteractive",
             "-ExecutionPolicy", "Bypass", "-File", ps1],
            capture_output=True, text=True, timeout=15
        )
        os.unlink(ps1)

        printers = []
        for line in result.stdout.strip().splitlines():
            line = line.strip()
            if not line or "|" not in line:
                continue
            parts = line.split("|")
            if len(parts) < 3:
                continue
            name        = parts[0].strip()
            ps_status   = parts[1].strip()   # 3=Idle, 4=Printing, 8=Offline, etc.
            work_offline = parts[2].strip().lower() == "true"

            if name in IGNORED_PRINTERS:
                continue

            is_online = (not work_offline) and (ps_status not in ("8", "13"))
            printers.append({"name": name, "online": is_online})

        return printers

    except Exception as e:
        print(f"[Scanner] ❌ WMI query failed: {e}")
        return []


# ── 2. Register printer with backend ─────────────────────────────────────────

def register_printer_with_backend(windows_name: str) -> str | None:
    try:
        r = requests.post(
            f"{BACKEND_URL}/api/v1/agent/printers/register",
            json={"shop_id": SHOP_ID, "windows_name": windows_name},
            timeout=15
        )
        print(f"[Register] HTTP {r.status_code} for '{windows_name}'")
        if r.status_code == 200:
            pid = r.json().get("printer_id")
            print(f"[Register] ✅ '{windows_name}' → ID: {pid}")
            return pid
        else:
            print(f"[Register] ⚠️ Response: {r.text[:500]}")
            return None
    except Exception as e:
        print(f"[Register] ❌ Failed to register '{windows_name}': {e}")
        return None


# ── 3. Per-printer heartbeat loop ─────────────────────────────────────────────

def heartbeat_loop(windows_name: str, printer_id: str):
    """
    Dedicated thread per printer.
    Every HEARTBEAT_INTERVAL seconds: re-check WMI status → send heartbeat or report-offline.
    """
    hb_url      = f"{BACKEND_URL}/api/v1/agent/printers/{printer_id}/heartbeat"
    offline_url = f"{BACKEND_URL}/api/v1/agent/printers/{printer_id}/report-offline"

    print(f"[Heartbeat] 🟢 Started for '{windows_name}' ({printer_id})")

    while True:
        # Re-check this specific printer's current WMI status
        current_status = _get_single_printer_status(windows_name)

        with _registry_lock:
            if windows_name not in _registry:
                # Printer was removed from registry — stop this thread
                print(f"[Heartbeat] 🔴 '{windows_name}' removed from registry — stopping thread.")
                return
            _registry[windows_name]["status"] = current_status

        try:
            if current_status == "ONLINE":
                r = requests.post(hb_url, json={"windows_name": windows_name}, timeout=5)
                if r.status_code == 200:
                    print(f"[Heartbeat] ✅ '{windows_name}' ONLINE")
                else:
                    print(f"[Heartbeat] ⚠️  '{windows_name}' backend {r.status_code}")
            else:
                print(f"[Heartbeat] 🔴 '{windows_name}' OFFLINE — reporting.")
                requests.post(offline_url, timeout=5)
        except Exception as e:
            print(f"[Heartbeat] ❌ '{windows_name}' request failed: {e}")

        time.sleep(HEARTBEAT_INTERVAL)


def _get_single_printer_status(windows_name: str) -> str:
    """Fast WMI check for one printer. Returns 'ONLINE' or 'OFFLINE'."""
    script = f"""
$p = Get-WmiObject -Class Win32_Printer | Where-Object {{ $_.Name -eq '{windows_name}' }}
if ($null -eq $p) {{ Write-Output "NOT_FOUND" }}
elseif ($p.WorkOffline -eq $true) {{ Write-Output "OFFLINE" }}
elseif ($p.PrinterStatus -eq 8 -or $p.PrinterStatus -eq 13) {{ Write-Output "OFFLINE" }}
else {{ Write-Output "ONLINE" }}
"""
    try:
        import tempfile
        with tempfile.NamedTemporaryFile(suffix=".ps1", mode="w", delete=False, encoding="utf-8") as f:
            f.write(script)
            ps1 = f.name
        result = subprocess.run(
            ["powershell", "-NoProfile", "-NonInteractive",
             "-ExecutionPolicy", "Bypass", "-File", ps1],
            capture_output=True, text=True, timeout=10
        )
        os.unlink(ps1)
        s = result.stdout.strip().upper()
        return "ONLINE" if s == "ONLINE" else "OFFLINE"
    except Exception:
        return "OFFLINE"


# ── 4. Printer scanner — auto-discovers new/removed printers ─────────────────

def printer_scanner():
    """
    Runs every SCAN_INTERVAL seconds.
    - Finds all real Windows printers
    - Registers any new ones with backend
    - Starts heartbeat thread for each new printer
    - Marks removed printers as OFFLINE
    """
    print(f"[Scanner] 🔍 Auto-discovery started (every {SCAN_INTERVAL}s)")

    while True:
        found = get_windows_printers()
        found_names = {p["name"] for p in found}

        with _registry_lock:
            known_names = set(_registry.keys())

        # ── New printers ──────────────────────────────────────────────────────
        new_names = found_names - known_names
        for p in found:
            if p["name"] not in new_names:
                continue
            name = p["name"]
            print(f"[Scanner] 🆕 New printer detected: '{name}'")

            pid = register_printer_with_backend(name)
            if not pid:
                print(f"[Scanner] ⚠️  Could not register '{name}' — will retry next scan.")
                continue

            with _registry_lock:
                _registry[name] = {
                    "id":     pid,
                    "status": "ONLINE" if p["online"] else "OFFLINE"
                }

            t = threading.Thread(target=heartbeat_loop, args=(name, pid), daemon=True)
            t.start()

        # ── Removed printers ─────────────────────────────────────────────────
        removed = known_names - found_names
        for name in removed:
            print(f"[Scanner] ⚠️  Printer '{name}' no longer visible in Windows — marking OFFLINE.")
            with _registry_lock:
                info = _registry.pop(name, None)
            if info:
                try:
                    requests.post(
                        f"{BACKEND_URL}/api/v1/agent/printers/{info['id']}/report-offline",
                        timeout=5
                    )
                except Exception:
                    pass

        # ── Log current state ─────────────────────────────────────────────────
        with _registry_lock:
            for name, info in _registry.items():
                print(f"[Scanner]   '{name}' → {info['status']}")

        time.sleep(SCAN_INTERVAL)


# ── 5. Print endpoint ─────────────────────────────────────────────────────────

@app.route("/print", methods=["POST"])
def handle_print_job():
    data           = request.get_json()
    job_id         = data.get("job_id")
    file_path      = data.get("file_path")
    color_mode     = data.get("color_mode", "BW")
    sided_mode     = data.get("sided_mode", "SINGLE")
    copies         = int(data.get("copies", 1))
    page_range     = data.get("page_range", "all")
    target_printer = data.get("printer_name") or _fallback_printer()

    if not target_printer:
        return jsonify({"error": "No printer available"}), 503

    print(f"[Print] Job {job_id} → '{target_printer}' | {color_mode} | {sided_mode} | x{copies} | pages:{page_range}")

    try:
        requests.post(
            f"{BACKEND_URL}/api/v1/agent/jobs/{job_id}/report-status?status=PRINTING",
            timeout=5
        )
    except Exception:
        pass

    threading.Thread(
        target=process_print_job,
        args=(job_id, file_path, color_mode, sided_mode, copies, page_range, target_printer),
        daemon=True
    ).start()
    return jsonify({"status": "received"}), 200


@app.route("/status", methods=["GET"])
def agent_status():
    """Returns current printer registry state — useful for debugging."""
    with _registry_lock:
        return jsonify({
            "shop_id":  SHOP_ID,
            "printers": [
                {"name": name, "id": info["id"], "status": info["status"]}
                for name, info in _registry.items()
            ]
        })


def _fallback_printer() -> str | None:
    """Return first ONLINE printer, or any printer if none online."""
    with _registry_lock:
        online = [n for n, i in _registry.items() if i["status"] == "ONLINE"]
        if online:
            return online[0]
        if _registry:
            return next(iter(_registry))
    return None


# ── 6. Print engine ───────────────────────────────────────────────────────────

def send_pdf_to_printer(pdf_path, color_mode, sided_mode, copies=1, page_range="all", target_printer=None):
    if not target_printer:
        target_printer = _fallback_printer()
    abs_path = os.path.abspath(pdf_path)
    print(f"[Spooler] → '{target_printer}'")

    # Method 1: PDFtoPrinter.exe
    pdf_to_printer = os.path.join(os.path.dirname(os.path.abspath(__file__)), "PDFtoPrinter.exe")
    if os.path.exists(pdf_to_printer):
        for _ in range(copies):
            subprocess.run([pdf_to_printer, abs_path, target_printer], check=True, timeout=60)
        return "PDFtoPrinter"

    # Method 2: GDI direct
    try:
        return _print_pdf_via_gdi(abs_path, color_mode, sided_mode, copies, page_range, target_printer)
    except Exception as e:
        print(f"[Spooler] GDI failed: {e} — trying SumatraPDF")

    # Method 3: SumatraPDF
    for sumatra in [r"C:\Program Files\SumatraPDF\SumatraPDF.exe",
                    r"C:\Program Files (x86)\SumatraPDF\SumatraPDF.exe"]:
        if os.path.exists(sumatra):
            parts = ["color" if color_mode == "COLOR" else "mono",
                     "duplex" if sided_mode == "DUPLEX" else "simplex",
                     f"{copies}x"]
            if page_range and page_range != "all":
                parts.append(page_range)
            subprocess.run([sumatra, "-print-to", target_printer,
                            "-print-settings", ",".join(parts), "-silent", abs_path], timeout=60)
            time.sleep(3)
            return "SumatraPDF"

    # Method 4: Adobe Reader
    for adobe in [r"C:\Program Files (x86)\Adobe\Acrobat Reader DC\Reader\AcroRd32.exe",
                  r"C:\Program Files\Adobe\Acrobat DC\Acrobat\Acrobat.exe"]:
        if os.path.exists(adobe):
            try:
                si = subprocess.STARTUPINFO()
                si.dwFlags |= subprocess.STARTF_USESHOWWINDOW
                si.wShowWindow = 7
                p = subprocess.Popen([adobe, "/t", abs_path, target_printer],
                                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                     startupinfo=si)
                time.sleep(10)
                p.terminate()
                p.wait(timeout=2)
            except Exception as e:
                print(f"[Spooler] Adobe warning: {e}")
            return "Adobe Reader"

    raise RuntimeError(f"No print method available for '{target_printer}'")


def _print_pdf_via_gdi(pdf_path, color_mode, sided_mode, copies=1, page_range="all", target_printer=None):
    import fitz
    from PIL import Image, ImageWin
    import win32print, win32ui, win32con, win32gui

    if not target_printer:
        target_printer = _fallback_printer()

    doc = fitz.open(pdf_path)
    total_pages = len(doc)

    pages_to_print = list(range(total_pages))
    if page_range and page_range.lower() != "all":
        pages_to_print = []
        for part in page_range.split(","):
            part = part.strip()
            if "-" in part:
                s, e = part.split("-", 1)
                pages_to_print.extend(range(int(s) - 1, int(e)))
            elif part.isdigit():
                pages_to_print.append(int(part) - 1)
        pages_to_print = [p for p in pages_to_print if 0 <= p < total_pages]

    hprinter = win32print.OpenPrinter(target_printer)
    try:
        info    = win32print.GetPrinter(hprinter, 2)
        devmode = info["pDevMode"]
        devmode.Duplex = 2 if sided_mode == "DUPLEX" else 1
        devmode.Fields |= win32con.DM_DUPLEX
        devmode.Color  = 2 if color_mode == "COLOR" else 1
        devmode.Fields |= win32con.DM_COLOR
        win32print.DocumentProperties(0, hprinter, target_printer, devmode, devmode, 10)
        hdc = win32gui.CreateDC("WINSPOOL", target_printer, devmode)
        dc  = win32ui.CreateDCFromHandle(hdc)
    finally:
        win32print.ClosePrinter(hprinter)

    pw = dc.GetDeviceCaps(win32con.HORZRES)
    ph = dc.GetDeviceCaps(win32con.VERTRES)
    dx = dc.GetDeviceCaps(win32con.LOGPIXELSX)
    dy = dc.GetDeviceCaps(win32con.LOGPIXELSY)
    print(f"[GDI] '{target_printer}' {dx}x{dy}dpi {pw}x{ph}px")

    dc.StartDoc(os.path.basename(pdf_path))
    try:
        for copy_num in range(copies):
            for pi in pages_to_print:
                page = doc[pi]
                pix  = page.get_pixmap(matrix=fitz.Matrix(dx / 72.0, dy / 72.0), alpha=False)
                img  = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
                img.thumbnail((pw, ph), Image.LANCZOS)
                fw, fh = img.size
                ox, oy = (pw - fw) // 2, (ph - fh) // 2
                dc.StartPage()
                ImageWin.Dib(img).draw(dc.GetHandleOutput(), (ox, oy, ox + fw, oy + fh))
                dc.EndPage()
                print(f"[GDI] Copy {copy_num+1}/{copies} Page {pi+1} ✓")
    except Exception:
        dc.AbortDoc()
        doc.close()
        raise

    dc.EndDoc()
    doc.close()
    print(f"[GDI] Done — {len(pages_to_print)}p x{copies} → '{target_printer}'")
    return f"GDI"


def process_print_job(job_id, file_path, color_mode, sided_mode, copies=1, page_range="all", target_printer=None):
    if not target_printer:
        target_printer = _fallback_printer()
    report_url = f"{BACKEND_URL}/api/v1/agent/jobs/{job_id}/report-status"

    try:
        if not file_path:
            raise Exception("No file path provided")

        target_file = file_path
        if file_path.startswith("http://") or file_path.startswith("https://"):
            local_pdf = f"temp_job_{job_id}.pdf"
            dl = requests.get(file_path, stream=True, timeout=30)
            if dl.status_code == 200:
                with open(local_pdf, "wb") as f:
                    f.write(dl.content)
                target_file = os.path.abspath(local_pdf)
                print(f"[Spooler] Downloaded → {target_file}")
            else:
                raise Exception(f"Download failed HTTP {dl.status_code}")

        if not os.path.exists(target_file):
            raise Exception(f"File not found: {target_file}")

        method = send_pdf_to_printer(target_file, color_mode, sided_mode, copies, page_range, target_printer)
        print(f"[Spooler] ✅ Job {job_id} printed via {method}")

        time.sleep(3.0)

        if target_file != file_path and os.path.exists(target_file):
            os.remove(target_file)

        r = requests.post(f"{report_url}?status=COMPLETED", timeout=5)
        print(f"[Spooler] Job {job_id} COMPLETED (HTTP {r.status_code})")

    except Exception as e:
        print(f"[Spooler] ❌ Job {job_id} FAILED: {e}")
        try:
            requests.post(f"{report_url}?status=FAILED", timeout=5)
        except Exception:
            pass
    finally:
        with _printing_lock:
            _printing_jobs.discard(job_id)


# ── 7. Job polling loop (agent pulls jobs from backend) ──────────────────────

_printing_jobs: set[str] = set()
_printing_lock = threading.Lock()


def job_poll_loop():
    print("[Poller] 🔄 Job polling started (every 5s)")
    # Wake up the backend first (Render free tier cold start can take 30-60s)
    print(f"[Poller] 🔥 Waking up backend: {BACKEND_URL}")
    for attempt in range(10):
        try:
            r = requests.get(f"{BACKEND_URL}/", timeout=30)
            if r.status_code == 200:
                print(f"[Poller] ✅ Backend is awake!")
                break
            print(f"[Poller] ⏳ Backend returned {r.status_code}, waiting...")
        except Exception as e:
            print(f"[Poller] ⏳ Backend not ready ({e}), retrying in 10s...")
        time.sleep(10)

    while True:
        time.sleep(5)
        try:
            r = requests.get(
                f"{BACKEND_URL}/api/v1/agent/pending-jobs",
                params={"shop_id": SHOP_ID},
                timeout=15
            )
            if r.status_code != 200:
                print(f"[Poller] ⚠️ HTTP {r.status_code}: {r.text[:500]}")
                continue
            jobs = r.json()
            if jobs:
                print(f"[Poller] 📥 {len(jobs)} job(s) pending")
            for job in jobs:
                jid = job["job_id"]
                with _printing_lock:
                    if jid in _printing_jobs:
                        continue
                    _printing_jobs.add(jid)
                print(f"[Poller] 📥 Picked up job {jid} → '{job['printer_name']}'")
                threading.Thread(
                    target=process_print_job,
                    args=(jid, job["file_url"], job["color_mode"], job["sided_mode"],
                          job["copies"], job["page_range"], job["printer_name"]),
                    daemon=True
                ).start()
        except Exception as e:
            print(f"[Poller] ❌ Poll failed: {e}")


# ── 8. Startup ────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    print(f"[*] PrintFlow Agent — Shop: {SHOP_ID} | Backend: {BACKEND_URL} | Port: {AGENT_PORT}")
    print(f"[*] Auto-discovery ON — scans every {SCAN_INTERVAL}s, heartbeat every {HEARTBEAT_INTERVAL}s")
    print(f"[*] Status endpoint: http://localhost:{AGENT_PORT}/status")

    threading.Thread(target=printer_scanner, daemon=True).start()
    threading.Thread(target=job_poll_loop, daemon=True).start()
    app.run(host="0.0.0.0", port=AGENT_PORT)
