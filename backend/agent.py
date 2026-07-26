import os
import sys
import ctypes
import subprocess
import time
import threading
import requests
from flask import Flask, request, jsonify

# ── Windows console fix ──────────────────────────────────────────────────────
# Python on Windows defaults to CP1252 encoding which crashes on emoji/arrows.
# Set PYTHONUTF8=1 / PYTHONIOENCODING=utf-8 before launching, OR reconfigure here.
os.environ.setdefault("PYTHONUTF8", "1")
os.environ.setdefault("PYTHONIOENCODING", "utf-8")
# Force unbuffered line output so Flask thread logs show in real time
import functools
_orig_print = print
def print(*args, **kwargs):
    kwargs.setdefault("flush", True)
    try:
        _orig_print(*args, **kwargs)
    except UnicodeEncodeError:
        # Last resort: encode to ASCII with backslash escapes
        safe_args = [str(a).encode("ascii", "backslashreplace").decode("ascii") for a in args]
        _orig_print(*safe_args, **kwargs)



# --- Configuration ---
BACKEND_URL = "http://localhost:8000"  # Update with your backend cloud URL
PRINTER_ID = "7a0c5ba5-b702-4fae-be5a-c0e7c035009e"  # Active printer ID from the dashboard
PRINTER_NAME = "RICOH MP 2001"  # Windows printer name (must match exactly)

app = Flask(__name__)


