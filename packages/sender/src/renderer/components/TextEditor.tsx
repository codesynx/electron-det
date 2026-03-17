import { useCallback, useEffect, useRef, useState } from "react";

interface TextEditorProps {
  onSendText: (text: string) => void;
  onSendSettings: (settings: OverlaySettings) => void;
  onClear: () => void;
}

interface OverlaySettings {
  fontSize: number;
  fontFamily: string;
  color: string;
  opacity: number;
}

export function TextEditor({ onSendText, onSendSettings, onClear }: TextEditorProps) {
  const [text, setText] = useState("");
  const [fontSize, setFontSize] = useState(48);
  const [fontFamily, setFontFamily] = useState("Arial");
  const [color, setColor] = useState("#ffffff");
  const [opacity, setOpacity] = useState(100);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  // Debounced text send
  useEffect(() => {
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      onSendText(text);
    }, 300);
    return () => clearTimeout(debounceRef.current);
  }, [text, onSendText]);

  // Send settings on change
  useEffect(() => {
    onSendSettings({ fontSize, fontFamily, color, opacity: opacity / 100 });
  }, [fontSize, fontFamily, color, opacity, onSendSettings]);

  const handleClear = useCallback(() => {
    setText("");
    onClear();
  }, [onClear]);

  const handleLoadFile = useCallback(async () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".txt";
    input.onchange = async () => {
      const file = input.files?.[0];
      if (file) {
        const content = await file.text();
        setText(content);
      }
    };
    input.click();
  }, []);

  return (
    <div style={{
      display: "flex",
      flexDirection: "column",
      gap: 8,
      padding: 16,
      background: "#252525",
      borderTop: "1px solid #3a3a3a",
      maxHeight: "40%",
    }}>
      {/* Controls row */}
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <label style={labelStyle}>
          Font
          <select
            value={fontFamily}
            onChange={(e) => setFontFamily(e.target.value)}
            style={inputStyle}
          >
            {["Arial", "Helvetica", "Times New Roman", "Courier New", "Georgia", "Verdana", "monospace"].map(f => (
              <option key={f} value={f}>{f}</option>
            ))}
          </select>
        </label>

        <label style={labelStyle}>
          Size
          <input
            type="number"
            min={8}
            max={200}
            value={fontSize}
            onChange={(e) => setFontSize(Number(e.target.value))}
            style={{ ...inputStyle, width: 60 }}
          />
        </label>

        <label style={labelStyle}>
          Color
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            style={{ width: 32, height: 24, padding: 0, border: "none", cursor: "pointer" }}
          />
        </label>

        <label style={labelStyle}>
          Opacity
          <input
            type="range"
            min={0}
            max={100}
            value={opacity}
            onChange={(e) => setOpacity(Number(e.target.value))}
            style={{ width: 80 }}
          />
          <span style={{ color: "#aaa", fontSize: 11 }}>{opacity}%</span>
        </label>

        <div style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
          <button onClick={handleLoadFile} style={btnStyle}>Load File</button>
          <button onClick={handleClear} style={{ ...btnStyle, background: "#663333" }}>Clear</button>
        </div>
      </div>

      {/* Text area */}
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Type text to display on receiver screen..."
        style={{
          flex: 1,
          minHeight: 80,
          background: "#1a1a1a",
          color: "#ddd",
          border: "1px solid #3a3a3a",
          borderRadius: 4,
          padding: 8,
          fontSize: 14,
          fontFamily: "inherit",
          resize: "vertical",
          outline: "none",
        }}
      />
    </div>
  );
}

const labelStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 4,
  color: "#aaa",
  fontSize: 12,
};

const inputStyle: React.CSSProperties = {
  background: "#333",
  color: "#ddd",
  border: "1px solid #555",
  borderRadius: 3,
  padding: "2px 6px",
  fontSize: 12,
};

const btnStyle: React.CSSProperties = {
  background: "#444",
  color: "#ddd",
  border: "none",
  borderRadius: 4,
  padding: "4px 12px",
  cursor: "pointer",
  fontSize: 12,
};
