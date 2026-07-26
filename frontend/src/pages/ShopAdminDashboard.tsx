import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { api } from "../api/client";

interface Summary {
  today_revenue: number;
  today_jobs: number;
  waiting_jobs: number;
  completed_jobs: number;
  failed_jobs: number;
  paper_pages_used: number;
  printers_online: number;
  printers_offline: number;
  avg_waiting_time_seconds: number | null;
  most_used_printer: string | null;
}

const CARD_CLASS = "bg-white rounded-xl p-4 shadow-sm border border-slate-100";

export default function ShopAdminDashboard() {
  const { shopId } = useParams();
  const navigate = useNavigate();
  const [summary, setSummary] = useState<Summary | null>(null);

  useEffect(() => {
    if (!shopId) return;
    api.get(`/dashboard/shops/${shopId}/summary`)
      .then((r) => setSummary(r.data))
      .catch((err) => {
        if (err.response?.status === 401) {
          navigate("/login");
        }
      });
  }, [shopId, navigate]);

  if (!summary) return <div className="p-8">Loading dashboard…</div>;

  const cards: [string, string | number][] = [
    ["Today's Revenue", `₹${summary.today_revenue.toFixed(2)}`],
    ["Today's Jobs", summary.today_jobs],
    ["Waiting Jobs", summary.waiting_jobs],
    ["Completed Jobs", summary.completed_jobs],
    ["Failed Jobs", summary.failed_jobs],
    ["Paper Pages Used", summary.paper_pages_used],
    ["Printers Online", summary.printers_online],
    ["Printers Offline", summary.printers_offline],
    ["Avg Wait (s)", summary.avg_waiting_time_seconds ?? "—"],
    ["Most Used Printer", summary.most_used_printer ?? "—"],
  ];

  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <h1 className="text-2xl font-semibold mb-6">Shop Dashboard</h1>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {cards.map(([label, value]) => (
          <div key={label} className={CARD_CLASS}>
            <p className="text-xs text-slate-500">{label}</p>
            <p className="text-xl font-semibold mt-1">{value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
