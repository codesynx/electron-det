/**
 * Receiver — Stealth monitoring agent.
 * Runs hidden on child's computer. Captures screen + audio, sends via WebRTC.
 * Displays ghost text overlay from parent.
 */

import { app, BrowserWindow, globalShortcut, ipcMain, screen, session, desktopCapturer, systemPreferences, dialog } from "electron";
import path from "node:path";
import { setupStealth } from "./stealth";

declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string;
declare const MAIN_WINDOW_VITE_NAME: string;

let mainWindow: BrowserWindow | null = null;
let overlayWindow: BrowserWindow | null = null;
let overlayVisible = true;
let clickThrough = true;

function createMainWindow() {
  mainWindow = new BrowserWindow({
    show: true, // TEMP: show for debugging — set to false for stealth
    width: 400,
    height: 300,
    title: "Receiver Debug",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
    mainWindow.webContents.openDevTools();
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

  overlayWindow.setIgnoreMouseEvents(true, { forward: true });
  overlayWindow.setAlwaysOnTop(true, "screen-saver");

  if (process.platform === "darwin") {
    overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  }

  // Load overlay.html from the same renderer directory
  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    // In dev, Vite serves from src/renderer/ root — load overlay.html from there
    const overlayUrl = MAIN_WINDOW_VITE_DEV_SERVER_URL.replace(/\/$/, "") + "/overlay.html";
    overlayWindow.loadURL(overlayUrl);
  } else {
    overlayWindow.loadFile(
      path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/overlay.html`)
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
  globalShortcut.register("F8", () => {
    if (!overlayWindow) return;
    overlayVisible = !overlayVisible;
    if (overlayVisible) {
      overlayWindow.show();
    } else {
      overlayWindow.hide();
    }
  });

  globalShortcut.register("F9", () => {
    if (!overlayWindow) return;
    clickThrough = !clickThrough;
    overlayWindow.setIgnoreMouseEvents(clickThrough, { forward: true });
  });
}

async function requestPermissions() {
  if (process.platform !== "darwin") return;

  // Request microphone (system audio capture needs this)
  const micStatus = await systemPreferences.askForMediaAccess("microphone");
  console.log("[Permissions] Microphone:", micStatus ? "granted" : "denied");

  // Request camera
  const camStatus = await systemPreferences.askForMediaAccess("camera");
  console.log("[Permissions] Camera:", camStatus ? "granted" : "denied");

  // Screen recording — macOS can't request programmatically, check and alert
  const screenAccess = systemPreferences.getMediaAccessStatus("screen");
  console.log("[Permissions] Screen Recording:", screenAccess);

  if (screenAccess !== "granted") {
    dialog.showMessageBoxSync({
      type: "warning",
      title: "Screen Recording Permission Required",
      message: "Enable Screen Recording for this app in:\n\nSystem Settings → Privacy & Security → Screen Recording\n\nThen restart the app.",
      buttons: ["Open System Settings", "Continue Anyway"],
    });

    // Open System Preferences to Screen Recording
    const { shell } = await import("electron");
    shell.openExternal("x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture");
  }
}

app.whenReady().then(async () => {
  await requestPermissions();

  // Set up display media handler for ScreenCaptureKit system audio capture.
  // This enables navigator.mediaDevices.getDisplayMedia({ audio: true }) in the renderer
  // to capture system audio via 'loopback' on supported platforms.
  session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
    desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: 0, height: 0 } }).then((sources) => {
      callback({ video: sources[0], audio: "loopback" });
    });
  });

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
