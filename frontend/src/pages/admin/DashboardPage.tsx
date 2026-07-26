import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  IndianRupee,
  Briefcase,
  Clock,
  CheckCircle2,
  XCircle,
  FileText,
  Wifi,
  WifiOff,
  Timer,
  Printer,
} from "lucide-react";
import StatCard from "../../components/admin/StatCard";
import Badge from "../../components/ui/Badge";
import { getDashboardSummary, listPrinters, type DashboardSummary, type PrinterInfo } from "../../api/client";

export default function DashboardPage() {
  const { shopId } = useParams();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [printers, setPrinters] = useState<PrinterInfo[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!shopId) return;
    Promise.all([
      getDashboardSummary(shopId),
      listPrinters(shopId),
    ]).then(([s, p]) => {
      setSummary(s);
      setPrinters(p);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [shopId]);

  if (loading || !summary) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="animate-fade-in-up">
        <h1 className="text-2xl font-bold text-slate-100">Dashboard</h1>
        <p className="text-sm text-slate-400 mt-1">Today's performance at a glance</p>
      </div>

      {/* Stat Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 stagger-children">
        <StatCard
          label="Today's Revenue"
          value={summary.today_revenue}
          icon={IndianRupee}
          prefix="₹"
          decimals={2}
          accentColor="emerald"
          delay={50}
        />
        <StatCard
          label="Total Jobs"
          value={summary.today_jobs}
          icon={Briefcase}
          accentColor="blue"
          delay={100}
        />
        <StatCard
          label="Waiting Jobs"
          value={summary.waiting_jobs}
          icon={Clock}
          accentColor="amber"
          delay={150}
        />
        <StatCard
          label="Completed"
          value={summary.completed_jobs}
          icon={CheckCircle2}
          accentColor="emerald"
          delay={200}
        />
        <StatCard
          label="Failed"
          value={summary.failed_jobs}
          icon={XCircle}
          accentColor="red"
          delay={250}
        />
        <StatCard
          label="Pages Printed"
          value={summary.paper_pages_used}
          icon={FileText}
          accentColor="indigo"
          delay={300}
        />
        <StatCard
          label="Printers Online"
          value={summary.printers_online}
          icon={Wifi}
          accentColor="emerald"
          delay={350}
        />
        <StatCard
          label="Printers Offline"
          value={summary.printers_offline}
          icon={WifiOff}
          accentColor="red"
          delay={400}
        />
      </div>

      {/* Bottom Row: Avg Wait + Most Used Printer */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 stagger-children">
        <div className="glass-card rounded-2xl p-5 animate-fade-in-up" style={{ animationDelay: "450ms" }}>
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-950/50 border border-cyan-500/20 flex items-center justify-center text-cyan-400">
              <Timer className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500 uppercase tracking-wider font-medium">Avg Wait Time</p>
              <p className="text-xl font-bold text-slate-100">
                {summary.avg_waiting_time_seconds
                  ? `${Math.round(summary.avg_waiting_time_seconds / 60)} min`
                  : "—"}
              </p>
            </div>
          </div>
          {summary.avg_waiting_time_seconds && (
            <div className="h-1.5 bg-slate-900 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 rounded-full transition-all duration-1000"
                style={{ width: `${Math.min(100, (summary.avg_waiting_time_seconds / 300) * 100)}%` }}
              />
            </div>
          )}
        </div>

        <div className="glass-card rounded-2xl p-5 animate-fade-in-up" style={{ animationDelay: "500ms" }}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-violet-950/50 border border-violet-500/20 flex items-center justify-center text-violet-400">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500 uppercase tracking-wider font-medium">Most Used Printer</p>
              <p className="text-xl font-bold text-slate-100">
                {summary.most_used_printer ?? "—"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Printer Status Grid */}
      <div className="animate-fade-in-up" style={{ animationDelay: "550ms" }}>
        <h2 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-4">
          Printer Status
        </h2>
        {printers.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 text-center">
            <Printer className="w-8 h-8 text-slate-600 mx-auto mb-2" />
            <p className="text-sm text-slate-400">No printers configured yet.</p>
            <p className="text-xs text-slate-500 mt-1">Go to Printers page to add your first printer.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {printers.map((printer) => (
              <div
                key={printer.id}
                className={`
                  glass-card rounded-xl p-4 flex items-center justify-between transition-all duration-300
                  ${printer.status === "ONLINE" ? "hover:shadow-emerald-500/5" : ""}
                `}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`
                      w-3 h-3 rounded-full
                      ${printer.status === "ONLINE" ? "bg-emerald-400 animate-dot-pulse" : "bg-red-400"}
                    `}
                  />
                  <div>
                    <p className="text-sm font-semibold text-slate-200">{printer.name}</p>
                    <div className="flex gap-1.5 mt-0.5">
                      {printer.supports_color && (
                        <span className="text-[9px] text-violet-400 font-semibold">COLOR</span>
                      )}
                      {printer.supports_duplex && (
                        <span className="text-[9px] text-cyan-400 font-semibold">DUPLEX</span>
                      )}
                    </div>
                  </div>
                </div>
                <Badge
                  variant={printer.status === "ONLINE" ? "online" : "offline"}
                  dot
                  pulse={printer.status === "ONLINE"}
                >
                  {printer.status === "ONLINE" ? "Online" : "Offline"}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
