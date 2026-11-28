import { useCallback, useEffect, useRef, useState } from 'react';
import type { FactionId } from '../geo/factions';
import type { MissionId } from '../geo/missions';
import type {
  ChatChannel,
  ChatMessage,
  ClientWsEvent,
  PlayerFlightStatus,
  RemotePlayerState,
  RtcSignalPayload,
  ServerWsEvent,
  SquadRoleId,
} from './types';

export interface RoomSummary {
  roomId: string;
  playerCount: number;
  factions: Record<string, number>;
}

interface UseWarRoomSocketParams {
  enabled?: boolean;
  roomId: string;
  callsign: string;
  factionId: FactionId;
  role: SquadRoleId;
  missionId: MissionId;
  status: PlayerFlightStatus;
  lat: number;
  lng: number;
  headingDeg: number;
  altitudeKm: number;
  aircraftName: string;
  jetLevel: 1 | 2 | 3;
  onIncomingCallout?: (msg: ChatMessage) => void;
  onRtcSignal?: (fromId: string, payload: RtcSignalPayload) => void;
}

export function useWarRoomSocket({
  enabled = true,
  roomId,
  callsign,
  factionId,
  role,
  missionId,
  status,
  lat,
  lng,
  headingDeg,
  altitudeKm,
  aircraftName,
  jetLevel,
  onIncomingCallout,
  onRtcSignal,
}: UseWarRoomSocketParams) {
  const [connectionState, setConnectionState] = useState<
    'connecting' | 'connected' | 'reconnecting' | 'offline'
  >(enabled ? 'connecting' : 'offline');
  const [selfId, setSelfId] = useState<string>('');
  const [players, setPlayers] = useState<RemotePlayerState[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [roomSummaries, setRoomSummaries] = useState<RoomSummary[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const pendingQueueRef = useRef<ClientWsEvent[]>([]);
  const reconnectTimerRef = useRef<number | null>(null);
  const retryCountRef = useRef<number>(0);
  const lastTelemetrySentRef = useRef<number>(0);
  const latestJoinParamsRef = useRef({
    roomId,
    callsign,
    factionId,
    role,
    missionId,
    status,
    lat,
    lng,
    altitudeKm,
    aircraftName,
    jetLevel,
  });
  latestJoinParamsRef.current = {
    roomId,
    callsign,
    factionId,
    role,
    missionId,
    status,
    lat,
    lng,
    altitudeKm,
    aircraftName,
    jetLevel,
  };

  const callbacksRef = useRef({ onIncomingCallout, onRtcSignal });
  callbacksRef.current = { onIncomingCallout, onRtcSignal };

  const selfIdRef = useRef<string>('');

  const sendEvent = useCallback((event: ClientWsEvent, queueIfClosed: boolean = false) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(event));
    } else if (queueIfClosed) {
      pendingQueueRef.current.push(event);
    }
  }, []);

  const refreshRoomSummaries = useCallback(async () => {
    try {
      const res = await fetch('/api/rooms');
      if (!res.ok) return;
      const data = (await res.json()) as { rooms?: RoomSummary[] };
      if (Array.isArray(data.rooms)) {
        setRoomSummaries(data.rooms);
      }
    } catch {
      // Ignore network hiccup when polling lobby room list
    }
  }, []);

  useEffect(() => {
    let disposed = false;

    if (!enabled) {
      wsRef.current?.close();
      wsRef.current = null;
      pendingQueueRef.current = [];
      setConnectionState('offline');
      setSelfId('');
      setPlayers([]);
      refreshRoomSummaries();
      const lobbyPoll = window.setInterval(refreshRoomSummaries, 15000);
      return () => {
        disposed = true;
        window.clearInterval(lobbyPoll);
      };
    }

    const connect = () => {
      if (disposed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${proto}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      wsRef.current = ws;
      setConnectionState(retryCountRef.current > 0 ? 'reconnecting' : 'connecting');

      ws.onopen = () => {
        if (disposed) {
          ws.close();
          return;
        }
        retryCountRef.current = 0;
        setConnectionState('connected');
        const p = latestJoinParamsRef.current;
        ws.send(
          JSON.stringify({
            type: 'room:join',
            roomId: p.roomId,
            callsign: p.callsign,
            factionId: p.factionId,
            role: p.role,
            missionId: p.missionId,
            lat: p.lat,
            lng: p.lng,
            altitudeKm: p.altitudeKm,
            aircraftName: p.aircraftName,
            jetLevel: p.jetLevel,
            status: p.status,
          } satisfies ClientWsEvent)
        );

        while (pendingQueueRef.current.length > 0) {
          const queued = pendingQueueRef.current.shift();
          if (queued) ws.send(JSON.stringify(queued));
        }
      };

      ws.onmessage = (evt) => {
        let data: ServerWsEvent;
        try {
          data = JSON.parse(String(evt.data)) as ServerWsEvent;
        } catch {
          return;
        }
        switch (data.type) {
          case 'room:state':
            selfIdRef.current = data.selfId;
            setSelfId(data.selfId);
            setPlayers(data.players);
            setMessages(data.messages);
            break;

          case 'player:joined':
          case 'player:updated':
            setPlayers((prev) => {
              const idx = prev.findIndex((p) => p.id === data.player.id);
              if (idx === -1) return [...prev, data.player];
              const next = [...prev];
              next[idx] = data.player;
              return next;
            });
            break;

          case 'player:left':
            setPlayers((prev) => prev.filter((p) => p.id !== data.playerId));
            break;

          case 'chat:message':
            setMessages((prev) => {
              if (prev.some((m) => m.id === data.message.id)) return prev;
              return [...prev.slice(-79), data.message];
            });
            if (
              data.message.isCallout &&
              data.message.senderId !== selfIdRef.current
            ) {
              callbacksRef.current.onIncomingCallout?.(data.message);
            }
            break;

          case 'rtc:signal':
            callbacksRef.current.onRtcSignal?.(data.fromId, data.payload);
            break;
        }
      };

      ws.onclose = () => {
        if (disposed) return;
        setConnectionState('reconnecting');
        const delayMs = Math.min(8000, 1000 * Math.pow(2, retryCountRef.current));
        retryCountRef.current += 1;
        reconnectTimerRef.current = window.setTimeout(connect, delayMs);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();
    refreshRoomSummaries();
    const roomPoll = window.setInterval(refreshRoomSummaries, 12000);

    return () => {
      disposed = true;
      window.clearInterval(roomPoll);
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [enabled, refreshRoomSummaries]);

  // Sync room, faction, role, callsign, or mission changes cleanly
  useEffect(() => {
    if (!enabled) return;
    sendEvent({
      type: 'room:join',
      roomId,
      callsign,
      factionId,
      role,
      missionId,
      lat,
      lng,
      altitudeKm,
      aircraftName,
      jetLevel,
      status,
    });
    refreshRoomSummaries();
  }, [enabled, roomId, callsign, factionId, role, missionId, sendEvent, refreshRoomSummaries]);

  // Throttled live flight telemetry sync (~11 Hz)
  useEffect(() => {
    if (!enabled) return;
    const now = performance.now();
    const minInterval = status === 'playing' ? 90 : 500;
    if (now - lastTelemetrySentRef.current < minInterval) return;
    lastTelemetrySentRef.current = now;
    sendEvent({
      type: 'player:telemetry',
      lat,
      lng,
      headingDeg,
      altitudeKm,
      aircraftName,
      jetLevel,
      status,
      role,
      factionId,
      missionId,
      callsign,
    });
  }, [
    enabled,
    lat,
    lng,
    headingDeg,
    altitudeKm,
    aircraftName,
    jetLevel,
    status,
    role,
    factionId,
    missionId,
    callsign,
    sendEvent,
  ]);

  const sendChatMessage = useCallback(
    (channel: ChatChannel, text: string, isCallout: boolean = false) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      const id =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      sendEvent(
        {
          type: 'chat:send',
          id,
          channel,
          text: cleaned,
          isCallout,
        },
        true
      );
    },
    [sendEvent]
  );

  const sendVoiceState = useCallback(
    (micMuted: boolean, speaking: boolean, cameraOn: boolean) => {
      sendEvent({
        type: 'voice:state',
        micMuted,
        speaking,
        cameraOn,
      });
    },
    [sendEvent]
  );

  const sendRtcSignal = useCallback(
    (toId: string, payload: RtcSignalPayload) => {
      sendEvent({
        type: 'rtc:signal',
        toId,
        payload,
      });
    },
    [sendEvent]
  );

  return {
    connectionState,
    selfId,
    players,
    remotePlayers: players.filter((p) => p.id !== selfId),
    messages,
    roomSummaries,
    refreshRoomSummaries,
    sendChatMessage,
    sendVoiceState,
    sendRtcSignal,
  };
}
