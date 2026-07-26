/**
 * PDFViewer — renders PDF pages entirely inside the browser using PDF.js.
 *
 * ✅  No <iframe>     — iframes hand the file to the OS default handler (Adobe)
 * ✅  No <embed>      — same problem
 * ✅  No <object>     — same problem
 * ✅  No download     — the PDF bytes stay in memory only
 *
 * Each page is drawn to its own <canvas> element by PDF.js.
 */

import { useEffect, useRef, useState, useCallback } from "react";
import * as pdfjsLib from "pdfjs-dist";
import {
  ZoomIn, ZoomOut, ChevronLeft, ChevronRight,
  RotateCw, Maximize2, AlignJustify, Loader2,
  LayoutGrid, X
} from "lucide-react";

// Point PDF.js worker to the bundled worker file
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

interface PDFViewerProps {
  file: File;
  onPageCount?: (n: number) => void;
}

const MIN_SCALE = 0.4;
const MAX_SCALE = 3.0;
const STEP      = 0.2;

export default function PDFViewer({ file, onPageCount }: PDFViewerProps) {
  const [pdfDoc, setPdfDoc]             = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages]         = useState(0);
  const [currentPage, setCurrentPage]   = useState(1);
  const [scale, setScale]               = useState(1.2);
  const [rotation, setRotation]         = useState(0);
  const [loading, setLoading]           = useState(true);
  const [renderError, setRenderError]   = useState<string | null>(null);
  const [showThumbs, setShowThumbs]     = useState(false);
  const [thumbs, setThumbs]             = useState<string[]>([]);

  const mainCanvasRef  = useRef<HTMLCanvasElement>(null);
  const renderTaskRef  = useRef<pdfjsLib.RenderTask | null>(null);

  // ── Load PDF from File ──────────────────────────────────────────────────
  useEffect(() => {
    setLoading(true);
    setRenderError(null);
    setPdfDoc(null);
    setCurrentPage(1);
    setThumbs([]);

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const typedArray = new Uint8Array(e.target!.result as ArrayBuffer);
        const doc = await pdfjsLib.getDocument({ data: typedArray }).promise;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        onPageCount?.(doc.numPages);
        setLoading(false);
        // Generate thumbnails in background
        generateThumbnails(doc, doc.numPages);
      } catch (err: any) {
        setRenderError("Failed to load PDF: " + (err?.message ?? "unknown error"));
        setLoading(false);
      }
    };
    reader.readAsArrayBuffer(file);
  }, [file]);

  // ── Render Current Page ─────────────────────────────────────────────────
  const renderPage = useCallback(async (
    doc: pdfjsLib.PDFDocumentProxy,
    pageNum: number,
    sc: number,
    rot: number
  ) => {
    if (!mainCanvasRef.current) return;

    // Cancel and await in-flight render task to ensure the canvas is fully free
    if (renderTaskRef.current) {
      try {
        renderTaskRef.current.cancel();
        // Await the previous task promise to guarantee it has finalized cancellation
        await renderTaskRef.current.promise;
      } catch (_) {
        // Expected to throw RenderingCancelledException, safe to ignore
      }
      renderTaskRef.current = null;
    }

    try {
      const page     = await doc.getPage(pageNum);
      const viewport = page.getViewport({ scale: sc, rotation: rot });
      const canvas   = mainCanvasRef.current;
      const ctx      = canvas.getContext("2d")!;
      canvas.height  = viewport.height;
      canvas.width   = viewport.width;

      const task = page.render({ canvasContext: ctx, canvas, viewport });
      renderTaskRef.current = task;
      await task.promise;
      renderTaskRef.current = null;
      setRenderError(null); // Clear any transient cancel errors
    } catch (err: any) {
      if (err?.name !== "RenderingCancelledException" && err?.message !== "Rendering cancelled, page.render() collapsed") {
        setRenderError("Render error: " + (err?.message ?? "unknown"));
      }
    }
  }, []);

  useEffect(() => {
    if (pdfDoc) renderPage(pdfDoc, currentPage, scale, rotation);
  }, [pdfDoc, currentPage, scale, rotation, renderPage]);

  // ── Thumbnail Generator ─────────────────────────────────────────────────
  const generateThumbnails = async (doc: pdfjsLib.PDFDocumentProxy, total: number) => {
    const urls: string[] = [];
    for (let i = 1; i <= Math.min(total, 50); i++) {
      try {
        const page     = await doc.getPage(i);
        const viewport = page.getViewport({ scale: 0.2 });
        const canvas   = document.createElement("canvas");
        canvas.width   = viewport.width;
        canvas.height  = viewport.height;
        await page.render({ canvasContext: canvas.getContext("2d")!, canvas, viewport }).promise;
        urls.push(canvas.toDataURL());
      } catch (_) {
        urls.push("");
      }
    }
    setThumbs(urls);
  };

  // ── Controls ────────────────────────────────────────────────────────────
  const zoomIn  = () => setScale(s => Math.min(MAX_SCALE, parseFloat((s + STEP).toFixed(1))));
  const zoomOut = () => setScale(s => Math.max(MIN_SCALE, parseFloat((s - STEP).toFixed(1))));
  const fitPage = () => setScale(1.0);
  const fitWidth = () => setScale(1.4);
  const rotate  = () => setRotation(r => (r + 90) % 360);
  const prevPage = () => setCurrentPage(p => Math.max(1, p - 1));
  const nextPage = () => setCurrentPage(p => Math.min(numPages, p + 1));

  return (
    <div className="flex flex-col h-full bg-[#1a1a2e] rounded-2xl overflow-hidden border border-slate-700/50">

      {/* ── Toolbar ── */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#16213e] border-b border-slate-700/50 shrink-0 flex-wrap">
        
        {/* Left section: Thumbnails & Page Nav */}
        <div className="flex items-center gap-1 flex-wrap">
          {/* Thumbnail toggle */}
          <button
            onClick={() => setShowThumbs(s => !s)}
            className={`p-1.5 rounded-lg transition-colors ${showThumbs ? "bg-blue-600 text-white" : "text-slate-400 hover:bg-slate-700 hover:text-white"}`}
            title="Toggle thumbnails"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>

          <div className="w-px h-5 bg-slate-700 mx-1" />

          {/* Page navigation */}
          <button onClick={prevPage} disabled={currentPage <= 1}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-700 hover:text-white disabled:opacity-30 transition-colors">
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-1 text-xs text-slate-300">
            <input
              type="number"
              min={1}
              max={numPages}
              value={currentPage}
              onChange={e => {
                const v = Number(e.target.value);
                if (v >= 1 && v <= numPages) setCurrentPage(v);
              }}
              className="w-10 bg-slate-800 border border-slate-600 rounded text-center text-xs py-0.5 text-slate-200 focus:outline-none focus:border-blue-500"
            />
            <span className="text-slate-500">/ {numPages}</span>
          </div>

          <button onClick={nextPage} disabled={currentPage >= numPages}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-700 hover:text-white disabled:opacity-30 transition-colors">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Center section: Zoom Controls */}
        <div className="flex items-center gap-1">
          <button onClick={zoomOut} disabled={scale <= MIN_SCALE}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-700 hover:text-white disabled:opacity-30 transition-colors">
            <ZoomOut className="w-4 h-4" />
          </button>

          <span className="text-xs text-slate-400 w-10 text-center tabular-nums">
            {Math.round(scale * 100)}%
          </span>

          <button onClick={zoomIn} disabled={scale >= MAX_SCALE}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-700 hover:text-white disabled:opacity-30 transition-colors">
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>

        {/* Right section: Fit, Rotate, and Filename */}
        <div className="flex items-center gap-1 ml-auto">
          {/* Fit buttons */}
          <button onClick={fitWidth} title="Fit Width"
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-700 hover:text-white transition-colors">
            <AlignJustify className="w-4 h-4" />
          </button>
          <button onClick={fitPage} title="Fit Page"
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-700 hover:text-white transition-colors">
            <Maximize2 className="w-4 h-4" />
          </button>

          <div className="w-px h-5 bg-slate-700 mx-1" />

          {/* Rotate */}
          <button onClick={rotate} title="Rotate 90°"
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-700 hover:text-white transition-colors">
            <RotateCw className="w-4 h-4" />
          </button>

          {/* File name */}
          <span className="hidden sm:inline text-xs text-slate-500 truncate max-w-[140px] ml-2">{file.name}</span>
        </div>
      </div>

      {/* ── Body ── */}
      <div className="flex flex-1 overflow-hidden">

        {/* Thumbnail sidebar */}
        {showThumbs && (
          <div className="w-24 bg-[#0f0f1a] border-r border-slate-700/50 overflow-y-auto flex flex-col gap-2 p-2 shrink-0">
            <div className="flex justify-between items-center mb-1">
              <span className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">Pages</span>
              <button onClick={() => setShowThumbs(false)} className="text-slate-600 hover:text-slate-400">
                <X className="w-3 h-3" />
              </button>
            </div>
            {thumbs.map((url, i) => (
              <button
                key={i}
                onClick={() => setCurrentPage(i + 1)}
                className={`rounded overflow-hidden border-2 transition-all ${
                  currentPage === i + 1 ? "border-blue-500 shadow-lg shadow-blue-500/30" : "border-transparent hover:border-slate-600"
                }`}
              >
                {url ? (
                  <img src={url} alt={`Page ${i + 1}`} className="w-full" />
                ) : (
                  <div className="w-full aspect-[3/4] bg-slate-800 flex items-center justify-center text-[9px] text-slate-600">
                    {i + 1}
                  </div>
                )}
                <div className="text-[9px] text-slate-500 text-center py-0.5">{i + 1}</div>
              </button>
            ))}
          </div>
        )}

        {/* Main canvas area */}
        <div className="flex-1 overflow-auto bg-[#111827] flex items-start justify-center p-4">
          {loading && (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
              <p className="text-sm">Loading PDF...</p>
            </div>
          )}
          {renderError && (
            <div className="flex flex-col items-center justify-center h-full gap-2 text-red-400">
              <p className="text-sm font-semibold">⚠ {renderError}</p>
            </div>
          )}
          {!loading && !renderError && (
            <canvas
              ref={mainCanvasRef}
              className="shadow-2xl rounded"
              style={{ maxWidth: "100%", height: "auto" }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
