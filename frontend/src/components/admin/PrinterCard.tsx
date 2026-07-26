import { Printer, Wifi, WifiOff, Settings, Trash2, Palette, FlipHorizontal2, FileText } from "lucide-react";
import Badge from "../ui/Badge";

interface PrinterCardProps {
  id: string;
  name: string;
  status: string;
  supportsColor: boolean;
  supportsDuplex: boolean;
  paperSizes: string[];
  onEdit?: () => void;
  onDelete?: () => void;
  onHeartbeat?: () => void;
}

function statusToBadge(status: string) {
  switch (status) {
    case "ONLINE":
      return { variant: "online" as const, label: "Online", dot: true, pulse: true };
    case "OFFLINE":
      return { variant: "offline" as const, label: "Offline", dot: true, pulse: false };
    case "PAUSED":
      return { variant: "busy" as const, label: "Paused", dot: true, pulse: false };
    case "MAINTENANCE":
      return { variant: "maintenance" as const, label: "Maintenance", dot: true, pulse: false };
    default:
      return { variant: "info" as const, label: status, dot: false, pulse: false };
  }
}

export default function PrinterCard({
  id,
  name,
  status,
  supportsColor,
  supportsDuplex,
  paperSizes,
  onEdit,
  onDelete,
  onHeartbeat,
}: PrinterCardProps) {
  const badge = statusToBadge(status);

  return (
    <div
      className={`
        glass-card rounded-2xl p-5 transition-all duration-300
        hover:border-slate-700/40 hover:shadow-xl
        ${status === "ONLINE" ? "hover:shadow-emerald-500/5" : ""}
        group
      `}
    >
      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <div
            className={`
              w-12 h-12 rounded-xl border flex items-center justify-center transition-all
              ${
                status === "ONLINE"
                  ? "bg-emerald-950/40 border-emerald-500/20 text-emerald-400"
                  : status === "OFFLINE"
                  ? "bg-red-950/40 border-red-500/20 text-red-400"
                  : "bg-slate-800/50 border-slate-600/20 text-slate-400"
              }
            `}
          >
            {status === "ONLINE" ? (
              <Wifi className="w-5 h-5" />
            ) : status === "OFFLINE" ? (
              <WifiOff className="w-5 h-5" />
            ) : (
              <Printer className="w-5 h-5" />
            )}
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-200">{name}</h3>
            <p className="text-[10px] text-slate-500 font-mono mt-0.5">
              {id.slice(0, 8)}…
            </p>
          </div>
        </div>
        <Badge variant={badge.variant} dot={badge.dot} pulse={badge.pulse}>
          {badge.label}
        </Badge>
      </div>

      {/* Capabilities */}
      <div className="flex flex-wrap gap-2 mb-4">
        {supportsColor && (
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-violet-950/40 border border-violet-500/20 text-violet-400 text-[10px] font-semibold">
            <Palette className="w-3 h-3" /> Color
          </span>
        )}
        {supportsDuplex && (
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-cyan-950/40 border border-cyan-500/20 text-cyan-400 text-[10px] font-semibold">
            <FlipHorizontal2 className="w-3 h-3" /> Duplex
          </span>
        )}
        {paperSizes.map((size) => (
          <span
            key={size}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800/50 border border-slate-600/20 text-slate-400 text-[10px] font-semibold"
          >
            <FileText className="w-3 h-3" /> {size}
          </span>
        ))}
      </div>

      {/* Actions */}
      <div className="flex gap-2 pt-3 border-t border-slate-800/50">
        <button
          onClick={onEdit}
          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 transition-colors cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5" /> Edit
        </button>
        {status === "OFFLINE" && onHeartbeat && (
          <button
            onClick={onHeartbeat}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-emerald-400 hover:text-emerald-300 hover:bg-emerald-950/20 transition-colors cursor-pointer border border-emerald-500/20"
          >
            <Wifi className="w-3.5 h-3.5" /> Go Online
          </button>
        )}
        <button
          onClick={onDelete}
          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-red-400 hover:bg-red-950/20 transition-colors cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" /> Remove
        </button>
      </div>
    </div>
  );
}
