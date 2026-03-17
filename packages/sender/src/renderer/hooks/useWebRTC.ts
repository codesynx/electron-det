import { useCallback, useEffect, useRef, useState } from "react";

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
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

  const onRemoteStreamRef = useRef(onRemoteStream);
  onRemoteStreamRef.current = onRemoteStream;
  const onDataMessageRef = useRef(onDataMessage);
  onDataMessageRef.current = onDataMessage;

  const createPeerConnection = useCallback(() => {
    cleanup();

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
      if (ev.streams[0]) {
        onRemoteStreamRef.current?.(ev.streams[0]);
      }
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

  /** Handle incoming signaling messages from relay */
  const handleSignaling = useCallback(async (msg: any) => {
    switch (msg.type) {
      case "peer_joined": {
        // Receiver came online — create offer
        const pc = createPeerConnection();
        // We add a transceiver to receive video and audio
        pc.addTransceiver("video", { direction: "recvonly" });
        pc.addTransceiver("audio", { direction: "recvonly" });
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendSignaling({ type: "offer", sdp: offer.sdp });
        break;
      }

      case "answer": {
        const pc = pcRef.current;
        if (pc && pc.signalingState === "have-local-offer") {
          await pc.setRemoteDescription({ type: "answer", sdp: msg.sdp });
        }
        break;
      }

      case "ice": {
        const pc = pcRef.current;
        if (pc && msg.candidate) {
          await pc.addIceCandidate(msg.candidate).catch(() => {});
        }
        break;
      }

      case "peer_left": {
        cleanup();
        break;
      }

      case "joined": {
        // If peer is already online, initiate connection
        if (msg.peer_online) {
          const pc = createPeerConnection();
          pc.addTransceiver("video", { direction: "recvonly" });
          pc.addTransceiver("audio", { direction: "recvonly" });
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          sendSignaling({ type: "offer", sdp: offer.sdp });
        }
        break;
      }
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
  }

  useEffect(() => {
    return () => cleanup();
  }, []);

  return { handleSignaling, sendData, rtcState };
}
