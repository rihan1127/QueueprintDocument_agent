import { Routes, Route, Navigate } from "react-router-dom";

import CustomerUploadPage from "./pages/CustomerUploadPage";
import JobStatusPage from "./pages/JobStatusPage";
import LoginPage from "./pages/LoginPage";

// Admin
import AdminLayout from "./components/admin/AdminLayout";
import DashboardPage from "./pages/admin/DashboardPage";
import ShopSetupPage from "./pages/admin/ShopSetupPage";
import PrinterManagementPage from "./pages/admin/PrinterManagementPage";
import PricingPage from "./pages/admin/PricingPage";
import QueuePage from "./pages/admin/QueuePage";

export default function App() {
  return (
    <Routes>
      {/* Public */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/print/:shopCode" element={<CustomerUploadPage />} />
      <Route path="/jobs/:jobId" element={<JobStatusPage />} />

      {/* Admin with sidebar layout */}
      <Route path="/admin/:shopId" element={<AdminLayout />}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="setup" element={<ShopSetupPage />} />
        <Route path="printers" element={<PrinterManagementPage />} />
        <Route path="pricing" element={<PricingPage />} />
        <Route path="queue" element={<QueuePage />} />
      </Route>

      {/* Fallback */}
      <Route path="/" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