# --- 0. Physical Printer Availability Check ---
def check_printer_available() -> bool:
    """
    Uses PowerShell / WMI to check if the physical printer is:
      - Installed in Windows (found by exact name)
      - NOT in WorkOffline mode
      - NOT in an error / unavailable state (PrinterStatus 8=Offline, 13=NotAvailable)

    Returns True only when the printer is genuinely ready to accept jobs.
    Writes the PS script to a temp file to avoid all quoting/escaping issues.
    """
    import tempfile
    script = f"""
$name = '{PRINTER_NAME}'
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
        os.unlink(ps1_path)  # clean up temp file

        status = result.stdout.strip().upper()
        print(f"[PrinterCheck] WMI status for '{PRINTER_NAME}': {status!r}")

        if status == "NOT_FOUND":
            print(f"[PrinterCheck] ❌ Printer '{PRINTER_NAME}' not found in Windows — is it installed/connected?")
            return False
        return status == "ONLINE"

    except Exception as e:
        print(f"[PrinterCheck] ❌ Could not query printer status: {e}")
        return False  # Assume offline if check fails



# --- 1. Heartbeat Thread ---
def send_heartbeat():
    """
    Every 30 seconds:
      1. Check if the physical printer is truly available via WMI.
      2a. If YES  → POST /heartbeat  (backend marks ONLINE)
      2b. If NO   → POST /report-offline  (backend marks OFFLINE immediately)

    This means the dashboard reflects real printer state within 30 seconds,
    not just whether this agent script is running.
    """
    heartbeat_url = f"{BACKEND_URL}/api/v1/agent/printers/{PRINTER_ID}/heartbeat"
    offline_url   = f"{BACKEND_URL}/api/v1/agent/printers/{PRINTER_ID}/report-offline"

    print(f"[*] Started heartbeat thread for printer: {PRINTER_ID}")
    while True:
        try:
            if check_printer_available():
                # Printer is physically connected and ready
                response = requests.post(heartbeat_url, timeout=5)
                if response.status_code == 200:
                    print("[Heartbeat] ✅ Printer is ONLINE — heartbeat sent.")
                else:
                    print(f"[Heartbeat] ⚠️  Backend returned {response.status_code}")
            else:
                # Printer is disconnected, turned off, or in error state
                print(f"[Heartbeat] ⚠️  Printer '{PRINTER_NAME}' is NOT available — reporting OFFLINE.")
                try:
                    requests.post(offline_url, timeout=5)
                except Exception:
                    pass  # Backend will time out the heartbeat on its own anyway
        except Exception as e:
            print(f"[Heartbeat] Connection failed: {e}")
        time.sleep(30)  # Check every 30 seconds



# --- 2. Print Dispatch Endpoint ---
@app.route("/print", methods=["POST"])
def handle_print_job():
    """Receives jobs dispatched by the backend."""
    data = request.get_json()
    job_id = data.get("job_id")
    file_path = data.get("file_path")
    color_mode = data.get("color_mode", "BW")
    sided_mode = data.get("sided_mode", "SINGLE")

    print(f"[*] Received print job: {job_id} | File: {file_path} | Color: {color_mode} | Sided: {sided_mode}")

    # Start the print job in a separate thread so we don't block the backend
    threading.Thread(
        target=process_print_job,
        args=(job_id, file_path, color_mode, sided_mode)
    ).start()
    return jsonify({"status": "received"}), 200


def send_pdf_to_printer(pdf_path, color_mode, sided_mode):
    """
    Sends a PDF to the physical printer.
    Prioritizes 100% silent methods (PDFtoPrinter or Direct GDI) first to prevent window popups.
    """
    abs_path = os.path.abspath(pdf_path)

    # --- Method 1: PDFtoPrinter.exe (silent CLI tool) ---
    pdf_to_printer = os.path.join(os.path.dirname(os.path.abspath(__file__)), "PDFtoPrinter.exe")
    if os.path.exists(pdf_to_printer):
        print(f"[Spooler] Using PDFtoPrinter.exe (silent, no Adobe)...")
        # Run silently and wait for it to finish spooling
        subprocess.run([pdf_to_printer, abs_path, PRINTER_NAME], check=True, timeout=60)
        return "PDFtoPrinter"

    # --- Method 2: GDI Direct printing (Fully silent, no window popup) ---
    # Since we just installed pymupdf, pywin32, and Pillow, this will execute successfully!
    try:
        print(f"[Spooler] Using GDI engine: {abs_path} -> '{PRINTER_NAME}'")
        return _print_pdf_via_gdi(abs_path, color_mode, sided_mode)
    except Exception as gdi_err:
        print(f"[Spooler] GDI printing failed: {gdi_err}. Trying other fallback methods...")

    # --- Method 3: SumatraPDF (silent CLI) ---
    for sumatra in [r"C:\Program Files\SumatraPDF\SumatraPDF.exe",
                    r"C:\Program Files (x86)\SumatraPDF\SumatraPDF.exe"]:
        if os.path.exists(sumatra):
            print(f"[Spooler] Using SumatraPDF...")
            settings_parts = []
            settings_parts.append("color" if color_mode == "COLOR" else "mono")
            settings_parts.append("duplex" if sided_mode == "DUPLEX" else "simplex")
            settings_str = ",".join(settings_parts)
            
            subprocess.run([
                sumatra, "-print-to", PRINTER_NAME,
                "-print-settings", settings_str, "-silent", abs_path
            ], timeout=60)
            time.sleep(3)
            return "SumatraPDF"

    # --- Method 4: Adobe Reader (normal launch, auto-terminated after 10 seconds - Last resort) ---
    for adobe in [r"C:\Program Files (x86)\Adobe\Acrobat Reader DC\Reader\AcroRd32.exe",
                  r"C:\Program Files\Adobe\Acrobat DC\Acrobat\Acrobat.exe"]:
        if os.path.exists(adobe):
            print(f"[Spooler] Last Fallback: Launching Adobe Reader minimized to print physical document...")
            try:
                # Use Windows StartupInfo to force the process window to start minimized/inactive.
                # This keeps it hidden from the user's face without triggering Acrobat's internal /h sandbox block.
                startupinfo = subprocess.STARTUPINFO()
                startupinfo.dwFlags |= subprocess.STARTF_USESHOWWINDOW
                startupinfo.wShowWindow = 7  # SW_SHOWMINNOACTIVE (Starts minimized, doesn't steal focus)

                p = subprocess.Popen(
                     [adobe, "/t", abs_path, PRINTER_NAME],
                     stdout=subprocess.DEVNULL,
                     stderr=subprocess.DEVNULL,
                     startupinfo=startupinfo
                )
                # Wait 10 seconds for it to finish spooling
                time.sleep(10)
                # Force kill Acrobat so it doesn't stay open on the screen
                p.terminate()
                p.wait(timeout=2)
            except Exception as e:
                print(f"[Spooler] Adobe auto-close warning: {e}")
            return "Adobe Reader (spooled & closed)"

    raise RuntimeError("No print methods succeeded.")


def _print_pdf_via_gdi(pdf_path: str, color_mode: str, sided_mode: str) -> str:
    """
    Core silent printing engine.
    Uses PyMuPDF to render PDF pages → Pillow Image → Windows GDI Dib → printer DC.
    Requires: pip install pymupdf pywin32 Pillow
    """
    import fitz                         # PyMuPDF — renders PDF to pixel data
    from PIL import Image, ImageWin     # Pillow — image handling + Windows DIB
    import win32print                   # pywin32 — Windows printing API
    import win32ui                      # pywin32 — Windows DC (Device Context)
    import win32con                     # pywin32 — Windows constants
    import win32gui                     # pywin32 — Windows GUI API

    doc = fitz.open(pdf_path)

    # Open printer to fetch default DEVMODE structure
    hprinter = win32print.OpenPrinter(PRINTER_NAME)
    try:
        info = win32print.GetPrinter(hprinter, 2)
        devmode = info["pDevMode"]

        # Apply duplex settings (both sides)
        # Duplex values: 1 = simplex, 2 = vertical (long edge), 3 = horizontal (short edge)
        if sided_mode == "DUPLEX":
            devmode.Duplex = 2
            devmode.Fields |= win32con.DM_DUPLEX
            print("[GDI] Printer settings: Duplex Enabled (Long Edge)")
        else:
            devmode.Duplex = 1
            devmode.Fields |= win32con.DM_DUPLEX
            print("[GDI] Printer settings: Simplex (Single Sided)")

        # Apply color settings
        # Color values: 1 = monochrome, 2 = color
        if color_mode == "COLOR":
            devmode.Color = 2
            devmode.Fields |= win32con.DM_COLOR
            print("[GDI] Printer settings: Color Enabled")
        else:
            devmode.Color = 1
            devmode.Fields |= win32con.DM_COLOR
            print("[GDI] Printer settings: Monochrome (Black & White)")

        # Crucial step: Merge and validate the public DEVMODE settings (duplex, color)
        # with the driver's private devmode structure using DocumentProperties.
        # DM_IN_BUFFER (8) | DM_OUT_BUFFER (2) = 10
        win32print.DocumentProperties(0, hprinter, PRINTER_NAME, devmode, devmode, 10)

        # Create a printer Device Context (DC) with customized settings using win32gui
        hdc = win32gui.CreateDC("WINSPOOL", PRINTER_NAME, devmode)
        dc = win32ui.CreateDCFromHandle(hdc)
    finally:
        win32print.ClosePrinter(hprinter)

    # Get physical printable area of the paper in pixels (at printer DPI)
    printer_w = dc.GetDeviceCaps(win32con.HORZRES)   # printable width  in printer pixels
    printer_h = dc.GetDeviceCaps(win32con.VERTRES)   # printable height in printer pixels
    dpi_x     = dc.GetDeviceCaps(win32con.LOGPIXELSX)  # horizontal DPI
    dpi_y     = dc.GetDeviceCaps(win32con.LOGPIXELSY)  # vertical DPI

    print(f"[GDI] Printer DPI: {dpi_x}x{dpi_y}, paper: {printer_w}x{printer_h}px, pages: {len(doc)}")

    dc.StartDoc(os.path.basename(pdf_path))   # begin print job (shows in Windows print queue)

    try:
        for page_index, page in enumerate(doc):
            print(f"[GDI] Rendering page {page_index + 1}/{len(doc)}...")

            # Render PDF page to RGB image at the printer's native DPI
            zoom_x = dpi_x / 72.0   # PDF points are 1/72 inch
            zoom_y = dpi_y / 72.0
            mat    = fitz.Matrix(zoom_x, zoom_y)
            pix    = page.get_pixmap(matrix=mat, alpha=False)

            # Convert raw pixel bytes to a Pillow Image
            img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)

            # Scale to fit the printable page area (preserving aspect ratio)
            img.thumbnail((printer_w, printer_h), Image.LANCZOS)
            fit_w, fit_h = img.size

            # Center on the page
            offset_x = (printer_w - fit_w) // 2
            offset_y = (printer_h - fit_h) // 2

            dc.StartPage()
            # Draw image to printer DC via Windows DIB (Device-Independent Bitmap)
            dib = ImageWin.Dib(img)
            dib.draw(dc.GetHandleOutput(),
                     (offset_x, offset_y, offset_x + fit_w, offset_y + fit_h))
            dc.EndPage()
            print(f"[GDI] OK - Page {page_index + 1} sent to spooler.")

    except Exception:
        dc.AbortDoc()   # cancel job on error
        doc.close()
        raise

    dc.EndDoc()   # commit all pages to the print spooler
    total_pages = len(doc)
    doc.close()
    print(f"[GDI] DONE - All {total_pages} page(s) sent to '{PRINTER_NAME}' - job submitted to spooler.")
    return "PyMuPDF + GDI (direct, silent)"




def process_print_job(job_id, file_path, color_mode, sided_mode):
    """Downloads the file if needed, sends to physical printer, reports status."""
    report_url = f"{BACKEND_URL}/api/v1/agent/jobs/{job_id}/report-status"

    try:
        if not file_path:
            raise Exception("No file path or URL provided by backend")

        target_file = file_path

        # Download the file if it's a remote URL
        if file_path.startswith("http://") or file_path.startswith("https://"):
            print(f"[Spooler] Downloading file from: {file_path}")
            local_pdf_path = f"temp_job_{job_id}.pdf"
            dl_response = requests.get(file_path, stream=True, timeout=30)
            if dl_response.status_code == 200:
                with open(local_pdf_path, 'wb') as f:
                    f.write(dl_response.content)
                target_file = os.path.abspath(local_pdf_path)
                print(f"[Spooler] Downloaded to: {target_file}")
            else:
                raise Exception(f"Failed to download file (HTTP {dl_response.status_code})")

        # Verify file exists
        if not os.path.exists(target_file):
            raise Exception(f"File not found: {target_file}")

        print(f"[Spooler] Sending to printer: {PRINTER_NAME} (Color: {color_mode}, Sided: {sided_mode})")
        method = send_pdf_to_printer(target_file, color_mode, sided_mode)
        print(f"[Spooler] SUCCESS - Print job sent via {method}!")

        # Wait for spooler to pick up
        time.sleep(3.0)

        # Cleanup temporary download
        if target_file != file_path and os.path.exists(target_file):
            os.remove(target_file)

        # Report success to backend
        r = requests.post(f"{report_url}?status=COMPLETED", timeout=5)
        print(f"[Spooler] Job {job_id} reported COMPLETED (HTTP {r.status_code})")

    except Exception as e:
        # Use repr() to safely log any error message without encoding issues
        err_msg = repr(str(e))
        print(f"[Spooler] FAILED printing job {job_id}: {err_msg}")
        try:
            requests.post(f"{report_url}?status=FAILED", timeout=5)
            print(f"[Spooler] Job {job_id} reported FAILED to backend.")
        except Exception as report_err:
            print(f"[Spooler] Could not report failure to backend: {report_err}")


if __name__ == "__main__":
    print(f"[*] PrintFlow Agent starting...")
    print(f"[*] Backend URL : {BACKEND_URL}")
    print(f"[*] Printer ID  : {PRINTER_ID}")
    print(f"[*] Printer Name: {PRINTER_NAME}")
    print(f"[*] Agent Port  : 9100  (MinIO uses 9000, so we use 9100)")
    threading.Thread(target=send_heartbeat, daemon=True).start()
    app.run(host="0.0.0.0", port=9100)
