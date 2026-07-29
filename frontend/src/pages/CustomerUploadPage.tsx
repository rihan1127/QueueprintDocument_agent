import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useDropzone } from "react-dropzone";
import {
  FileText, Loader2, Trash2, ChevronRight, ChevronLeft,
  Printer, Check, Wifi, WifiOff, IndianRupee, Zap,
  Copy, Palette, LayoutList, FileSearch, RotateCcw,
  AlertCircle, Upload, Settings2, CreditCard
} from "lucide-react";
import axios from "axios";
import PDFViewer from "../components/customer/PDFViewer";
import { getQuote, listPrinters, type PrinterInfo } from "../api/client";

declare global { interface Window { Razorpay: any; } }

type ColorMode   = "BW" | "COLOR";
type SidedMode   = "SINGLE" | "DUPLEX";
type Orientation = "PORTRAIT" | "LANDSCAPE";
type Step        = 1 | 2 | 3;

interface PrintOptions {
  copies: number; colorMode: ColorMode; sidedMode: SidedMode;
  paperSize: string; pageRange: string; orientation: Orientation; printerId: string;
}
interface Quote {
  job_id: string; effective_pages: number; total_price: number; price_per_page: number;
}

const DEFAULT_OPTIONS: PrintOptions = {
  copies: 1, colorMode: "BW", sidedMode: "SINGLE",
  paperSize: "A4", pageRange: "all", orientation: "PORTRAIT", printerId: "",
};

function formatBytes(b: number) {
  return b < 1024 * 1024 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`;
}

// ── Step Indicator ────────────────────────────────────────────────────────────
function StepIndicator({ step }: { step: Step }) {
  const steps = [
    { n: 1, label: "Upload",  icon: <Upload     className="w-3.5 h-3.5" /> },
    { n: 2, label: "Preview", icon: <FileSearch className="w-3.5 h-3.5" /> },
    { n: 3, label: "Pay",     icon: <CreditCard className="w-3.5 h-3.5" /> },
  ];
  return (
    <div className="flex items-center">
      {steps.map((s, i) => (
        <div key={s.n} className="flex items-center">
          <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
            step === s.n ? "bg-yellow-400 text-black shadow-md shadow-yellow-300/40"
            : step > s.n ? "bg-green-100 text-green-700 border border-green-200"
            : "bg-gray-100 text-gray-400"
          }`}>
            {step > s.n ? <Check className="w-3.5 h-3.5" /> : s.icon}
            <span className="hidden min-[420px]:inline">{s.label}</span>
          </div>
          {i < steps.length - 1 && (
            <div className={`w-6 h-px mx-1 ${step > s.n ? "bg-green-300" : "bg-gray-200"}`} />
          )}
        </div>
      ))}
    </div>
  );
}

// ── Label ─────────────────────────────────────────────────────────────────────
function FieldLabel({ icon, children }: { icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
      {icon}{children}
    </label>
  );
}

