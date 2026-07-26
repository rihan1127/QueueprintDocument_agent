import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { DollarSign, Loader2, AlertCircle } from "lucide-react";
import PricingTable from "../../components/admin/PricingTable";
import { listPricingRules, upsertPricingRule, type PricingRule } from "../../api/client";

export default function PricingPage() {
  const { shopId } = useParams();
  const [rules, setRules] = useState<PricingRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchRules = async () => {
    if (!shopId) return;
    try {
      const data = await listPricingRules(shopId);
      setRules(data);
      setError(null);
    } catch (e: any) {
      setError(e?.response?.data?.detail ?? "Failed to load pricing rules");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRules();
  }, [shopId]);

  const handleSave = async (rule: Omit<PricingRule, "id">) => {
    if (!shopId) return;
    await upsertPricingRule(shopId, rule);
    await fetchRules();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="animate-fade-in-up">
        <h1 className="text-2xl font-bold text-slate-100">Pricing</h1>
        <p className="text-sm text-slate-400 mt-1">
          Set per-page prices for every print mode combination
        </p>
      </div>

      {/* Info Banner */}
      <div className="glass-card rounded-2xl p-4 flex items-start gap-3 animate-fade-in-up" style={{ animationDelay: "100ms" }}>
        <DollarSign className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
        <div>
          <p className="text-xs text-slate-300 font-semibold">How Pricing Works</p>
          <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
            Prices are set <strong className="text-slate-300">per page</strong> for each combination of color mode
            (B&W / Color), sided mode (Single / Double), and paper size (A4, A3, Legal, Letter).
            Customers see the total price based on their document's page count × copies.
          </p>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-950/30 border border-red-500/20 rounded-xl p-4 flex items-start gap-2 text-sm text-red-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          {error}
        </div>
      )}

      {/* Pricing Table */}
      <div className="animate-fade-in-up" style={{ animationDelay: "200ms" }}>
        <PricingTable rules={rules} onSave={handleSave} />
      </div>
    </div>
  );
}
