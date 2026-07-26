import { NavLink, useParams } from "react-router-dom";
import {
  LayoutDashboard,
  Store,
  Printer,
  DollarSign,
  ListOrdered,
  ChevronLeft,
  ChevronRight,
  Zap,
} from "lucide-react";
import { useState } from "react";

const NAV_ITEMS = [
  { path: "dashboard", icon: LayoutDashboard, label: "Dashboard" },
  { path: "setup", icon: Store, label: "Shop Setup" },
  { path: "printers", icon: Printer, label: "Printers" },
  { path: "pricing", icon: DollarSign, label: "Pricing" },
  { path: "queue", icon: ListOrdered, label: "Print Queue" },
];

export default function Sidebar() {
  const { shopId } = useParams();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside
      className={`
        fixed left-0 top-0 h-full z-40 flex flex-col
        glass transition-all duration-300 ease-in-out
        ${collapsed ? "w-[72px]" : "w-[240px]"}
      `}
    >
      {/* Logo */}
      <div className="p-4 flex items-center gap-3 border-b border-slate-800/50">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shrink-0 glow-blue">
          <Zap className="w-5 h-5 text-white" />
        </div>
        {!collapsed && (
          <div className="animate-fade-in-down">
            <h1 className="text-sm font-bold gradient-text">PrintFlow AI</h1>
            <p className="text-[10px] text-slate-500">Admin Panel</p>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-4 px-3 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.path}
            to={`/admin/${shopId}/${item.path}`}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 group
              ${
                isActive
                  ? "bg-blue-500/10 text-blue-400 border border-blue-500/20 glow-blue"
                  : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 border border-transparent"
              }`
            }
          >
            <item.icon className="w-5 h-5 shrink-0 group-hover:scale-110 transition-transform" />
            {!collapsed && <span>{item.label}</span>}
          </NavLink>
        ))}
      </nav>

      {/* Collapse Toggle */}
      <div className="p-3 border-t border-slate-800/50">
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs text-slate-500 hover:text-slate-300 hover:bg-slate-800/50 transition-colors cursor-pointer"
        >
          {collapsed ? (
            <ChevronRight className="w-4 h-4" />
          ) : (
            <>
              <ChevronLeft className="w-4 h-4" />
              <span>Collapse</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
