import { useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Download, Copy, Check, QrCode } from "lucide-react";
import { useState } from "react";

interface QRCodeDisplayProps {
  shopCode: string;
  shopName?: string;
}

export default function QRCodeDisplay({ shopCode, shopName }: QRCodeDisplayProps) {
  const [copied, setCopied] = useState(false);
  const qrRef = useRef<HTMLDivElement>(null);

  const printUrl = `${window.location.origin}/print/${shopCode}`;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(printUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const svg = qrRef.current?.querySelector("svg");
    if (!svg) return;

    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const img = new Image();

    img.onload = () => {
      canvas.width = 512;
      canvas.height = 512;
      if (ctx) {
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, 512, 512);
        ctx.drawImage(img, 56, 56, 400, 400);
        // Add shop name text
        if (shopName) {
          ctx.fillStyle = "#1e293b";
          ctx.font = "bold 24px Inter, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(shopName, 256, 490);
        }
        const link = document.createElement("a");
        link.download = `printflow-qr-${shopCode}.png`;
        link.href = canvas.toDataURL("image/png");
        link.click();
      }
    };

    img.src = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svgData)));
  };

  return (
    <div className="glass-card rounded-2xl p-6 animate-scale-in">
      <div className="flex items-center gap-2 mb-4">
        <QrCode className="w-5 h-5 text-blue-400" />
        <h3 className="text-sm font-bold text-slate-200">Shop QR Code</h3>
      </div>

      <p className="text-xs text-slate-400 mb-5">
        Customers scan this QR code to instantly upload & print documents at your shop.
      </p>

      {/* QR Code */}
      <div className="flex justify-center mb-5">
        <div
          ref={qrRef}
          className="qr-container animate-float"
          style={{ animationDuration: "4s" }}
        >
          <QRCodeSVG
            value={printUrl}
            size={200}
            level="H"
            bgColor="#ffffff"
            fgColor="#0f172a"
            includeMargin={false}
          />
        </div>
      </div>

      {/* URL Display */}
      <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-3 mb-4">
        <p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold mb-1">
          Customer Link
        </p>
        <p className="text-xs text-blue-400 font-mono break-all">{printUrl}</p>
      </div>

      {/* Actions */}
      <div className="flex gap-2">
        <button
          onClick={handleCopy}
          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold bg-slate-800/60 border border-slate-700/50 text-slate-300 hover:bg-slate-700/60 transition-all cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-emerald-400">Copied!</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" /> Copy Link
            </>
          )}
        </button>
        <button
          onClick={handleDownload}
          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-500/20 hover:from-blue-500 hover:to-indigo-500 transition-all cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> Download PNG
        </button>
      </div>
    </div>
  );
}
