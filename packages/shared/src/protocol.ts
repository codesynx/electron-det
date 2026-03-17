/** Signaling protocol message types — mirrors server.py protocol exactly. */

export type Role = "sender" | "receiver";

// --- Client → Server ---
export interface JoinMessage {
  type: "join";
  room: string;
  role: Role;
}

// --- Server → Client ---
export interface JoinedMessage {
  type: "joined";
  room: string;
  peer_online: boolean;
}

export interface PeerJoinedMessage {
  type: "peer_joined";
  role: Role;
}

export interface PeerLeftMessage {
  type: "peer_left";
  role: Role;
}

export interface ErrorMessage {
  type: "error";
  msg: string;
}

// --- WebRTC Signaling (relayed through server) ---
export interface OfferMessage {
  type: "offer";
  sdp: string;
}

export interface AnswerMessage {
  type: "answer";
  sdp: string;
}

export interface IceCandidateMessage {
  type: "ice";
  candidate: RTCIceCandidateInit;
}

// --- DataChannel messages (sender → receiver) ---
export interface TextMessage {
  type: "text";
  content: string;
}

export interface SettingsMessage {
  type: "settings";
  settings: OverlaySettings;
}

export interface ClearMessage {
  type: "clear";
}

export interface OverlaySettings {
  fontSize?: number;
  fontFamily?: string;
  color?: string;
  opacity?: number;
}

// All message types union
export type SignalingMessage =
  | JoinMessage
  | JoinedMessage
  | PeerJoinedMessage
  | PeerLeftMessage
  | ErrorMessage
  | OfferMessage
  | AnswerMessage
  | IceCandidateMessage;

export type DataChannelMessage = TextMessage | SettingsMessage | ClearMessage;
