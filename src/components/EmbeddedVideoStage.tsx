import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Hand,
  Headphones,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Video,
  VideoOff,
} from 'lucide-react';
import { ResilientImage } from './ResilientImage';
import { getInitials } from '../lib/validation';
import type { Participant, UserRole } from '../types';

const STUDIO_STAGE_IMG = '/src/assets/images/live_studio_stage_1798164258373.jpg';

interface VideoTileProps {
  stream: MediaStream | null;
  name: string;
  role: UserRole;
  isSelf?: boolean;
  mirror?: boolean;
  audioMuted?: boolean;
  videoOff?: boolean;
  screenSharing?: boolean;
  handRaised?: boolean;
  compact?: boolean;
}

function VideoTile({
  stream,
  name,
  role,
  isSelf = false,
  mirror = false,
  audioMuted = false,
  videoOff = false,
  screenSharing = false,
  handRaised = false,
  compact = false,
}: VideoTileProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
  }, [stream]);

  const showVideo = Boolean(stream && stream.getVideoTracks().length > 0 && (!videoOff || screenSharing));

  return (
    <div
      className={`relative rounded-2xl overflow-hidden bg-slate-900 border border-slate-800/80 ${
        compact ? 'aspect-video min-w-[160px] shrink-0' : 'aspect-video'
      }`}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={isSelf}
        className={`w-full h-full ${screenSharing ? 'object-contain bg-slate-950' : 'object-cover'} ${
          mirror && !screenSharing ? 'scale-x-[-1]' : ''
        } ${showVideo ? 'opacity-100' : 'opacity-0'}`}
      />

      {!showVideo && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-800 to-slate-950">
          <div
            className={`${
              compact ? 'w-11 h-11 text-sm' : 'w-16 h-16 text-xl'
            } rounded-full flex items-center justify-center font-semibold font-display ${
              role === 'teacher' ? 'bg-blue-700 text-white' : 'bg-slate-700 text-slate-100'
            }`}
          >
            {getInitials(name)}
          </div>
          {!compact && (
            <span className="text-xs text-slate-400 flex items-center gap-1">
              <VideoOff className="w-3.5 h-3.5" />
              Caméra coupée
            </span>
          )}
        </div>
      )}

      {/* Top status badges (icon + text, no hue-only signaling) */}
      <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between gap-2 pointer-events-none">
        {screenSharing ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-700/90 text-white text-[11px] font-medium">
            <MonitorUp className="w-3 h-3" />
            Partage d’écran
          </span>
        ) : (
          <span />
        )}
        {handRaised && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-medium">
            <Hand className="w-3 h-3" />
            Main levée
          </span>
        )}
      </div>

      {/* Bottom name & mic state bar */}
      <div className="absolute bottom-2.5 inset-x-2.5 flex items-center justify-between gap-2 pointer-events-none">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-950/65 backdrop-blur-sm text-white text-xs font-medium truncate max-w-[80%]">
          <span className="truncate">
            {name}
            {isSelf ? ' (Vous)' : ''}
          </span>
          {!compact && (
            <span className="text-slate-300 text-[11px] shrink-0">
              · {role === 'teacher' ? 'Prof' : 'Étudiant'}
            </span>
          )}
        </span>

        {audioMuted && (
          <span
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-600/90 text-white text-[11px] font-medium shrink-0"
            title="Micro coupé"
          >
            <MicOff className="w-3 h-3" />
            {!compact && <span>Muet</span>}
          </span>
        )}
      </div>
    </div>
  );
}

interface EmbeddedVideoStageProps {
  roomCode: string;
  courseTitle: string;
  courseSubject: string;
  selfClientId: string;
  selfName: string;
  selfRole: UserRole;
  participants: Participant[];
  handRaised: boolean;
  onToggleHand: () => void;
  inCall: boolean;
  joining: boolean;
  localStream: MediaStream | null;
  screenStream: MediaStream | null;
  remoteStreams: Record<string, MediaStream>;
  audioMuted: boolean;
  videoOff: boolean;
  screenSharing: boolean;
  mediaNotice: string | null;
  onJoinCall: (options: { audio: boolean; video: boolean }) => Promise<void>;
  onLeaveCall: () => void;
  onToggleAudio: () => Promise<void>;
  onToggleVideo: () => Promise<void>;
  onToggleScreenShare: () => Promise<void>;
}

