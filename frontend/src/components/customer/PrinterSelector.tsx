import { Printer as PrinterIcon, Wifi, WifiOff, Clock, Loader2 } from "lucide-react";
import Badge from "../ui/Badge";

interface PrinterInfo {
  id: string;
  name: string;
  status: string;
  supports_color: boolean;
  supports_duplex: boolean;
  paper_sizes: string[];
  queue_length?: number;
  estimated_wait_minutes?: number;
}

interface PrinterSelectorProps {
  printers: PrinterInfo[];
  selectedPrinterId?: string | null;
  onSelect?: (printerId: string) => void;
}

export default function PrinterSelector({
  printers,
  selectedPrinterId,
  onSelect,
}: PrinterSelectorProps) {
  const available = printers.filter((p) => p.status === "ONLINE");
  const busy = printers.filter((p) => p.status !== "ONLINE");

  if (printers.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-800/50 bg-slate-950/40 p-6 text-center">
        <WifiOff className="w-8 h-8 text-slate-600 mx-auto mb-2" />
        <p className="text-sm text-slate-400">No printers available at this shop.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
        Printer Availability
      </h3>

      {available.length === 0 && (
        <div className="rounded-xl border border-amber-500/20 bg-amber-950/10 p-4 flex items-start gap-3">
          <Clock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5 animate-pulse" />
          <div>
            <p className="text-sm font-semibold text-amber-300">All printers are currently busy</p>
            <p className="text-xs text-slate-400 mt-0.5">
              Your job will be queued and printed as soon as a printer becomes available.
            </p>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {printers.map((printer) => {
          const isOnline = printer.status === "ONLINE";
          const isSelected = selectedPrinterId === printer.id;
          const queueLen = printer.queue_length ?? 0;

          return (
            <button
              key={printer.id}
              onClick={() => onSelect?.(printer.id)}
              className={`
                w-full text-left rounded-xl border p-4 transition-all duration-200 cursor-pointer
                ${isSelected
                  ? "border-blue-500/40 bg-blue-950/20 glow-blue"
                  : isOnline
                  ? "border-slate-800/60 bg-slate-950/40 hover:border-slate-700/60 hover:bg-slate-900/40"
                  : "border-slate-800/40 bg-slate-950/20 opacity-60"
                }
              `}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div
                    className={`
                      w-10 h-10 rounded-xl border flex items-center justify-center
                      ${isOnline
                        ? "bg-emerald-950/40 border-emerald-500/20 text-emerald-400"
                        : "bg-slate-800/40 border-slate-700/20 text-slate-500"
                      }
                    `}
                  >
                    {isOnline ? (
                      <Wifi className="w-4 h-4" />
                    ) : (
                      <WifiOff className="w-4 h-4" />
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-200">{printer.name}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      {printer.supports_color && (
                        <span className="text-[10px] text-violet-400">🎨 Color</span>
                      )}
                      {printer.supports_duplex && (
                        <span className="text-[10px] text-cyan-400">📋 Duplex</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {isOnline && queueLen > 0 && (
                    <div className="text-right">
                      <p className="text-[10px] text-amber-400 font-semibold">
                        {queueLen} in queue
                      </p>
                      {printer.estimated_wait_minutes !== undefined && (
                        <p className="text-[10px] text-slate-500">
                          ~{printer.estimated_wait_minutes} min wait
                        </p>
                      )}
                    </div>
                  )}
                  <Badge
                    variant={isOnline ? (queueLen > 0 ? "busy" : "online") : "offline"}
                    dot
                    pulse={isOnline && queueLen === 0}
                  >
                    {isOnline ? (queueLen > 0 ? "Busy" : "Free") : "Offline"}
                  </Badge>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
