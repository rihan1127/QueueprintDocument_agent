import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { getJobStatus } from "../api/client";
import { usePrintSocket, type JobEvent } from "../hooks/usePrintSocket";
import {
  CheckCircle2, Clock, Printer, AlertTriangle,
  Loader2, Timer, Zap, Upload, ArrowLeft, Wifi, WifiOff
} from "lucide-react";

interface JobInfo {
  job_id: string; status: string; printer_id: string | null;
  printer_name: string | null; queue_position: number | null;
  total_price: number; effective_pages: number;
}

// ── Countdown ─────────────────────────────────────────────────────────────────
function useCountdown(initial: number) {
  const [secs, setSecs] = useState(initial);
  const ref = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => { setSecs(initial); }, [initial]);
  useEffect(() => {
    if (secs <= 0) return;
    ref.current = setInterval(() => setSecs(s => Math.max(0, s - 1)), 1000);
    return () => { if (ref.current) clearInterval(ref.current); };
  }, [secs > 0]);
  const mm = String(Math.floor(secs / 60)).padStart(2, "0");
  const ss = String(secs % 60).padStart(2, "0");
  return { secs, display: `${mm}:${ss}` };
}

// ── Printer animation ─────────────────────────────────────────────────────────
function PrinterAnimation() {
  return (
    <div className="relative w-24 h-24 mx-auto">
      <div className="absolute inset-0 bg-yellow-400/20 rounded-3xl animate-ping" />
      <div className="absolute inset-2 bg-yellow-300/10 rounded-2xl animate-ping" style={{ animationDelay: "0.3s" }} />
      <div className="relative w-24 h-24 bg-yellow-400 rounded-3xl flex items-center justify-center shadow-xl shadow-yellow-300/50">
        <Printer className="w-12 h-12 text-black animate-printer-work" />
      </div>
    </div>
  );
}

