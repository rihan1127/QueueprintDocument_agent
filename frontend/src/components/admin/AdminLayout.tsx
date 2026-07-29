import { Outlet, useParams, useNavigate, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Sidebar from "./Sidebar";
import { LogOut } from "lucide-react";

export default function AdminLayout() {
  const { shopId } = useParams();
  const navigate   = useNavigate();
  const location   = useLocation();

  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (!token) { navigate("/login", { replace: true }); return; }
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
    <div className="min-h-screen bg-[#f5f5f7]">
      <Sidebar />

      <div className="transition-all duration-300 ml-[240px]">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-yellow-100 shadow-sm shadow-yellow-50">
          <div className="flex items-center justify-between px-6 py-3">
            <div>
              <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Shop ID</p>
              <p className="text-sm font-bold text-gray-800 font-mono">{shopId}</p>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-gray-500 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" /> Logout
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="p-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
