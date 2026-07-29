import os
import sys
import subprocess
import time
import threading
import requests
from flask import Flask, request, jsonify

os.environ.setdefault("PYTHONUTF8", "1")
os.environ.setdefault("PYTHONIOENCODING", "utf-8")

import functools
_orig_print = print
def print(*args, **kwargs):
    kwargs.setdefault("flush", True)
    try:
        _orig_print(*args, **kwargs)
    except UnicodeEncodeError:
        safe = [str(a).encode("ascii", "backslashreplace").decode("ascii") for a in args]
        _orig_print(*safe, **kwargs)


# ── Configuration ─────────────────────────────────────────────────────────────
BACKEND_URL = "http://localhost:8000"

# Add every printer this shop PC has.
# "id"   = Printer.id from the database  (UUID shown in admin panel)
# "name" = exact Windows printer name    (Devices & Printers → right-click → Properties)
PRINTERS = [
    {
        "id":   "7a0c5ba5-b702-4fae-be5a-c0e7c035009e",
        "name": "RICOH MP 2001",
    },
    {
        "id":   "b6a21f81-b1db-4731-a130-09566de8fbcd",
        "name": "Canon G1010 series",
    },
    # Add more printers here as needed:
    # { "id": "...", "name": "HP LaserJet Pro M404n" },
]
# ─────────────────────────────────────────────────────────────────────────────

app = Flask(__name__)


# ── 1. Per-printer WMI check ──────────────────────────────────────────────────

def check_printer_available(printer_name: str) -> bool:
    """
    PowerShell/WMI check for a single printer by its exact Windows name.
    Returns True only when the printer is installed, not WorkOffline, and
    not in an error/unavailable state.
    """
    import tempfile
    script = f"""
$name = '{printer_name}'
$p = Get-WmiObject -Class Win32_Printer | Where-Object {{ $_.Name -eq $name }}
if ($null -eq $p) {{
    Write-Output "NOT_FOUND"
}} elseif ($p.WorkOffline -eq $true) {{
    Write-Output "OFFLINE"
}} elseif ($p.PrinterStatus -eq 8 -or $p.PrinterStatus -eq 13) {{
    Write-Output "OFFLINE"
}} else {{
    Write-Output "ONLINE"
}}
"""
    try:
        with tempfile.NamedTemporaryFile(suffix=".ps1", mode="w", delete=False, encoding="utf-8") as f:
            f.write(script)
            ps1_path = f.name

        result = subprocess.run(
            ["powershell", "-NoProfile", "-NonInteractive",
             "-ExecutionPolicy", "Bypass", "-File", ps1_path],
            capture_output=True, text=True, timeout=10
        )
        os.unlink(ps1_path)

        status = result.stdout.strip().upper()
        print(f"[PrinterCheck] '{printer_name}': {status}")

        if status == "NOT_FOUND":
            print(f"[PrinterCheck] ❌ '{printer_name}' not found in Windows — check Devices & Printers")
            return False
        return status == "ONLINE"

    except Exception as e:
        print(f"[PrinterCheck] ❌ WMI query failed for '{printer_name}': {e}")
        return False


# ── 2. Heartbeat thread — one per printer ────────────────────────────────────

def heartbeat_loop(printer: dict):
    """
    Runs in its own daemon thread for each printer.
    Every 30 s: WMI check → POST heartbeat (ONLINE) or report-offline (OFFLINE).
    """
    pid  = printer["id"]
    name = printer["name"]
    hb_url      = f"{BACKEND_URL}/api/v1/agent/printers/{pid}/heartbeat"
    offline_url = f"{BACKEND_URL}/api/v1/agent/printers/{pid}/report-offline"

    print(f"[Heartbeat] Started for '{name}' ({pid})")
    while True:
        try:
            if check_printer_available(name):
                r = requests.post(hb_url, timeout=5)
                if r.status_code == 200:
                    print(f"[Heartbeat] ✅ '{name}' ONLINE — heartbeat sent.")
                else:
                    print(f"[Heartbeat] ⚠️  '{name}' backend returned {r.status_code}")
            else:
                print(f"[Heartbeat] ⚠️  '{name}' NOT available — reporting OFFLINE.")
                try:
                    requests.post(offline_url, timeout=5)
                except Exception:
                    pass
        except Exception as e:
            print(f"[Heartbeat] '{name}' connection failed: {e}")
        time.sleep(30)


# ── 3. Print endpoint ─────────────────────────────────────────────────────────

@app.route("/print", methods=["POST"])
def handle_print_job():
    data           = request.get_json()
    job_id         = data.get("job_id")
    file_path      = data.get("file_path")
    color_mode     = data.get("color_mode", "BW")
    sided_mode     = data.get("sided_mode", "SINGLE")
    copies         = int(data.get("copies", 1))
    page_range     = data.get("page_range", "all")
    target_printer = data.get("printer_name") or _default_printer_name()

    print(f"[*] Job {job_id} | Printer: '{target_printer}' | Color: {color_mode} | Sided: {sided_mode} | Copies: {copies} | Pages: {page_range}")

    try:
        requests.post(f"{BACKEND_URL}/api/v1/agent/jobs/{job_id}/report-status?status=PRINTING", timeout=5)
    except Exception:
        pass

    threading.Thread(
        target=process_print_job,
        args=(job_id, file_path, color_mode, sided_mode, copies, page_range, target_printer),
        daemon=True
    ).start()
    return jsonify({"status": "received"}), 200


