import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Lightbulb,
  Loader2,
  MessageSquarePlus,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  ThumbsUp,
  Video,
  VideoOff,
} from 'lucide-react';
import {
  Room,
  RoomEvent,
  Track,
  type RemoteParticipant,
  type RemoteTrack,
} from 'livekit-client';
import {
  addDoc,
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useLanguage } from '../contexts/LanguageContext';

interface LiveComment {
  id: string;
  authorId: string;
  authorName: string;
  authorRole?: string;
  kind: 'comment' | 'suggestion';
  text: string;
  createdAtMs: number;
}

interface LiveKitInteractiveStageProps {
  roomCode: string;
  courseTitle: string;
  courseId?: string;
  userId: string;
  userName: string;
  role: 'teacher' | 'student';
  sessionFeeXaf?: number;
}

export function LiveKitInteractiveStage({
  roomCode,
  courseTitle,
  courseId,
  userId,
  userName,
  role,
  sessionFeeXaf = 200,
}: LiveKitInteractiveStageProps) {
  const { t } = useLanguage();
  const [status, setStatus] = useState<'idle' | 'connecting' | 'connected' | 'fallback'>('idle');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [remoteCount, setRemoteCount] = useState(0);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const roomRef = useRef<Room | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteContainerRef = useRef<HTMLDivElement | null>(null);

  // Interactive comments & suggestions synced via Firestore
  const [comments, setComments] = useState<LiveComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [commentKind, setCommentKind] = useState<'comment' | 'suggestion'>('comment');
  const [sendingComment, setSendingComment] = useState(false);

  useEffect(() => {
    const safeRoom = roomCode.replace(/[^A-Z0-9-]/gi, '').toUpperCase() || 'GENERAL';
    const q = query(
      collection(db, 'liveRooms', safeRoom, 'comments'),
      orderBy('createdAtMs', 'asc'),
      limit(120)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setComments(
          snap.docs.map((d) => {
            const raw = d.data() as Partial<LiveComment>;
            return {
              id: d.id,
              authorId: raw.authorId || '',
              authorName: raw.authorName || 'Participant',
              authorRole: raw.authorRole || 'student',
              kind: raw.kind === 'suggestion' ? 'suggestion' : 'comment',
              text: raw.text || '',
              createdAtMs: typeof raw.createdAtMs === 'number' ? raw.createdAtMs : Date.now(),
            };
          })
        );
      },
      () => {
        // Silent fallback
      }
    );
    return () => unsub();
  }, [roomCode]);

  const disconnectRoom = () => {
    if (roomRef.current) {
      void roomRef.current.disconnect();
      roomRef.current = null;
    }
    if (remoteContainerRef.current) {
      remoteContainerRef.current.innerHTML = '';
    }
    setStatus('idle');
    setRemoteCount(0);
  };

  useEffect(() => {
    return () => {
      disconnectRoom();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connectLiveKit = async () => {
    setStatus('connecting');
    setStatusMessage(null);
    try {
      const res = await fetch('/api/livekit/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomName: roomCode,
          participantIdentity: userId,
          participantName: userName,
          role,
        }),
      });
      const data = (await res.json()) as {
        configured?: boolean;
        token?: string;
        url?: string;
        error?: string;
      };

      if (!res.ok || !data.token || !data.url) {
        setStatus('fallback');
        setStatusMessage(
          data.error ||
            t(
              'La visioconférence HD sera disponible dans un instant. Vous pouvez utiliser la salle collaborative ci-dessous.',
              'HD video conferencing will be available shortly. You can use the collaborative room below.'
            )
        );
        return;
      }

      const room = new Room({ adaptiveStream: true, dynacast: true });
      roomRef.current = room;

      const updateCount = () => setRemoteCount(room.remoteParticipants.size);
      room.on(RoomEvent.ParticipantConnected, updateCount);
      room.on(RoomEvent.ParticipantDisconnected, updateCount);

      room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack, _pub, participant: RemoteParticipant) => {
        if (!remoteContainerRef.current) return;
        const el = track.attach();
        el.setAttribute('data-participant', participant.identity);
        if (track.kind === Track.Kind.Video) {
          el.className = 'w-full h-44 object-cover rounded-xl bg-slate-900 border border-sky-400/30';
        }
        remoteContainerRef.current.appendChild(el);
      });

      room.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
        track.detach().forEach((el) => el.remove());
      });

      await room.connect(data.url, data.token);
      await room.localParticipant.enableCameraAndMicrophone();

      const camPub = room.localParticipant.getTrackPublication(Track.Source.Camera);
      if (camPub?.track && localVideoRef.current) {
        camPub.track.attach(localVideoRef.current);
      }

      setMicOn(true);
      setCamOn(true);
      setStatus('connected');
      updateCount();
    } catch (err) {
      setStatus('fallback');
      setStatusMessage(
        err instanceof Error
          ? err.message
          : t('Connexion à la visioconférence impossible pour le moment.', 'Could not connect to the video room right now.')
      );
    }
  };

  const toggleMic = async () => {
    const room = roomRef.current;
    if (!room) return;
    const next = !micOn;
    await room.localParticipant.setMicrophoneEnabled(next);
    setMicOn(next);
  };

  const toggleCam = async () => {
    const room = roomRef.current;
    if (!room) return;
    const next = !camOn;
    await room.localParticipant.setCameraEnabled(next);
    setCamOn(next);
  };

  const handleCopyInviteLink = async () => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const params = new URLSearchParams({ join: roomCode, mode: 'video' });
    if (courseId) params.set('courseId', courseId);
    const link = `${origin}/?${params.toString()}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = commentText.trim();
    if (!clean || sendingComment) return;
    setSendingComment(true);
    try {
      const safeRoom = roomCode.replace(/[^A-Z0-9-]/gi, '').toUpperCase() || 'GENERAL';
      await addDoc(collection(db, 'liveRooms', safeRoom, 'comments'), {
        authorId: userId,
        authorName: userName.slice(0, 80) || 'Participant',
        authorRole: role,
        kind: commentKind,
        text: clean.slice(0, 800),
        likes: 0,
        pinned: false,
        createdAtMs: Date.now(),
        createdAt: serverTimestamp(),
      });
      setCommentText('');
    } catch {
      // Keep UI smooth
    } finally {
      setSendingComment(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
      {/* LiveKit Video Panel */}
      <div className="xl:col-span-7 rounded-2xl bg-gradient-to-br from-sky-900 to-[#0C2340] text-white p-4 sm:p-5 space-y-4 border border-sky-700/50">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-300">
              {t('Visioconférence HD en direct', 'Live HD Video Conference')}
            </p>
            <h3 className="font-display font-bold text-base sm:text-lg text-white">
              {courseTitle}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            {role === 'teacher' && (
              <button
                type="button"
                onClick={() => void handleCopyInviteLink()}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                {copiedInvite ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedInvite
                  ? t('Lien copié !', 'Link copied!')
                  : t('Lien d’invitation payant', 'Paid invite link')}
              </button>
            )}
          </div>
        </div>

        {/* Paid session escrow reassurance */}
        <div className="rounded-xl bg-sky-500/20 border border-sky-300/30 px-3.5 py-2 text-xs text-sky-100">
          {role === 'teacher'
            ? t(
                `Partagez ce lien : vos apprenants rejoignent après paiement (${sessionFeeXaf} FCFA/h ou forfait), et vos revenus sont débloqués après la séance.`,
                `Share this link: learners join after paying (${sessionFeeXaf} FCFA/hr or plan), and your payout releases after the lesson.`
              )
            : t(
                'Participez en direct avec l’enseignant et laissez vos commentaires ou suggestions dans l’espace dédié à droite.',
                'Join the teacher live and post comments or suggestions in the dedicated panel.'
              )}
        </div>

        {status === 'connected' ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="relative rounded-xl overflow-hidden bg-slate-950 aspect-video border border-sky-400/40">
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
                <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-black/60 text-[11px] font-semibold">
                  {userName} ({t('Vous', 'You')})
                </span>
              </div>
              <div
                ref={remoteContainerRef}
                className="grid grid-cols-1 gap-2 min-h-[140px] rounded-xl bg-sky-950/60 border border-dashed border-sky-500/40 p-2 items-center justify-center"
              >
                {remoteCount === 0 && (
                  <p className="text-xs text-sky-200/80 text-center py-6">
                    {t('En attente d’autres participants…', 'Waiting for other participants…')}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => void toggleMic()}
                className={`h-10 px-4 rounded-xl inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
                  micOn ? 'bg-white/20 hover:bg-white/30' : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                {micOn ? t('Micro actif', 'Mic on') : t('Micro coupé', 'Muted')}
              </button>
              <button
                type="button"
                onClick={() => void toggleCam()}
                className={`h-10 px-4 rounded-xl inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
                  camOn ? 'bg-white/20 hover:bg-white/30' : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {camOn ? <Video className="w-4 h-4" /> : <VideoOff className="w-4 h-4" />}
                {camOn ? t('Caméra active', 'Cam on') : t('Caméra coupée', 'Cam off')}
              </button>
              <button
                type="button"
                onClick={disconnectRoom}
                className="h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
              >
                <PhoneOff className="w-4 h-4" />
                {t('Quitter', 'Leave')}
              </button>
            </div>
          </div>
        ) : (
          <div className="py-8 flex flex-col items-center justify-center text-center space-y-3 bg-sky-950/50 rounded-xl border border-sky-500/30 px-4">
            <Video className="w-10 h-10 text-sky-300" />
            <p className="text-sm font-semibold text-white">
              {status === 'connecting'
                ? t('Connexion à la salle vidéo…', 'Connecting to video room…')
                : t('Prêt à rejoindre la visioconférence interactive', 'Ready to join the interactive video room')}
            </p>
            {statusMessage && (
              <p className="text-xs text-sky-200 max-w-md leading-relaxed">
                {statusMessage}
              </p>
            )}
            <button
              type="button"
              disabled={status === 'connecting'}
              onClick={() => void connectLiveKit()}
              className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-sky-400 hover:bg-sky-300 text-[#0C2340] text-sm font-bold cursor-pointer disabled:opacity-50 transition-colors"
            >
              {status === 'connecting' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Video className="w-4 h-4" />
              )}
              {role === 'teacher'
                ? t('Lancer le cours en visio', 'Start video class')
                : t('Rejoindre en direct', 'Join live')}
            </button>
          </div>
        )}
      </div>

      {/* Dedicated Interactive Comments & Suggestions Panel */}
      <div className="xl:col-span-5 rounded-2xl bg-white dark:bg-[#0E2038] border border-sky-200 dark:border-sky-900 flex flex-col h-[390px] overflow-hidden">
        <div className="px-4 py-3 border-b border-sky-100 dark:border-sky-900 bg-sky-50/70 dark:bg-[#0B1B30] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquarePlus className="w-4 h-4 text-sky-600 dark:text-sky-300" />
            <h4 className="text-xs font-bold text-[#0C2340] dark:text-white">
              {t('Commentaires & suggestions en direct', 'Live comments & suggestions')} ({comments.length})
            </h4>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-[#F8FCFF] dark:bg-[#071324]">
          {comments.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-10">
              {t(
                'Posez une question ou proposez une suggestion pour enrichir le cours !',
                'Ask a question or share a suggestion to enrich this lesson!'
              )}
            </p>
          ) : (
            comments.map((c) => (
              <div
                key={c.id}
                className={`rounded-xl p-2.5 text-xs space-y-1 border ${
                  c.kind === 'suggestion'
                    ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-300 dark:border-sky-700'
                    : 'bg-white dark:bg-[#0E2038] border-sky-100 dark:border-sky-900'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#0C2340] dark:text-white truncate">
                    {c.authorName}
                    {c.authorRole === 'teacher' && (
                      <span className="ml-1.5 text-[10px] font-semibold text-sky-600 dark:text-sky-300">
                        Prof
                      </span>
                    )}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-700 dark:text-sky-300 shrink-0">
                    {c.kind === 'suggestion' ? (
                      <>
                        <Lightbulb className="w-3 h-3" />
                        {t('Suggestion', 'Suggestion')}
                      </>
                    ) : (
                      <>
                        <ThumbsUp className="w-3 h-3" />
                        {t('Commentaire', 'Comment')}
                      </>
                    )}
                  </span>
                </div>
                <p className="text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                  {c.text}
                </p>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleSendComment} className="p-2.5 border-t border-sky-100 dark:border-sky-900 space-y-2 bg-white dark:bg-[#0E2038]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCommentKind('comment')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                commentKind === 'comment'
                  ? 'bg-sky-600 text-white'
                  : 'bg-sky-50 dark:bg-[#152D4A] text-slate-600 dark:text-sky-200'
              }`}
            >
              {t('Commentaire', 'Comment')}
            </button>
            <button
              type="button"
              onClick={() => setCommentKind('suggestion')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                commentKind === 'suggestion'
                  ? 'bg-sky-600 text-white'
                  : 'bg-sky-50 dark:bg-[#152D4A] text-slate-600 dark:text-sky-200'
              }`}
            >
              <Lightbulb className="w-3 h-3" />
              {t('Suggestion', 'Suggestion')}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder={
                commentKind === 'suggestion'
                  ? t('Votre suggestion pour ce cours…', 'Your suggestion for this class…')
                  : t('Écrivez un commentaire…', 'Write a comment…')
              }
              className="flex-1 h-9 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/40 dark:bg-[#0B1B30] px-3 text-xs text-[#0C2340] dark:text-white"
            />
            <button
              type="submit"
              disabled={sendingComment || !commentText.trim()}
              aria-label={t('Envoyer', 'Send')}
              className="w-9 h-9 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-40 text-white flex items-center justify-center cursor-pointer shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
