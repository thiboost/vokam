import { useCallback, useEffect, useRef, useState } from 'react';
import type { Participant, RtcSignalMessage, RtcSignalType } from '../types';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

interface UseEmbeddedVideoOptions {
  roomCode: string;
  selfClientId: string;
  participants: Participant[];
  registerRtcHandlers: (handlers: {
    onSignal?: (msg: RtcSignalMessage) => void;
    onPeerJoined?: (clientId: string) => void;
    onPeerLeft?: (clientId: string) => void;
    onForceMute?: (by?: string) => void;
    onKicked?: (by?: string) => void;
    onCallEnded?: (by?: string) => void;
    onJoinDenied?: (reason: string) => void;
  }) => void;
  rtcJoin: (state: { audioMuted: boolean; videoOff: boolean }) => void;
  rtcLeave: () => void;
  rtcUpdateMediaState: (
    state: Partial<{ audioMuted: boolean; videoOff: boolean; screenSharing: boolean }>
  ) => void;
  rtcSendSignal: (targetClientId: string, signalType: RtcSignalType, data: unknown) => void;
}

export function useEmbeddedVideo({
  roomCode,
  selfClientId,
  participants,
  registerRtcHandlers,
  rtcJoin,
  rtcLeave,
  rtcUpdateMediaState,
  rtcSendSignal,
}: UseEmbeddedVideoOptions) {
  const [inCall, setInCall] = useState(false);
  const [joining, setJoining] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [audioMuted, setAudioMuted] = useState(false);
  const [videoOff, setVideoOff] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);

  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const inCallRef = useRef(false);

  useEffect(() => {
    localStreamRef.current = localStream;
  }, [localStream]);

  useEffect(() => {
    screenStreamRef.current = screenStream;
  }, [screenStream]);

  useEffect(() => {
    inCallRef.current = inCall;
  }, [inCall]);

  const closePeer = useCallback((peerId: string) => {
    const pc = peersRef.current.get(peerId);
    if (pc) {
      pc.ontrack = null;
      pc.onicecandidate = null;
      pc.onconnectionstatechange = null;
      pc.close();
      peersRef.current.delete(peerId);
    }
    pendingCandidatesRef.current.delete(peerId);
    setRemoteStreams((prev) => {
      if (!(peerId in prev)) return prev;
      const next = { ...prev };
      delete next[peerId];
      return next;
    });
  }, []);

  const attachCurrentTracks = useCallback((pc: RTCPeerConnection) => {
    const stream = localStreamRef.current;
    const screen = screenStreamRef.current;
    const senders = pc.getSenders();

    const audioTrack = stream?.getAudioTracks()[0] || null;
    if (audioTrack && !senders.some((s) => s.track?.kind === 'audio')) {
      pc.addTrack(audioTrack, stream!);
    }

    const activeVideoTrack = screen?.getVideoTracks()[0] || stream?.getVideoTracks()[0] || null;
    const activeVideoSource = screen?.getVideoTracks()[0] ? screen : stream;
    if (activeVideoTrack && activeVideoSource) {
      const existingVideoSender = senders.find((s) => s.track?.kind === 'video');
      if (existingVideoSender) {
        void existingVideoSender.replaceTrack(activeVideoTrack);
      } else {
        pc.addTrack(activeVideoTrack, activeVideoSource);
      }
    }
  }, []);

  const getOrCreatePeer = useCallback(
    (peerId: string): RTCPeerConnection => {
      const existing = peersRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      peersRef.current.set(peerId, pc);

      attachCurrentTracks(pc);

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          rtcSendSignal(peerId, 'ice', event.candidate.toJSON());
        }
      };

      pc.ontrack = (event) => {
        const stream = event.streams[0] || new MediaStream([event.track]);
        setRemoteStreams((prev) => ({ ...prev, [peerId]: stream }));
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          closePeer(peerId);
        }
      };

      return pc;
    },
    [attachCurrentTracks, closePeer, rtcSendSignal]
  );

  const flushCandidates = useCallback(async (peerId: string, pc: RTCPeerConnection) => {
    const list = pendingCandidatesRef.current.get(peerId);
    if (!list || list.length === 0) return;
    pendingCandidatesRef.current.delete(peerId);
    for (const candidate of list) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale candidate
      }
    }
  }, []);

  const createOfferToPeer = useCallback(
    async (peerId: string) => {
      const pc = getOrCreatePeer(peerId);
      if (pc.signalingState !== 'stable') return;
      try {
        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: true,
        });
        await pc.setLocalDescription(offer);
        rtcSendSignal(peerId, 'offer', pc.localDescription);
      } catch (err) {
        console.warn('WebRTC offer error:', err);
      }
    },
    [getOrCreatePeer, rtcSendSignal]
  );

  const renegotiateAll = useCallback(async () => {
    for (const peerId of Array.from(peersRef.current.keys())) {
      await createOfferToPeer(peerId);
    }
  }, [createOfferToPeer]);

  const stopScreenShareInternal = useCallback(
    async (notifyServer: boolean) => {
      const screen = screenStreamRef.current;
      if (screen) {
        screen.getTracks().forEach((t) => t.stop());
      }
      screenStreamRef.current = null;
      setScreenStream(null);
      setScreenSharing(false);

      const camTrack = localStreamRef.current?.getVideoTracks()[0] || null;
      for (const pc of peersRef.current.values()) {
        const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (videoSender) {
          try {
            await videoSender.replaceTrack(camTrack);
          } catch {
            // Ignore closed sender
          }
        }
      }
      if (notifyServer && inCallRef.current) {
        rtcUpdateMediaState({ screenSharing: false, videoOff: !camTrack || !camTrack.enabled });
      }
    },
    [rtcUpdateMediaState]
  );

  const forceStopLocalCall = useCallback(
    (notice: string) => {
      void stopScreenShareInternal(false);
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      setLocalStream(null);
      for (const peerId of Array.from(peersRef.current.keys())) {
        closePeer(peerId);
      }
      setRemoteStreams({});
      setAudioMuted(true);
      setVideoOff(true);
      setScreenSharing(false);
      inCallRef.current = false;
      setInCall(false);
      setJoining(false);
      setMediaNotice(notice);
    },
    [closePeer, stopScreenShareInternal]
  );

  // Register WebRTC signaling & moderation callbacks on the classroom WebSocket
  useEffect(() => {
    registerRtcHandlers({
      onPeerJoined: (peerId) => {
        if (!inCallRef.current || peerId === selfClientId) return;
        // Existing in-call peers initiate the offer to the new joiner
        void createOfferToPeer(peerId);
      },
      onPeerLeft: (peerId) => {
        closePeer(peerId);
      },
      onForceMute: (by) => {
        const stream = localStreamRef.current;
        if (stream) {
          stream.getAudioTracks().forEach((t) => (t.enabled = false));
        }
        setAudioMuted(true);
        setMediaNotice(
          by
            ? `${by} a coupé votre micro pour le confort de la classe.`
            : 'Votre micro a été coupé par l’enseignant.'
        );
      },
      onKicked: (by) => {
        forceStopLocalCall(
          by
            ? `Vous avez été retiré de la visioconférence par ${by}.`
            : 'Vous avez été retiré de la visioconférence par l’enseignant.'
        );
      },
      onCallEnded: (by) => {
        forceStopLocalCall(
          by
            ? `La visioconférence a été terminée par ${by}.`
            : 'La visioconférence a été terminée par l’enseignant.'
        );
      },
      onJoinDenied: (reason) => {
        forceStopLocalCall(reason);
      },
      onSignal: async ({ fromClientId, signalType, data }) => {
        if (!inCallRef.current || fromClientId === selfClientId) return;
        try {
          if (signalType === 'offer') {
            const pc = getOrCreatePeer(fromClientId);
            const desc = data as RTCSessionDescriptionInit;
            if (pc.signalingState !== 'stable') {
              await pc.setLocalDescription({ type: 'rollback' });
            }
            await pc.setRemoteDescription(new RTCSessionDescription(desc));
            await flushCandidates(fromClientId, pc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            rtcSendSignal(fromClientId, 'answer', pc.localDescription);
          } else if (signalType === 'answer') {
            const pc = peersRef.current.get(fromClientId);
            if (!pc) return;
            await pc.setRemoteDescription(
              new RTCSessionDescription(data as RTCSessionDescriptionInit)
            );
            await flushCandidates(fromClientId, pc);
          } else if (signalType === 'ice') {
            const candidate = data as RTCIceCandidateInit;
            const pc = peersRef.current.get(fromClientId);
            if (pc && pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(candidate));
            } else {
              const queue = pendingCandidatesRef.current.get(fromClientId) || [];
              queue.push(candidate);
              pendingCandidatesRef.current.set(fromClientId, queue.slice(-40));
            }
          }
        } catch (err) {
          console.warn('WebRTC signal handling error:', err);
        }
      },
    });
  }, [
    registerRtcHandlers,
    selfClientId,
    createOfferToPeer,
    closePeer,
    getOrCreatePeer,
    flushCandidates,
    rtcSendSignal,
    forceStopLocalCall,
  ]);

  const leaveCall = useCallback(() => {
    void stopScreenShareInternal(false);
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    setLocalStream(null);

    for (const peerId of Array.from(peersRef.current.keys())) {
      closePeer(peerId);
    }
    setRemoteStreams({});
    setAudioMuted(false);
    setVideoOff(false);
    setScreenSharing(false);
    setMediaNotice(null);

    if (inCallRef.current) {
      inCallRef.current = false;
      setInCall(false);
      rtcLeave();
    }
  }, [closePeer, rtcLeave, stopScreenShareInternal]);

  // Leave call cleanly if room changes or component unmounts
  useEffect(() => {
    return () => {
      if (inCallRef.current) {
        leaveCall();
      }
    };
  }, [roomCode, leaveCall]);

  const joinCall = useCallback(
    async (options: { audio: boolean; video: boolean }) => {
      setJoining(true);
      setMediaNotice(null);

      let stream: MediaStream | null = null;
      let effectiveAudioMuted = !options.audio;
      let effectiveVideoOff = !options.video;

      const canUseMedia =
        typeof navigator !== 'undefined' &&
        navigator.mediaDevices &&
        typeof navigator.mediaDevices.getUserMedia === 'function';

      if ((options.audio || options.video) && canUseMedia) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: options.audio
              ? { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
              : false,
            video: options.video
              ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }
              : false,
          });
        } catch {
          // Graceful fallback: try audio only if video failed
          if (options.audio) {
            try {
              stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
              effectiveVideoOff = true;
              setMediaNotice('Caméra indisponible ou refusée. Vous avez rejoint en audio uniquement.');
            } catch {
              effectiveAudioMuted = true;
              effectiveVideoOff = true;
              setMediaNotice(
                'Micro et caméra indisponibles ou bloqués. Vous avez rejoint en mode écoute.'
              );
            }
          } else {
            effectiveAudioMuted = true;
            effectiveVideoOff = true;
            setMediaNotice('Caméra indisponible ou bloquée. Vous avez rejoint en mode écoute.');
          }
        }
      } else if (options.audio || options.video) {
        effectiveAudioMuted = true;
        effectiveVideoOff = true;
        setMediaNotice('Périphériques audio/vidéo non détectés. Vous avez rejoint en mode écoute.');
      }

      if (stream) {
        if (effectiveAudioMuted) {
          stream.getAudioTracks().forEach((t) => (t.enabled = false));
        }
        if (effectiveVideoOff) {
          stream.getVideoTracks().forEach((t) => (t.enabled = false));
        }
      }

      localStreamRef.current = stream;
      setLocalStream(stream);
      setAudioMuted(effectiveAudioMuted);
      setVideoOff(effectiveVideoOff);
      inCallRef.current = true;
      setInCall(true);
      setJoining(false);

      rtcJoin({ audioMuted: effectiveAudioMuted, videoOff: effectiveVideoOff });

      // Ensure we stay compatible if any existing peer is already in call
      const otherInCall = participants.filter((p) => p.clientId !== selfClientId && p.inCall);
      for (const peer of otherInCall) {
        getOrCreatePeer(peer.clientId);
      }
    },
    [getOrCreatePeer, participants, rtcJoin, selfClientId]
  );

  const toggleAudio = useCallback(async () => {
    setMediaNotice(null);
    const stream = localStreamRef.current;
    const track = stream?.getAudioTracks()[0];

    if (track) {
      const nextMuted = track.enabled;
      track.enabled = !nextMuted;
      setAudioMuted(nextMuted);
      rtcUpdateMediaState({ audioMuted: nextMuted });
      return;
    }

    // Acquire mic dynamically if user joined in observer mode
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: false,
      });
      const newTrack = newStream.getAudioTracks()[0];
      if (!newTrack) return;

      const combined = localStreamRef.current
        ? new MediaStream([...localStreamRef.current.getTracks(), newTrack])
        : newStream;
      localStreamRef.current = combined;
      setLocalStream(combined);
      setAudioMuted(false);
      rtcUpdateMediaState({ audioMuted: false });

      for (const pc of peersRef.current.values()) {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'audio');
        if (sender) {
          await sender.replaceTrack(newTrack);
        } else {
          pc.addTrack(newTrack, combined);
        }
      }
      await renegotiateAll();
    } catch {
      setMediaNotice('Impossible d’activer le micro. Vérifiez les autorisations du navigateur.');
    }
  }, [renegotiateAll, rtcUpdateMediaState]);

  const toggleVideo = useCallback(async () => {
    setMediaNotice(null);
    const stream = localStreamRef.current;
    const track = stream?.getVideoTracks()[0];

    if (track) {
      const nextOff = track.enabled;
      track.enabled = !nextOff;
      setVideoOff(nextOff);
      rtcUpdateMediaState({ videoOff: nextOff });
      return;
    }

    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false,
      });
      const newTrack = newStream.getVideoTracks()[0];
      if (!newTrack) return;

      const combined = localStreamRef.current
        ? new MediaStream([...localStreamRef.current.getTracks(), newTrack])
        : newStream;
      localStreamRef.current = combined;
      setLocalStream(combined);
      setVideoOff(false);
      rtcUpdateMediaState({ videoOff: false });

      if (!screenSharing) {
        for (const pc of peersRef.current.values()) {
          const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
          if (sender) {
            await sender.replaceTrack(newTrack);
          } else {
            pc.addTrack(newTrack, combined);
          }
        }
        await renegotiateAll();
      }
    } catch {
      setMediaNotice('Impossible d’activer la caméra. Vérifiez les autorisations du navigateur.');
    }
  }, [renegotiateAll, rtcUpdateMediaState, screenSharing]);

  const toggleScreenShare = useCallback(async () => {
    setMediaNotice(null);
    if (screenSharing) {
      await stopScreenShareInternal(true);
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getDisplayMedia !== 'function'
    ) {
      setMediaNotice('Le partage d’écran n’est pas disponible sur cet appareil.');
      return;
    }

    try {
      const display = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const screenTrack = display.getVideoTracks()[0];
      if (!screenTrack) return;

      screenStreamRef.current = display;
      setScreenStream(display);
      setScreenSharing(true);
      rtcUpdateMediaState({ screenSharing: true, videoOff: false });

      screenTrack.onended = () => {
        void stopScreenShareInternal(true);
      };

      let addedNewSender = false;
      for (const pc of peersRef.current.values()) {
        const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (videoSender) {
          await videoSender.replaceTrack(screenTrack);
        } else {
          pc.addTrack(screenTrack, display);
          addedNewSender = true;
        }
      }
      if (addedNewSender) {
        await renegotiateAll();
      }
    } catch {
      // User cancelled share dialog — silently ignore
    }
  }, [renegotiateAll, rtcUpdateMediaState, screenSharing, stopScreenShareInternal]);

  return {
    inCall,
    joining,
    localStream,
    screenStream,
    remoteStreams,
    audioMuted,
    videoOff,
    screenSharing,
    mediaNotice,
    joinCall,
    leaveCall,
    toggleAudio,
    toggleVideo,
    toggleScreenShare,
  };
}
