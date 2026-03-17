/**
 * Relay Server — direct port of server.py
 * WebSocket signaling relay for sender ↔ receiver WebRTC negotiation.
 */

import { WebSocketServer, WebSocket } from "ws";
import { createServer as createHttpsServer } from "node:https";
import { readFileSync } from "node:fs";

const PORT = parseInt(process.env.PORT ?? "8765", 10);
const HOST = process.env.HOST ?? "0.0.0.0";
const TLS_CERT = process.env.TLS_CERT; // path to cert.pem
const TLS_KEY = process.env.TLS_KEY;   // path to key.pem

const PING_INTERVAL_MS = 30_000;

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

// --- TLS support ---
let wss: WebSocketServer;

if (TLS_CERT && TLS_KEY) {
  const httpsServer = createHttpsServer({
    cert: readFileSync(TLS_CERT),
    key: readFileSync(TLS_KEY),
  });
  wss = new WebSocketServer({ server: httpsServer, maxPayload: 512 * 1024 });
  httpsServer.listen(PORT, HOST, () => {
    console.log(`[Relay] listening on wss://${HOST}:${PORT}`);
  });
} else {
  wss = new WebSocketServer({ host: HOST, port: PORT, maxPayload: 512 * 1024 });
  wss.on("listening", () => {
    console.log(`[Relay] listening on ws://${HOST}:${PORT} (no TLS — set TLS_CERT and TLS_KEY for wss://)`);
  });
}

// --- Keepalive: ping all clients every 30s ---
const aliveSet = new WeakSet<WebSocket>();

const pingInterval = setInterval(() => {
  for (const client of wss.clients) {
    if (!aliveSet.has(client)) {
      client.terminate();
      continue;
    }
    aliveSet.delete(client);
    client.ping();
  }
}, PING_INTERVAL_MS);

wss.on("close", () => {
  clearInterval(pingInterval);
});

wss.on("connection", (ws) => {
  let role: Role | null = null;
  let roomCode: string | null = null;

  // Keepalive
  aliveSet.add(ws);
  ws.on("pong", () => {
    aliveSet.add(ws);
  });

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
