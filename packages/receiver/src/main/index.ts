/**
 * Receiver — Stealth monitoring agent.
 * Runs hidden on child's computer. Captures screen + audio, sends via WebRTC.
 * Displays ghost text overlay from parent.
 */

import { app, BrowserWindow, globalShortcut, ipcMain, screen, desktopCapturer } from "electron";
import path from "node:path";
import { setupStealth } from "./stealth";

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (require("electron-squirrel-startup")) app.quit();

declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string;
declare const MAIN_WINDOW_VITE_NAME: string;
declare const OVERLAY_WINDOW_VITE_DEV_SERVER_URL: string;
declare const OVERLAY_WINDOW_VITE_NAME: string;

let mainWindow: BrowserWindow | null = null;
let overlayWindow: BrowserWindow | null = null;
let overlayVisible = true;
let clickThrough = true;

function createMainWindow() {
  mainWindow = new BrowserWindow({
    show: false, // Hidden — only used for WebRTC
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(
      path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`)
    );
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function createOverlayWindow() {
  const primaryDisplay = screen.getPrimaryDisplay();
  const { width, height } = primaryDisplay.workAreaSize;

  overlayWindow = new BrowserWindow({
    width,
    height,
    x: 0,
    y: 0,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    focusable: false,
    resizable: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Click-through by default
  overlayWindow.setIgnoreMouseEvents(true, { forward: true });

  // Always-on-top at screen-saver level (highest)
  overlayWindow.setAlwaysOnTop(true, "screen-saver");

  // macOS: hide from Expose / Mission Control
  if (process.platform === "darwin") {
    overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  }

  if (OVERLAY_WINDOW_VITE_DEV_SERVER_URL) {
    overlayWindow.loadURL(OVERLAY_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    overlayWindow.loadFile(
      path.join(__dirname, `../renderer/${OVERLAY_WINDOW_VITE_NAME}/overlay.html`)
    );
  }

  overlayWindow.on("closed", () => {
    overlayWindow = null;
  });
}

// --- IPC: Forward DataChannel messages to overlay ---
ipcMain.on("overlay:text", (_ev, text: string) => {
  overlayWindow?.webContents.send("overlay:text", text);
});

ipcMain.on("overlay:settings", (_ev, settings: any) => {
  overlayWindow?.webContents.send("overlay:settings", settings);
});

ipcMain.on("overlay:clear", () => {
  overlayWindow?.webContents.send("overlay:clear");
});

// --- IPC: Provide desktop capturer sources to renderer ---
ipcMain.handle("get-sources", async () => {
  const sources = await desktopCapturer.getSources({
    types: ["screen"],
    thumbnailSize: { width: 0, height: 0 },
  });
  return sources.map((s) => ({ id: s.id, name: s.name }));
});

function registerHotkeys() {
  // F8: Toggle overlay visibility
  globalShortcut.register("F8", () => {
    if (!overlayWindow) return;
    overlayVisible = !overlayVisible;
    if (overlayVisible) {
      overlayWindow.show();
    } else {
      overlayWindow.hide();
    }
  });

  // F9: Toggle click-through
  globalShortcut.register("F9", () => {
    if (!overlayWindow) return;
    clickThrough = !clickThrough;
    overlayWindow.setIgnoreMouseEvents(clickThrough, { forward: true });
  });
}

app.whenReady().then(() => {
  setupStealth();
  createMainWindow();
  createOverlayWindow();
  registerHotkeys();
});

app.on("window-all-closed", () => {
  app.quit();
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
});
