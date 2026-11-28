import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { GoogleGenAI } from '@google/genai';
import { WebSocket, WebSocketServer } from 'ws';

type FactionId = 'usa' | 'eu' | 'china' | 'japan' | 'russia' | 'dprk';
type MissionId = 'home' | 'hormuz' | 'arctic' | 'island_chain' | 'global' | 'custom';
type SquadRoleId = 'strike' | 'asat' | 'recon';
type ChatChannel = 'team' | 'global';
type PlayerFlightStatus = 'idle' | 'playing' | 'paused' | 'mission_complete' | 'wasted';

interface RemotePlayerState {
  id: string;
  callsign: string;
  factionId: FactionId;
  role: SquadRoleId;
  missionId: MissionId;
  lat: number;
  lng: number;
  headingDeg: number;
  altitudeKm: number;
  aircraftName: string;
  jetLevel: 1 | 2 | 3;
  micMuted: boolean;
  speaking: boolean;
  cameraOn: boolean;
  status: PlayerFlightStatus;
  joinedAt: number;
}

interface ChatMessage {
  id: string;
  roomId: string;
  channel: ChatChannel;
  senderId: string;
  senderCallsign: string;
  factionId: FactionId;
  role: SquadRoleId;
  text: string;
  isCallout: boolean;
  timestamp: number;
}

interface ConnectedClient {
  id: string;
  socket: WebSocket;
  roomId: string;
  player: RemotePlayerState;
  alive: boolean;
}

interface WarRoomState {
  id: string;
  clients: Map<string, ConnectedClient>;
  messages: ChatMessage[];
}

const VALID_FACTIONS = new Set<FactionId>(['usa', 'eu', 'china', 'japan', 'russia', 'dprk']);
const VALID_ROLES = new Set<SquadRoleId>(['strike', 'asat', 'recon']);
const VALID_MISSIONS = new Set<MissionId>([
  'home',
  'hormuz',
  'arctic',
  'island_chain',
  'global',
  'custom',
]);
const VALID_STATUSES = new Set<PlayerFlightStatus>([
  'idle',
  'playing',
  'paused',
  'mission_complete',
  'wasted',
]);
const PRESET_ROOMS = [
  'global-alpha',
  'home-sector',
  'hormuz-ops',
  'arctic-watch',
  'pacific-chain',
];
const MAX_ROOM_MESSAGES = 80;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const rooms = new Map<string, WarRoomState>();

function sanitizeRoomId(raw: unknown): string {
  if (typeof raw !== 'string') return 'global-alpha';
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 32);
  return cleaned || 'global-alpha';
}

function sanitizeCallsign(raw: unknown, fallbackId: string): string {
  if (typeof raw !== 'string') return `PILOT-${fallbackId.slice(0, 4).toUpperCase()}`;
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 22);
  return cleaned || `PILOT-${fallbackId.slice(0, 4).toUpperCase()}`;
}

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function getOrCreateRoom(roomId: string): WarRoomState {
  let room = rooms.get(roomId);
  if (!room) {
    room = {
      id: roomId,
      clients: new Map<string, ConnectedClient>(),
      messages: [],
    };
    rooms.set(roomId, room);
  }
  return room;
}

function sendJson(socket: WebSocket, payload: unknown): void {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
}

function broadcastToRoom(
  room: WarRoomState,
  payload: unknown,
  filter?: (client: ConnectedClient) => boolean
): void {
  const encoded = JSON.stringify(payload);
  for (const client of room.clients.values()) {
    if (client.socket.readyState !== WebSocket.OPEN) continue;
    if (filter && !filter(client)) continue;
    client.socket.send(encoded);
  }
}

