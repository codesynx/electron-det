/**
 * Receiver main renderer — hidden window.
 * Handles WebRTC: captures screen + audio, sends to sender.
 * Receives DataChannel messages and forwards to overlay via IPC.
 */

declare global {
  interface Window {
    electronAPI: {
      platform: string;
      getSources: () => Promise<Array<{ id: string; name: string }>>;
      sendOverlayText: (text: string) => void;
      sendOverlaySettings: (settings: any) => void;
      sendOverlayClear: () => void;
    };
  }
}

const SERVER_URL = localStorage.getItem("det_server") ?? "wss://188.166.217.16:8765";
const ROOM = localStorage.getItem("det_room") ?? "MYROOM";

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:188.166.217.16:3478" },
  {
    urls: "turn:188.166.217.16:3478",
    username: "det",
    credential: "det2024secure",
  },
  {
    urls: "turn:188.166.217.16:3478?transport=tcp",
    username: "det",
    credential: "det2024secure",
  },
];

let ws: WebSocket | null = null;
let pc: RTCPeerConnection | null = null;
let localStream: MediaStream | null = null;

// Buffer ICE candidates that arrive before remote description is set
let iceCandidateBuffer: RTCIceCandidateInit[] = [];
let remoteDescriptionSet = false;

// --- Screen + Audio Capture ---
async function getScreenStream(): Promise<MediaStream> {
  // Use getDisplayMedia which triggers setDisplayMediaRequestHandler in the main process.
  // This enables ScreenCaptureKit system audio capture via 'loopback' on supported platforms.
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: {
        frameRate: { ideal: 15, max: 30 },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
      audio: true,
    });
    console.log("[Capture] Got stream with tracks:", stream.getTracks().map(t => `${t.kind}:${t.label}`));
    return stream;
  } catch (err) {
    console.warn("[Capture] getDisplayMedia with audio failed, trying video only:", err);
  }

  // Fallback: video only (system audio might not be available on this platform)
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: {
        frameRate: { ideal: 15, max: 30 },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
      audio: false,
    });
    console.log("[Capture] Got video-only stream:", stream.getTracks().map(t => `${t.kind}:${t.label}`));
    return stream;
  } catch (err) {
    console.warn("[Capture] getDisplayMedia failed, falling back to getUserMedia + desktopCapturer:", err);
  }

  // Last resort fallback: legacy getUserMedia + desktopCapturer (no system audio on macOS)
  const sources = await window.electronAPI.getSources();
  const sourceId = sources[0]?.id;
  if (!sourceId) throw new Error("No screen source available");

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      mandatory: {
        chromeMediaSource: "desktop",
        chromeMediaSourceId: sourceId,
        maxFrameRate: 15,
        maxWidth: 1920,
        maxHeight: 1080,
      },
    } as any,
  });
  console.log("[Capture] Fallback: got video-only stream:", stream.getTracks().map(t => `${t.kind}:${t.label}`));
  return stream;
}

// --- WebRTC ---
function createPeerConnection() {
  if (pc) {
    pc.close();
  }

  // Reset ICE candidate buffer
  iceCandidateBuffer = [];
  remoteDescriptionSet = false;

  pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

  pc.onicecandidate = (ev) => {
    if (ev.candidate) {
      console.log("[RTC] Sending ICE candidate:", ev.candidate.type, ev.candidate.protocol, ev.candidate.address);
    } else {
      console.log("[RTC] ICE gathering complete");
    }
    if (ev.candidate) {
      wsSend({ type: "ice", candidate: ev.candidate.toJSON() });
    }
  };

  pc.onicegatheringstatechange = () => {
    console.log("[RTC] ICE gathering state:", pc?.iceGatheringState);
  };

  pc.oniceconnectionstatechange = () => {
    console.log("[RTC] ICE connection state:", pc?.iceConnectionState);
  };

  pc.onconnectionstatechange = () => {
    console.log("[RTC] Connection state:", pc?.connectionState);
  };

  pc.onsignalingstatechange = () => {
    console.log("[RTC] Signaling state:", pc?.signalingState);
  };

  // DataChannel — receive control messages from sender
  pc.ondatachannel = (ev) => {
    console.log("[RTC] DataChannel received:", ev.channel.label);
    const dc = ev.channel;
    dc.onmessage = (msgEv) => {
      try {
        const msg = JSON.parse(msgEv.data);
        handleDataMessage(msg);
      } catch {}
    };
  };

  return pc;
}