export function EmbeddedVideoStage({
  roomCode,
  courseTitle,
  courseSubject,
  selfClientId,
  selfName,
  selfRole,
  participants,
  handRaised,
  onToggleHand,
  inCall,
  joining,
  localStream,
  screenStream,
  remoteStreams,
  audioMuted,
  videoOff,
  screenSharing,
  mediaNotice,
  onJoinCall,
  onLeaveCall,
  onToggleAudio,
  onToggleVideo,
  onToggleScreenShare,
}: EmbeddedVideoStageProps) {
  const [joinWithMic, setJoinWithMic] = useState(true);
  const [joinWithCam, setJoinWithCam] = useState(true);
  const [copiedCode, setCopiedCode] = useState(false);

  const remoteInCall = participants.filter((p) => p.clientId !== selfClientId && p.inCall);
  const activeCount = participants.filter((p) => p.inCall).length;
  const selfDisplayStream = screenSharing && screenStream ? screenStream : localStream;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  // Pre-call Studio Lobby
  if (!inCall) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="relative aspect-[16/9] bg-slate-900 overflow-hidden">
          <ResilientImage
            src={STUDIO_STAGE_IMG}
            alt="Salle vidéo intégrée Vokam"
            fallbackTitle={courseSubject}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-slate-950/20" />

          <div className="absolute top-4 inset-x-4 flex items-center justify-between gap-2">
            <span className="text-xs font-mono font-medium text-white bg-slate-950/50 backdrop-blur-sm px-3 py-1.5 rounded-lg">
              Salle {roomCode}
            </span>
            <span className="text-xs font-medium text-white bg-slate-950/50 backdrop-blur-sm px-3 py-1.5 rounded-lg tabular-nums">
              {activeCount > 0
                ? `${activeCount} en direct`
                : `${participants.length} présent${participants.length > 1 ? 's' : ''}`}
            </span>
          </div>

          <div className="absolute bottom-5 inset-x-5 space-y-4">
            <div className="space-y-1 max-w-[54ch]">
              <p className="text-xs font-medium text-blue-200">
                Moteur vidéo intégré · Audio, vidéo & partage d’écran
              </p>
              <h3 className="text-xl sm:text-2xl font-semibold font-display text-white leading-tight">
                {courseTitle}
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={joining}
                onClick={() => void onJoinCall({ audio: joinWithMic, video: joinWithCam })}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] text-sm font-medium text-white bg-blue-700 rounded-xl hover:bg-blue-600 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Video className="w-4 h-4" />
                {joining ? 'Connexion…' : 'Entrer dans la salle'}
              </button>

              <button
                type="button"
                disabled={joining}
                onClick={() => void onJoinCall({ audio: false, video: false })}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[46px] text-sm font-medium text-white bg-white/15 backdrop-blur-sm border border-white/25 rounded-xl hover:bg-white/25 transition-colors whitespace-nowrap"
              >
                <Headphones className="w-4 h-4" />
                Mode écoute
              </button>
            </div>
          </div>
        </div>

        {/* Pre-call hardware toggles */}
        <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setJoinWithMic((v) => !v)}
              className={`inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 text-xs font-medium rounded-xl border transition-colors ${
                joinWithMic
                  ? 'bg-white text-slate-900 border-slate-200 hover:bg-slate-50'
                  : 'bg-red-50 text-red-800 border-red-200'
              }`}
            >
              {joinWithMic ? <Mic className="w-4 h-4 text-emerald-700" /> : <MicOff className="w-4 h-4" />}
              {joinWithMic ? 'Micro activé' : 'Micro coupé'}
            </button>

            <button
              type="button"
              onClick={() => setJoinWithCam((v) => !v)}
              className={`inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 text-xs font-medium rounded-xl border transition-colors ${
                joinWithCam
                  ? 'bg-white text-slate-900 border-slate-200 hover:bg-slate-50'
                  : 'bg-red-50 text-red-800 border-red-200'
              }`}
            >
              {joinWithCam ? <Video className="w-4 h-4 text-emerald-700" /> : <VideoOff className="w-4 h-4" />}
              {joinWithCam ? 'Caméra activée' : 'Caméra coupée'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleCopyCode()}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-xl hover:bg-slate-100"
          >
            {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedCode ? 'Code copié' : `Copier le code (${roomCode})`}
          </button>
        </div>
      </div>
    );
  }

  // Active Embedded Multi-Party Call Stage
  const screenSharerRemote = remoteInCall.find((p) => p.screenSharing);
  const totalTiles = 1 + remoteInCall.length;
  const gridClass =
    totalTiles === 1
      ? 'grid-cols-1'
      : totalTiles === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-1 sm:grid-cols-2';

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden flex flex-col">
      {/* Stage Top Strip */}
      <div className="px-4 py-3 border-b border-slate-800/90 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-200 min-w-0">
          <span className="font-mono font-medium text-white shrink-0">Salle {roomCode}</span>
          <span className="text-slate-500" aria-hidden="true">·</span>
          <span className="truncate text-slate-300">{courseTitle}</span>
        </div>
        <span className="text-xs font-medium text-emerald-300 tabular-nums shrink-0">
          {totalTiles} en direct
        </span>
      </div>

      {mediaNotice && (
        <div className="mx-4 mt-3 px-3.5 py-2.5 text-xs text-amber-100 bg-amber-950/70 border border-amber-700/60 rounded-xl">
          {mediaNotice}
        </div>
      )}

      {/* Video Grid or Screen Share Spotlight */}
      <div className="p-3 sm:p-4 space-y-3">
        {screenSharing || screenSharerRemote ? (
          <>
            {screenSharing ? (
              <VideoTile
                stream={screenStream}
                name={selfName}
                role={selfRole}
                isSelf
                audioMuted={audioMuted}
                videoOff={false}
                screenSharing
                handRaised={handRaised}
              />
            ) : (
              screenSharerRemote && (
                <VideoTile
                  stream={remoteStreams[screenSharerRemote.clientId] || null}
                  name={screenSharerRemote.name}
                  role={screenSharerRemote.role}
                  audioMuted={screenSharerRemote.audioMuted}
                  videoOff={false}
                  screenSharing
                  handRaised={screenSharerRemote.handRaised}
                />
              )
            )}

            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {!screenSharing && (
                <VideoTile
                  stream={localStream}
                  name={selfName}
                  role={selfRole}
                  isSelf
                  mirror
                  audioMuted={audioMuted}
                  videoOff={videoOff}
                  handRaised={handRaised}
                  compact
                />
              )}
              {remoteInCall
                .filter((p) => p.clientId !== screenSharerRemote?.clientId)
                .map((peer) => (
                  <VideoTile
                    key={peer.clientId}
                    stream={remoteStreams[peer.clientId] || null}
                    name={peer.name}
                    role={peer.role}
                    audioMuted={peer.audioMuted}
                    videoOff={peer.videoOff}
                    handRaised={peer.handRaised}
                    compact
                  />
                ))}
            </div>
          </>
        ) : (
          <div className={`grid ${gridClass} gap-3`}>
            <VideoTile
              stream={selfDisplayStream}
              name={selfName}
              role={selfRole}
              isSelf
              mirror={!screenSharing}
              audioMuted={audioMuted}
              videoOff={videoOff}
              screenSharing={screenSharing}
              handRaised={handRaised}
            />
            {remoteInCall.map((peer) => (
              <VideoTile
                key={peer.clientId}
                stream={remoteStreams[peer.clientId] || null}
                name={peer.name}
                role={peer.role}
                audioMuted={peer.audioMuted}
                videoOff={peer.videoOff}
                screenSharing={peer.screenSharing}
                handRaised={peer.handRaised}
              />
            ))}
          </div>
        )}
      </div>

      {/* Embedded Native Call Control Dock */}
      <div className="px-3 sm:px-4 py-3 border-t border-slate-800/90 bg-slate-900/90 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => void onToggleAudio()}
          className={`inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium transition-colors ${
            audioMuted
              ? 'bg-red-600 text-white hover:bg-red-700'
              : 'bg-slate-800 text-white hover:bg-slate-700'
          }`}
        >
          {audioMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          <span>{audioMuted ? 'Coupé' : 'Micro'}</span>
        </button>

        <button
          type="button"
          onClick={() => void onToggleVideo()}
          className={`inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium transition-colors ${
            videoOff
              ? 'bg-red-600 text-white hover:bg-red-700'
              : 'bg-slate-800 text-white hover:bg-slate-700'
          }`}
        >
          {videoOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
          <span>{videoOff ? 'Coupée' : 'Caméra'}</span>
        </button>

        <button
          type="button"
          onClick={() => void onToggleScreenShare()}
          className={`inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium transition-colors ${
            screenSharing
              ? 'bg-blue-600 text-white hover:bg-blue-700'
              : 'bg-slate-800 text-white hover:bg-slate-700'
          }`}
        >
          <MonitorUp className="w-4 h-4" />
          <span>{screenSharing ? 'Arrêter' : 'Partager'}</span>
        </button>

        <button
          type="button"
          onClick={onToggleHand}
          className={`inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium transition-colors ${
            handRaised
              ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
              : 'bg-slate-800 text-white hover:bg-slate-700'
          }`}
        >
          <Hand className="w-4 h-4" />
          <span>{handRaised ? 'Main levée' : 'Lever'}</span>
        </button>

        <button
          type="button"
          onClick={onLeaveCall}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl text-xs font-medium bg-red-700 text-white hover:bg-red-800 transition-colors"
        >
          <PhoneOff className="w-4 h-4" />
          <span>Quitter</span>
        </button>
      </div>
    </div>
  );
}
