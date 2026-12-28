import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  BoardStroke,
  ChatMessage,
  LiveSessionState,
  MessageKind,
  Participant,
  ReactionKey,
  RtcSignalMessage,
  RtcSignalType,
  SpotlightLesson,
  UserRole,
} from '../types';

interface UseClassroomSocketOptions {
  roomCode: string;
  userId: string;
  name: string;
  role: UserRole;
  enabled: boolean;
}

export function useClassroomSocket({
  roomCode,
  userId,
  name,
  role,
  enabled,
}: UseClassroomSocketOptions) {
  const clientIdRef = useRef<string>(`c-${Math.random().toString(36).slice(2, 10)}`);
  const wsRef = useRef<WebSocket | null>(null);

  const [connected, setConnected] = useState(false);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [strokes, setStrokes] = useState<BoardStroke[]>([]);
  const [liveSession, setLiveSession] = useState<LiveSessionState | null>(null);
  const [videoLocked, setVideoLocked] = useState(false);
  const [activeLesson, setActiveLesson] = useState<SpotlightLesson | null>(null);
  const [serverClockOffset, setServerClockOffset] = useState(0);

  const rtcHandlersRef = useRef<{
    onSignal?: (msg: RtcSignalMessage) => void;
    onPeerJoined?: (clientId: string) => void;
    onPeerLeft?: (clientId: string) => void;
    onForceMute?: (by?: string) => void;
    onKicked?: (by?: string) => void;
    onCallEnded?: (by?: string) => void;
    onJoinDenied?: (reason: string) => void;
  }>({});

  const nameRef = useRef(name);
  nameRef.current = name;

  useEffect(() => {
    if (!enabled || !roomCode || !userId) {
      setConnected(false);
      setParticipants([]);
      setChat([]);
      setStrokes([]);
      setLiveSession(null);
      setVideoLocked(false);
      setActiveLesson(null);
      return;
    }

    // Clear previous room state before connecting to the new room
    setParticipants([]);
    setChat([]);
    setStrokes([]);
    setLiveSession(null);
    setVideoLocked(false);
    setActiveLesson(null);

    let cancelled = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (cancelled) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.addEventListener('open', () => {
        if (cancelled) {
          ws.close();
          return;
        }
        setConnected(true);
        ws.send(
          JSON.stringify({
            type: 'room:join',
            roomCode,
            clientId: clientIdRef.current,
            userId,
            name: nameRef.current,
            role,
          })
        );
      });

      ws.addEventListener('message', (event) => {
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        const type = data.type;
        if (type === 'room:init') {
          setParticipants((data.participants as Participant[]) || []);
          setChat((data.chat as ChatMessage[]) || []);
          setStrokes((data.strokes as BoardStroke[]) || []);
          setLiveSession((data.liveSession as LiveSessionState | null) || null);
          setVideoLocked(Boolean(data.videoLocked));
          setActiveLesson((data.activeLesson as SpotlightLesson | null) || null);
          if (typeof data.serverTime === 'number') {
            setServerClockOffset(data.serverTime - Date.now());
          }
          return;
        }

        if (type === 'room:state') {
          if (typeof data.videoLocked === 'boolean') setVideoLocked(data.videoLocked);
          if ('activeLesson' in data) {
            setActiveLesson((data.activeLesson as SpotlightLesson | null) || null);
          }
          return;
        }

        if (type === 'participant:joined') {
          const p = data.participant as Participant;
          setParticipants((prev) =>
            prev.some((x) => x.clientId === p.clientId) ? prev : [...prev, p]
          );
          return;
        }

        if (type === 'participant:updated') {
          const p = data.participant as Participant;
          setParticipants((prev) => prev.map((x) => (x.clientId === p.clientId ? p : x)));
          return;
        }

        if (type === 'participant:left') {
          const cid = data.clientId as string;
          setParticipants((prev) => prev.filter((x) => x.clientId !== cid));
          rtcHandlersRef.current.onPeerLeft?.(cid);
          return;
        }

        if (type === 'rtc:peer-joined') {
          const cid = data.clientId as string;
          if (cid) rtcHandlersRef.current.onPeerJoined?.(cid);
          return;
        }

        if (type === 'rtc:peer-left') {
          const cid = data.clientId as string;
          if (cid) rtcHandlersRef.current.onPeerLeft?.(cid);
          return;
        }

        if (type === 'rtc:force-mute') {
          rtcHandlersRef.current.onForceMute?.(typeof data.by === 'string' ? data.by : undefined);
          return;
        }

        if (type === 'rtc:kicked') {
          rtcHandlersRef.current.onKicked?.(typeof data.by === 'string' ? data.by : undefined);
          return;
        }

        if (type === 'rtc:call-ended') {
          rtcHandlersRef.current.onCallEnded?.(typeof data.by === 'string' ? data.by : undefined);
          return;
        }

        if (type === 'rtc:join-denied') {
          rtcHandlersRef.current.onJoinDenied?.(
            typeof data.reason === 'string'
              ? data.reason
              : 'La salle est verrouillée par l’enseignant.'
          );
          return;
        }

        if (type === 'rtc:signal') {
          const fromClientId = data.fromClientId as string;
          const signalType = data.signalType as RtcSignalType;
          if (fromClientId && signalType) {
            rtcHandlersRef.current.onSignal?.({
              fromClientId,
              signalType,
              data: data.data,
            });
          }
          return;
        }

        if (type === 'chat:message') {
          const msg = data.message as ChatMessage;
          setChat((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          return;
        }

        if (type === 'chat:updated') {
          const msg = data.message as ChatMessage;
          setChat((prev) => prev.map((m) => (m.id === msg.id ? msg : m)));
          return;
        }

        if (type === 'board:stroke') {
          const stroke = data.stroke as BoardStroke;
          setStrokes((prev) => (prev.some((s) => s.id === stroke.id) ? prev : [...prev, stroke]));
          return;
        }

        if (type === 'board:undo') {
          const sid = data.strokeId as string;
          setStrokes((prev) => prev.filter((s) => s.id !== sid));
          return;
        }

        if (type === 'board:clear') {
          setStrokes([]);
          return;
        }

        if (type === 'live:updated') {
          setLiveSession((data.liveSession as LiveSessionState | null) || null);
          if (typeof data.serverTime === 'number') {
            setServerClockOffset(data.serverTime - Date.now());
          }
        }
      });

      ws.addEventListener('close', () => {
        setConnected(false);
        if (!cancelled) {
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      });
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [enabled, roomCode, userId, role]);

  const sendRaw = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const updatePresence = useCallback(
    (patch: Partial<Pick<Participant, 'handRaised'>>) => {
      setParticipants((prev) =>
        prev.map((p) => (p.clientId === clientIdRef.current ? { ...p, ...patch } : p))
      );
      sendRaw({ type: 'participant:update', ...patch });
    },
    [sendRaw]
  );

  const sendChatMessage = useCallback(
    (options: {
      text: string;
      kind?: MessageKind;
      replyToId?: string | null;
      poll?: { question: string; options: string[] };
    }) => {
      const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      if (options.kind === 'poll' && options.poll) {
        sendRaw({
          type: 'chat:message',
          id,
          kind: 'poll',
          text: options.poll.question,
          replyToId: options.replyToId || null,
          poll: options.poll,
        });
        return;
      }
      const clean = options.text.trim().slice(0, 800);
      if (!clean) return;
      sendRaw({
        type: 'chat:message',
        id,
        kind: options.kind || 'text',
        text: clean,
        replyToId: options.replyToId || null,
      });
    },
    [sendRaw]
  );

  const toggleReaction = useCallback(
    (messageId: string, reaction: ReactionKey) => {
      sendRaw({ type: 'chat:react', messageId, reaction });
    },
    [sendRaw]
  );

  const togglePin = useCallback(
    (messageId: string) => {
      sendRaw({ type: 'chat:pin', messageId });
    },
    [sendRaw]
  );

  const toggleAnswered = useCallback(
    (messageId: string) => {
      sendRaw({ type: 'chat:answer', messageId });
    },
    [sendRaw]
  );

  const votePoll = useCallback(
    (messageId: string, optionId: string) => {
      sendRaw({ type: 'chat:vote', messageId, optionId });
    },
    [sendRaw]
  );

  const closePoll = useCallback(
    (messageId: string) => {
      sendRaw({ type: 'chat:close-poll', messageId });
    },
    [sendRaw]
  );

  const sendStroke = useCallback(
    (stroke: BoardStroke) => {
      setStrokes((prev) => (prev.some((s) => s.id === stroke.id) ? prev : [...prev, stroke]));
      sendRaw({ type: 'board:stroke', stroke });
    },
    [sendRaw]
  );

  const undoStroke = useCallback(() => {
    sendRaw({ type: 'board:undo' });
  }, [sendRaw]);

  const clearBoard = useCallback(() => {
    setStrokes([]);
    sendRaw({ type: 'board:clear' });
  }, [sendRaw]);

  const startLiveSession = useCallback(
    (assignmentId: string, title: string, durationMinutes: number, totalQuestions: number) => {
      sendRaw({ type: 'live:start', assignmentId, title, durationMinutes, totalQuestions });
    },
    [sendRaw]
  );

  const endLiveSession = useCallback(() => {
    sendRaw({ type: 'live:end' });
  }, [sendRaw]);

  const reportLiveProgress = useCallback(
    (assignmentId: string, answeredCount: number, submitted: boolean) => {
      sendRaw({ type: 'live:progress', assignmentId, answeredCount, submitted });
    },
    [sendRaw]
  );

  const registerRtcHandlers = useCallback(
    (handlers: {
      onSignal?: (msg: RtcSignalMessage) => void;
      onPeerJoined?: (clientId: string) => void;
      onPeerLeft?: (clientId: string) => void;
      onForceMute?: (by?: string) => void;
      onKicked?: (by?: string) => void;
      onCallEnded?: (by?: string) => void;
      onJoinDenied?: (reason: string) => void;
    }) => {
      rtcHandlersRef.current = handlers;
    },
    []
  );

  const rtcJoin = useCallback(
    (state: { audioMuted: boolean; videoOff: boolean }) => {
      sendRaw({ type: 'rtc:join', ...state });
    },
    [sendRaw]
  );

  const rtcLeave = useCallback(() => {
    sendRaw({ type: 'rtc:leave' });
  }, [sendRaw]);

  const rtcUpdateMediaState = useCallback(
    (state: Partial<{ audioMuted: boolean; videoOff: boolean; screenSharing: boolean }>) => {
      sendRaw({ type: 'rtc:media-state', ...state });
    },
    [sendRaw]
  );

  const rtcSendSignal = useCallback(
    (targetClientId: string, signalType: RtcSignalType, data: unknown) => {
      sendRaw({ type: 'rtc:signal', targetClientId, signalType, data });
    },
    [sendRaw]
  );

  const setRoomLock = useCallback(
    (locked: boolean) => {
      sendRaw({ type: 'room:lock', locked });
    },
    [sendRaw]
  );

  const setSpotlightLesson = useCallback(
    (lesson: SpotlightLesson | null) => {
      sendRaw({ type: 'room:spotlight-lesson', lesson });
    },
    [sendRaw]
  );

  const modMuteParticipant = useCallback(
    (targetClientId: string) => {
      sendRaw({ type: 'rtc:mod-mute', targetClientId });
    },
    [sendRaw]
  );

  const modLowerHand = useCallback(
    (targetClientId: string) => {
      sendRaw({ type: 'rtc:mod-lower-hand', targetClientId });
    },
    [sendRaw]
  );

  const modKickParticipant = useCallback(
    (targetClientId: string) => {
      sendRaw({ type: 'rtc:mod-kick', targetClientId });
    },
    [sendRaw]
  );

  const modEndCallForAll = useCallback(() => {
    sendRaw({ type: 'rtc:mod-end-all' });
  }, [sendRaw]);

  return {
    clientId: clientIdRef.current,
    connected,
    participants,
    chat,
    strokes,
    liveSession,
    videoLocked,
    activeLesson,
    serverClockOffset,
    updatePresence,
    sendChatMessage,
    toggleReaction,
    togglePin,
    toggleAnswered,
    votePoll,
    closePoll,
    sendStroke,
    undoStroke,
    clearBoard,
    startLiveSession,
    endLiveSession,
    reportLiveProgress,
    registerRtcHandlers,
    rtcJoin,
    rtcLeave,
    rtcUpdateMediaState,
    rtcSendSignal,
    setRoomLock,
    setSpotlightLesson,
    modMuteParticipant,
    modLowerHand,
    modKickParticipant,
    modEndCallForAll,
  };
}
