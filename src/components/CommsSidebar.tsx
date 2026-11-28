import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Headphones,
  MessageSquare,
  Mic,
  MicOff,
  PanelRightClose,
  Radio,
  Send,
  Shield,
  Users,
  Video,
} from 'lucide-react';
import { FACTIONS, type FactionId } from '../geo/factions';
import { FactionFlag } from './FactionFlag';
import { soundEngine } from '../audio/soundEngine';
import {
  SQUAD_ROLE_LIST,
  SQUAD_ROLES,
  TACTICAL_CALLOUTS,
  WAR_ROOM_PRESETS,
  type ChatChannel,
  type ChatMessage,
  type RemotePlayerState,
  type RtcSignalPayload,
  type SquadRoleId,
} from '../multiplayer/types';
import type { RoomSummary } from '../multiplayer/useWarRoomSocket';

interface CommsSidebarProps {
  open: boolean;
  onToggleOpen: () => void;
  unreadCount: number;
  playMode: 'solo' | 'multiplayer';
  onPlayModeChange: (mode: 'solo' | 'multiplayer') => void;
  aiRadioEnabled: boolean;
  onToggleAiRadio: () => void;
  aiRadioNote?: string | null;
  connectionState: 'connecting' | 'connected' | 'reconnecting' | 'offline';
  selfId: string;
  roomId: string;
  onRoomChange: (roomId: string) => void;
  roomSummaries: RoomSummary[];
  factionId: FactionId;
  role: SquadRoleId;
  onRoleChange: (role: SquadRoleId) => void;
  players: RemotePlayerState[];
  messages: ChatMessage[];
  onSendChat: (channel: ChatChannel, text: string, isCallout?: boolean) => void;
  onVoiceStateChange: (micMuted: boolean, speaking: boolean, cameraOn: boolean) => void;
  onSendRtcSignal: (toId: string, payload: RtcSignalPayload) => void;
  rtcSignalQueue: { fromId: string; payload: RtcSignalPayload }[];
  onShiftRtcSignal: () => void;
}

