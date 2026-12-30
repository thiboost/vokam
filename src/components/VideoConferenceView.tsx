import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Hand,
  Lock,
  MicOff,
  PenTool,
  PhoneOff,
  Unlock,
  UserMinus,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { CollaborativeWhiteboard } from './CollaborativeWhiteboard';
import { EmbeddedVideoStage } from './EmbeddedVideoStage';
import { LiveKitInteractiveStage } from './LiveKitInteractiveStage';
import { InteractiveMessagesPanel } from './InteractiveMessagesPanel';
import { InviteModal } from './InviteModal';
import { LiveContinuityBar } from './LiveContinuityBar';
import { useClassroomSocket } from '../hooks/useClassroomSocket';
import { useEmbeddedVideo } from '../hooks/useEmbeddedVideo';
import { usePersistedMessages } from '../hooks/usePersistedMessages';
import { getInitials, getReadableError } from '../lib/validation';
import type { Course, MessageKind, ReactionKey, SpotlightLesson, UserRole } from '../types';
import type { WhatsAppQueue } from '../types/vokam';

interface VideoConferenceViewProps {
  courses: Course[];
  activeCourse: Course | null;
  onSelectCourse: (courseId: string) => void;
  userId: string;
  userName: string;
  effectiveRole: UserRole;
  isAdmin: boolean;
  pendingSpotlightLesson?: SpotlightLesson | null;
  onSpotlightSent?: () => void;
  onQueueCreated?: (queue: WhatsAppQueue) => void;
  studyRoom?: { code: string; title: string; subject: string; isPeerLed?: boolean } | null;
  onExitStudyRoom?: () => void;
}

