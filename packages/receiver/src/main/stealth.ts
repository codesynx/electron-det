/**
 * Stealth features — hide the receiver from the child.
 */

import { app } from "electron";

export function setupStealth() {
  // Hide from dock (macOS)
  if (process.platform === "darwin") {
    app.dock?.hide();
  }

  // Auto-start on login
  app.setLoginItemSettings({
    openAtLogin: true,
    openAsHidden: true,
    name: "DisplayColorCalibration",
  });

  // On Windows, the native addon can set WDA_EXCLUDEFROMCAPTURE
  // on the overlay window handle to hide it from screen recording.
  // This is handled in packages/native/ and called after overlay creation.
}

/**
 * Apply WDA_EXCLUDEFROMCAPTURE on Windows.
 * Call this after the overlay BrowserWindow is created.
 * Requires the @det/native addon.
 */
export function hideFromCapture(windowHandle: Buffer): boolean {
  if (process.platform !== "win32") return false;

  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const native = require("@det/native");
    return native.setWindowDisplayAffinity(windowHandle, 0x00000011);
  } catch {
    console.warn("[Stealth] Native addon not available — overlay may be visible in screen recordings");
    return false;
  }
}
