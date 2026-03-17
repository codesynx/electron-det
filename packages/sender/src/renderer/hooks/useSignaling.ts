import { useCallback, useEffect, useRef, useState } from "react";

export type ConnectionStatus = "disconnected" | "connecting" | "waiting" | "online" | "peer_left";

interface UseSignalingOptions {
  serverUrl: string;
  room: string;
  role: "sender" | "receiver";
  onMessage: (msg: any) => void;
}

export function useSignaling({ serverUrl, room, role, onMessage }: UseSignalingOptions) {
  const wsRef = useRef<WebSocket | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>("disconnected");
  const reconnectTimer = useRef<ReturnType<typeof setTimeout>>();
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    setStatus("connecting");
    const ws = new WebSocket(serverUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: "join", room, role }));
    };

    ws.onmessage = (ev) => {
      let msg: any;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }

      switch (msg.type) {
        case "joined":
          setStatus(msg.peer_online ? "online" : "waiting");
          break;
        case "peer_joined":
          setStatus("online");
          break;
        case "peer_left":
          setStatus("peer_left");
          break;
        case "error":
          console.error("[Signaling]", msg.msg);
          break;
      }

      onMessageRef.current(msg);
    };

    ws.onclose = () => {
      setStatus("disconnected");
      wsRef.current = null;
      // Reconnect after 3s
      reconnectTimer.current = setTimeout(connect, 3000);
    };

    ws.onerror = () => {
      ws.close();
    };
  }, [serverUrl, room, role]);

  const send = useCallback((data: object) => {
    const ws = wsRef.current;
    const isOpen = ws?.readyState === WebSocket.OPEN;
    console.log("[Signaling] send() called, type:", (data as any).type, "ws exists:", !!ws, "readyState:", ws?.readyState, "OPEN:", isOpen);
    if (isOpen) {
      ws!.send(JSON.stringify(data));
      console.log("[Signaling] Message sent:", (data as any).type);
    } else {
      console.error("[Signaling] CANNOT SEND — WebSocket not open!");
    }
  }, []);

  const sendRaw = useCallback((data: string | ArrayBuffer) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(data);
    }
  }, []);

  useEffect(() => {
    connect();
    return () => {
      clearTimeout(reconnectTimer.current);
      wsRef.current?.close();
    };
  }, [connect]);

  return { status, send, sendRaw };
}