function handleDataMessage(msg: any) {
  switch (msg.type) {
    case "text":
      window.electronAPI.sendOverlayText(msg.content);
      break;
    case "settings":
      window.electronAPI.sendOverlaySettings(msg.settings);
      break;
    case "clear":
      window.electronAPI.sendOverlayClear();
      break;
  }
}

async function addBufferedIceCandidates() {
  if (!pc) return;
  for (const candidate of iceCandidateBuffer) {
    console.log("[RTC] Adding buffered ICE candidate");
    await pc.addIceCandidate(candidate).catch(() => {});
  }
  iceCandidateBuffer = [];
}

async function handleOffer(sdp: string) {
  console.log("[RTC] Received offer, setting up...");
  const peer = createPeerConnection();

  // Set remote description FIRST — before the slow screen capture.
  // This ensures ICE candidates that arrive during capture can be applied.
  await peer.setRemoteDescription({ type: "offer", sdp });
  remoteDescriptionSet = true;

  // Apply any ICE candidates that arrived while we were setting up
  await addBufferedIceCandidates();

  // Capture screen + audio
  try {
    localStream = await getScreenStream();
  } catch (err) {
    console.error("[Capture] Failed:", err);
    return;
  }

  // Add tracks to peer connection
  for (const track of localStream.getTracks()) {
    console.log("[RTC] Adding track:", track.kind, track.label);
    peer.addTrack(track, localStream);
  }

  const answer = await peer.createAnswer();
  await peer.setLocalDescription(answer);
  console.log("[RTC] Sending answer");
  wsSend({ type: "answer", sdp: answer.sdp });
}

// --- WebSocket Signaling ---
function wsSend(data: object) {
  if (ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(data));
  }
}

function connectSignaling() {
  console.log("[WS] Connecting to", SERVER_URL);
  ws = new WebSocket(SERVER_URL);

  ws.onopen = () => {
    console.log("[WS] Connected, joining room:", ROOM);
    ws!.send(JSON.stringify({ type: "join", room: ROOM, role: "receiver" }));
  };

  ws.onmessage = async (ev) => {
    let msg: any;
    try {
      msg = JSON.parse(ev.data);
    } catch {
      return;
    }

    console.log("[WS] Message:", msg.type);

    switch (msg.type) {
      case "joined":
        console.log("[WS] Joined room, peer_online:", msg.peer_online);
        break;

      case "offer":
        await handleOffer(msg.sdp);
        break;

      case "ice":
        if (pc && msg.candidate) {
          if (remoteDescriptionSet) {
            await pc.addIceCandidate(msg.candidate).catch(() => {});
          } else {
            // Buffer candidates until remote description is set
            console.log("[RTC] Buffering ICE candidate (remote desc not set yet)");
            iceCandidateBuffer.push(msg.candidate);
          }
        }
        break;

      case "peer_joined":
        console.log("[WS] Sender joined");
        break;

      case "peer_left":
        console.log("[WS] Sender left");
        if (pc) {
          pc.close();
          pc = null;
        }
        if (localStream) {
          localStream.getTracks().forEach((t) => t.stop());
          localStream = null;
        }
        remoteDescriptionSet = false;
        iceCandidateBuffer = [];
        break;

      case "error":
        console.error("[WS] Error:", msg.msg);
        break;
    }
  };

  ws.onclose = () => {
    console.log("[WS] Disconnected, reconnecting in 3s...");
    setTimeout(connectSignaling, 3000);
  };

  ws.onerror = () => {
    ws?.close();
  };
}

// Start
connectSignaling();
