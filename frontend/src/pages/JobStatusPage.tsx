import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { getJobStatus } from "../api/client";
import {
  CheckCircle2, Clock, Printer, AlertTriangle,
  Loader2, IndianRupee, Timer, Zap, Upload,
  RefreshCw, RotateCcw, ArrowLeft, Wifi
} from "lucide-react";

interface JobStatusInfo {
  job_id:          string;
  status:          string;
  printer_id:      string | null;
  printer_name:    string | null;
  queue_position:  number | null;
  total_price:     number;
  effective_pages: number;
}

// ── Status helpers ───────────────────────────────────────────────────────────

function statusMeta(status: string) {
  switch (status) {
    case "COMPLETED": return {
      color: "emerald",
      label: "Printed ✓",
      icon:  <CheckCircle2 className="w-5 h-5 text-emerald-400" />,
      bg:    "bg-emerald-950/20 border-emerald-800/40",
    };
    case "PRINTING": return {
      color: "blue",
      label: "Printing now…",
      icon:  <Printer className="w-5 h-5 text-blue-400 animate-pulse" />,
      bg:    "bg-blue-950/20 border-blue-800/40",
    };
    case "QUEUED":
    case "ASSIGNED": return {
      color: "amber",
      label: "In queue",
      icon:  <Clock className="w-5 h-5 text-amber-400" />,
      bg:    "bg-amber-950/15 border-amber-800/30",
    };
    case "FAILED": return {
      color: "red",
      label: "Print failed",
      icon:  <AlertTriangle className="w-5 h-5 text-red-400" />,
      bg:    "bg-red-950/20 border-red-800/40",
    };
    default: return {
      color: "slate",
      label: status,
      icon:  <Loader2 className="w-5 h-5 text-slate-400 animate-spin" />,
      bg:    "bg-slate-900/40 border-slate-700",
    };
  }
}

function getEstimatedWait(job: JobStatusInfo): string | null {
  if (job.status !== "QUEUED" && job.status !== "ASSIGNED") return null;
  if (!job.queue_position) return null;
  const minutes = Math.max(1, Math.ceil((job.queue_position * 30) / 60));
  return `~${minutes} min`;
}

// ── Animated printer SVG ─────────────────────────────────────────────────────

function PrinterAnimation() {
  return (
    <div className="relative w-20 h-20 mx-auto">
      <div className="absolute inset-0 bg-blue-500/10 rounded-2xl animate-ping" />
      <div className="relative w-20 h-20 bg-gradient-to-br from-blue-950/80 to-indigo-950/80 border border-blue-800/50 rounded-2xl flex items-center justify-center shadow-xl shadow-blue-900/30">
        <Printer className="w-10 h-10 text-blue-400" />
      </div>
    </div>
  );
}

// ── Main ─────────────────────────────────────────────────────────────────────