function formatClock(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function altitudeBandShort(altKm: number): string {
  if (altKm >= 55) return 'SPACE';
  if (altKm >= 19) return 'STRAT';
  return 'LOW';
}

export const CommsSidebar: React.FC<CommsSidebarProps> = ({
  open,
  onToggleOpen,
  unreadCount,
  playMode,
  onPlayModeChange,
  aiRadioEnabled,
  onToggleAiRadio,
  aiRadioNote,
  connectionState,
  selfId,
  roomId,
  onRoomChange,
  roomSummaries,
  factionId,
  role,
  onRoleChange,
  players,
  messages,
  onSendChat,
  onVoiceStateChange,
  onSendRtcSignal,
  rtcSignalQueue,
  onShiftRtcSignal,
}) => {
  const [activeTab, setActiveTab] = useState<'chat' | 'squad'>('chat');
  const [chatChannel, setChatChannel] = useState<ChatChannel>('team');
  const [draftText, setDraftText] = useState<string>('');
  const [customRoomInput, setCustomRoomInput] = useState<string>('');

  // Headset & Mic State
  const [micEnabled, setMicEnabled] = useState<boolean>(false);
  const [micSpeaking, setMicSpeaking] = useState<boolean>(false);
  const [micLevel, setMicLevel] = useState<number>(0);
  const [micDeviceLabel, setMicDeviceLabel] = useState<string>('Headset Mic Off');
  const [micNotice, setMicNotice] = useState<string | null>(null);

  // Optional Camera State (OFF by default)
  const [cameraOn, setCameraOn] = useState<boolean>(false);
  const [camNotice, setCamNotice] = useState<string>(
    'Camera off — stays private until you switch it on.'
  );
  const [remoteMediaStreams, setRemoteMediaStreams] = useState<Record<string, MediaStream>>({});

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const videoStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const speakingTimerRef = useRef<number | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const peerConnsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const micSpeakingRef = useRef<boolean>(false);
  const micEnabledRef = useRef<boolean>(false);
  const cameraOnRef = useRef<boolean>(false);

  micEnabledRef.current = micEnabled;
  cameraOnRef.current = cameraOn;

  const remotePlayers = useMemo(
    () => players.filter((p) => p.id !== selfId),
    [players, selfId]
  );

  // Fill AI wingmen labels when fewer than 3 live human pilots are in the room
  const aiSupportCount = Math.max(0, 3 - players.length);
  const aiEscortUnits = useMemo(() => {
    const f = FACTIONS[factionId];
    return Array.from({ length: aiSupportCount }).map((_, idx) => ({
      id: `ai-escort-${idx + 1}`,
      callsign: `${f.shortName}-ESCORT-${idx + 1}`,
      role: (idx === 0 ? 'recon' : idx === 1 ? 'strike' : 'asat') as SquadRoleId,
      aircraft: idx === 0 ? f.level1Jet : f.bomberName,
    }));
  }, [aiSupportCount, factionId]);

  const filteredMessages = useMemo(
    () => messages.filter((m) => m.channel === chatChannel),
    [messages, chatChannel]
  );

  useEffect(() => {
    if (open && activeTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [filteredMessages.length, open, activeTab]);

  // Attach local video stream to preview element whenever video element mounts
  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = cameraOn ? videoStreamRef.current : null;
    }
  }, [cameraOn, open]);

  // Broadcast voice/cam states when toggled
  useEffect(() => {
    onVoiceStateChange(!micEnabled, micSpeaking && micEnabled, cameraOn);
  }, [micEnabled, micSpeaking, cameraOn, onVoiceStateChange]);

  // Lightweight WebRTC peer sync for teammates who enable Mic/Cam
  const ensurePeerConnection = useCallback(
    (peerId: string): RTCPeerConnection => {
      const existing = peerConnsRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      });

      const localAudio = audioStreamRef.current;
      const localVideo = videoStreamRef.current;
      localAudio?.getTracks().forEach((t) => pc.addTrack(t, localAudio));
      localVideo?.getTracks().forEach((t) => pc.addTrack(t, localVideo));

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          onSendRtcSignal(peerId, { kind: 'ice', candidate: e.candidate.toJSON() });
        }
      };

      pc.ontrack = (e) => {
        const [stream] = e.streams;
        if (!stream) return;
        setRemoteMediaStreams((prev) => ({ ...prev, [peerId]: stream }));
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          peerConnsRef.current.delete(peerId);
          setRemoteMediaStreams((prev) => {
            const copy = { ...prev };
            delete copy[peerId];
            return copy;
          });
        }
      };

      peerConnsRef.current.set(peerId, pc);
      return pc;
    },
    [onSendRtcSignal]
  );

  // Process incoming WebRTC offers/answers/ICE candidates
  useEffect(() => {
    if (rtcSignalQueue.length === 0) return;
    const item = rtcSignalQueue[0];
    onShiftRtcSignal();

    (async () => {
      try {
        const pc = ensurePeerConnection(item.fromId);
        if (item.payload.kind === 'offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(item.payload.sdp));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          onSendRtcSignal(item.fromId, { kind: 'answer', sdp: answer });
        } else if (item.payload.kind === 'answer') {
          await pc.setRemoteDescription(new RTCSessionDescription(item.payload.sdp));
        } else if (item.payload.kind === 'ice') {
          await pc.addIceCandidate(new RTCIceCandidate(item.payload.candidate));
        }
      } catch {
        // Ignore transient signaling race
      }
    })();
  }, [rtcSignalQueue, onShiftRtcSignal, ensurePeerConnection, onSendRtcSignal]);

  const initiateOffersToPeers = useCallback(async () => {
    for (const peer of remotePlayers) {
      if (selfId && selfId < peer.id) {
        try {
          const pc = ensurePeerConnection(peer.id);
          const localAudio = audioStreamRef.current;
          const localVideo = videoStreamRef.current;
          const senders = pc.getSenders();
          localAudio?.getTracks().forEach((t) => {
            if (!senders.some((s) => s.track === t)) pc.addTrack(t, localAudio);
          });
          localVideo?.getTracks().forEach((t) => {
            if (!senders.some((s) => s.track === t)) pc.addTrack(t, localVideo);
          });
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          onSendRtcSignal(peer.id, { kind: 'offer', sdp: offer });
        } catch {
          // Ignore failed WebRTC offer
        }
      }
    }
  }, [remotePlayers, selfId, ensurePeerConnection, onSendRtcSignal]);

  const stopMic = useCallback(() => {
    audioStreamRef.current?.getTracks().forEach((t) => t.stop());
    audioStreamRef.current = null;
    if (speakingTimerRef.current !== null) {
      window.clearInterval(speakingTimerRef.current);
      speakingTimerRef.current = null;
    }
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    micSpeakingRef.current = false;
    setMicSpeaking(false);
    setMicLevel(0);
    setMicEnabled(false);
    setMicDeviceLabel('Headset Mic Muted');
  }, []);

  const handleToggleMic = async () => {
    if (micEnabled) {
      stopMic();
      setMicNotice(null);
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicNotice('Microphone API unavailable in this browser — text & quick callouts ready.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;
      const track = stream.getAudioTracks()[0];
      setMicDeviceLabel(track?.label ? track.label.slice(0, 28) : 'Active Headset Mic');
      setMicNotice(null);
      setMicEnabled(true);

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        speakingTimerRef.current = window.setInterval(() => {
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const avg = sum / data.length;
          const norm = Math.min(100, Math.round((avg / 64) * 100));
          setMicLevel(norm);
          const nowSpeaking = norm > 14;
          if (nowSpeaking !== micSpeakingRef.current) {
            micSpeakingRef.current = nowSpeaking;
            setMicSpeaking(nowSpeaking);
          }
        }, 120);
      }
      initiateOffersToPeers();
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Microphone permission blocked — allow mic in browser settings or use tactical callouts.'
          : 'No headset microphone detected — text chat & quick callouts remain active.';
      setMicNotice(msg);
      setMicEnabled(false);
    }
  };

  const stopCamera = useCallback(() => {
    videoStreamRef.current?.getTracks().forEach((t) => t.stop());
    videoStreamRef.current = null;
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    setCameraOn(false);
    setCamNotice('Camera off — stays private until you switch it on.');
  }, []);

  const handleToggleCamera = async () => {
    if (cameraOn) {
      stopCamera();
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCamNotice('Camera access is unavailable in this browser environment.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 320 }, height: { ideal: 180 }, facingMode: 'user' },
        audio: false,
      });
      videoStreamRef.current = stream;
      setCameraOn(true);
      setCamNotice('Camera active · Local preview enabled (press Cam Off anytime)');
      initiateOffersToPeers();
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Camera permission denied — video preview remains off.'
          : 'No camera device found — voice/text comms still active.';
      setCamNotice(msg);
      setCameraOn(false);
    }
  };

  useEffect(() => {
    const connections = peerConnsRef.current;
    return () => {
      stopMic();
      stopCamera();
      connections.forEach((pc) => pc.close());
      connections.clear();
    };
  }, [stopMic, stopCamera]);

  const handleSubmitChat = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftText.trim();
    if (!cleaned) return;
    onSendChat(chatChannel, cleaned, false);
    setDraftText('');
    soundEngine.playRadioChirp();
  };

  const handleQuickCallout = (messageText: string) => {
    onSendChat(chatChannel, messageText, true);
    soundEngine.playRadioChirp();
  };

  const handleJoinCustomRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customRoomInput.trim();
    if (!cleaned) return;
    onRoomChange(cleaned);
    setCustomRoomInput('');
  };

  const activeSpeakingCount = players.filter((p) => !p.micMuted && p.speaking).length;

  if (!open) {
    return (
      <button
        type="button"
        onClick={onToggleOpen}
        aria-label="Open Tactical Comms Sidebar"
        className="fixed right-2 sm:right-4 top-[148px] sm:top-[168px] 2xl:right-6 2xl:top-[184px] z-30 flex items-center gap-2 rounded-xl border border-cyan-500/45 bg-[#080E1A]/95 px-3 py-2 text-xs font-semibold text-cyan-200 shadow-xl transition-colors hover:border-cyan-400 hover:text-white whitespace-nowrap shrink-0"
      >
        <MessageSquare className="h-4 w-4 text-cyan-400" />
        <span>Comms</span>
        <span className="font-mono text-[11px] text-slate-300">
          {players.length}
        </span>
        {activeSpeakingCount > 0 && (
          <Headphones className="h-3.5 w-3.5 text-emerald-400" />
        )}
        {unreadCount > 0 && (
          <span className="rounded-md bg-amber-500 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-950">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>
    );
  }

  return (
    <aside
      aria-label="War Room Comms Sidebar"
      className="fixed top-2 right-2 bottom-2 sm:top-4 sm:right-4 sm:bottom-4 2xl:top-6 2xl:right-6 2xl:bottom-6 z-30 flex w-[min(92vw,345px)] sm:w-[348px] 2xl:w-[388px] flex-col rounded-2xl border border-slate-700/85 bg-[#080E1A]/96 text-slate-100 shadow-2xl overflow-hidden"
    >
      {/* Sidebar Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3 py-2.5 bg-[#0B1222]">
        <div className="flex items-center gap-2 min-w-0">
          <Radio className="h-4 w-4 text-cyan-400 shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-display text-xs sm:text-sm font-bold tracking-wide text-white truncate">
                {playMode === 'solo' ? 'SOLO COMMS DECK' : 'WAR ROOM COMMS'}
              </span>
              <span
                className={`text-[10px] font-mono font-semibold ${
                  playMode === 'solo'
                    ? 'text-sky-300'
                    : connectionState === 'connected'
                    ? 'text-emerald-400'
                    : 'text-amber-300'
                }`}
              >
                {playMode === 'solo'
                  ? 'SOLO'
                  : connectionState === 'connected'
                  ? 'SYNC'
                  : 'SYNCING'}
              </span>
            </div>
            <div className="text-[10px] font-mono text-slate-400 truncate">
              {playMode === 'solo'
                ? 'Solo Campaign · +2 AI Escort Wingmen'
                : `${roomId} · ${players.length} Live ${players.length === 1 ? 'Pilot' : 'Pilots'}${
                    aiSupportCount > 0 ? ` + ${aiSupportCount} AI Escort` : ''
                  }`}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleOpen}
          aria-label="Collapse Comms Sidebar"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-300 hover:border-slate-500 hover:text-white shrink-0"
        >
          <PanelRightClose className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Hide</span>
        </button>
      </div>

      {/* Mode & Optional AI Commander Tactical Radio Deck */}
      <div className="border-b border-slate-800 bg-[#09101E] px-3 py-2 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-0.5 border border-slate-800">
            <button
              type="button"
              onClick={() => onPlayModeChange('solo')}
              className={`rounded-md px-2 py-1 text-[10px] font-semibold transition-colors whitespace-nowrap ${
                playMode === 'solo'
                  ? 'bg-sky-500/25 text-sky-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Solo Campaign
            </button>
            <button
              type="button"
              onClick={() => onPlayModeChange('multiplayer')}
              className={`rounded-md px-2 py-1 text-[10px] font-semibold transition-colors whitespace-nowrap ${
                playMode === 'multiplayer'
                  ? 'bg-emerald-500/25 text-emerald-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              War Room
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleAiRadio}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition-colors whitespace-nowrap ${
              aiRadioEnabled
                ? 'border-emerald-400/75 bg-emerald-500/20 text-emerald-200'
                : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
            }`}
          >
            <Radio className="h-3 w-3" />
            <span>AI Radio: {aiRadioEnabled ? 'On' : 'Off'}</span>
          </button>
        </div>
        {aiRadioNote && (
          <p className="text-[10px] leading-snug text-amber-300 bg-amber-950/40 border border-amber-500/30 rounded-lg px-2 py-1">
            {aiRadioNote}
          </p>
        )}
      </div>

      {/* Section Tabs: Chat + Callouts vs Squad + Room */}
      <div className="grid grid-cols-2 border-b border-slate-800 bg-[#0A111F] text-xs font-semibold">
        <button
          type="button"
          onClick={() => setActiveTab('chat')}
          className={`flex items-center justify-center gap-1.5 py-2 transition-colors border-b-2 ${
            activeTab === 'chat'
              ? 'border-cyan-400 text-cyan-200 bg-cyan-500/10'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" />
          <span>Radio & Callouts</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('squad')}
          className={`flex items-center justify-center gap-1.5 py-2 transition-colors border-b-2 ${
            activeTab === 'squad'
              ? 'border-emerald-400 text-emerald-200 bg-emerald-500/10'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          <span>Squad & Room ({playMode === 'solo' ? 2 : players.length})</span>
        </button>
      </div>

      {/* Headset Mic & Optional Camera Deck */}
      <div className="border-b border-slate-800 bg-[#0B1220] px-3 py-2 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Headphones
              className={`h-3.5 w-3.5 shrink-0 ${
                micEnabled ? (micSpeaking ? 'text-emerald-400' : 'text-cyan-300') : 'text-slate-500'
              }`}
            />
            <span className="text-[11px] font-mono text-slate-300 truncate">
              {micDeviceLabel}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleMic}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                micEnabled
                  ? micSpeaking
                    ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                    : 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
              }`}
            >
              {micEnabled ? <Mic className="h-3 w-3" /> : <MicOff className="h-3 w-3" />}
              <span>{micEnabled ? 'Mic On' : 'Muted'}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleCamera}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                cameraOn
                  ? 'border-amber-400/80 bg-amber-500/20 text-amber-200'
                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
              }`}
            >
              {cameraOn ? <Camera className="h-3 w-3" /> : <CameraOff className="h-3 w-3" />}
              <span>{cameraOn ? 'Cam On' : 'Cam Off'}</span>
            </button>
          </div>
        </div>

        {/* Live Voice Level Meter */}
        {micEnabled && (
          <div className="flex items-center gap-2">
            <span
              className={`text-[10px] font-mono font-semibold ${
                micSpeaking ? 'text-emerald-300' : 'text-slate-400'
              }`}
            >
              {micSpeaking ? 'TX VOICE' : 'STANDBY'}
            </span>
            <div className="flex-1 h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-all duration-100 ${
                  micSpeaking ? 'bg-emerald-400' : 'bg-cyan-500/70'
                }`}
                style={{ width: `${Math.max(4, micLevel)}%` }}
              />
            </div>
          </div>
        )}

        {micNotice && (
          <p className="text-[10px] leading-snug text-amber-300 bg-amber-950/50 border border-amber-500/30 rounded-lg px-2 py-1">
            {micNotice}
          </p>
        )}

        {/* Compact Optional Camera Preview Tile (Only active when toggled ON) */}
        {cameraOn ? (
          <div className="space-y-1">
            <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-amber-400/50 bg-black">
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className="h-full w-full object-cover"
              />
              <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded bg-[#050912]/85 px-1.5 py-0.5 text-[10px] font-mono text-amber-200">
                <Video className="h-3 w-3 text-amber-400" />
                <span>YOU · {micEnabled ? 'MIC LIVE' : 'MUTED'}</span>
              </div>
            </div>
            <p className="text-[10px] text-slate-400">{camNotice}</p>
          </div>
        ) : (
          <p className="text-[10px] text-slate-500">{camNotice}</p>
        )}

        {/* Remote Peer Media Tiles (if a connected pilot shares video/audio via WebRTC) */}
        {Object.entries(remoteMediaStreams).map(([peerId, stream]) => {
          const peer = players.find((p) => p.id === peerId);
          return (
            <div
              key={peerId}
              className="relative aspect-video w-full overflow-hidden rounded-lg border border-cyan-500/40 bg-black"
            >
              <video
                autoPlay
                playsInline
                ref={(el) => {
                  if (el && el.srcObject !== stream) el.srcObject = stream;
                }}
                className="h-full w-full object-cover"
              />
              <div className="absolute bottom-1.5 left-1.5 rounded bg-[#050912]/85 px-1.5 py-0.5 text-[10px] font-mono text-cyan-200">
                {peer?.callsign ?? 'SQUADMATE'}
              </div>
            </div>
          );
        })}
      </div>

      {activeTab === 'chat' ? (
        <div className="flex flex-1 flex-col min-h-0">
          {/* Channel Switcher: Team Squad vs Global War */}
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-slate-800/80 bg-[#0A111D]">
            <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-0.5 border border-slate-800">
              <button
                type="button"
                onClick={() => setChatChannel('team')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  chatChannel === 'team'
                    ? 'bg-cyan-500/25 text-cyan-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Team Squad ({FACTIONS[factionId].shortName})
              </button>
              <button
                type="button"
                onClick={() => setChatChannel('global')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  chatChannel === 'global'
                    ? 'bg-amber-500/25 text-amber-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Global War
              </button>
            </div>
            <span className="text-[10px] font-mono text-slate-500">
              {filteredMessages.length} msg
            </span>
          </div>

          {/* Scrollable Message History */}
          <div className="flex-1 overflow-y-auto px-3 py-2 space-y-2 min-h-0">
            {playMode === 'solo' ? (
              <div className="rounded-xl border border-sky-500/30 bg-[#0D1526] p-3 text-[11px] text-slate-300 leading-relaxed space-y-2">
                <div>
                  Solo Campaign mode is active. Live War Room networking is paused while allied AI wingmen fly escort on your wing.
                </div>
                <button
                  type="button"
                  onClick={() => onPlayModeChange('multiplayer')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                >
                  <Users className="h-3 w-3" />
                  <span>Join Live War Room</span>
                </button>
              </div>
            ) : filteredMessages.length === 0 ? (
              <div className="rounded-xl border border-slate-800/80 bg-[#0D1526] p-3 text-[11px] text-slate-400 leading-relaxed">
                {chatChannel === 'team'
                  ? `Team Squad channel active for ${FACTIONS[factionId].name}. Use one-tap callouts below or type a radio message.`
                  : 'Global War channel connects all factions in this theater room.'}
              </div>
            ) : (
              filteredMessages.map((msg) => {
                const isSelf = msg.senderId === selfId;
                return (
                  <div
                    key={msg.id}
                    className={`rounded-xl border px-2.5 py-2 text-xs ${
                      msg.isCallout
                        ? 'border-amber-400/45 bg-amber-500/10'
                        : isSelf
                        ? 'border-cyan-500/35 bg-cyan-500/10'
                        : 'border-slate-800 bg-[#0D1526]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <FactionFlag
                          faction={msg.factionId}
                          className="w-4 h-3 border border-slate-700 shrink-0"
                        />
                        <span className="font-semibold text-slate-100 truncate">
                          {msg.senderCallsign}
                        </span>
                        <span className="font-mono text-cyan-300 shrink-0">
                          {SQUAD_ROLES[msg.role].shortName}
                        </span>
                      </div>
                      <span className="font-mono text-slate-500 shrink-0">
                        {formatClock(msg.timestamp)}
                      </span>
                    </div>
                    <p
                      className={`mt-1 leading-snug break-words ${
                        msg.isCallout ? 'font-medium text-amber-200' : 'text-slate-200'
                      }`}
                    >
                      {msg.text}
                    </p>
                  </div>
                );
              })
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Quick Tactical Callouts Bar */}
          <div className="border-t border-slate-800 bg-[#0B1220] px-2.5 py-2 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-semibold text-slate-400">
              <span>QUICK TACTICAL CALLOUTS (1-TAP)</span>
              <span className="font-mono text-cyan-300">
                → {chatChannel === 'team' ? 'TEAM' : 'GLOBAL'}
              </span>
            </div>
            <div className="flex flex-wrap gap-1">
              {TACTICAL_CALLOUTS.map((callout) => (
                <button
                  key={callout.id}
                  type="button"
                  title={callout.message}
                  onClick={() => handleQuickCallout(callout.message)}
                  className={`rounded-lg border px-2 py-1 text-[10px] font-semibold transition-colors whitespace-nowrap ${
                    callout.category === 'strike'
                      ? 'border-rose-500/40 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20'
                      : callout.category === 'orbital'
                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
                      : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20'
                  }`}
                >
                  {callout.shortLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Chat Input Form */}
          <form
            onSubmit={handleSubmitChat}
            className="flex items-center gap-1.5 border-t border-slate-800 bg-[#080E1A] p-2.5"
          >
            <input
              type="text"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              maxLength={240}
              placeholder={
                chatChannel === 'team'
                  ? `Message ${FACTIONS[factionId].shortName} squad...`
                  : 'Message Global War room...'
              }
              className="flex-1 min-w-0 rounded-lg border border-slate-700 bg-[#0D1526] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Send message"
              className="inline-flex items-center justify-center rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 shrink-0"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      ) : (
        /* Squad Roster, War Room Switcher & Role Selector Tab */
        <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-3 min-h-0">
          {/* Active War Room Selector */}
          <div className="rounded-xl border border-slate-800 bg-[#0D1526] p-2.5 space-y-2">
            <div className="text-[11px] font-semibold text-slate-300">
              Active Global War Room
            </div>
            <select
              aria-label="Select War Room"
              value={
                WAR_ROOM_PRESETS.some((r) => r.id === roomId) ? roomId : '__custom__'
              }
              onChange={(e) => {
                if (e.target.value !== '__custom__') onRoomChange(e.target.value);
              }}
              className="w-full rounded-lg border border-slate-700 bg-[#080E1A] px-2.5 py-1.5 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
            >
              {WAR_ROOM_PRESETS.map((preset) => {
                const summary = roomSummaries.find((s) => s.roomId === preset.id);
                const count = summary?.playerCount ?? 0;
                return (
                  <option key={preset.id} value={preset.id}>
                    {preset.name} ({count} online)
                  </option>
                );
              })}
              {!WAR_ROOM_PRESETS.some((r) => r.id === roomId) && (
                <option value="__custom__">Custom Room: {roomId}</option>
              )}
            </select>

            <form onSubmit={handleJoinCustomRoom} className="flex items-center gap-1.5">
              <input
                type="text"
                value={customRoomInput}
                onChange={(e) => setCustomRoomInput(e.target.value)}
                placeholder="Custom room code (e.g. nato-ops)"
                className="flex-1 min-w-0 rounded-lg border border-slate-700 bg-[#080E1A] px-2.5 py-1 text-[11px] text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg border border-cyan-500/45 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25 shrink-0"
              >
                Join
              </button>
            </form>
          </div>

          {/* Live Mid-Sortie Role Switcher */}
          <div className="rounded-xl border border-slate-800 bg-[#0D1526] p-2.5 space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-300">
              Your Squad Role (Active Anytime)
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {SQUAD_ROLE_LIST.map((r) => {
                const active = r.id === role;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onRoleChange(r.id)}
                    className={`rounded-lg border p-2 text-left transition-colors ${
                      active
                        ? 'border-emerald-400 bg-emerald-500/15 text-white'
                        : 'border-slate-800 bg-[#080E1A] text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>{r.name}</span>
                      {active && <span className="font-mono text-[10px] text-emerald-300">ACTIVE</span>}
                    </div>
                    <div className="mt-0.5 text-[10px] text-cyan-300">{r.perkLabel}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Deployed Pilots + Friendly AI Escort Support */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300">
              <span>Deployed Pilots in Theater</span>
              <span className="font-mono text-emerald-300">{players.length} LIVE</span>
            </div>

            {players.map((p) => {
              const isSelf = p.id === selfId;
              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs ${
                    p.speaking && !p.micMuted
                      ? 'border-emerald-400 bg-emerald-500/10'
                      : isSelf
                      ? 'border-cyan-500/40 bg-cyan-500/10'
                      : 'border-slate-800 bg-[#0D1526]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FactionFlag
                      faction={p.factionId}
                      className="w-5 h-3.5 border border-slate-700 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-white truncate">
                          {p.callsign}
                        </span>
                        {isSelf && (
                          <span className="text-[10px] font-mono text-cyan-300">YOU</span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {SQUAD_ROLES[p.role].shortName} · {p.aircraftName} ·{' '}
                        {altitudeBandShort(p.altitudeKm)} {Math.round(p.altitudeKm)}km
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {p.cameraOn && <Video className="h-3.5 w-3.5 text-amber-300" />}
                    {p.micMuted ? (
                      <MicOff className="h-3.5 w-3.5 text-slate-500" />
                    ) : (
                      <Mic
                        className={`h-3.5 w-3.5 ${
                          p.speaking ? 'text-emerald-400' : 'text-cyan-300'
                        }`}
                      />
                    )}
                  </div>
                </div>
              );
            })}

            {aiEscortUnits.length > 0 && (
              <div className="pt-1 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-semibold text-slate-400">
                  <span>Allied AI Escort Support (Solo / Low-Traffic)</span>
                  <Shield className="h-3 w-3 text-sky-400" />
                </div>
                {aiEscortUnits.map((ai) => (
                  <div
                    key={ai.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-[#0A111E] px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FactionFlag
                        faction={factionId}
                        className="w-4 h-3 border border-slate-700 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-medium text-slate-200 truncate">{ai.callsign}</div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {SQUAD_ROLES[ai.role].shortName} · {ai.aircraft}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono text-[10px] text-sky-400 shrink-0">AI WING</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  );
};
