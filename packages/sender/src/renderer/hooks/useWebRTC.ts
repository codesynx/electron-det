import { useCallback, useEffect, useRef, useState } from "react";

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

interface UseWebRTCOptions {
  /** Send signaling message to relay server */
  sendSignaling: (msg: object) => void;
  /** Called when remote video stream is received */
  onRemoteStream?: (stream: MediaStream) => void;
  /** Called when DataChannel message received */
  onDataMessage?: (msg: any) => void;
}

/**
 * Sender-side WebRTC hook.
 * Receives remote screen+audio stream from receiver.
 * Sends control messages via DataChannel.
 */
export function useWebRTC({ sendSignaling, onRemoteStream, onDataMessage }: UseWebRTCOptions) {
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const [rtcState, setRtcState] = useState<RTCPeerConnectionState>("new");

  // Buffer ICE candidates that arrive before remote description is set
  const iceCandidateBufferRef = useRef<RTCIceCandidateInit[]>([]);
  const remoteDescSetRef = useRef(false);

  const onRemoteStreamRef = useRef(onRemoteStream);
  onRemoteStreamRef.current = onRemoteStream;
  const onDataMessageRef = useRef(onDataMessage);
  onDataMessageRef.current = onDataMessage;

  const createPeerConnection = useCallback(() => {
    cleanup();

    // Reset buffer
    iceCandidateBufferRef.current = [];
    remoteDescSetRef.current = false;

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pcRef.current = pc;

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        sendSignaling({ type: "ice", candidate: ev.candidate.toJSON() });
      }
    };

    pc.onconnectionstatechange = () => {
      setRtcState(pc.connectionState);
    };

    pc.ontrack = (ev) => {
      // ev.streams can be empty if sender didn't associate tracks with a stream.
      // Fall back to creating a stream from the track.
      const stream = ev.streams[0] ?? new MediaStream([ev.track]);
      onRemoteStreamRef.current?.(stream);
    };

    // Create DataChannel for control messages (text, settings, clear)
    const dc = pc.createDataChannel("control", { ordered: true });
    dcRef.current = dc;

    dc.onmessage = (ev) => {
      try {
        onDataMessageRef.current?.(JSON.parse(ev.data));
      } catch {}
    };

    return pc;
  }, [sendSignaling]);

  /** Create offer and send to receiver */
  async function createAndSendOffer(reason: string) {
    try {
      console.log(`[WebRTC] Creating offer (reason: ${reason})`);
      const pc = createPeerConnection();
      pc.addTransceiver("video", { direction: "recvonly" });
      pc.addTransceiver("audio", { direction: "recvonly" });
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      console.log("[WebRTC] Offer created, sending via signaling");
      sendSignaling({ type: "offer", sdp: offer.sdp });
      console.log("[WebRTC] Offer sent");
    } catch (err) {
      console.error("[WebRTC] Failed to create/send offer:", err);
    }
  }

  /** Handle incoming signaling messages from relay */
  const handleSignaling = useCallback(async (msg: any) => {
    console.log("[WebRTC] handleSignaling called with:", msg.type);

    try {
      switch (msg.type) {
        case "peer_joined": {
          await createAndSendOffer("peer_joined");
          break;
        }

        case "answer": {
          const pc = pcRef.current;
          console.log("[WebRTC] Got answer, pc exists:", !!pc, "signalingState:", pc?.signalingState);
          if (pc && pc.signalingState === "have-local-offer") {
            await pc.setRemoteDescription({ type: "answer", sdp: msg.sdp });
            remoteDescSetRef.current = true;
            console.log("[WebRTC] Remote description set (answer)");

            // Flush buffered ICE candidates
            for (const candidate of iceCandidateBufferRef.current) {
              await pc.addIceCandidate(candidate).catch(() => {});
            }
            console.log("[WebRTC] Flushed", iceCandidateBufferRef.current.length, "buffered ICE candidates");
            iceCandidateBufferRef.current = [];
          }
          break;
        }

        case "ice": {
          const pc = pcRef.current;
          if (pc && msg.candidate) {
            if (remoteDescSetRef.current) {
              await pc.addIceCandidate(msg.candidate).catch(() => {});
            } else {
              iceCandidateBufferRef.current.push(msg.candidate);
            }
          }
          break;
        }

        case "peer_left": {
          console.log("[WebRTC] Peer left, cleaning up");
          cleanup();
          break;
        }

        case "joined": {
          console.log("[WebRTC] Joined room, peer_online:", msg.peer_online);
          if (msg.peer_online) {
            await createAndSendOffer("joined_peer_online");
          }
          break;
        }
      }
    } catch (err) {
      console.error("[WebRTC] Error in handleSignaling:", err);
    }
  }, [createPeerConnection, sendSignaling]);

  /** Send a message over DataChannel */
  const sendData = useCallback((data: object) => {
    const dc = dcRef.current;
    if (dc && dc.readyState === "open") {
      dc.send(JSON.stringify(data));
    }
  }, []);

  function cleanup() {
    dcRef.current?.close();
    dcRef.current = null;
    pcRef.current?.close();
    pcRef.current = null;
    iceCandidateBufferRef.current = [];
    remoteDescSetRef.current = false;
  }

  useEffect(() => {
    return () => cleanup();
  }, []);

  return { handleSignaling, sendData, rtcState };
}