export function VideoConferenceView({
  courses,
  activeCourse,
  onSelectCourse,
  userId,
  userName,
  effectiveRole,
  isAdmin,
  pendingSpotlightLesson = null,
  onSpotlightSent,
  onQueueCreated,
  studyRoom = null,
  onExitStudyRoom,
}: VideoConferenceViewProps) {
  const isTeacher = effectiveRole === 'teacher';
  const [stageTab, setStageTab] = useState<'room' | 'board'>('room');
  const [sideTab, setSideTab] = useState<'messages' | 'people'>('messages');
  const [error, setError] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [confirmEndAll, setConfirmEndAll] = useState(false);

  const roomCode = studyRoom?.code || activeCourse?.roomCode || 'GENERAL';

  const socket = useClassroomSocket({
    roomCode,
    userId,
    name: userName,
    role: effectiveRole,
    enabled: true,
  });

  // Broadcast a lesson launched from CoursesView once the room WebSocket is connected
  useEffect(() => {
    if (pendingSpotlightLesson && socket.connected && isTeacher) {
      socket.setSpotlightLesson(pendingSpotlightLesson);
      onSpotlightSent?.();
    }
  }, [pendingSpotlightLesson, socket.connected, isTeacher, socket.setSpotlightLesson, onSpotlightSent]);

  const video = useEmbeddedVideo({
    roomCode,
    selfClientId: socket.clientId,
    participants: socket.participants,
    registerRtcHandlers: socket.registerRtcHandlers,
    rtcJoin: socket.rtcJoin,
    rtcLeave: socket.rtcLeave,
    rtcUpdateMediaState: socket.rtcUpdateMediaState,
    rtcSendSignal: socket.rtcSendSignal,
  });

  const persisted = usePersistedMessages({
    courseId: studyRoom ? `study-room-${studyRoom.code}` : activeCourse?.id || null,
    courseTitle: studyRoom?.title || activeCourse?.title || '',
    courseSubject: studyRoom?.subject || activeCourse?.subject || '',
    userId,
    userName,
    role: effectiveRole,
    enabled: Boolean(studyRoom || activeCourse),
  });

  const runMessageAction = (action: () => Promise<void>) => {
    setError(null);
    action().catch((err) => setError(getReadableError(err)));
  };

  const handRaised =
    socket.participants.find((p) => p.clientId === socket.clientId)?.handRaised ?? false;

  const handleToggleHand = () => {
    socket.updatePresence({ handRaised: !handRaised });
  };

  const raisedCount = socket.participants.filter((p) => p.handRaised).length;
  const inCallCount = socket.participants.filter((p) => p.inCall).length;
  const mutedInCallCount = socket.participants.filter((p) => p.inCall && p.audioMuted).length;

  return (
    <div className="space-y-5">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {studyRoom
              ? studyRoom.isPeerLed
                ? `Cercle d’entraide entre élèves · Gratuit · Code ${studyRoom.code}`
                : `Groupe d’étude · Code ${studyRoom.code}`
              : 'Visioconférence intégrée · Tableau blanc partagé'}
            {socket.videoLocked ? ' · Salle verrouillée' : ''}
          </p>
          <h2 className="text-2xl sm:text-3xl font-semibold font-display text-slate-900 tracking-tight mt-1">
            {studyRoom ? studyRoom.title : activeCourse ? activeCourse.title : 'Salle de cours en direct'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {studyRoom && onExitStudyRoom ? (
            <button
              type="button"
              onClick={onExitStudyRoom}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <X className="w-4 h-4" />
              Quitter la salle d’étude
            </button>
          ) : (
            courses.length > 0 && (
              <select
                aria-label="Choisir un cours"
                value={activeCourse?.id || ''}
                onChange={(e) => onSelectCourse(e.target.value)}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-800"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.subject} · {c.roomCode}
                  </option>
                ))}
              </select>
            )
          )}

          {!studyRoom && activeCourse && (
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-xl hover:bg-blue-800 whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              Inviter
            </button>
          )}

          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={stageTab === 'room'}
              onClick={() => setStageTab('room')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors min-h-[38px] whitespace-nowrap ${
                stageTab === 'room' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              Salle vidéo
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={stageTab === 'board'}
              onClick={() => setStageTab('board')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors min-h-[38px] whitespace-nowrap ${
                stageTab === 'board' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              Tableau blanc
            </button>
          </div>
        </div>
      </div>

      {/* Live Spotlight Lesson Banner (when teacher directs a lesson) */}
      {socket.activeLesson && (
        <div className="px-4 py-3 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-blue-700">Leçon dirigée en direct</p>
              <p className="text-sm font-semibold text-slate-900 truncate">
                {socket.activeLesson.title}
              </p>
              {socket.activeLesson.objective && (
                <p className="text-xs text-slate-600 truncate">
                  {socket.activeLesson.objective}
                </p>
              )}
            </div>
          </div>
          {isTeacher && (
            <button
              type="button"
              aria-label="Retirer le bandeau de leçon"
              onClick={() => socket.setSpotlightLesson(null)}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-blue-100 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Teacher Video Conference Monitoring Bar */}
      {isTeacher && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span className="font-semibold text-slate-900">Monitoring de la salle</span>
            <span className="tabular-nums">{inCallCount} en visio</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{mutedInCallCount} muet(s)</span>
            <span aria-hidden="true">·</span>
            <span className={`tabular-nums ${raisedCount > 0 ? 'font-semibold text-amber-700' : ''}`}>
              {raisedCount} main(s) levée(s)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => socket.modMuteParticipant('all')}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
            >
              <MicOff className="w-3.5 h-3.5" />
              Couper les micros
            </button>

            {raisedCount > 0 && (
              <button
                type="button"
                onClick={() => socket.modLowerHand('all')}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-xl border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
              >
                <Hand className="w-3.5 h-3.5" />
                Baisser les mains
              </button>
            )}

            <button
              type="button"
              onClick={() => socket.setRoomLock(!socket.videoLocked)}
              className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-xl border transition-colors ${
                socket.videoLocked
                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                  : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              {socket.videoLocked ? (
                <>
                  <Unlock className="w-3.5 h-3.5" />
                  Déverrouiller
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  Verrouiller
                </>
              )}
            </button>

            {inCallCount > 0 &&
              (confirmEndAll ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      socket.modEndCallForAll();
                      setConfirmEndAll(false);
                    }}
                    className="min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-xl bg-red-700 text-white hover:bg-red-800"
                  >
                    Confirmer
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmEndAll(false)}
                    className="min-h-[38px] px-2 text-xs text-slate-600"
                  >
                    Annuler
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmEndAll(true)}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-xl border border-red-200 bg-red-50 text-red-800 hover:bg-red-100"
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                  Terminer pour tous
                </button>
              ))}
          </div>
        </div>
      )}

      {error && (
        <div className="px-4 py-3 text-sm text-red-900 bg-red-50 border border-red-200 rounded-xl">
          {error}
        </div>
      )}

      {/* Vokam Real-Time Minute Counter & Phone Call Continuity Bar (hidden in free peer study rooms) */}
      {!studyRoom?.isPeerLed && (
        <LiveContinuityBar
          course={activeCourse}
          userId={userId}
          userName={userName}
          effectiveRole={effectiveRole}
          isOnlineConnected={socket.connected}
          onQueueCreated={(q) => onQueueCreated?.(q)}
        />
      )}

      {/* LiveKit Interactive Video Stage + Comments & Suggestions Panel */}
      <LiveKitInteractiveStage
        roomCode={roomCode}
        courseTitle={studyRoom?.title || activeCourse?.title || 'Salle de cours en direct'}
        courseId={activeCourse?.id}
        userId={userId}
        userName={userName}
        role={effectiveRole === 'teacher' ? 'teacher' : 'student'}
        sessionFeeXaf={200}
      />

      {/* Main Responsive 2-column Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Stage — keeps EmbeddedVideoStage mounted even when viewing Whiteboard so the call never drops! */}
        <div className="xl:col-span-7 space-y-5">
          <div className={stageTab === 'room' ? 'block' : 'hidden'}>
            <EmbeddedVideoStage
              roomCode={roomCode}
              courseTitle={studyRoom?.title || activeCourse?.title || 'Salle de cours'}
              courseSubject={studyRoom?.subject || activeCourse?.subject || 'Vokam'}
              selfClientId={socket.clientId}
              selfName={userName}
              selfRole={effectiveRole}
              participants={socket.participants}
              handRaised={handRaised}
              onToggleHand={handleToggleHand}
              inCall={video.inCall}
              joining={video.joining}
              localStream={video.localStream}
              screenStream={video.screenStream}
              remoteStreams={video.remoteStreams}
              audioMuted={video.audioMuted}
              videoOff={video.videoOff}
              screenSharing={video.screenSharing}
              mediaNotice={video.mediaNotice}
              onJoinCall={video.joinCall}
              onLeaveCall={video.leaveCall}
              onToggleAudio={video.toggleAudio}
              onToggleVideo={video.toggleVideo}
              onToggleScreenShare={video.toggleScreenShare}
            />
          </div>

          {stageTab === 'board' && (
            <div className="space-y-3">
              {video.inCall && (
                <div className="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2">
                    <Video className="w-3.5 h-3.5 text-emerald-300" />
                    <span>Visio toujours active en arrière-plan ({inCallCount} en direct)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setStageTab('room')}
                    className="font-medium text-blue-300 hover:text-white underline whitespace-nowrap"
                  >
                    Afficher la vidéo
                  </button>
                </div>
              )}
              <CollaborativeWhiteboard
                strokes={socket.strokes}
                clientId={socket.clientId}
                onAddStroke={socket.sendStroke}
                onUndo={socket.undoStroke}
                onClear={socket.clearBoard}
              />
            </div>
          )}

          {/* Compact room participants strip */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {socket.participants.length} participant{socket.participants.length > 1 ? 's' : ''} dans la salle {roomCode}
                </p>
                <p className="text-xs text-slate-500">
                  {raisedCount > 0
                    ? `${raisedCount} main(s) levée(s) en attente`
                    : inCallCount > 0
                      ? `${inCallCount} participant(s) en visioconférence`
                      : 'Présence synchronisée en temps réel'}
                </p>
              </div>
            </div>

            <div className="flex -space-x-2">
              {socket.participants.slice(0, 6).map((p) => (
                <div
                  key={p.clientId}
                  title={p.name}
                  className={`w-9 h-9 rounded-full border-2 border-white flex items-center justify-center text-xs font-semibold ${
                    p.role === 'teacher' ? 'bg-sky-600 text-white' : 'bg-slate-200 text-slate-800'
                  }`}
                >
                  {getInitials(p.name)}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Side: Interactive Messages or Participants */}
        <div className="xl:col-span-5 space-y-3">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
            <button
              type="button"
              onClick={() => setSideTab('messages')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors min-h-[36px] ${
                sideTab === 'messages' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Messages interactifs ({persisted.messages.length})
            </button>
            <button
              type="button"
              onClick={() => setSideTab('people')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors min-h-[36px] ${
                sideTab === 'people' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Participants ({socket.participants.length})
            </button>
          </div>

          {sideTab === 'messages' ? (
            <InteractiveMessagesPanel
              messages={persisted.messages}
              userId={userId}
              effectiveRole={effectiveRole}
              connected={!persisted.loading}
              onSendMessage={(payload: {
                text: string;
                kind?: MessageKind;
                replyToId?: string | null;
                poll?: { question: string; options: string[] };
              }) => runMessageAction(() => persisted.sendMessage(payload))}
              onReact={(id: string, reaction: ReactionKey) =>
                runMessageAction(() => persisted.react(id, reaction))
              }
              onPin={(id: string) => runMessageAction(() => persisted.pin(id))}
              onToggleAnswered={(id: string) =>
                runMessageAction(() => persisted.toggleAnswered(id))
              }
              onVote={(id: string, optId: string) =>
                runMessageAction(() => persisted.vote(id, optId))
              }
              onClosePoll={(id: string) => runMessageAction(() => persisted.closePoll(id))}
              compact
            />
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
              {socket.participants.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">Aucun participant connecté.</p>
              ) : (
                socket.participants.map((p) => {
                  const isSelf = p.clientId === socket.clientId;
                  return (
                    <div
                      key={p.clientId}
                      className="flex items-center justify-between gap-2 py-2.5 border-b border-slate-100 last:border-b-0"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 ${
                            p.role === 'teacher'
                              ? 'bg-sky-600 text-white'
                              : 'bg-slate-200 text-slate-800'
                          }`}
                        >
                          {getInitials(p.name)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">
                            {p.name} {isSelf ? '(Vous)' : ''}
                          </p>
                          <p className="text-xs text-slate-500">
                            {p.role === 'teacher' ? 'Enseignant' : 'Étudiant'}
                            {p.inCall ? (p.audioMuted ? ' · En visio (muet)' : ' · En visio') : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {p.handRaised && (
                          <button
                            type="button"
                            disabled={!isTeacher}
                            title={isTeacher ? 'Baisser la main' : 'Main levée'}
                            onClick={() => isTeacher && socket.modLowerHand(p.clientId)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 text-amber-800 text-xs font-medium disabled:cursor-default"
                          >
                            <Hand className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Main</span>
                          </button>
                        )}
                        {isTeacher && !isSelf && p.inCall && (
                          <>
                            {!p.audioMuted && (
                              <button
                                type="button"
                                title="Couper le micro"
                                aria-label={`Couper le micro de ${p.name}`}
                                onClick={() => socket.modMuteParticipant(p.clientId)}
                                className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:text-amber-700 hover:border-amber-200"
                              >
                                <MicOff className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              title="Retirer de la visio"
                              aria-label={`Retirer ${p.name} de la visio`}
                              onClick={() => socket.modKickParticipant(p.clientId)}
                              className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:text-red-700 hover:border-red-200"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {inviteOpen && activeCourse && (
        <InviteModal
          course={activeCourse}
          initialMode="video"
          userId={userId}
          userName={userName}
          effectiveRole={effectiveRole}
          isAdmin={isAdmin}
          onClose={() => setInviteOpen(false)}
        />
      )}
    </div>
  );
}
