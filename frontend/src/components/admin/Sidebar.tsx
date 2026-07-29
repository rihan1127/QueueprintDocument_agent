import { NavLink, useParams } from "react-router-dom";
import {
  LayoutDashboard, Store, Printer,
  DollarSign, ListOrdered, ChevronLeft, ChevronRight, Zap,
} from "lucide-react";
import { useState } from "react";

const NAV_ITEMS = [
  { path: "dashboard", icon: LayoutDashboard, label: "Dashboard" },
  { path: "setup",     icon: Store,           label: "Shop Setup" },
  { path: "printers",  icon: Printer,         label: "Printers" },
  { path: "pricing",   icon: DollarSign,      label: "Pricing" },
  { path: "queue",     icon: ListOrdered,     label: "Print Queue" },
];

export default function Sidebar() {
  const { shopId }    = useParams();
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside className={`fixed left-0 top-0 h-full z-40 flex flex-col bg-white border-r border-yellow-100 shadow-sm transition-all duration-300 ease-in-out ${collapsed ? "w-[72px]" : "w-[240px]"}`}>

      {/* Logo */}
      <div className="p-4 flex items-center gap-3 border-b border-yellow-100">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-yellow-400 to-amber-500 flex items-center justify-center shrink-0 shadow-md shadow-yellow-300/40">
          <Zap className="w-5 h-5 text-black" />
        </div>
        {!collapsed && (
          <div className="animate-fade-in-down overflow-hidden">
            <h1 className="text-sm font-black text-gray-900">PrintFlow <span className="gradient-text">AI</span></h1>
            <p className="text-[10px] text-gray-400 font-medium">Admin Panel</p>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 py-4 px-2.5 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map(item => (
          <NavLink
            key={item.path}
            to={`/admin/${shopId}/${item.path}`}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 group ${
                isActive
                  ? "bg-yellow-400 text-black shadow-md shadow-yellow-300/40"
                  : "text-gray-500 hover:text-gray-900 hover:bg-yellow-50"
              }`
            }
          >
            <item.icon className="w-4.5 h-4.5 shrink-0 group-hover:scale-110 transition-transform" />
            {!collapsed && <span>{item.label}</span>}
          </NavLink>
        ))}
      </nav>

      {/* Collapse */}
      <div className="p-2.5 border-t border-yellow-100">
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs text-gray-400 hover:text-gray-700 hover:bg-yellow-50 transition-colors"
        >
          {collapsed
            ? <ChevronRight className="w-4 h-4" />
            : <><ChevronLeft className="w-4 h-4" /><span>Collapse</span></>
          }
        </button>
      </div>
    </aside>
  );
}
