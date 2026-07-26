import { motion } from "framer-motion";
import { FileText, Printer, CheckCircle2, AlertTriangle, Clock, Loader2 } from "lucide-react";
import Badge from "../ui/Badge";

interface JobQueueRowProps {
  jobId: string;
  status: string;
  printerName?: string | null;
  queuePosition?: number | null;
  totalPrice: number;
  effectivePages?: number;
  createdAt?: string;
  estimatedWaitMinutes?: number | null;
}

function getStatusConfig(status: string) {
  switch (status) {
    case "QUEUED":
    case "ASSIGNED":
      return {
        badge: "warning" as const,
        label: "In Queue",
        icon: Clock,
        rowClass: "border-slate-800/60",
      };
    case "PRINTING":
      return {
        badge: "info" as const,
        label: "Printing",
        icon: Printer,
        rowClass: "border-blue-500/20 bg-blue-950/10",
      };
    case "COMPLETED":
      return {
        badge: "success" as const,
        label: "Completed",
        icon: CheckCircle2,
        rowClass: "border-emerald-500/20 bg-emerald-950/10",
      };
    case "FAILED":
      return {
        badge: "error" as const,
        label: "Failed",
        icon: AlertTriangle,
        rowClass: "border-red-500/20 bg-red-950/10",
      };
    default:
      return {
        badge: "info" as const,
        label: status,
        icon: FileText,
        rowClass: "border-slate-800/60",
      };
  }
}

export default function JobQueueRow({
  jobId,
  status,
  printerName,
  queuePosition,
  totalPrice,
  effectivePages,
  estimatedWaitMinutes,
}: JobQueueRowProps) {
  const config = getStatusConfig(status);
  const StatusIcon = config.icon;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20, height: 0 }}
      transition={{ duration: 0.3 }}
      className={`
        glass-card rounded-xl p-4 border transition-all duration-300
        ${config.rowClass}
      `}
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {/* Status Icon */}
          <div
            className={`
              w-10 h-10 rounded-xl border flex items-center justify-center shrink-0
              ${status === "PRINTING"
                ? "bg-blue-950/50 border-blue-500/20 text-blue-400"
                : status === "COMPLETED"
                ? "bg-emerald-950/50 border-emerald-500/20 text-emerald-400"
                : status === "FAILED"
                ? "bg-red-950/50 border-red-500/20 text-red-400"
                : "bg-slate-800/50 border-slate-600/20 text-slate-400"
              }
            `}
          >
            {status === "PRINTING" ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <StatusIcon className="w-5 h-5" />
            )}
          </div>

          {/* Info */}
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-200 truncate">
              Job #{jobId.slice(0, 8)}
            </p>
            <div className="flex items-center gap-2 mt-0.5">
              {printerName && (
                <span className="text-[10px] text-slate-500">
                  🖨️ {printerName}
                </span>
              )}
              {effectivePages && (
                <span className="text-[10px] text-slate-500">
                  📄 {effectivePages} pages
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {/* Wait Time */}
          {(status === "QUEUED" || status === "ASSIGNED") && (
            <div className="text-right">
              {queuePosition && (
                <p className="text-[10px] text-slate-500">Position #{queuePosition}</p>
              )}
              {estimatedWaitMinutes !== null && estimatedWaitMinutes !== undefined && (
                <p className="text-xs font-semibold text-amber-400">
                  ~{estimatedWaitMinutes} min
                </p>
              )}
            </div>
          )}

          {/* Price */}
          <span className="text-sm font-bold text-slate-300">₹{totalPrice.toFixed(2)}</span>

          {/* Status Badge */}
          <Badge variant={config.badge} dot pulse={status === "PRINTING"}>
            {config.label}
          </Badge>
        </div>
      </div>

      {/* Printing progress bar */}
      {status === "PRINTING" && (
        <div className="mt-3 h-1.5 bg-slate-900 rounded-full overflow-hidden">
          <div className="h-full w-2/3 bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full progress-stripe" />
        </div>
      )}
    </motion.div>
  );
}