export default function JobStatusPage() {
  const { jobId }  = useParams<{ jobId: string }>();
  const navigate   = useNavigate();
  const [jobs, setJobs]     = useState<JobStatusInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());

  const jobIds = jobId ? jobId.split(",").filter(Boolean) : [];

  useEffect(() => {
    if (jobIds.length === 0) return;
    let cancelled = false;

    async function pollAll() {
      try {
        const results = await Promise.all(
          jobIds.map(id => getJobStatus(id) as Promise<JobStatusInfo>)
        );
        if (!cancelled) {
          setJobs(results);
          setLoading(false);
          setLastRefresh(new Date());
        }
      } catch (err) {
        console.error("Poll error:", err);
      }
    }

    pollAll();
    const interval = setInterval(pollAll, 3000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [jobId]);

  // ── Loading ──
  if (loading) {
    return (
      <div className="min-h-screen bg-[#0a0a1a] flex flex-col items-center justify-center text-slate-100 font-sans gap-4">
        <div className="relative">
          <div className="w-16 h-16 rounded-2xl border-2 border-blue-500/20 flex items-center justify-center bg-slate-900">
            <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
          </div>
          <div className="absolute -inset-2 rounded-3xl border border-blue-500/10 animate-pulse" />
        </div>
        <p className="text-sm text-slate-400">Connecting to print queue…</p>
      </div>
    );
  }

  const completedCount  = jobs.filter(j => j.status === "COMPLETED").length;
  const printingCount   = jobs.filter(j => j.status === "PRINTING").length;
  const failedCount     = jobs.filter(j => j.status === "FAILED").length;
  const totalCount      = jobs.length;
  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const totalPrice      = jobs.reduce((s, j) => s + j.total_price, 0);
  const allCompleted    = completedCount === totalCount && totalCount > 0;
  const anyPrinting     = printingCount > 0;

  // Find printer name from first assigned job
  const printerName = jobs.find(j => j.printer_name)?.printer_name ?? "—";

  // ── Page ──
  return (
    <div className="min-h-screen bg-[#0a0a1a] text-slate-100 font-sans">
      {/* Ambience */}
      <div className="fixed inset-0 pointer-events-none">
        {allCompleted && <div className="absolute inset-0 bg-emerald-500/3 animate-pulse" />}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-blue-600/5 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10 max-w-xl mx-auto px-4 py-10">

        {/* Back */}
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-300 mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </button>

        <div className="bg-slate-900/80 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-6">

          {/* ── Header ── */}
          <div className="text-center space-y-3">
            {allCompleted ? (
              <>
                <div className="w-16 h-16 mx-auto bg-gradient-to-br from-emerald-500/20 to-teal-500/20 border border-emerald-500/30 rounded-2xl flex items-center justify-center shadow-xl shadow-emerald-900/20">
                  <CheckCircle2 className="w-9 h-9 text-emerald-400" />
                </div>
                <h1 className="text-2xl font-black bg-gradient-to-r from-emerald-400 to-teal-400 bg-clip-text text-transparent">
                  All Done! 🎉
                </h1>
              </>
            ) : anyPrinting ? (
              <>
                <PrinterAnimation />
                <h1 className="text-2xl font-black text-slate-100">Printing…</h1>
              </>
            ) : (
              <>
                <div className="w-16 h-16 mx-auto bg-blue-950/40 border border-blue-800/30 rounded-2xl flex items-center justify-center">
                  <Clock className="w-9 h-9 text-blue-400" />
                </div>
                <h1 className="text-2xl font-black text-slate-100">In Queue</h1>
              </>
            )}
            <p className="text-xs text-slate-500">
              {totalCount} document{totalCount !== 1 ? "s" : ""} · Updated {lastRefresh.toLocaleTimeString()}
            </p>
          </div>

          {/* ── Payment + Print badges ── */}
          {(allCompleted || anyPrinting) && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2 bg-emerald-950/20 border border-emerald-500/20 rounded-xl px-4 py-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-sm font-semibold text-emerald-300">Payment Successful</span>
              </div>
              <div className="flex items-center gap-2 bg-blue-950/20 border border-blue-500/20 rounded-xl px-4 py-2.5">
                <Printer className="w-4 h-4 text-blue-400 shrink-0" />
                <span className="text-sm font-semibold text-blue-300">Print Sent to Spooler</span>
                <span className="ml-auto text-xs text-slate-500">Silent · No Adobe</span>
              </div>
            </div>
          )}

          {/* ── Printer info ── */}
          {printerName !== "—" && (
            <div className="flex items-center gap-3 bg-slate-950/50 border border-slate-800/60 rounded-xl px-4 py-3">
              <div className="w-8 h-8 bg-slate-800 rounded-lg flex items-center justify-center">
                <Wifi className="w-4 h-4 text-emerald-400" />
              </div>
              <div>
                <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Target Printer</p>
                <p className="text-sm font-bold text-slate-200">{printerName}</p>
              </div>
            </div>
          )}

          {/* ── Progress bar ── */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs font-semibold text-slate-400">
              <span>Progress ({completedCount}/{totalCount})</span>
              <span>{progressPercent}%</span>
            </div>
            <div className="w-full h-3 bg-slate-950 border border-slate-800 rounded-full overflow-hidden p-0.5">
              <div
                className={`h-full rounded-full transition-all duration-700 ease-out ${
                  allCompleted
                    ? "bg-gradient-to-r from-emerald-500 to-teal-500"
                    : "bg-gradient-to-r from-blue-500 to-indigo-500"
                }`}
                style={{ width: `${Math.max(progressPercent, 2)}%` }}
              />
            </div>
          </div>

          {/* ── Job cards ── */}
          <div className="space-y-2">
            {jobs.map((job, idx) => {
              const meta    = statusMeta(job.status);
              const wait    = getEstimatedWait(job);
              const isQueued = job.status === "QUEUED" || job.status === "ASSIGNED";

              return (
                <div key={job.job_id}
                  className={`flex items-center gap-4 p-4 rounded-2xl border transition-all ${meta.bg}`}
                  style={{ animationDelay: `${idx * 60}ms` }}>

                  <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 border-${meta.color}-800/40 bg-${meta.color}-950/30`}>
                    {meta.icon}
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-200 truncate">
                      Job <span className="font-mono text-slate-400">{job.job_id.slice(0, 8)}</span>
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {meta.label}
                      {isQueued && job.queue_position && ` · Position #${job.queue_position}`}
                      {job.effective_pages > 0 && ` · ${job.effective_pages} pages`}
                    </p>
                  </div>

                  <div className="text-right shrink-0 space-y-0.5">
                    {wait && (
                      <div className="flex items-center gap-1 text-amber-400 justify-end">
                        <Timer className="w-3 h-3" />
                        <span className="text-xs font-semibold">{wait}</span>
                      </div>
                    )}
                    <span className="text-sm font-bold text-slate-300">
                      ₹{job.total_price.toFixed(2)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* ── Total ── */}
          <div className="bg-slate-950/50 border border-slate-800/60 rounded-2xl px-5 py-4 flex items-center justify-between">
            <span className="text-sm text-slate-400">Total Paid</span>
            <div className="flex items-center text-xl font-black text-slate-100">
              <IndianRupee className="w-4 h-4" />
              <span>{totalPrice.toFixed(2)}</span>
            </div>
          </div>

          {/* ── Failures ── */}
          {failedCount > 0 && (
            <div className="bg-red-950/20 border border-red-800/30 rounded-xl px-4 py-3 text-sm text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {failedCount} job{failedCount > 1 ? "s" : ""} failed to print. Please contact the shop staff.
              </span>
            </div>
          )}

          {/* ── Actions ── */}
          <div className="flex flex-col gap-2 pt-2">
            {allCompleted && (
              <div className="flex items-center justify-center gap-2 py-3 px-4 bg-emerald-950/20 border border-emerald-500/20 rounded-xl text-sm font-semibold text-emerald-400">
                <Zap className="w-4 h-4" /> Your document is printing — please collect it shortly
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => navigate(-1)}
                className="flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-slate-400 hover:text-slate-200 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl transition-colors"
              >
                <RefreshCw className="w-4 h-4" /> Print Again
              </button>
              <button
                onClick={() => navigate(`/print/${window.location.pathname.split("/")[2] ?? ""}`)}
                className="flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-blue-400 hover:text-blue-300 bg-blue-950/20 hover:bg-blue-950/40 border border-blue-800/30 rounded-xl transition-colors"
              >
                <Upload className="w-4 h-4" /> New Document
              </button>
            </div>

            <button
              onClick={() => window.history.go(-2)}
              className="flex items-center justify-center gap-2 py-2.5 text-xs text-slate-600 hover:text-slate-400 transition-colors"
            >
              <RotateCcw className="w-3 h-3" /> Upload a different file
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
