import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { RefreshCw, ListOrdered, Inbox } from "lucide-react";
import JobQueueRow from "../../components/admin/JobQueueRow";
import GlowButton from "../../components/ui/GlowButton";
import { getQueueJobs, type QueueJob } from "../../api/client";

export default function QueuePage() {
  const { shopId } = useParams();
  const [jobs, setJobs] = useState<QueueJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchJobs = async (isRefresh = false) => {
    if (!shopId) return;
    if (isRefresh) setRefreshing(true);
    try {
      const data = await getQueueJobs(shopId);
      setJobs(data);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchJobs();
    // Auto-refresh every 5 seconds
    const interval = setInterval(() => fetchJobs(), 5000);
    return () => clearInterval(interval);
  }, [shopId]);

  const activeJobs = jobs.filter((j) => ["QUEUED", "ASSIGNED", "PRINTING"].includes(j.status));
  const completedJobs = jobs.filter((j) => j.status === "COMPLETED");
  const failedJobs = jobs.filter((j) => j.status === "FAILED");

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between animate-fade-in-up">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Print Queue</h1>
          <p className="text-sm text-slate-400 mt-1">
            Live view of all print jobs · Auto-refreshes every 5s
          </p>
        </div>
        <GlowButton
          onClick={() => fetchJobs(true)}
          loading={refreshing}
          variant="blue"
          size="sm"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </GlowButton>
      </div>

      {/* Active Jobs */}
      <div className="animate-fade-in-up" style={{ animationDelay: "100ms" }}>
        <div className="flex items-center gap-2 mb-3">
          <ListOrdered className="w-4 h-4 text-blue-400" />
          <h2 className="text-sm font-bold text-slate-300">
            Active Jobs
            {activeJobs.length > 0 && (
              <span className="ml-2 text-xs font-normal text-slate-500">({activeJobs.length})</span>
            )}
          </h2>
          {activeJobs.length > 0 && (
            <span className="ml-auto flex items-center gap-1.5 text-[10px] text-emerald-400 font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-dot-pulse" />
              LIVE
            </span>
          )}
        </div>

        {activeJobs.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 text-center">
            <Inbox className="w-10 h-10 text-slate-600 mx-auto mb-2" />
            <p className="text-sm text-slate-400">No active print jobs</p>
            <p className="text-xs text-slate-500 mt-1">Jobs will appear here when customers submit print requests</p>
          </div>
        ) : (
          <div className="space-y-2">
            <AnimatePresence mode="popLayout">
              {activeJobs.map((job) => (
                <JobQueueRow
                  key={job.job_id}
                  jobId={job.job_id}
                  status={job.status}
                  printerName={job.printer_name}
                  queuePosition={job.queue_position}
                  totalPrice={job.total_price}
                  effectivePages={job.effective_pages}
                  createdAt={job.created_at ?? undefined}
                  estimatedWaitMinutes={job.estimated_wait_minutes}
                />
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Completed Jobs */}
      {completedJobs.length > 0 && (
        <div className="animate-fade-in-up" style={{ animationDelay: "200ms" }}>
          <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-3">
            Completed Today ({completedJobs.length})
          </h2>
          <div className="space-y-2 opacity-70">
            <AnimatePresence>
              {completedJobs.map((job) => (
                <JobQueueRow
                  key={job.job_id}
                  jobId={job.job_id}
                  status={job.status}
                  printerName={job.printer_name}
                  queuePosition={null}
                  totalPrice={job.total_price}
                  effectivePages={job.effective_pages}
                  estimatedWaitMinutes={null}
                />
              ))}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* Failed Jobs */}
      {failedJobs.length > 0 && (
        <div className="animate-fade-in-up" style={{ animationDelay: "300ms" }}>
          <h2 className="text-sm font-bold text-red-400 uppercase tracking-wider mb-3">
            Failed ({failedJobs.length})
          </h2>
          <div className="space-y-2">
            <AnimatePresence>
              {failedJobs.map((job) => (
                <JobQueueRow
                  key={job.job_id}
                  jobId={job.job_id}
                  status={job.status}
                  printerName={job.printer_name}
                  queuePosition={null}
                  totalPrice={job.total_price}
                  effectivePages={job.effective_pages}
                  estimatedWaitMinutes={null}
                />
              ))}
            </AnimatePresence>
          </div>
        </div>
      )}
    </div>
  );
}
