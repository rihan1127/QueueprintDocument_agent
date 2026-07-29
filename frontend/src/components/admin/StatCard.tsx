import { LucideIcon } from "lucide-react";
import AnimatedCounter from "../ui/AnimatedCounter";

interface StatCardProps {
  label:       string;
  value:       number;
  icon:        LucideIcon;
  prefix?:     string;
  suffix?:     string;
  decimals?:   number;
  accentColor?: "yellow" | "black" | "green" | "red" | "blue" | "emerald" | "amber" | "indigo" | "slate";
  delay?:      number;
}

const ACCENT: Record<string, { iconBg: string; iconText: string; bar: string }> = {
  yellow:  { iconBg: "bg-yellow-50 border-yellow-200",   iconText: "text-yellow-600",  bar: "bg-yellow-400" },
  black:   { iconBg: "bg-gray-100 border-gray-200",      iconText: "text-gray-800",    bar: "bg-gray-800"   },
  green:   { iconBg: "bg-green-50 border-green-200",     iconText: "text-green-600",   bar: "bg-green-500"  },
  red:     { iconBg: "bg-red-50 border-red-200",         iconText: "text-red-500",     bar: "bg-red-500"    },
  blue:    { iconBg: "bg-yellow-50 border-yellow-200",   iconText: "text-yellow-600",  bar: "bg-yellow-400" },
  emerald: { iconBg: "bg-green-50 border-green-200",     iconText: "text-green-600",   bar: "bg-green-500"  },
  amber:   { iconBg: "bg-yellow-50 border-yellow-200",   iconText: "text-amber-600",   bar: "bg-amber-400"  },
  indigo:  { iconBg: "bg-gray-100 border-gray-200",      iconText: "text-gray-700",    bar: "bg-gray-700"   },
  slate:   { iconBg: "bg-gray-50 border-gray-200",       iconText: "text-gray-500",    bar: "bg-gray-400"   },
};

export default function StatCard({
  label, value, icon: Icon,
  prefix = "", suffix = "", decimals = 0,
  accentColor = "yellow", delay = 0,
}: StatCardProps) {
  const a = ACCENT[accentColor] ?? ACCENT.yellow;

  return (
    <div
      className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm hover:shadow-md hover:border-yellow-200 transition-all duration-300 animate-fade-in-up group card-hover"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-start justify-between">
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">{label}</p>
          <div className="text-2xl font-black text-gray-900">
            <AnimatedCounter value={value} prefix={prefix} suffix={suffix} decimals={decimals} />
          </div>
        </div>
        <div className={`w-11 h-11 rounded-xl border flex items-center justify-center group-hover:scale-110 transition-transform duration-300 ${a.iconBg} ${a.iconText}`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
      {/* accent bar */}
      <div className={`mt-4 h-1 rounded-full ${a.bar} opacity-30`} />
    </div>
  );
}
