import { useState } from "react";
import { Save, Plus, IndianRupee } from "lucide-react";
import GlowButton from "../ui/GlowButton";

interface PricingRule {
  id?: string;
  color_mode: "BW" | "COLOR";
  sided_mode: "SINGLE" | "DUPLEX";
  paper_size: string;
  price_per_page: number;
}

interface PricingTableProps {
  rules: PricingRule[];
  onSave: (rule: Omit<PricingRule, "id">) => Promise<void>;
  loading?: boolean;
}

const PAPER_SIZES = ["A4", "A3", "Legal", "Letter"];
const COMBINATIONS: { color_mode: "BW" | "COLOR"; sided_mode: "SINGLE" | "DUPLEX"; label: string; icon: string }[] = [
  { color_mode: "BW", sided_mode: "SINGLE", label: "B&W Single-Sided", icon: "◻️" },
  { color_mode: "BW", sided_mode: "DUPLEX", label: "B&W Double-Sided", icon: "◻️◻️" },
  { color_mode: "COLOR", sided_mode: "SINGLE", label: "Color Single-Sided", icon: "🎨" },
  { color_mode: "COLOR", sided_mode: "DUPLEX", label: "Color Double-Sided", icon: "🎨🎨" },
];

export default function PricingTable({ rules, onSave, loading }: PricingTableProps) {
  const [editValues, setEditValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);

  const getKey = (colorMode: string, sidedMode: string, paperSize: string) =>
    `${colorMode}_${sidedMode}_${paperSize}`;

  const getPrice = (colorMode: string, sidedMode: string, paperSize: string): number | null => {
    const rule = rules.find(
      (r) => r.color_mode === colorMode && r.sided_mode === sidedMode && r.paper_size === paperSize
    );
    return rule ? rule.price_per_page : null;
  };

  const handleSave = async (colorMode: "BW" | "COLOR", sidedMode: "SINGLE" | "DUPLEX", paperSize: string) => {
    const key = getKey(colorMode, sidedMode, paperSize);
    const val = editValues[key];
    if (val === undefined || val === "") return;
    const price = parseFloat(val);
    if (isNaN(price) || price < 0) return;

    setSaving(key);
    try {
      await onSave({ color_mode: colorMode, sided_mode: sidedMode, paper_size: paperSize, price_per_page: price });
    } finally {
      setSaving(null);
      setEditValues((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  return (
    <div className="space-y-6">
      {COMBINATIONS.map((combo) => (
        <div key={`${combo.color_mode}_${combo.sided_mode}`} className="glass-card rounded-2xl overflow-hidden">
          {/* Combo Header */}
          <div className="px-5 py-3 border-b border-slate-800/50 flex items-center gap-2">
            <span className="text-base">{combo.icon}</span>
            <h3 className="text-sm font-bold text-slate-200">{combo.label}</h3>
          </div>

          {/* Price Grid */}
          <div className="p-5 grid grid-cols-2 md:grid-cols-4 gap-3">
            {PAPER_SIZES.map((paperSize) => {
              const key = getKey(combo.color_mode, combo.sided_mode, paperSize);
              const currentPrice = getPrice(combo.color_mode, combo.sided_mode, paperSize);
              const editVal = editValues[key];
              const isEditing = editVal !== undefined;
              const isSaving = saving === key;

              return (
                <div
                  key={paperSize}
                  className={`
                    rounded-xl border p-4 transition-all duration-200
                    ${currentPrice !== null
                      ? "bg-slate-950/40 border-slate-800/60"
                      : "bg-slate-950/20 border-dashed border-slate-800/40"
                    }
                  `}
                >
                  <p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold mb-2">
                    {paperSize}
                  </p>

                  <div className="flex items-center gap-1">
                    <IndianRupee className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <input
                      type="number"
                      step="0.50"
                      min="0"
                      placeholder={currentPrice !== null ? String(currentPrice) : "Set price"}
                      value={isEditing ? editVal : (currentPrice !== null ? String(currentPrice) : "")}
                      onChange={(e) =>
                        setEditValues((prev) => ({ ...prev, [key]: e.target.value }))
                      }
                      className="w-full bg-transparent text-slate-200 text-sm font-semibold outline-none placeholder-slate-600"
                    />
                  </div>

                  {isEditing && editVal !== String(currentPrice) && (
                    <button
                      onClick={() => handleSave(combo.color_mode, combo.sided_mode, paperSize)}
                      disabled={isSaving}
                      className="mt-2 w-full flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-blue-600/20 border border-blue-500/30 text-blue-400 text-[10px] font-semibold hover:bg-blue-600/30 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isSaving ? (
                        <span className="animate-spin w-3 h-3 border-2 border-blue-400 border-t-transparent rounded-full" />
                      ) : (
                        <Save className="w-3 h-3" />
                      )}
                      Save
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
