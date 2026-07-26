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

declare global {
  interface Window { Razorpay: any; }
}

// ── Types ────────────────────────────────────────────────────────────────────

type ColorMode  = "BW" | "COLOR";
type SidedMode  = "SINGLE" | "DUPLEX";
type Orientation = "PORTRAIT" | "LANDSCAPE";
type Step = 1 | 2 | 3;

interface PrintOptions {
  copies:      number;
  colorMode:   ColorMode;
  sidedMode:   SidedMode;
  paperSize:   string;
  pageRange:   string;
  orientation: Orientation;
  printerId:   string;
}

interface Quote {
  job_id:          string;
  effective_pages: number;
  total_price:     number;
  price_per_page:  number;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

const DEFAULT_OPTIONS: PrintOptions = {
  copies:      1,
  colorMode:   "BW",
  sidedMode:   "SINGLE",
  paperSize:   "A4",
  pageRange:   "all",
  orientation: "PORTRAIT",
  printerId:   "",
};

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

// ── Step Indicator ───────────────────────────────────────────────────────────

function StepIndicator({ step }: { step: Step }) {
  const steps = [
    { n: 1, label: "Upload",  icon: <Upload    className="w-4 h-4" /> },
    { n: 2, label: "Preview", icon: <FileSearch className="w-4 h-4" /> },
    { n: 3, label: "Pay",     icon: <CreditCard className="w-4 h-4" /> },
  ];
  return (
    <div className="flex items-center gap-0">
      {steps.map((s, i) => (
        <div key={s.n} className="flex items-center">
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
            step === s.n
              ? "bg-blue-600 text-white shadow-lg shadow-blue-600/30"
              : step > s.n
              ? "bg-emerald-600/20 text-emerald-400 border border-emerald-500/30"
              : "bg-slate-800 text-slate-500"
          }`}>
            {step > s.n ? <Check className="w-4 h-4" /> : s.icon}
            <span className="hidden min-[420px]:inline">{s.label}</span>
          </div>
          {i < steps.length - 1 && (
            <div className={`w-4 min-[420px]:w-8 h-px mx-0.5 min-[420px]:mx-1 ${step > s.n ? "bg-emerald-500/40" : "bg-slate-700"}`} />
          )}
        </div>
      ))}
    </div>
  );
}

// ── Print Options Panel ──────────────────────────────────────────────────────

function ToggleGroup<T extends string>({
  label, options, value, onChange, icon
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  icon?: React.ReactNode;
}) {
  return (
    <div>
      <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
        {icon}{label}
      </label>
      <div className="flex rounded-xl overflow-hidden border border-slate-700 bg-slate-900/60">
        {options.map(o => (
          <button
            key={o.value}
            onClick={() => onChange(o.value)}
            className={`flex-1 py-2 text-xs font-semibold transition-all ${
              value === o.value
                ? "bg-blue-600 text-white shadow-inner"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function SelectField<T extends string>({
  label, options, value, onChange, icon
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  icon?: React.ReactNode;
}) {
  return (
    <div>
      <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
        {icon}{label}
      </label>
      <select
        value={value}
        onChange={e => onChange(e.target.value as T)}
        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-blue-500 transition-colors"
      >
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

function PrintOptionsPanel({
  options, onChange, printers, printersLoading
}: {
  options: PrintOptions;
  onChange: (patch: Partial<PrintOptions>) => void;
  printers: PrinterInfo[];
  printersLoading: boolean;
}) {
  const onlinePrinters = printers.filter(p => p.status === "ONLINE");

  return (
    <div className="flex flex-col gap-4 h-full overflow-y-auto pr-1">
      <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
        <Settings2 className="w-4 h-4 text-blue-400" /> Print Settings
      </h3>

      {/* Printer */}
      <div>
        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
          <Printer className="w-3 h-3" />Printer
        </label>
        {printersLoading ? (
          <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
            <Loader2 className="w-3 h-3 animate-spin" />Scanning printers...
          </div>
        ) : onlinePrinters.length === 0 ? (
          <div className="flex items-center gap-2 text-xs text-amber-400 bg-amber-950/20 border border-amber-500/20 rounded-xl px-3 py-2">
            <WifiOff className="w-3 h-3" /> No online printers
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            {onlinePrinters.map(p => (
              <button
                key={p.id}
                onClick={() => onChange({ printerId: p.id })}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl border text-sm font-medium transition-all text-left ${
                  options.printerId === p.id
                    ? "border-blue-500 bg-blue-950/30 text-blue-300"
                    : "border-slate-700 bg-slate-900/40 text-slate-300 hover:border-slate-600"
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                <span className="flex-1 truncate">{p.name}</span>
                {options.printerId === p.id && <Check className="w-3.5 h-3.5 text-blue-400 shrink-0" />}
              </button>
            ))}
            {printers.filter(p => p.status !== "ONLINE").map(p => (
              <div key={p.id} className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-slate-800 bg-slate-950/30 text-slate-600 text-sm opacity-60">
                <span className="w-2 h-2 rounded-full bg-red-400 shrink-0" />
                <span className="truncate">{p.name}</span>
                <span className="text-xs ml-auto">Offline</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="h-px bg-slate-800" />

      {/* Copies */}
      <div>
        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
          <Copy className="w-3 h-3" />Copies
        </label>
        <div className="flex items-center gap-2">
          <button
            onClick={() => onChange({ copies: Math.max(1, options.copies - 1) })}
            className="w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 hover:bg-slate-700 flex items-center justify-center text-lg font-bold transition-colors"
          >−</button>
          <span className="w-10 text-center text-base font-bold text-slate-200 tabular-nums">
            {options.copies}
          </span>
          <button
            onClick={() => onChange({ copies: Math.min(99, options.copies + 1) })}
            className="w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 hover:bg-slate-700 flex items-center justify-center text-lg font-bold transition-colors"
          >+</button>
        </div>
      </div>

      {/* Color Mode */}
      <ToggleGroup
        label="Color"
        icon={<Palette className="w-3 h-3" />}
        options={[
          { value: "BW",    label: "B&W" },
          { value: "COLOR", label: "Color" },
        ]}
        value={options.colorMode}
        onChange={v => onChange({ colorMode: v as ColorMode })}
      />

      {/* Sides */}
      <ToggleGroup
        label="Sides"
        icon={<LayoutList className="w-3 h-3" />}
        options={[
          { value: "SINGLE", label: "Single" },
          { value: "DUPLEX", label: "Double" },
        ]}
        value={options.sidedMode}
        onChange={v => onChange({ sidedMode: v as SidedMode })}
      />

      {/* Orientation */}
      <ToggleGroup
        label="Orientation"
        icon={<RotateCcw className="w-3 h-3" />}
        options={[
          { value: "PORTRAIT",  label: "Portrait" },
          { value: "LANDSCAPE", label: "Landscape" },
        ]}
        value={options.orientation}
        onChange={v => onChange({ orientation: v as Orientation })}
      />

      {/* Paper Size */}
      <SelectField
        label="Paper Size"
        options={[
          { value: "A4",     label: "A4 (210×297 mm)" },
          { value: "A3",     label: "A3 (297×420 mm)" },
          { value: "Letter", label: "Letter (8.5×11 in)" },
          { value: "Legal",  label: "Legal (8.5×14 in)" },
        ]}
        value={options.paperSize as any}
        onChange={v => onChange({ paperSize: v })}
        icon={<FileText className="w-3 h-3" />}
      />

      {/* Page Range */}
      <div>
        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
          <FileText className="w-3 h-3" />Page Range
        </label>
        <input
          type="text"
          placeholder="all  or  1-3, 5, 8-10"
          value={options.pageRange}
          onChange={e => onChange({ pageRange: e.target.value })}
          className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-blue-500 transition-colors placeholder:text-slate-600"
        />
        <p className="text-[10px] text-slate-600 mt-1">
          Leave as "all" to print every page
        </p>
      </div>
    </div>
  );
}

// ── Main Page ────────────────────────────────────────────────────────────────

export default function CustomerUploadPage() {
  const { shopCode } = useParams<{ shopCode: string }>();
  const navigate      = useNavigate();

  const [step, setStep]                 = useState<Step>(1);
  const [file, setFile]                 = useState<File | null>(null);
  const [totalPages, setTotalPages]     = useState(0);
  const [options, setOptions]           = useState<PrintOptions>(DEFAULT_OPTIONS);
  const [printers, setPrinters]         = useState<PrinterInfo[]>([]);
  const [printersLoading, setPrintersLoading] = useState(true);
  const [quote, setQuote]               = useState<Quote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError]     = useState<string | null>(null);
  const [paying, setPaying]             = useState(false);
  const [globalError, setGlobalError]   = useState<string | null>(null);

  // ── Fetch printers ──
  useEffect(() => {
    if (!shopCode) return;
    listPrinters(shopCode)
      .then(data => {
        setPrinters(data);
        // Auto-select first online printer
        const first = data.find(p => p.status === "ONLINE");
        if (first) setOptions(o => ({ ...o, printerId: first.id }));
        setPrintersLoading(false);
      })
      .catch(() => setPrintersLoading(false));
  }, [shopCode]);

  // ── Dropzone ──
  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: { "application/pdf": [".pdf"] },
    maxFiles: 1,
    onDrop: acceptedFiles => {
      if (acceptedFiles.length > 0) {
        setFile(acceptedFiles[0]);
        setQuote(null);
        setQuoteError(null);
        setGlobalError(null);
        setStep(2);
      }
    },
  });

  const patchOptions = useCallback((patch: Partial<PrintOptions>) => {
    setOptions(prev => ({ ...prev, ...patch }));
    setQuote(null);        // reset quote when options change
    setQuoteError(null);
  }, []);

  // ── Auto-quote when reaching step 3 ──
  useEffect(() => {
    if (step !== 3 || !file || !shopCode) return;
    setQuoteLoading(true);
    setQuoteError(null);
    setQuote(null);

    const key = `${file.name}-${file.size}-${options.copies}-${options.colorMode}-${options.sidedMode}-${options.paperSize}-${options.pageRange}-${Date.now()}`;

    getQuote({
      shop_code:       shopCode,
      file,
      copies:          options.copies,
      color_mode:      options.colorMode,
      sided_mode:      options.sidedMode,
      paper_size:      options.paperSize,
      page_range:      options.pageRange,
      idempotency_key: key,
    })
      .then(q => {
        setQuote({
          job_id:          q.job_id,
          effective_pages: q.effective_pages,
          total_price:     q.total_price,
          price_per_page:  q.price_per_page,
        });
        setQuoteLoading(false);
      })
      .catch((e: any) => {
        setQuoteError(e?.response?.data?.detail ?? "Failed to get price quote");
        setQuoteLoading(false);
      });
  }, [step]);

  // ── Payment ──
  const handlePay = async () => {
    if (!quote) return;
    setPaying(true);
    setGlobalError(null);
    try {
      const { data } = await axios.post(
        "http://localhost:8000/api/v1/payments/create-batch-order",
        { job_ids: [quote.job_id] }
      );
      if (data.mock_success) {
        navigate(`/jobs/${quote.job_id}`);
        return;
      }
      const rzp = new window.Razorpay({
        key:       data.razorpay_key_id,
        amount:    data.amount,
        currency:  data.currency,
        order_id:  data.razorpay_order_id,
        name:      "PrintFlow AI",
        description: `Print ${file?.name}`,
        handler:   () => navigate(`/jobs/${quote.job_id}`),
        theme:     { color: "#3b82f6" },
      });
      rzp.open();
    } catch (e: any) {
      setGlobalError(e?.response?.data?.detail ?? "Payment failed. Please try again.");
    } finally {
      setPaying(false);
    }
  };

  // ═══════════════════════════════════════════════════════════════════
  // RENDER
  // ═══════════════════════════════════════════════════════════════════

  return (
    <div className="min-h-screen bg-[#0a0a1a] text-slate-100 font-sans">
      {/* Ambient background */}
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-600/5 rounded-full blur-3xl" />
        <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-indigo-600/5 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 py-6">

        {/* ── Header ── */}
        <header className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/30">
              <Zap className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold tracking-tight bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent">
                PrintFlow AI
              </h1>
              <p className="text-xs text-slate-500">Shop: <span className="text-slate-300 font-mono">{shopCode}</span></p>
            </div>
          </div>
          <StepIndicator step={step} />
        </header>

        {/* ── STEP 1: Upload ── */}
        {step === 1 && (
          <div className="max-w-2xl mx-auto">
            <div className="text-center mb-8">
              <h2 className="text-3xl font-black mb-2 bg-gradient-to-r from-blue-400 to-indigo-400 bg-clip-text text-transparent">
                Upload Your Document
              </h2>
              <p className="text-slate-400 text-sm">
                Professional cloud printing — preview, configure, and print silently.
              </p>
            </div>

            {/* Printer status bar */}
            <div className="flex flex-wrap gap-2 mb-6 justify-center">
              {printersLoading ? (
                <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-900 border border-slate-800 rounded-full px-3 py-1.5">
                  <Loader2 className="w-3 h-3 animate-spin" /> Checking printers...
                </div>
              ) : printers.length === 0 ? (
                <div className="flex items-center gap-2 text-xs text-red-400 bg-red-950/20 border border-red-500/20 rounded-full px-3 py-1.5">
                  <WifiOff className="w-3 h-3" /> No printers registered
                </div>
              ) : (
                printers.map(p => (
                  <div key={p.id} className={`flex items-center gap-2 text-xs rounded-full px-3 py-1.5 border ${
                    p.status === "ONLINE"
                      ? "bg-emerald-950/20 border-emerald-500/20 text-emerald-300"
                      : "bg-slate-900 border-slate-800 text-slate-500"
                  }`}>
                    {p.status === "ONLINE"
                      ? <><Wifi className="w-3 h-3" />{p.name} — Ready</>
                      : <><WifiOff className="w-3 h-3" />{p.name} — Offline</>
                    }
                  </div>
                ))
              )}
            </div>

            {/* Drop zone */}
            <div
              {...getRootProps()}
              className={`relative group border-2 border-dashed rounded-3xl p-16 text-center cursor-pointer transition-all duration-300 ${
                isDragActive
                  ? "border-blue-500 bg-blue-950/20 scale-[0.99]"
                  : "border-slate-700 hover:border-slate-600 bg-slate-900/30 hover:bg-slate-900/50"
              }`}
            >
              <input {...getInputProps()} />
              <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-blue-600/0 to-indigo-600/0 group-hover:from-blue-600/5 group-hover:to-indigo-600/5 transition-all duration-500" />

              <div className="relative">
                <div className={`w-20 h-20 mx-auto mb-5 rounded-2xl flex items-center justify-center transition-all ${
                  isDragActive ? "bg-blue-600/20 scale-110" : "bg-slate-800 group-hover:bg-slate-700"
                }`}>
                  <FileText className={`w-10 h-10 transition-colors ${
                    isDragActive ? "text-blue-400" : "text-slate-500 group-hover:text-slate-300"
                  }`} />
                </div>

                <p className="text-xl font-bold text-slate-200 mb-2">
                  {isDragActive ? "Drop your PDF here" : "Drag & drop your PDF"}
                </p>
                <p className="text-sm text-slate-500 mb-4">or click to browse files</p>

                <div className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-xl text-sm font-semibold text-white transition-colors shadow-lg shadow-blue-600/30">
                  <Upload className="w-4 h-4" /> Browse Files
                </div>

                <p className="text-xs text-slate-600 mt-4">PDF files up to 50 MB</p>
              </div>
            </div>
          </div>
        )}

        {/* ── STEP 2: Preview + Options ── */}
        {step === 2 && file && (
          <div className="flex flex-col gap-4">
            {/* File info bar */}
            <div className="flex items-center justify-between bg-slate-900/80 border border-slate-800 rounded-2xl px-4 py-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-blue-950/60 border border-blue-900/50 rounded-xl flex items-center justify-center">
                  <FileText className="w-5 h-5 text-blue-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-200 truncate max-w-xs">{file.name}</p>
                  <p className="text-xs text-slate-500">{formatBytes(file.size)}{totalPages > 0 && ` · ${totalPages} pages`}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => { setFile(null); setStep(1); setQuote(null); }}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-red-400 hover:text-red-300 hover:bg-red-950/20 border border-red-950/40 hover:border-red-800/40 rounded-lg transition-colors"
                >
                  <Trash2 className="w-3 h-3" /> Remove
                </button>
              </div>
            </div>

            {/* Split: PDF viewer + options */}
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4" style={{ minHeight: "75vh" }}>

              {/* PDF.js Viewer — NO Adobe, NO iframe, NO plugin */}
              <div className="h-[75vh] lg:h-auto">
                <PDFViewer file={file} onPageCount={setTotalPages} />
              </div>

              {/* Print Options */}
              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 flex flex-col gap-4">
                <PrintOptionsPanel
                  options={options}
                  onChange={patchOptions}
                  printers={printers}
                  printersLoading={printersLoading}
                />

                <div className="mt-auto pt-4 border-t border-slate-800">
                  <button
                    onClick={() => setStep(3)}
                    className="w-full flex items-center justify-center gap-2 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold rounded-xl transition-all shadow-lg shadow-blue-600/25 active:scale-[0.98]"
                  >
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
            <button
              onClick={() => setStep(2)}
              className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-300 mb-6 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" /> Back to Preview
            </button>

            <div className="bg-slate-900/80 border border-slate-800 rounded-3xl p-6 space-y-6">
              <div className="text-center">
                <div className="w-14 h-14 mx-auto bg-gradient-to-br from-emerald-500/20 to-teal-500/20 border border-emerald-500/20 rounded-2xl flex items-center justify-center mb-3">
                  <CreditCard className="w-7 h-7 text-emerald-400" />
                </div>
                <h2 className="text-2xl font-bold text-slate-100">Order Summary</h2>
                <p className="text-sm text-slate-500 mt-1">Review your print job before paying</p>
              </div>

              {/* Document card */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-blue-950/50 border border-blue-900/40 rounded-xl flex items-center justify-center">
                    <FileText className="w-5 h-5 text-blue-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-200 truncate">{file.name}</p>
                    <p className="text-xs text-slate-500">{formatBytes(file.size)}{totalPages > 0 && ` · ${totalPages} pages`}</p>
                  </div>
                </div>
              </div>

              {/* Options summary */}
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: "Copies",       value: options.copies },
                  { label: "Color",        value: options.colorMode === "BW" ? "Black & White" : "Full Color" },
                  { label: "Sides",        value: options.sidedMode === "SINGLE" ? "Single-sided" : "Double-sided" },
                  { label: "Paper",        value: options.paperSize },
                  { label: "Orientation",  value: options.orientation === "PORTRAIT" ? "Portrait" : "Landscape" },
                  { label: "Page Range",   value: options.pageRange },
                  { label: "Printer",      value: printers.find(p => p.id === options.printerId)?.name ?? "Auto-assign" },
                ].map(({ label, value }) => (
                  <div key={label} className="bg-slate-950/40 border border-slate-800/60 rounded-xl px-3 py-2.5">
                    <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">{label}</p>
                    <p className="text-sm font-semibold text-slate-200 mt-0.5 truncate">{String(value)}</p>
                  </div>
                ))}
              </div>

              {/* Price */}
              {quoteLoading && (
                <div className="flex items-center justify-center gap-2 py-4 text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
                  <span className="text-sm">Calculating price...</span>
                </div>
              )}
              {quoteError && (
                <div className="flex items-center gap-2 bg-red-950/30 border border-red-500/20 rounded-xl px-4 py-3 text-sm text-red-400">
                  <AlertCircle className="w-4 h-4 shrink-0" />{quoteError}
                </div>
              )}
              {quote && (
                <div className="bg-gradient-to-r from-emerald-950/30 to-teal-950/30 border border-emerald-500/20 rounded-2xl p-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-emerald-400 uppercase tracking-wider">Total Price</p>
                      <p className="text-xs text-slate-500 mt-1">{quote.effective_pages} pages × ₹{quote.price_per_page.toFixed(2)}</p>
                    </div>
                    <div className="flex items-center text-3xl font-black text-emerald-400">
                      <IndianRupee className="w-6 h-6" />
                      <span>{quote.total_price.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              )}

              {globalError && (
                <div className="flex items-center gap-2 bg-red-950/30 border border-red-500/20 rounded-xl px-4 py-3 text-sm text-red-400">
                  <AlertCircle className="w-4 h-4 shrink-0" />{globalError}
                </div>
              )}

              {/* Pay button */}
              <button
                onClick={handlePay}
                disabled={!quote || paying || quoteLoading}
                className="w-full flex items-center justify-center gap-2 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:from-slate-700 disabled:to-slate-700 disabled:text-slate-500 text-white font-bold rounded-2xl transition-all shadow-lg shadow-emerald-600/25 active:scale-[0.98] disabled:cursor-not-allowed text-lg"
              >
                {paying ? (
                  <><Loader2 className="w-5 h-5 animate-spin" /> Processing...</>
                ) : (
                  <><CreditCard className="w-5 h-5" /> Pay & Print</>
                )}
              </button>

              <p className="text-center text-[11px] text-slate-600">
                🔒 Secure payment · Document prints silently in the background
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
