import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Store, Save, MapPin, Loader2 } from "lucide-react";
import GlowButton from "../../components/ui/GlowButton";
import QRCodeDisplay from "../../components/admin/QRCodeDisplay";
import { getShopDetails, updateShopDetails, type ShopDetails } from "../../api/client";

export default function ShopSetupPage() {
  const { shopId } = useParams();
  const [shop, setShop] = useState<ShopDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const [formName, setFormName] = useState("");
  const [formAddress, setFormAddress] = useState("");

  useEffect(() => {
    if (!shopId) return;
    getShopDetails(shopId)
      .then((data) => {
        setShop(data);
        setFormName(data.name || "");
        setFormAddress(data.address || "");
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [shopId]);

  const handleSave = async () => {
    if (!shopId) return;
    setSaving(true);
    try {
      const updated = await updateShopDetails(shopId, {
        name: formName,
        address: formAddress,
      });
      setShop((prev) => (prev ? { ...prev, ...updated } : prev));
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-4xl">
      {/* Header */}
      <div className="animate-fade-in-up">
        <h1 className="text-2xl font-bold text-slate-100">Shop Setup</h1>
        <p className="text-sm text-slate-400 mt-1">Configure your shop details and generate QR codes for customers</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Shop Details Form */}
        <div className="glass-card rounded-2xl p-6 animate-fade-in-up" style={{ animationDelay: "100ms" }}>
          <div className="flex items-center gap-2 mb-5">
            <Store className="w-5 h-5 text-blue-400" />
            <h2 className="text-sm font-bold text-slate-200">Shop Details</h2>
          </div>

          <div className="space-y-4">
            {/* Shop Code (read-only) */}
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Shop Code</label>
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 flex items-center justify-between">
                <span className="text-lg font-mono font-bold gradient-text tracking-widest">
                  {shop?.shop_code}
                </span>
                <span className="text-[10px] text-slate-500 bg-slate-800 px-2 py-0.5 rounded-md">Auto-generated</span>
              </div>
            </div>

            {/* Shop Name */}
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Shop Name</label>
              <input
                type="text"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g. Quick Print Center"
                className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition-all"
              />
            </div>

            {/* Address */}
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                <MapPin className="w-3 h-3 inline mr-1" />
                Address
              </label>
              <textarea
                value={formAddress}
                onChange={(e) => setFormAddress(e.target.value)}
                placeholder="Shop address..."
                rows={3}
                className="w-full bg-slate-950/60 border border-slate-800 rounded-xl px-4 py-3 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition-all resize-none"
              />
            </div>

            {/* Save Button */}
            <GlowButton
              onClick={handleSave}
              loading={saving}
              variant={saved ? "emerald" : "blue"}
              size="lg"
              className="w-full"
            >
              {saved ? (
                <>✓ Saved!</>
              ) : (
                <>
                  <Save className="w-4 h-4" /> Save Changes
                </>
              )}
            </GlowButton>
          </div>

          {/* Shop Info */}
          {shop?.created_at && (
            <div className="mt-4 pt-4 border-t border-slate-800/50">
              <p className="text-[10px] text-slate-500">
                Created: {new Date(shop.created_at).toLocaleDateString("en-IN", {
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                })}
              </p>
            </div>
          )}
        </div>

        {/* QR Code Panel */}
        <div className="animate-fade-in-up" style={{ animationDelay: "200ms" }}>
          {shop && (
            <QRCodeDisplay shopCode={shop.shop_code} shopName={shop.name} />
          )}

          {/* How It Works */}
          <div className="glass-card rounded-2xl p-6 mt-6">
            <h3 className="text-sm font-bold text-slate-200 mb-3">How It Works</h3>
            <div className="space-y-3">
              {[
                { step: "1", text: "Print & display the QR code at your shop" },
                { step: "2", text: "Customer scans → redirected to upload page" },
                { step: "3", text: "Customer uploads PDF & selects print options" },
                { step: "4", text: "Job enters queue → prints on available printer" },
              ].map((item) => (
                <div key={item.step} className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 text-[10px] font-bold shrink-0">
                    {item.step}
                  </div>
                  <p className="text-xs text-slate-400 pt-0.5">{item.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