// ── Toggle Group ──────────────────────────────────────────────────────────────
function ToggleGroup<T extends string>({ label, options, value, onChange, icon }: {
  label: string; options: { value: T; label: string }[]; value: T;
  onChange: (v: T) => void; icon?: React.ReactNode;
}) {
  return (
    <div>
      <FieldLabel icon={icon}>{label}</FieldLabel>
      <div className="flex rounded-xl overflow-hidden border border-gray-200 bg-gray-50">
        {options.map(o => (
          <button key={o.value} onClick={() => onChange(o.value)}
            className={`flex-1 py-2 text-xs font-semibold transition-all ${
              value === o.value
                ? "bg-yellow-400 text-black shadow-inner"
                : "text-gray-500 hover:text-gray-800 hover:bg-gray-100"
            }`}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// ── Print Options Panel ───────────────────────────────────────────────────────
function PrintOptionsPanel({ options, onChange, printers, printersLoading }: {
  options: PrintOptions; onChange: (p: Partial<PrintOptions>) => void;
  printers: PrinterInfo[]; printersLoading: boolean;
}) {
  const online = printers.filter(p => p.status === "ONLINE");
  return (
    <div className="flex flex-col gap-4 h-full overflow-y-auto pr-1">
      <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2">
        <Settings2 className="w-4 h-4 text-yellow-500" /> Print Settings
      </h3>

      {/* Printer */}
      <div>
        <FieldLabel icon={<Printer className="w-3 h-3" />}>Printer</FieldLabel>
        {printersLoading ? (
          <div className="flex items-center gap-2 text-xs text-gray-400 py-2">
            <Loader2 className="w-3 h-3 animate-spin text-yellow-500" /> Scanning printers…
          </div>
        ) : online.length === 0 ? (
          <div className="flex items-center gap-2 text-xs text-orange-600 bg-orange-50 border border-orange-200 rounded-xl px-3 py-2">
            <WifiOff className="w-3 h-3" /> No online printers
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {online.map(p => (
              <button key={p.id} onClick={() => onChange({ printerId: p.id })}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl border text-sm font-medium transition-all text-left ${
                  options.printerId === p.id
                    ? "border-yellow-400 bg-yellow-50 text-gray-900 shadow-sm"
                    : "border-gray-200 bg-white text-gray-600 hover:border-yellow-300 hover:bg-yellow-50/50"
                }`}>
                <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse shrink-0" />
                <span className="flex-1 truncate">{p.name}</span>
                {options.printerId === p.id && <Check className="w-3.5 h-3.5 text-yellow-600 shrink-0" />}
              </button>
            ))}
            {printers.filter(p => p.status !== "ONLINE").map(p => (
              <div key={p.id} className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-gray-100 bg-gray-50 text-gray-400 text-sm">
                <span className="w-2 h-2 rounded-full bg-red-400 shrink-0" />
                <span className="truncate">{p.name}</span>
                <span className="text-xs ml-auto">Offline</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="h-px bg-gray-100" />

      {/* Copies */}
      <div>
        <FieldLabel icon={<Copy className="w-3 h-3" />}>Copies</FieldLabel>
        <div className="flex items-center gap-3">
          <button onClick={() => onChange({ copies: Math.max(1, options.copies - 1) })}
            className="w-9 h-9 rounded-xl bg-gray-100 border border-gray-200 text-gray-700 hover:bg-yellow-100 hover:border-yellow-300 flex items-center justify-center text-lg font-bold transition-colors">
            −
          </button>
          <span className="w-10 text-center text-base font-black text-gray-900 tabular-nums">{options.copies}</span>
          <button onClick={() => onChange({ copies: Math.min(99, options.copies + 1) })}
            className="w-9 h-9 rounded-xl bg-gray-100 border border-gray-200 text-gray-700 hover:bg-yellow-100 hover:border-yellow-300 flex items-center justify-center text-lg font-bold transition-colors">
            +
          </button>
        </div>
      </div>

      <ToggleGroup label="Color" icon={<Palette className="w-3 h-3" />}
        options={[{ value: "BW", label: "B&W" }, { value: "COLOR", label: "Color" }]}
        value={options.colorMode} onChange={v => onChange({ colorMode: v as ColorMode })} />

      <ToggleGroup label="Sides" icon={<LayoutList className="w-3 h-3" />}
        options={[{ value: "SINGLE", label: "Single" }, { value: "DUPLEX", label: "Double" }]}
        value={options.sidedMode} onChange={v => onChange({ sidedMode: v as SidedMode })} />

      <ToggleGroup label="Orientation" icon={<RotateCcw className="w-3 h-3" />}
        options={[{ value: "PORTRAIT", label: "Portrait" }, { value: "LANDSCAPE", label: "Landscape" }]}
        value={options.orientation} onChange={v => onChange({ orientation: v as Orientation })} />

      {/* Paper Size */}
      <div>
        <FieldLabel icon={<FileText className="w-3 h-3" />}>Paper Size</FieldLabel>
        <select value={options.paperSize} onChange={e => onChange({ paperSize: e.target.value })}
          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-800 focus:outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400/20 transition-all">
          <option value="A4">A4 (210×297 mm)</option>
          <option value="A3">A3 (297×420 mm)</option>
          <option value="Letter">Letter (8.5×11 in)</option>
          <option value="Legal">Legal (8.5×14 in)</option>
        </select>
      </div>

      {/* Page Range */}
      <div>
        <FieldLabel icon={<FileText className="w-3 h-3" />}>Page Range</FieldLabel>
        <input type="text" placeholder='all  or  1-3, 5, 8-10'
          value={options.pageRange} onChange={e => onChange({ pageRange: e.target.value })}
          className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-800 focus:outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400/20 transition-all placeholder:text-gray-400" />
        <p className="text-[10px] text-gray-400 mt-1">Leave as "all" to print every page</p>
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function CustomerUploadPage() {
  const { shopCode } = useParams<{ shopCode: string }>();
  const navigate     = useNavigate();

  const [step, setStep]                       = useState<Step>(1);
  const [file, setFile]                       = useState<File | null>(null);
  const [totalPages, setTotalPages]           = useState(0);
  const [options, setOptions]                 = useState<PrintOptions>(DEFAULT_OPTIONS);
  const [printers, setPrinters]               = useState<PrinterInfo[]>([]);
  const [printersLoading, setPrintersLoading] = useState(true);
  const [quote, setQuote]                     = useState<Quote | null>(null);
  const [quoteLoading, setQuoteLoading]       = useState(false);
  const [quoteError, setQuoteError]           = useState<string | null>(null);
  const [paying, setPaying]                   = useState(false);
  const [globalError, setGlobalError]         = useState<string | null>(null);

  useEffect(() => {
    if (!shopCode) return;
    listPrinters(shopCode).then(data => {
      setPrinters(data);
      const first = data.find(p => p.status === "ONLINE");
      if (first) setOptions(o => ({ ...o, printerId: first.id }));
      setPrintersLoading(false);
    }).catch(() => setPrintersLoading(false));
  }, [shopCode]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: { "application/pdf": [".pdf"] }, maxFiles: 1,
    onDrop: files => {
      if (files.length > 0) { setFile(files[0]); setQuote(null); setQuoteError(null); setGlobalError(null); setStep(2); }
    },
  });

  const patchOptions = useCallback((patch: Partial<PrintOptions>) => {
    setOptions(prev => ({ ...prev, ...patch })); setQuote(null); setQuoteError(null);
  }, []);

  useEffect(() => {
    if (step !== 3 || !file || !shopCode) return;
    setQuoteLoading(true); setQuoteError(null); setQuote(null);
    const key = `${file.name}-${file.size}-${options.copies}-${options.colorMode}-${options.sidedMode}-${options.paperSize}-${options.pageRange}-${Date.now()}`;
    getQuote({ shop_code: shopCode, file, copies: options.copies, color_mode: options.colorMode,
      sided_mode: options.sidedMode, paper_size: options.paperSize, page_range: options.pageRange, idempotency_key: key })
      .then(q => { setQuote({ job_id: q.job_id, effective_pages: q.effective_pages, total_price: q.total_price, price_per_page: q.price_per_page }); setQuoteLoading(false); })
      .catch((e: any) => { setQuoteError(e?.response?.data?.detail ?? "Failed to get price quote"); setQuoteLoading(false); });
  }, [step]);

  const handlePay = async () => {
    if (!quote) return;
    setPaying(true); setGlobalError(null);
    try {
      const { data } = await axios.post("http://localhost:8000/api/v1/payments/create-batch-order", {
        job_ids: [quote.job_id],
        printer_id: options.printerId || undefined,
      });
      if (data.mock_success) { navigate(`/jobs/${quote.job_id}`); return; }
      new window.Razorpay({
        key: data.razorpay_key_id, amount: data.amount, currency: data.currency,
        order_id: data.razorpay_order_id, name: "PrintFlow AI",
        description: `Print ${file?.name}`, handler: () => navigate(`/jobs/${quote.job_id}`),
        theme: { color: "#f59e0b" },
      }).open();
    } catch (e: any) {
      setGlobalError(e?.response?.data?.detail ?? "Payment failed. Please try again.");
    } finally { setPaying(false); }
  };

  return (
    <div className="min-h-screen bg-[#f5f5f7] text-gray-900 font-sans">
      {/* Soft background blobs */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-yellow-200/30 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-amber-100/30 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 py-6">

        {/* Header */}
        <header className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-yellow-400 to-amber-500 flex items-center justify-center shadow-md shadow-yellow-300/40">
              <Zap className="w-5 h-5 text-black" />
            </div>
            <div>
              <h1 className="text-lg font-black text-gray-900">PrintFlow <span className="gradient-text">AI</span></h1>
              <p className="text-xs text-gray-400">Shop: <span className="font-semibold text-gray-600">{shopCode}</span></p>
            </div>
          </div>
          <StepIndicator step={step} />
        </header>

        {/* ── STEP 1: Upload ── */}
        {step === 1 && (
          <div className="max-w-xl mx-auto">
            <div className="text-center mb-8">
              <h2 className="text-3xl font-black text-gray-900 mb-2">Upload Your Document</h2>
              <p className="text-gray-500 text-sm">Scan, upload, and print — fast & silent.</p>
            </div>

            {/* Printer status */}
            <div className="flex flex-wrap gap-2 mb-6 justify-center">
              {printersLoading ? (
                <span className="flex items-center gap-2 text-xs text-gray-400 bg-white border border-gray-200 rounded-full px-3 py-1.5">
                  <Loader2 className="w-3 h-3 animate-spin text-yellow-500" /> Checking printers…
                </span>
              ) : printers.length === 0 ? (
                <span className="flex items-center gap-2 text-xs text-red-500 bg-red-50 border border-red-200 rounded-full px-3 py-1.5">
                  <WifiOff className="w-3 h-3" /> No printers registered
                </span>
              ) : printers.map(p => (
                <span key={p.id} className={`flex items-center gap-1.5 text-xs rounded-full px-3 py-1.5 border font-medium ${
                  p.status === "ONLINE"
                    ? "bg-green-50 border-green-200 text-green-700"
                    : "bg-gray-50 border-gray-200 text-gray-400"
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${p.status === "ONLINE" ? "bg-green-500 animate-pulse" : "bg-gray-300"}`} />
                  {p.name} — {p.status === "ONLINE" ? "Ready" : "Offline"}
                </span>
              ))}
            </div>

            {/* Drop zone */}
            <div {...getRootProps()} className={`relative border-2 border-dashed rounded-3xl p-14 text-center cursor-pointer transition-all duration-300 ${
              isDragActive
                ? "border-yellow-400 bg-yellow-50 scale-[0.99]"
                : "border-gray-200 hover:border-yellow-300 bg-white hover:bg-yellow-50/40"
            }`}>
              <input {...getInputProps()} />
              <div className={`w-16 h-16 mx-auto mb-4 rounded-2xl flex items-center justify-center transition-all ${
                isDragActive ? "bg-yellow-400 scale-110" : "bg-yellow-50 border border-yellow-200"
              }`}>
                <FileText className={`w-8 h-8 ${isDragActive ? "text-black" : "text-yellow-500"}`} />
              </div>
              <p className="text-lg font-bold text-gray-800 mb-1">
                {isDragActive ? "Drop your PDF here" : "Drag & drop your PDF"}
              </p>
              <p className="text-sm text-gray-400 mb-5">or click to browse files</p>
              <span className="inline-flex items-center gap-2 px-5 py-2.5 btn-yellow text-sm rounded-xl">
                <Upload className="w-4 h-4" /> Browse Files
              </span>
              <p className="text-xs text-gray-300 mt-4">PDF files up to 50 MB</p>
            </div>
          </div>
        )}

        {/* ── STEP 2: Preview + Options ── */}
        {step === 2 && file && (
          <div className="flex flex-col gap-4">
            {/* File bar */}
            <div className="flex items-center justify-between bg-white border border-gray-200 rounded-2xl px-4 py-3 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-yellow-50 border border-yellow-200 rounded-xl flex items-center justify-center">
                  <FileText className="w-5 h-5 text-yellow-500" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-gray-900 truncate max-w-xs">{file.name}</p>
                  <p className="text-xs text-gray-400">{formatBytes(file.size)}{totalPages > 0 && ` · ${totalPages} pages`}</p>
                </div>
              </div>
              <button onClick={() => { setFile(null); setStep(1); setQuote(null); }}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-red-500 hover:bg-red-50 border border-red-200 rounded-lg transition-colors font-medium">
                <Trash2 className="w-3 h-3" /> Remove
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4" style={{ minHeight: "75vh" }}>
              <div className="h-[75vh] lg:h-auto">
                <PDFViewer file={file} onPageCount={setTotalPages} />
              </div>
              <div className="bg-white border border-gray-200 rounded-2xl p-5 flex flex-col gap-4 shadow-sm">
                <PrintOptionsPanel options={options} onChange={patchOptions} printers={printers} printersLoading={printersLoading} />
                <div className="mt-auto pt-4 border-t border-gray-100">
                  <button onClick={() => setStep(3)}
                    className="w-full flex items-center justify-center gap-2 py-3 btn-yellow rounded-xl text-sm">
                    Continue to Payment <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── STEP 3: Summary + Pay ── */}
        {step === 3 && file && (
          <div className="max-w-lg mx-auto">
            <button onClick={() => setStep(2)}
              className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-gray-700 mb-6 transition-colors font-medium">
              <ChevronLeft className="w-4 h-4" /> Back to Preview
            </button>

            <div className="bg-white border border-gray-200 rounded-3xl p-6 shadow-sm space-y-5">
              {/* Title */}
              <div className="text-center">
                <div className="w-14 h-14 mx-auto bg-yellow-50 border border-yellow-200 rounded-2xl flex items-center justify-center mb-3">
                  <CreditCard className="w-7 h-7 text-yellow-500" />
                </div>
                <h2 className="text-2xl font-black text-gray-900">Order Summary</h2>
                <p className="text-sm text-gray-400 mt-1">Review your print job before paying</p>
              </div>

              {/* File */}
              <div className="flex items-center gap-3 bg-gray-50 border border-gray-200 rounded-2xl p-4">
                <div className="w-10 h-10 bg-yellow-50 border border-yellow-200 rounded-xl flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5 text-yellow-500" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-gray-900 truncate">{file.name}</p>
                  <p className="text-xs text-gray-400">{formatBytes(file.size)}{totalPages > 0 && ` · ${totalPages} pages`}</p>
                </div>
              </div>

              {/* Options grid */}
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: "Copies",      value: options.copies },
                  { label: "Color",       value: options.colorMode === "BW" ? "Black & White" : "Full Color" },
                  { label: "Sides",       value: options.sidedMode === "SINGLE" ? "Single-sided" : "Double-sided" },
                  { label: "Paper",       value: options.paperSize },
                  { label: "Orientation", value: options.orientation === "PORTRAIT" ? "Portrait" : "Landscape" },
                  { label: "Page Range",  value: options.pageRange },
                  { label: "Printer",     value: printers.find(p => p.id === options.printerId)?.name ?? "Auto-assign" },
                ].map(({ label, value }) => (
                  <div key={label} className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5">
                    <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">{label}</p>
                    <p className="text-sm font-bold text-gray-900 mt-0.5 truncate">{String(value)}</p>
                  </div>
                ))}
              </div>

              {/* Price */}
              {quoteLoading && (
                <div className="flex items-center justify-center gap-2 py-4 text-gray-400">
                  <Loader2 className="w-5 h-5 animate-spin text-yellow-500" />
                  <span className="text-sm">Calculating price…</span>
                </div>
              )}
              {quoteError && (
                <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-600">
                  <AlertCircle className="w-4 h-4 shrink-0" />{quoteError}
                </div>
              )}
              {quote && (
                <div className="bg-yellow-50 border border-yellow-200 rounded-2xl p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-yellow-700 uppercase tracking-wider">Total Price</p>
                      <p className="text-xs text-gray-500 mt-1">{quote.effective_pages} pages × ₹{quote.price_per_page.toFixed(2)}</p>
                    </div>
                    <div className="flex items-center text-3xl font-black text-yellow-600">
                      <IndianRupee className="w-6 h-6" />
                      <span>{quote.total_price.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              )}

              {globalError && (
                <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-600">
                  <AlertCircle className="w-4 h-4 shrink-0" />{globalError}
                </div>
              )}

              <button onClick={handlePay} disabled={!quote || paying || quoteLoading}
                className="w-full flex items-center justify-center gap-2 py-4 btn-yellow rounded-2xl text-base disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none">
                {paying
                  ? <><Loader2 className="w-5 h-5 animate-spin" /> Processing…</>
                  : <><CreditCard className="w-5 h-5" /> Pay & Print</>
                }
              </button>

              <p className="text-center text-[11px] text-gray-400">
                🔒 Secure payment · Document prints silently in the background
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