def _default_printer_name() -> str:
    """Fallback: first printer in the list."""
    return PRINTERS[0]["name"] if PRINTERS else ""


# ── 4. Print engine ───────────────────────────────────────────────────────────

def send_pdf_to_printer(pdf_path, color_mode, sided_mode, copies=1, page_range="all", target_printer=None):
    if not target_printer:
        target_printer = _default_printer_name()
    abs_path = os.path.abspath(pdf_path)
    print(f"[Spooler] Target printer: '{target_printer}'")

    # Method 1: PDFtoPrinter.exe
    pdf_to_printer = os.path.join(os.path.dirname(os.path.abspath(__file__)), "PDFtoPrinter.exe")
    if os.path.exists(pdf_to_printer):
        print("[Spooler] Using PDFtoPrinter.exe...")
        for _ in range(copies):
            subprocess.run([pdf_to_printer, abs_path, target_printer], check=True, timeout=60)
        return "PDFtoPrinter"

    # Method 2: GDI direct
    try:
        print(f"[Spooler] Using GDI engine -> '{target_printer}'")
        return _print_pdf_via_gdi(abs_path, color_mode, sided_mode, copies, page_range, target_printer)
    except Exception as gdi_err:
        print(f"[Spooler] GDI failed: {gdi_err}. Trying fallback...")

    # Method 3: SumatraPDF
    for sumatra in [r"C:\Program Files\SumatraPDF\SumatraPDF.exe",
                    r"C:\Program Files (x86)\SumatraPDF\SumatraPDF.exe"]:
        if os.path.exists(sumatra):
            print(f"[Spooler] Using SumatraPDF -> '{target_printer}'")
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
            print(f"[Spooler] Fallback: Adobe Reader -> '{target_printer}'")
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

    raise RuntimeError(f"No print method succeeded for '{target_printer}'")


def _print_pdf_via_gdi(pdf_path, color_mode, sided_mode, copies=1, page_range="all", target_printer=None):
    import fitz
    from PIL import Image, ImageWin
    import win32print, win32ui, win32con, win32gui

    if not target_printer:
        target_printer = _default_printer_name()

    print(f"[GDI] Opening printer: '{target_printer}'")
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
    print(f"[GDI] '{target_printer}' DPI:{dx}x{dy} paper:{pw}x{ph}px")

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
                print(f"[GDI] Copy {copy_num+1}/{copies} Page {pi+1} -> '{target_printer}' OK")
    except Exception:
        dc.AbortDoc()
        doc.close()
        raise

    dc.EndDoc()
    doc.close()
    print(f"[GDI] DONE {len(pages_to_print)} pages x {copies} copies -> '{target_printer}'")
    return f"GDI -> {target_printer}"


def process_print_job(job_id, file_path, color_mode, sided_mode, copies=1, page_range="all", target_printer=None):
    if not target_printer:
        target_printer = _default_printer_name()
    report_url = f"{BACKEND_URL}/api/v1/agent/jobs/{job_id}/report-status"

    try:
        if not file_path:
            raise Exception("No file path provided")

        target_file = file_path
        if file_path.startswith("http://") or file_path.startswith("https://"):
            print(f"[Spooler] Downloading: {file_path}")
            local_pdf = f"temp_job_{job_id}.pdf"
            dl = requests.get(file_path, stream=True, timeout=30)
            if dl.status_code == 200:
                with open(local_pdf, "wb") as f:
                    f.write(dl.content)
                target_file = os.path.abspath(local_pdf)
                print(f"[Spooler] Saved to: {target_file}")
            else:
                raise Exception(f"Download failed HTTP {dl.status_code}")

        if not os.path.exists(target_file):
            raise Exception(f"File not found: {target_file}")

        print(f"[Spooler] Printing to '{target_printer}' | Color:{color_mode} Sided:{sided_mode} Copies:{copies} Pages:{page_range}")
        method = send_pdf_to_printer(target_file, color_mode, sided_mode, copies, page_range, target_printer)
        print(f"[Spooler] SUCCESS via {method} -> '{target_printer}'")

        time.sleep(3.0)

        if target_file != file_path and os.path.exists(target_file):
            os.remove(target_file)

        r = requests.post(f"{report_url}?status=COMPLETED", timeout=5)
        print(f"[Spooler] Job {job_id} COMPLETED (HTTP {r.status_code})")

    except Exception as e:
        print(f"[Spooler] FAILED job {job_id}: {e}")
        try:
            requests.post(f"{report_url}?status=FAILED", timeout=5)
        except Exception:
            pass


# ── 5. Startup ────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    print(f"[*] PrintFlow Agent starting — {len(PRINTERS)} printer(s) configured")
    print(f"[*] Backend URL: {BACKEND_URL}")
    for p in PRINTERS:
        print(f"[*]   Printer: '{p['name']}' | ID: {p['id']}")
        threading.Thread(target=heartbeat_loop, args=(p,), daemon=True).start()

    app.run(host="0.0.0.0", port=9100)
