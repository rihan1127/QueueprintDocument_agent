import { ReactNode, useState } from "react";

interface GlowButtonProps {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: "blue" | "emerald" | "amber" | "red";
  size?: "sm" | "md" | "lg";
  className?: string;
  type?: "button" | "submit";
}

const VARIANT_CLASSES = {
  blue: "from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-blue-500/25",
  emerald: "from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 shadow-emerald-500/25",
  amber: "from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 shadow-amber-500/25",
  red: "from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 shadow-red-500/25",
};

const SIZE_CLASSES = {
  sm: "px-3 py-1.5 text-xs rounded-lg gap-1.5",
  md: "px-5 py-2.5 text-sm rounded-xl gap-2",
  lg: "px-6 py-3.5 text-base rounded-2xl gap-2.5",
};

export default function GlowButton({
  children,
  onClick,
  disabled = false,
  loading = false,
  variant = "blue",
  size = "md",
  className = "",
  type = "button",
}: GlowButtonProps) {
  const [ripple, setRipple] = useState<{ x: number; y: number } | null>(null);

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (disabled || loading) return;

    const rect = e.currentTarget.getBoundingClientRect();
    setRipple({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    setTimeout(() => setRipple(null), 600);

    onClick?.();
  };

  return (
    <button
      type={type}
      onClick={handleClick}
      disabled={disabled || loading}
      className={`
        relative overflow-hidden font-semibold text-white 
        bg-gradient-to-r ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]}
        flex items-center justify-center
        shadow-lg transition-all duration-200 
        active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed
        cursor-pointer
        ${className}
      `}
    >
      {loading && (
        <svg className="animate-spin w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      )}
      {children}
      {ripple && (
        <span
          className="absolute bg-white/30 rounded-full pointer-events-none"
          style={{
            left: ripple.x - 5,
            top: ripple.y - 5,
            width: 10,
            height: 10,
            animation: "ripple 0.6s ease-out forwards",
          }}
        />
      )}
    </button>
  );
}
