import { Outlet, useParams, useNavigate, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Sidebar from "./Sidebar";
import { LogOut } from "lucide-react";

export default function AdminLayout() {
  const { shopId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      navigate("/login", { replace: true });
      return;
    }
    // If navigating to /admin/:shopId without a sub-path, redirect to dashboard
    if (location.pathname === `/admin/${shopId}` || location.pathname === `/admin/${shopId}/`) {
      navigate(`/admin/${shopId}/dashboard`, { replace: true });
    }
  }, [location.pathname, shopId, navigate]);

  const handleLogout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    navigate("/login");
  };

  return (
    <div className="min-h-screen bg-slate-950">
      <Sidebar />

      {/* Main Content */}
      <div className="transition-all duration-300 ml-[240px]">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 glass border-b border-slate-800/50">
          <div className="flex items-center justify-between px-6 py-3">
            <div>
              <p className="text-xs text-slate-500">Shop ID</p>
              <p className="text-sm font-semibold text-slate-300 font-mono">{shopId}</p>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 px-3 py-1.5 text-xs text-slate-400 hover:text-red-400 hover:bg-red-950/20 rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </button>
          </div>
        </header>

        {/* Page Content with Animation */}
        <main className="p-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
