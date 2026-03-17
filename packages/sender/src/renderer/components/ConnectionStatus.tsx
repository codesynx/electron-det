import type { ConnectionStatus as Status } from "../hooks/useSignaling";

const STATUS_CONFIG: Record<Status, { label: string; color: string }> = {
  disconnected: { label: "Disconnected", color: "#ff4444" },
  connecting: { label: "Connecting...", color: "#ffcc00" },
  waiting: { label: "Waiting for receiver...", color: "#ffcc00" },
  online: { label: "Receiver is ONLINE", color: "#66ff66" },
  peer_left: { label: "Receiver went OFFLINE", color: "#ff6666" },
};

export function ConnectionStatus({ status }: { status: Status }) {
  const cfg = STATUS_CONFIG[status];
  return (
    <div style={{
      padding: "8px 16px",
      background: "#2a2a2a",
      borderBottom: "1px solid #3a3a3a",
      fontWeight: "bold",
      fontSize: 13,
      color: cfg.color,
    }}>
      {cfg.label}
    </div>
  );
}
