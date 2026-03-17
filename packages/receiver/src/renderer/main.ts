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

const SERVER_URL = localStorage.getItem("det_server") ?? "ws://localhost:8765";
const ROOM = localStorage.getItem("det_room") ?? "MYROOM";

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

let ws: WebSocket | null = null;
let pc: RTCPeerConnection | null = null;
let localStream: MediaStream | null = null;

// --- Screen + Audio Capture ---
async function getScreenStream(): Promise<MediaStream> {
  // Get available screen sources
  const sources = await window.electronAPI.getSources();
  const sourceId = sources[0]?.id;

  if (!sourceId) {
    throw new Error("No screen source available");
  }

  // Request screen video + system audio
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      mandatory: {
        chromeMediaSource: "desktop",
      },
    } as any,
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

  return stream;
}

// --- WebRTC ---
function createPeerConnection() {
  if (pc) {
    pc.close();
  }

  pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

  pc.onicecandidate = (ev) => {
    if (ev.candidate) {
      wsSend({ type: "ice", candidate: ev.candidate.toJSON() });
    }
  };

  pc.onconnectionstatechange = () => {
    console.log("[RTC] state:", pc?.connectionState);
  };

  // DataChannel — receive control messages from sender
  pc.ondatachannel = (ev) => {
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

async function handleOffer(sdp: string) {
  const peer = createPeerConnection();

  // Capture screen + audio
  try {
    localStream = await getScreenStream();
  } catch (err) {
    console.error("[Capture] Failed:", err);
    return;
  }

  // Add tracks to peer connection
  for (const track of localStream.getTracks()) {
    peer.addTrack(track, localStream);
  }

  await peer.setRemoteDescription({ type: "offer", sdp });
  const answer = await peer.createAnswer();
  await peer.setLocalDescription(answer);
  wsSend({ type: "answer", sdp: answer.sdp });
}

// --- WebSocket Signaling ---
function wsSend(data: object) {
  if (ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(data));
  }
}

function connectSignaling() {
  ws = new WebSocket(SERVER_URL);

  ws.onopen = () => {
    ws!.send(JSON.stringify({ type: "join", room: ROOM, role: "receiver" }));
  };

  ws.onmessage = async (ev) => {
    let msg: any;
    try {
      msg = JSON.parse(ev.data);
    } catch {
      return;
    }

    switch (msg.type) {
      case "joined":
        console.log("[WS] Joined room, peer_online:", msg.peer_online);
        break;

      case "offer":
        await handleOffer(msg.sdp);
        break;

      case "ice":
        if (pc && msg.candidate) {
          await pc.addIceCandidate(msg.candidate).catch(() => {});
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