function removeClientFromRoom(client: ConnectedClient): void {
  const room = rooms.get(client.roomId);
  if (!room) return;
  if (room.clients.delete(client.id)) {
    broadcastToRoom(room, {
      type: 'player:left',
      playerId: client.id,
    });
  }
  if (room.clients.size === 0 && !PRESET_ROOMS.includes(room.id) && room.messages.length === 0) {
    rooms.delete(room.id);
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json());

  app.get('/api/rooms', (_req, res) => {
    const summaryMap = new Map<
      string,
      { roomId: string; playerCount: number; factions: Record<string, number> }
    >();
    for (const presetId of PRESET_ROOMS) {
      summaryMap.set(presetId, { roomId: presetId, playerCount: 0, factions: {} });
    }
    for (const [roomId, room] of rooms.entries()) {
      if (room.clients.size === 0 && !PRESET_ROOMS.includes(roomId)) continue;
      const factions: Record<string, number> = {};
      for (const c of room.clients.values()) {
        factions[c.player.factionId] = (factions[c.player.factionId] || 0) + 1;
      }
      summaryMap.set(roomId, {
        roomId,
        playerCount: room.clients.size,
        factions,
      });
    }
    res.json({ rooms: Array.from(summaryMap.values()) });
  });

  const radioCooldowns = new Map<string, number>();

  app.post('/api/commander-radio', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error: 'AI Commander Radio unavailable because GEMINI_API_KEY is not configured.',
      });
      return;
    }

    const clientIp = req.ip || 'default';
    const now = Date.now();
    const prev = radioCooldowns.get(clientIp) || 0;
    if (now - prev < 2200) {
      res.status(429).json({
        error: 'Radio transmission cooling down. Retry shortly.',
      });
      return;
    }
    radioCooldowns.set(clientIp, now);

    const body = (req.body || {}) as Record<string, unknown>;
    const commanderCallsign =
      typeof body.commanderCallsign === 'string' && body.commanderCallsign.trim()
        ? body.commanderCallsign.trim().slice(0, 32)
        : 'COMMAND';
    const factionName =
      typeof body.factionName === 'string' ? body.factionName.trim().slice(0, 32) : 'Coalition';
    const missionName =
      typeof body.missionName === 'string' ? body.missionName.trim().slice(0, 40) : 'Global Patrol';
    const event = typeof body.event === 'string' ? body.event.trim().slice(0, 24) : 'launch';
    const detail = typeof body.detail === 'string' ? body.detail.trim().slice(0, 48) : '';
    const territory =
      typeof body.territory === 'string' ? body.territory.trim().slice(0, 48) : 'Open Airspace';
    const beaconsCollected = Number(body.beaconsCollected) || 0;
    const targetCount = Number(body.targetCount) || 6;
    const bombersInLine = Number(body.bombersInLine) || 0;

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = [
        `Coalition: ${factionName} (${commanderCallsign})`,
        `Theater: ${missionName} | Sector: ${territory}`,
        `Event: ${event}${detail ? ` (${detail})` : ''}`,
        `Status: ${beaconsCollected}/${targetCount} objectives secured, ${bombersInLine} escort bombers active.`,
        'Generate one urgent, immersive tactical aviation command radio message.',
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are a coalition air fleet commander in a global strategy-action game. Respond with exactly one crisp tactical radio line (max 22 words, plain text, no quotes or markdown). Begin with the commander callsign followed by a colon.',
        },
      });

      const text = (response.text || '').trim().replace(/^["']|["']$/g, '').slice(0, 220);
      if (!text) {
        res.status(502).json({ error: 'AI Commander Radio returned an empty transmission.' });
        return;
      }
      res.json({ text });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Upstream Gemini request failed.';
      res.status(502).json({ error: message });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  const allClients = new Map<string, ConnectedClient>();

  wss.on('connection', (socket) => {
    const id = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
    const defaultRoomId = 'global-alpha';
    const initialPlayer: RemotePlayerState = {
      id,
      callsign: `PILOT-${id.slice(0, 4).toUpperCase()}`,
      factionId: 'usa',
      role: 'strike',
      missionId: 'home',
      lat: 37.7749,
      lng: -122.4194,
      headingDeg: 45,
      altitudeKm: 10,
      aircraftName: 'F-22 Raptor',
      jetLevel: 1,
      micMuted: true,
      speaking: false,
      cameraOn: false,
      status: 'idle',
      joinedAt: Date.now(),
    };

    const client: ConnectedClient = {
      id,
      socket,
      roomId: defaultRoomId,
      player: initialPlayer,
      alive: true,
    };
    allClients.set(id, client);

    const joinRoom = (nextRoomId: string) => {
      if (client.roomId !== nextRoomId) {
        removeClientFromRoom(client);
        client.roomId = nextRoomId;
      }
      const room = getOrCreateRoom(nextRoomId);
      const isNewToRoom = !room.clients.has(client.id);
      room.clients.set(client.id, client);

      const visibleMessages = room.messages.filter(
        (m) => m.channel === 'global' || m.factionId === client.player.factionId
      );

      sendJson(socket, {
        type: 'room:state',
        selfId: client.id,
        roomId: room.id,
        players: Array.from(room.clients.values()).map((c) => c.player),
        messages: visibleMessages,
      });

      if (isNewToRoom) {
        broadcastToRoom(
          room,
          { type: 'player:joined', player: client.player },
          (other) => other.id !== client.id
        );
      } else {
        broadcastToRoom(
          room,
          { type: 'player:updated', player: client.player },
          (other) => other.id !== client.id
        );
      }
    };

    joinRoom(defaultRoomId);

    socket.on('pong', () => {
      client.alive = true;
    });

    socket.on('message', (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(rawData)) as Record<string, unknown>;
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      const room = getOrCreateRoom(client.roomId);

      switch (msg.type) {
        case 'room:join': {
          const prevFaction = client.player.factionId;
          const nextRoomId = sanitizeRoomId(msg.roomId);
          client.player.callsign = sanitizeCallsign(msg.callsign, client.id);
          if (typeof msg.factionId === 'string' && VALID_FACTIONS.has(msg.factionId as FactionId)) {
            client.player.factionId = msg.factionId as FactionId;
          }
          if (typeof msg.role === 'string' && VALID_ROLES.has(msg.role as SquadRoleId)) {
            client.player.role = msg.role as SquadRoleId;
          }
          if (typeof msg.missionId === 'string' && VALID_MISSIONS.has(msg.missionId as MissionId)) {
            client.player.missionId = msg.missionId as MissionId;
          }
          if (typeof msg.status === 'string' && VALID_STATUSES.has(msg.status as PlayerFlightStatus)) {
            client.player.status = msg.status as PlayerFlightStatus;
          }
          if (typeof msg.aircraftName === 'string' && msg.aircraftName.trim()) {
            client.player.aircraftName = msg.aircraftName.trim().slice(0, 40);
          }
          if (msg.jetLevel === 1 || msg.jetLevel === 2 || msg.jetLevel === 3) {
            client.player.jetLevel = msg.jetLevel;
          }
          client.player.lat = clampNum(msg.lat, -89.9, 89.9, client.player.lat);
          client.player.lng = clampNum(msg.lng, -180, 180, client.player.lng);
          client.player.altitudeKm = clampNum(msg.altitudeKm, 1, 90, client.player.altitudeKm);

          if (nextRoomId !== client.roomId || prevFaction !== client.player.factionId) {
            joinRoom(nextRoomId);
          } else {
            broadcastToRoom(
              room,
              { type: 'player:updated', player: client.player },
              (other) => other.id !== client.id
            );
          }
          break;
        }

        case 'player:telemetry': {
          client.player.lat = clampNum(msg.lat, -89.9, 89.9, client.player.lat);
          client.player.lng = clampNum(msg.lng, -180, 180, client.player.lng);
          client.player.headingDeg = clampNum(msg.headingDeg, 0, 360, client.player.headingDeg);
          client.player.altitudeKm = clampNum(msg.altitudeKm, 1, 90, client.player.altitudeKm);
          if (typeof msg.aircraftName === 'string' && msg.aircraftName.trim()) {
            client.player.aircraftName = msg.aircraftName.trim().slice(0, 40);
          }
          if (msg.jetLevel === 1 || msg.jetLevel === 2 || msg.jetLevel === 3) {
            client.player.jetLevel = msg.jetLevel;
          }
          if (typeof msg.status === 'string' && VALID_STATUSES.has(msg.status as PlayerFlightStatus)) {
            client.player.status = msg.status as PlayerFlightStatus;
          }
          if (typeof msg.role === 'string' && VALID_ROLES.has(msg.role as SquadRoleId)) {
            client.player.role = msg.role as SquadRoleId;
          }
          if (typeof msg.factionId === 'string' && VALID_FACTIONS.has(msg.factionId as FactionId)) {
            client.player.factionId = msg.factionId as FactionId;
          }
          if (typeof msg.missionId === 'string' && VALID_MISSIONS.has(msg.missionId as MissionId)) {
            client.player.missionId = msg.missionId as MissionId;
          }
          if (typeof msg.callsign === 'string') {
            client.player.callsign = sanitizeCallsign(msg.callsign, client.id);
          }

          broadcastToRoom(
            room,
            { type: 'player:updated', player: client.player },
            (other) => other.id !== client.id
          );
          break;
        }

        case 'voice:state': {
          if (typeof msg.micMuted === 'boolean') client.player.micMuted = msg.micMuted;
          if (typeof msg.speaking === 'boolean') client.player.speaking = msg.speaking;
          if (typeof msg.cameraOn === 'boolean') client.player.cameraOn = msg.cameraOn;
          broadcastToRoom(room, { type: 'player:updated', player: client.player });
          break;
        }

        case 'chat:send': {
          if (typeof msg.text !== 'string') return;
          const text = msg.text.trim().slice(0, 280);
          if (!text) return;
          const channel: ChatChannel = msg.channel === 'team' ? 'team' : 'global';
          const msgId =
            typeof msg.id === 'string' && msg.id.trim()
              ? msg.id.trim().slice(0, 64)
              : crypto.randomUUID();
          // Idempotency guard against duplicate message submissions
          if (room.messages.some((m) => m.id === msgId)) return;

          const entry: ChatMessage = {
            id: msgId,
            roomId: room.id,
            channel,
            senderId: client.id,
            senderCallsign: client.player.callsign,
            factionId: client.player.factionId,
            role: client.player.role,
            text,
            isCallout: Boolean(msg.isCallout),
            timestamp: Date.now(),
          };
          room.messages.push(entry);
          if (room.messages.length > MAX_ROOM_MESSAGES) {
            room.messages.splice(0, room.messages.length - MAX_ROOM_MESSAGES);
          }

          broadcastToRoom(
            room,
            { type: 'chat:message', message: entry },
            (recipient) =>
              channel === 'global' || recipient.player.factionId === entry.factionId
          );
          break;
        }

        case 'rtc:signal': {
          if (typeof msg.toId !== 'string' || !msg.payload) return;
          const target = room.clients.get(msg.toId);
          if (!target || target.id === client.id) return;
          sendJson(target.socket, {
            type: 'rtc:signal',
            fromId: client.id,
            payload: msg.payload,
          });
          break;
        }
      }
    });

    socket.on('close', () => {
      allClients.delete(client.id);
      removeClientFromRoom(client);
    });
  });

  // Heartbeat prune for dead connections
  const heartbeat = setInterval(() => {
    for (const client of allClients.values()) {
      if (!client.alive) {
        client.socket.terminate();
        allClients.delete(client.id);
        removeClientFromRoom(client);
        continue;
      }
      client.alive = false;
      if (client.socket.readyState === WebSocket.OPEN) {
        client.socket.ping();
      }
    }
  }, 25000);

  wss.on('close', () => {
    clearInterval(heartbeat);
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output missing. Run npm run build first.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true' ? { server } : false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`SkySnake War Room server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SkySnake server:', err);
  process.exit(1);
});
