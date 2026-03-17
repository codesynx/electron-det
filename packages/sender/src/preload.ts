import { contextBridge } from "electron";

// Expose minimal API to renderer.
// WebRTC and WebSocket work natively in renderer — no IPC bridge needed for media.
contextBridge.exposeInMainWorld("electronAPI", {
  platform: process.platform,
});
