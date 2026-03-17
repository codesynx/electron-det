import { useCallback, useRef, useEffect, useState } from "react";

interface AudioControlsProps {
  stream: MediaStream | null;
}

export function AudioControls({ stream }: AudioControlsProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [volume, setVolume] = useState(80);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.autoplay = true;
    }
    const el = audioRef.current;
    if (stream) {
      el.srcObject = stream;
      el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [stream]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = muted ? 0 : volume / 100;
    }
  }, [volume, muted]);

  const handleVolume = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setVolume(Number(e.target.value));
  }, []);

  return (
    <div style={{
      display: "flex",
      alignItems: "center",
      gap: 12,
      padding: "8px 16px",
      background: "#2a2a2a",
      borderTop: "1px solid #3a3a3a",
    }}>
      <button
        onClick={() => setMuted(!muted)}
        style={{
          background: muted ? "#aa3333" : "#444",
          color: "#ddd",
          border: "none",
          borderRadius: 4,
          padding: "4px 12px",
          cursor: "pointer",
          fontSize: 12,
        }}
      >
        {muted ? "Muted" : "Mute"}
      </button>
      <input
        type="range"
        min={0}
        max={100}
        value={volume}
        onChange={handleVolume}
        style={{ flex: 1, maxWidth: 200 }}
      />
      <span style={{ color: "#aaa", fontSize: 12, minWidth: 35 }}>{volume}%</span>
    </div>
  );
}
