import { createRoot } from "react-dom/client";
import { useCallback, useRef, useState } from "react";
import { useSignaling } from "./hooks/useSignaling";
import { useWebRTC } from "./hooks/useWebRTC";
import { ConnectionStatus } from "./components/ConnectionStatus";
import { ScreenPreview } from "./components/ScreenPreview";
import { AudioControls } from "./components/AudioControls";
import { TextEditor } from "./components/TextEditor";

const SERVER_URL = localStorage.getItem("det_server") ?? "wss://188.166.217.16:8765";
const ROOM = localStorage.getItem("det_room") ?? "MYROOM";

function App() {
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [audioStream, setAudioStream] = useState<MediaStream | null>(null);
  const [showConfig, setShowConfig] = useState(false);
  const [serverUrl, setServerUrl] = useState(SERVER_URL);
  const [room, setRoom] = useState(ROOM);

  const handleRemoteStream = useCallback((stream: MediaStream) => {
    console.log("[Sender] Got remote stream, tracks:", stream.getTracks().map(t => `${t.kind}:${t.label}`));
    setRemoteStream(stream);
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length > 0) {
      const audio = new MediaStream(audioTracks);
      setAudioStream(audio);
    }
  }, []);

  // Use ref to break circular dependency between useSignaling and useWebRTC
  const handleSignalingRef = useRef<(msg: any) => void>(() => {});

  const { status, send: sendSignaling } = useSignaling({
    serverUrl,
    room,
    role: "sender",
    onMessage: (msg) => {
      console.log("[Sender] WS message:", msg.type, "handleSignaling set:", handleSignalingRef.current !== (() => {}));
      handleSignalingRef.current(msg);
    },
  });

  const { handleSignaling, sendData } = useWebRTC({
    sendSignaling,
    onRemoteStream: handleRemoteStream,
  });

  // Keep ref in sync
  handleSignalingRef.current = handleSignaling;

  const handleSendText = useCallback((text: string) => {
    sendData({ type: "text", content: text });
  }, [sendData]);

  const handleSendSettings = useCallback((settings: any) => {
    sendData({ type: "settings", settings });
  }, [sendData]);

  const handleClear = useCallback(() => {
    sendData({ type: "clear" });
  }, [sendData]);

  const handleSaveConfig = useCallback(() => {
    localStorage.setItem("det_server", serverUrl);
    localStorage.setItem("det_room", room);
    setShowConfig(false);
    window.location.reload();
  }, [serverUrl, room]);

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      {/* Header */}
      <div style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        background: "#2a2a2a",
        borderBottom: "1px solid #3a3a3a",
      }}>
        <ConnectionStatus status={status} />
        <button
          onClick={() => setShowConfig(!showConfig)}
          style={{
            background: "transparent",
            color: "#888",
            border: "none",
            padding: "8px 16px",
            cursor: "pointer",
            fontSize: 18,
          }}
          title="Settings"
        >
          &#9881;
        </button>
      </div>

      {/* Config panel */}
      {showConfig && (
        <div style={{
          padding: 16,
          background: "#333",
          display: "flex",
          gap: 12,
          alignItems: "center",
          borderBottom: "1px solid #3a3a3a",
        }}>
          <label style={{ color: "#aaa", fontSize: 12 }}>
            Server
            <input
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              style={configInputStyle}
              placeholder="ws://host:8765"
            />
          </label>
          <label style={{ color: "#aaa", fontSize: 12 }}>
            Room
            <input
              value={room}
              onChange={(e) => setRoom(e.target.value)}
              style={configInputStyle}
              placeholder="MYROOM"
            />
          </label>
          <button onClick={handleSaveConfig} style={saveBtnStyle}>
            Save & Reconnect
          </button>
        </div>
      )}

      {/* Screen preview */}
      <ScreenPreview stream={remoteStream} />

      {/* Audio controls */}
      <AudioControls stream={audioStream} />

      {/* Text editor + overlay controls */}
      <TextEditor
        onSendText={handleSendText}
        onSendSettings={handleSendSettings}
        onClear={handleClear}
      />
    </div>
  );
}

const configInputStyle: React.CSSProperties = {
  display: "block",
  marginTop: 4,
  background: "#222",
  color: "#ddd",
  border: "1px solid #555",
  borderRadius: 3,
  padding: "4px 8px",
  fontSize: 13,
  width: 250,
};

const saveBtnStyle: React.CSSProperties = {
  background: "#2a82da",
  color: "#fff",
  border: "none",
  borderRadius: 4,
  padding: "6px 16px",
  cursor: "pointer",
  fontSize: 12,
  alignSelf: "flex-end",
};

const root = createRoot(document.getElementById("root")!);
root.render(<App />);
