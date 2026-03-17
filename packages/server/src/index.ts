/**
 * Relay Server — direct port of server.py
 * WebSocket signaling relay for sender ↔ receiver WebRTC negotiation.
 */

import { WebSocketServer, WebSocket } from "ws";

const PORT = parseInt(process.env.PORT ?? "8765", 10);
const HOST = process.env.HOST ?? "0.0.0.0";

type Role = "sender" | "receiver";
interface Room {
  sender?: WebSocket;
  receiver?: WebSocket;
}

const rooms = new Map<string, Room>();

function send(ws: WebSocket, data: object) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(data));
  }
}

function otherRole(role: Role): Role {
  return role === "sender" ? "receiver" : "sender";
}

const wss = new WebSocketServer({
  host: HOST,
  port: PORT,
  maxPayload: 512 * 1024,
});

wss.on("listening", () => {
  console.log(`[Relay] listening on ws://${HOST}:${PORT}`);
});

wss.on("connection", (ws) => {
  let role: Role | null = null;
  let roomCode: string | null = null;

  // First message must be join
  const joinTimeout = setTimeout(() => {
    send(ws, { type: "error", msg: "Join timeout" });
    ws.close();
  }, 30_000);

  ws.once("message", (raw) => {
    clearTimeout(joinTimeout);

    let msg: any;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      send(ws, { type: "error", msg: "Invalid JSON" });
      ws.close();
      return;
    }

    if (msg.type !== "join") {
      send(ws, { type: "error", msg: "First message must be join" });
      ws.close();
      return;
    }

    roomCode = (msg.room ?? "").trim();
    role = (msg.role ?? "").trim() as Role;

    if (!roomCode || !["sender", "receiver"].includes(role!)) {
      send(ws, { type: "error", msg: "Need room and role (sender/receiver)" });
      ws.close();
      return;
    }

    // Ensure room exists
    if (!rooms.has(roomCode)) {
      rooms.set(roomCode, {});
    }
    const room = rooms.get(roomCode)!;

    // Check if role already taken
    if (room[role!]) {
      send(ws, { type: "error", msg: `${role} already connected to room ${roomCode}` });
      ws.close();
      return;
    }

    room[role!] = ws;
    const other = otherRole(role!);
    console.log(`[${roomCode}] ${role} joined`);

    // Notify peer
    if (room[other]) {
      send(room[other]!, { type: "peer_joined", role });
    }

    // Confirm join
    send(ws, {
      type: "joined",
      room: roomCode,
      peer_online: !!room[other],
    });

    // Relay loop — forward all subsequent messages to the other peer
    ws.on("message", (data) => {
      if (room[other]?.readyState === WebSocket.OPEN) {
        room[other]!.send(data);
      }
    });
  });

  ws.on("close", () => {
    if (!roomCode || !role) return;
    const room = rooms.get(roomCode);
    if (!room) return;

    if (room[role] === ws) {
      delete room[role];
      console.log(`[${roomCode}] ${role} left`);

      // Notify peer
      const other = otherRole(role);
      if (room[other]) {
        send(room[other]!, { type: "peer_left", role });
      }

      // Clean up empty rooms
      if (!room.sender && !room.receiver) {
        rooms.delete(roomCode);
      }
    }
  });

  ws.on("error", (err) => {
    console.error(`[WS] error: ${err.message}`);
  });
});
