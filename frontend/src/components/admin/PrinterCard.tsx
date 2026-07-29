import { Printer, Wifi, WifiOff, Settings, Trash2, Palette, FlipHorizontal2, FileText } from "lucide-react";

interface PrinterCardProps {
  id:            string;
  name:          string;
  status:        string;
  supportsColor: boolean;
  supportsDuplex:boolean;
  paperSizes:    string[];
  onEdit?:       () => void;
  onDelete?:     () => void;
  onHeartbeat?:  () => void;
}

export default function PrinterCard({
  id, name, status, supportsColor, supportsDuplex, paperSizes,
  onEdit, onDelete, onHeartbeat,
}: PrinterCardProps) {
  const isOnline  = status === "ONLINE";
  const isOffline = status === "OFFLINE";

  return (
    <div className={`bg-white rounded-2xl border transition-all duration-300 p-5 group card-hover ${
      isOnline  ? "border-yellow-200 shadow-md shadow-yellow-50" :
      isOffline ? "border-gray-200 shadow-sm" :
                  "border-gray-200 shadow-sm"
    }`}>

      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className={`w-12 h-12 rounded-xl flex items-center justify-center transition-all ${
            isOnline  ? "bg-yellow-400 text-black shadow-md shadow-yellow-300/40" :
            isOffline ? "bg-gray-100 text-gray-400" :
                        "bg-gray-100 text-gray-500"
          }`}>
            {isOnline  ? <Wifi className="w-5 h-5" /> :
             isOffline ? <WifiOff className="w-5 h-5" /> :
                         <Printer className="w-5 h-5" />}
          </div>
          <div>
            <h3 className="text-sm font-bold text-gray-900">{name}</h3>
            <p className="text-[10px] text-gray-400 font-mono mt-0.5">{id.slice(0, 8)}…</p>
          </div>
        </div>

        {/* Status badge */}
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
          isOnline  ? "bg-yellow-100 text-yellow-800" :
          isOffline ? "bg-gray-100 text-gray-500" :
                      "bg-orange-100 text-orange-700"
        }`}>
          <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? "bg-yellow-500 animate-pulse" : "bg-gray-400"}`} />
          {isOnline ? "Online" : isOffline ? "Offline" : status}
        </span>
      </div>

      {/* Capabilities */}
      <div className="flex flex-wrap gap-1.5 mb-4">
        {supportsColor && (
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-purple-50 border border-purple-100 text-purple-600 text-[10px] font-semibold">
            <Palette className="w-3 h-3" /> Color
          </span>
        )}
        {supportsDuplex && (
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-50 border border-blue-100 text-blue-600 text-[10px] font-semibold">
            <FlipHorizontal2 className="w-3 h-3" /> Duplex
          </span>
        )}
        {paperSizes.map(size => (
          <span key={size} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-gray-50 border border-gray-200 text-gray-500 text-[10px] font-semibold">
            <FileText className="w-3 h-3" /> {size}
          </span>
        ))}
      </div>

      {/* Actions */}
      <div className="flex gap-2 pt-3 border-t border-gray-100">
        <button
          onClick={onEdit}
          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-gray-500 hover:text-gray-900 hover:bg-gray-50 transition-colors"
        >
          <Settings className="w-3.5 h-3.5" /> Edit
        </button>
        {isOffline && onHeartbeat && (
          <button
            onClick={onHeartbeat}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-yellow-700 hover:bg-yellow-50 border border-yellow-200 transition-colors"
          >
            <Wifi className="w-3.5 h-3.5" /> Go Online
          </button>
        )}
        <button
          onClick={onDelete}
          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" /> Remove
        </button>
      </div>
    </div>
  );
}
