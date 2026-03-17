import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("electronAPI", {
  platform: process.platform,

  // Overlay IPC
  onOverlayText: (cb: (text: string) => void) => {
    ipcRenderer.on("overlay:text", (_ev, text) => cb(text));
  },
  onOverlaySettings: (cb: (settings: any) => void) => {
    ipcRenderer.on("overlay:settings", (_ev, settings) => cb(settings));
  },
  onOverlayClear: (cb: () => void) => {
    ipcRenderer.on("overlay:clear", () => cb());
  },

  // Send overlay updates from main renderer (WebRTC DataChannel → main process → overlay)
  sendOverlayText: (text: string) => ipcRenderer.send("overlay:text", text),
  sendOverlaySettings: (settings: any) => ipcRenderer.send("overlay:settings", settings),
  sendOverlayClear: () => ipcRenderer.send("overlay:clear"),

  // Desktop capturer
  getSources: () => ipcRenderer.invoke("get-sources"),
});