// ── Waiting screen ────────────────────────────────────────────────────────────
function WaitingScreen({ position, waitSeconds }: { position: number; waitSeconds: number }) {
  const { display } = useCountdown(waitSeconds);
  return (
    <div className="text-center space-y-5">
      <div className="relative mx-auto w-28 h-28">
        <div className="absolute inset-0 rounded-full border-4 border-yellow-200 animate-pulse" />
        <div className="w-28 h-28 rounded-full bg-yellow-400 flex flex-col items-center justify-center shadow-lg shadow-yellow-300/40">
          <span className="text-3xl font-black text-black">#{position}</span>
          <span className="text-[10px] font-bold text-black/60 uppercase tracking-widest">in queue</span>
        </div>
      </div>
      <div>
        <h1 className="text-2xl font-black text-gray-900 mb-1">Please Wait</h1>
        <p className="text-sm text-gray-500">
          {position === 1 ? "Your document is ready to print!" : "Your document is queued for printing"}
        </p>
      </div>
      <div className="bg-gray-50 border border-gray-200 rounded-2xl p-5 space-y-2">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-widest">Estimated Wait</p>
        <div className="flex items-center justify-center gap-2">
          <Timer className="w-5 h-5 text-yellow-500" />
          <span className="text-4xl font-black text-gray-900 tabular-nums font-mono">{display}</span>
        </div>
        <p className="text-xs text-gray-400">
          {position === 1 ? "⚡ You're next — printing will begin shortly!" : `${position - 1} job${position - 1 > 1 ? "s" : ""} ahead of you`}
        </p>
      </div>
      <div className="flex items-center justify-center gap-2">
        {[0, 1, 2].map(i => (
          <div key={i} className="w-2 h-2 rounded-full bg-yellow-400 animate-dot-pulse"
            style={{ animationDelay: `${i * 0.3}s` }} />
        ))}
      </div>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function JobStatusPage() {
  const { jobId } = useParams<{ jobId: string }>();
  const navigate  = useNavigate();
  const jobIds    = jobId ? jobId.split(",").filter(Boolean) : [];

  const [jobs, setJobs]       = useState<JobInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [waitMap, setWaitMap] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!jobIds.length) return;
    Promise.all(jobIds.map(id => getJobStatus(id) as Promise<JobInfo>))
      .then(results => {
        setJobs(results);
        const map: Record<string, number> = {};
        results.forEach(j => {
          if (j.queue_position && j.queue_position > 0) {
            // Position 1 = ~30s, each extra position adds ~40s
            map[j.job_id] = j.queue_position === 1 ? 30 : (j.queue_position - 1) * 40 + 30;
          }
        });
        setWaitMap(map);
        setLoading(false);
      }).catch(() => setLoading(false));
  }, [jobId]);

  useEffect(() => {
    if (!jobIds.length) return;
    const iv = setInterval(async () => {
      try {
        const r = await Promise.all(jobIds.map(id => getJobStatus(id) as Promise<JobInfo>));
        setJobs(r);
      } catch { /* ignore */ }
    }, 3000);
    return () => clearInterval(iv);
  }, [jobId]);

  const handleSocketEvent = (event: JobEvent) => {
    setJobs(prev => prev.map(j => {
      if (j.job_id !== event.job_id) return j;
      if (event.type === "job:queued")    { setWaitMap(m => ({ ...m, [event.job_id]: event.estimated_wait_seconds })); return { ...j, status: "QUEUED", queue_position: event.queue_position }; }
      if (event.type === "job:printing")  return { ...j, status: "PRINTING", printer_name: event.printer_name };
      if (event.type === "job:completed") return { ...j, status: "COMPLETED", queue_position: 0 };
      if (event.type === "job:failed")    return { ...j, status: "FAILED" };
      return j;
    }));
  };

  const { connected } = usePrintSocket({ jobIds, onEvent: handleSocketEvent });

  const allDone      = jobs.length > 0 && jobs.every(j => j.status === "COMPLETED");
  const anyPrinting  = jobs.some(j => j.status === "PRINTING");
  const anyQueued    = jobs.some(j => j.status === "QUEUED" || j.status === "ASSIGNED");
  const anyFailed    = jobs.some(j => j.status === "FAILED");
  const firstQueued  = jobs.find(j => j.status === "QUEUED" || j.status === "ASSIGNED");
  const printerName  = jobs.find(j => j.printer_name)?.printer_name ?? null;

  if (loading) return (
    <div className="min-h-screen bg-[#f5f5f7] flex flex-col items-center justify-center gap-4">
      <div className="w-16 h-16 rounded-2xl bg-yellow-400 flex items-center justify-center shadow-lg shadow-yellow-300/40">
        <Loader2 className="w-8 h-8 text-black animate-spin" />
      </div>
      <p className="text-sm text-gray-500 font-medium">Connecting to print queue…</p>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f5f5f7] font-sans">
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-yellow-200/20 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-amber-100/20 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10 max-w-lg mx-auto px-4 py-10">
        <button onClick={() => navigate(-1)}
          className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-gray-700 mb-6 transition-colors font-medium">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>

        <div className="bg-white border border-gray-200 rounded-3xl p-6 shadow-sm space-y-5">

          {/* Status header */}
          {allDone ? (
            <div className="text-center space-y-3">
              <div className="w-20 h-20 mx-auto bg-green-400 rounded-3xl flex items-center justify-center shadow-lg shadow-green-300/40">
                <CheckCircle2 className="w-10 h-10 text-white" />
              </div>
              <h1 className="text-2xl font-black text-gray-900">Printed! 🎉</h1>
              <p className="text-sm text-gray-500">Please collect your document from the printer</p>
            </div>
          ) : anyPrinting ? (
            <div className="text-center space-y-3">
              <PrinterAnimation />
              <h1 className="text-2xl font-black text-gray-900">Printing Now…</h1>
              {printerName && <p className="text-sm text-gray-500">on <span className="font-semibold text-gray-800">{printerName}</span></p>}
            </div>
          ) : anyQueued && firstQueued ? (
            <WaitingScreen position={firstQueued.queue_position ?? 1} waitSeconds={waitMap[firstQueued.job_id] ?? 0} />
          ) : anyFailed ? (
            <div className="text-center space-y-3">
              <div className="w-20 h-20 mx-auto bg-red-100 border-2 border-red-200 rounded-3xl flex items-center justify-center">
                <AlertTriangle className="w-10 h-10 text-red-500" />
              </div>
              <h1 className="text-2xl font-black text-gray-900">Print Failed</h1>
              <p className="text-sm text-gray-500">Please contact shop staff for assistance</p>
            </div>
          ) : (
            <div className="text-center space-y-3">
              <div className="w-20 h-20 mx-auto bg-yellow-50 border-2 border-yellow-200 rounded-3xl flex items-center justify-center">
                <Clock className="w-10 h-10 text-yellow-500 animate-pulse" />
              </div>
              <h1 className="text-2xl font-black text-gray-900">Processing…</h1>
            </div>
          )}

          {/* Live badge */}
          <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold ${
            connected ? "bg-green-50 border-green-200 text-green-700" : "bg-gray-50 border-gray-200 text-gray-400"
          }`}>
            {connected ? <><Wifi className="w-3 h-3" /> Live updates connected</> : <><WifiOff className="w-3 h-3" /> Reconnecting…</>}
          </div>

          {/* Printer info */}
          {printerName && (
            <div className="flex items-center gap-3 bg-yellow-50 border border-yellow-200 rounded-xl px-4 py-3">
              <div className="w-8 h-8 bg-yellow-400 rounded-lg flex items-center justify-center">
                <Printer className="w-4 h-4 text-black" />
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Printer</p>
                <p className="text-sm font-bold text-gray-900">{printerName}</p>
              </div>
            </div>
          )}

          {/* Job cards */}
          <div className="space-y-2">
            {jobs.map(job => {
              const isQ = job.status === "QUEUED" || job.status === "ASSIGNED";
              const isP = job.status === "PRINTING";
              const isD = job.status === "COMPLETED";
              const isF = job.status === "FAILED";
              return (
                <div key={job.job_id} className={`flex items-center gap-4 p-4 rounded-2xl border transition-all ${
                  isD ? "bg-green-50 border-green-200" :
                  isP ? "bg-yellow-50 border-yellow-300" :
                  isQ ? "bg-gray-50 border-gray-200" :
                  isF ? "bg-red-50 border-red-200" : "bg-gray-50 border-gray-200"
                }`}>
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    isD ? "bg-green-400" : isP ? "bg-yellow-400" : isQ ? "bg-gray-200" : isF ? "bg-red-100" : "bg-gray-100"
                  }`}>
                    {isD && <CheckCircle2 className="w-5 h-5 text-white" />}
                    {isP && <Printer className="w-5 h-5 text-black animate-pulse" />}
                    {isQ && <Clock className="w-5 h-5 text-gray-500" />}
                    {isF && <AlertTriangle className="w-5 h-5 text-red-500" />}
                    {!isD && !isP && !isQ && !isF && <Loader2 className="w-5 h-5 text-gray-400 animate-spin" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-gray-900 truncate">
                      Job <span className="font-mono text-gray-400 text-xs">{job.job_id.slice(0, 8)}</span>
                    </p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {isD ? "Printed ✓" : isP ? "Printing now…" : isQ ? `Queue #${job.queue_position ?? "?"}` : isF ? "Failed" : job.status}
                      {job.effective_pages > 0 && ` · ${job.effective_pages} pages`}
                    </p>
                  </div>
                  <span className="text-sm font-black text-gray-900 shrink-0">₹{job.total_price.toFixed(2)}</span>
                </div>
              );
            })}
          </div>

          {/* Done banner */}
          {allDone && (
            <div className="flex items-center justify-center gap-2 py-3 px-4 bg-yellow-400 rounded-xl text-sm font-bold text-black">
              <Zap className="w-4 h-4" /> Your document is ready — please collect it!
            </div>
          )}

          {/* Actions */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button onClick={() => navigate(-1)}
              className="flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-gray-600 hover:text-gray-900 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors">
              <ArrowLeft className="w-4 h-4" /> Go Back
            </button>
            <button onClick={() => navigate(`/print/${window.location.pathname.split("/")[2] ?? ""}`)}
              className="flex items-center justify-center gap-2 py-2.5 text-sm font-bold btn-yellow rounded-xl">
              <Upload className="w-4 h-4" /> New Print
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
