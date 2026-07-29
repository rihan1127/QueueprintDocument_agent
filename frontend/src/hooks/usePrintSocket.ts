import { useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";

const SOCKET_URL = (import.meta as any).env.VITE_API_BASE_URL
  ? (import.meta as any).env.VITE_API_BASE_URL.replace("/api/v1", "")
  : "http://localhost:8000";

export type JobEvent =
  | { type: "job:queued";    job_id: string; queue_position: number; estimated_wait_seconds: number }
  | { type: "job:printing";  job_id: string; printer_name: string }
  | { type: "job:completed"; job_id: string }
  | { type: "job:failed";    job_id: string; error: string };

interface UsePrintSocketOptions {
  jobIds: string[];
  shopId?: string;
  onEvent?: (event: JobEvent) => void;
}

export function usePrintSocket({ jobIds, shopId, onEvent }: UsePrintSocketOptions) {
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    if (jobIds.length === 0) return;

    const socket = io(SOCKET_URL, {
      path: "/ws/socket.io",
      transports: ["websocket", "polling"],
      reconnectionAttempts: 10,
      reconnectionDelay: 1500,
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      jobIds.forEach(id => socket.emit("subscribe_job", { job_id: id }));
      if (shopId) socket.emit("subscribe_shop", { shop_id: shopId });
    });

    socket.on("disconnect", () => setConnected(false));

    const handle = (type: JobEvent["type"]) => (data: any) => {
      onEventRef.current?.({ type, ...data } as JobEvent);
    };

    socket.on("job:queued",    handle("job:queued"));
    socket.on("job:printing",  handle("job:printing"));
    socket.on("job:completed", handle("job:completed"));
    socket.on("job:failed",    handle("job:failed"));

    return () => { socket.disconnect(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobIds.join(","), shopId]);

  return { connected };
}
