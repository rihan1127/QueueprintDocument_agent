import { ReactNode } from "react";

interface BadgeProps {
  children: ReactNode;
  variant: "online" | "offline" | "busy" | "maintenance" | "info" | "success" | "warning" | "error";
  pulse?: boolean;
  dot?: boolean;
  className?: string;
}

const VARIANT_STYLES = {
  online: "bg-emerald-950/50 border-emerald-500/30 text-emerald-400",
  offline: "bg-red-950/50 border-red-500/30 text-red-400",
  busy: "bg-amber-950/50 border-amber-500/30 text-amber-400",
  maintenance: "bg-slate-800 border-slate-600/30 text-slate-400",
  info: "bg-blue-950/50 border-blue-500/30 text-blue-400",
  success: "bg-emerald-950/50 border-emerald-500/30 text-emerald-400",
  warning: "bg-amber-950/50 border-amber-500/30 text-amber-400",
  error: "bg-red-950/50 border-red-500/30 text-red-400",
};

const DOT_COLORS = {
  online: "bg-emerald-400",
  offline: "bg-red-400",
  busy: "bg-amber-400",
  maintenance: "bg-slate-400",
  info: "bg-blue-400",
  success: "bg-emerald-400",
  warning: "bg-amber-400",
  error: "bg-red-400",
};

export default function Badge({
  children,
  variant,
  pulse = false,
  dot = false,
  className = "",
}: BadgeProps) {
  return (
    <span
      className={`
        inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border
        ${VARIANT_STYLES[variant]}
        ${className}
      `}
    >
      {dot && (
        <span className="relative flex h-2 w-2">
          {pulse && (
            <span
              className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${DOT_COLORS[variant]}`}
              style={{ animation: "dotPulse 1.5s ease-in-out infinite" }}
            />
          )}
          <span className={`relative inline-flex rounded-full h-2 w-2 ${DOT_COLORS[variant]}`} />
        </span>
      )}
      {children}
    </span>
  );
}
