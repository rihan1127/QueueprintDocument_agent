import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Plus, Printer, Loader2 } from "lucide-react";
import PrinterCard from "../../components/admin/PrinterCard";
import GlowButton from "../../components/ui/GlowButton";
import Modal from "../../components/ui/Modal";
import { listPrinters, addPrinter, updatePrinter, deletePrinter, sendPrinterHeartbeat, type PrinterInfo } from "../../api/client";

interface PrinterFormState {
  name: string;
  supports_color: boolean;
  supports_duplex: boolean;
  paper_sizes: string[];
  is_large_format: boolean;
}

const EMPTY_FORM: PrinterFormState = {
  name: "",
  supports_color: false,
  supports_duplex: false,
  paper_sizes: ["A4"],
  is_large_format: false,
};

const AVAILABLE_PAPER_SIZES = ["A4", "A3", "Legal", "Letter"];

export default function PrinterManagementPage() {
  const { shopId } = useParams();
  const [printers, setPrinters] = useState<PrinterInfo[]>([]);
  const [loading, setLoading] = useState(true);

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingPrinter, setEditingPrinter] = useState<PrinterInfo | null>(null);
  const [form, setForm] = useState<PrinterFormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  const fetchPrinters = async () => {
    if (!shopId) return;
    try {
      const data = await listPrinters(shopId);
      setPrinters(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPrinters();
  }, [shopId]);

  const openAdd = () => {
    setForm(EMPTY_FORM);
    setEditingPrinter(null);
    setShowAddModal(true);
  };

  const openEdit = (printer: PrinterInfo) => {
    setForm({
      name: printer.name,
      supports_color: printer.supports_color,
      supports_duplex: printer.supports_duplex,
      paper_sizes: printer.paper_sizes,
      is_large_format: false,
    });
    setEditingPrinter(printer);
    setShowAddModal(true);
  };

  const handleSubmit = async () => {
    if (!shopId || !form.name.trim()) return;
    setSubmitting(true);
    try {
      if (editingPrinter) {
        await updatePrinter(shopId, editingPrinter.id, form);
      } else {
        await addPrinter(shopId, form);
      }
      setShowAddModal(false);
      await fetchPrinters();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (printerId: string) => {
    if (!shopId) return;
    setDeleting(printerId);
    try {
      await deletePrinter(shopId, printerId);
      await fetchPrinters();
    } finally {
      setDeleting(null);
    }
  };

  const handleHeartbeat = async (printerId: string) => {
    try {
      await sendPrinterHeartbeat(printerId);
      await fetchPrinters();
    } catch (err) {
      console.error("Failed to send heartbeat:", err);
    }
  };

  const togglePaperSize = (size: string) => {
    setForm((prev) => ({
      ...prev,
      paper_sizes: prev.paper_sizes.includes(size)
        ? prev.paper_sizes.filter((s) => s !== size)
        : [...prev.paper_sizes, size],
    }));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between animate-fade-in-up">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Printers</h1>
          <p className="text-sm text-slate-400 mt-1">
            Manage your shop's printers and their capabilities
          </p>
        </div>
        <GlowButton onClick={openAdd} variant="blue" size="md">
          <Plus className="w-4 h-4" /> Add Printer
        </GlowButton>
      </div>

      {/* Connection Guide */}
      <div className="glass-card rounded-2xl p-5 animate-fade-in-up border-blue-500/10" style={{ animationDelay: "100ms" }}>
        <h3 className="text-xs font-bold text-blue-400 uppercase tracking-wider mb-2">
          🔗 Cloud Connection
        </h3>
        <p className="text-xs text-slate-400 leading-relaxed">
          Each printer connects to PrintFlow via a local agent running on the machine connected to the printer.
          The agent sends heartbeats to keep status updated. Configure your printer here, then install the
          <span className="text-blue-400 font-semibold"> PrintFlow Agent </span>
          on the print server to bring it online.
        </p>
      </div>

      {/* Printer Grid */}
      {printers.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center animate-fade-in-up" style={{ animationDelay: "200ms" }}>
          <Printer className="w-12 h-12 text-slate-600 mx-auto mb-3 animate-float" />
          <h3 className="text-lg font-bold text-slate-300 mb-1">No Printers Yet</h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Add your first printer to start accepting print jobs from customers.
          </p>
          <GlowButton onClick={openAdd} variant="blue" size="md" className="mt-4 mx-auto">
            <Plus className="w-4 h-4" /> Add Your First Printer
          </GlowButton>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 stagger-children">
          {printers.map((printer) => (
            <PrinterCard
              key={printer.id}
              id={printer.id}
              name={printer.name}
              status={printer.status}
              supportsColor={printer.supports_color}
              supportsDuplex={printer.supports_duplex}
              paperSizes={printer.paper_sizes}
              onEdit={() => openEdit(printer)}
              onDelete={() => handleDelete(printer.id)}
              onHeartbeat={() => handleHeartbeat(printer.id)}
            />
          ))}
        </div>
      )}

      {/* Add/Edit Modal */}
      <Modal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        title={editingPrinter ? "Edit Printer" : "Add Printer"}
      >
        <div className="space-y-5">
          {/* Name */}
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Printer Name</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g. HP LaserJet Pro"
              className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500/50 transition-all"
            />
          </div>

          {/* Capabilities Toggles */}
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => setForm((f) => ({ ...f, supports_color: !f.supports_color }))}
              className={`
                p-4 rounded-xl border text-left transition-all cursor-pointer
                ${form.supports_color
                  ? "bg-violet-950/30 border-violet-500/30 text-violet-300"
                  : "bg-slate-950/40 border-slate-800 text-slate-400"
                }
              `}
            >
              <p className="text-sm font-semibold">🎨 Color</p>
              <p className="text-[10px] mt-0.5 opacity-60">Supports color printing</p>
            </button>
            <button
              onClick={() => setForm((f) => ({ ...f, supports_duplex: !f.supports_duplex }))}
              className={`
                p-4 rounded-xl border text-left transition-all cursor-pointer
                ${form.supports_duplex
                  ? "bg-cyan-950/30 border-cyan-500/30 text-cyan-300"
                  : "bg-slate-950/40 border-slate-800 text-slate-400"
                }
              `}
            >
              <p className="text-sm font-semibold">📋 Duplex</p>
              <p className="text-[10px] mt-0.5 opacity-60">Both-side printing</p>
            </button>
          </div>

          {/* Paper Sizes */}
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-2">Paper Sizes</label>
            <div className="flex flex-wrap gap-2">
              {AVAILABLE_PAPER_SIZES.map((size) => (
                <button
                  key={size}
                  onClick={() => togglePaperSize(size)}
                  className={`
                    px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer
                    ${form.paper_sizes.includes(size)
                      ? "bg-blue-950/30 border-blue-500/30 text-blue-300"
                      : "bg-slate-950/40 border-slate-800 text-slate-500 hover:text-slate-300"
                    }
                  `}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>

          {/* Submit */}
          <GlowButton
            onClick={handleSubmit}
            loading={submitting}
            variant="blue"
            size="lg"
            className="w-full"
          >
            {editingPrinter ? "Update Printer" : "Add Printer"}
          </GlowButton>
        </div>
      </Modal>
    </div>
  );
}
