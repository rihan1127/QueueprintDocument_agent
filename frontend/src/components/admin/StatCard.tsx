import { ReactNode } from "react";
import { LucideIcon } from "lucide-react";
import AnimatedCounter from "../ui/AnimatedCounter";

interface StatCardProps {
  label: string;
  value: number;
  icon: LucideIcon;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  trend?: "up" | "down" | "neutral";
  accentColor?: "blue" | "emerald" | "amber" | "red" | "indigo" | "slate";
  delay?: number;
}

const ACCENT_STYLES = {
  blue: {
    iconBg: "bg-blue-950/50 border-blue-500/20",
    iconText: "text-blue-400",
    glow: "hover:shadow-blue-500/5",
  },
  emerald: {
    iconBg: "bg-emerald-950/50 border-emerald-500/20",
    iconText: "text-emerald-400",
    glow: "hover:shadow-emerald-500/5",
  },
  amber: {
    iconBg: "bg-amber-950/50 border-amber-500/20",
    iconText: "text-amber-400",
    glow: "hover:shadow-amber-500/5",
  },
  red: {
    iconBg: "bg-red-950/50 border-red-500/20",
    iconText: "text-red-400",
    glow: "hover:shadow-red-500/5",
  },
  indigo: {
    iconBg: "bg-indigo-950/50 border-indigo-500/20",
    iconText: "text-indigo-400",
    glow: "hover:shadow-indigo-500/5",
  },
  slate: {
    iconBg: "bg-slate-800/50 border-slate-600/20",
    iconText: "text-slate-400",
    glow: "hover:shadow-slate-500/5",
  },
};

export default function StatCard({
  label,
  value,
  icon: Icon,
  prefix = "",
  suffix = "",
  decimals = 0,
  accentColor = "blue",
  delay = 0,
}: StatCardProps) {
  const accent = ACCENT_STYLES[accentColor];

  return (
    <div
      className={`
        glass-card rounded-2xl p-5 transition-all duration-300
        hover:border-slate-700/40 hover:shadow-xl ${accent.glow}
        animate-fade-in-up group
      `}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-start justify-between">
        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">
            {label}
          </p>
          <div className="text-2xl font-bold text-slate-100">
            <AnimatedCounter
              value={value}
              prefix={prefix}
              suffix={suffix}
              decimals={decimals}
            />
          </div>
        </div>
        <div
          className={`
            w-11 h-11 rounded-xl border flex items-center justify-center
            ${accent.iconBg} ${accent.iconText}
            group-hover:scale-110 transition-transform duration-300
          `}
        >
          <Icon className="w-5 h-5" />
        </div>
      </div>
    </div>
  );
}
