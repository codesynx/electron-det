export const DEFAULT_ROOM = "MYROOM";
export const DEFAULT_SERVER_PORT = 8765;
export const DEFAULT_SERVER_URL = `ws://localhost:${DEFAULT_SERVER_PORT}`;

export const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

/** Video constraints for screen capture */
export const VIDEO_CONSTRAINTS = {
  frameRate: { ideal: 15, max: 30 },
  width: { ideal: 1920 },
  height: { ideal: 1080 },
};

/** Default overlay settings */
export const DEFAULT_OVERLAY_SETTINGS = {
  fontSize: 48,
  fontFamily: "Arial",
  color: "#ffffff",
  opacity: 1.0,
};
