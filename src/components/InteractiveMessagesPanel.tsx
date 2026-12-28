import React, { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Check,
  CheckCircle2,
  CornerUpLeft,
  HelpCircle,
  Megaphone,
  MessageSquare,
  Pin,
  Plus,
  Send,
  Sparkles,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { formatShortTime, getInitials } from '../lib/validation';
import type { ChatMessage, MessageKind, ReactionKey, UserRole } from '../types';

interface InteractiveMessagesPanelProps {
  messages: ChatMessage[];
  userId: string;
  effectiveRole: UserRole;
  connected: boolean;
  onSendMessage: (options: {
    text: string;
    kind?: MessageKind;
    replyToId?: string | null;
    poll?: { question: string; options: string[] };
  }) => void;
  onReact: (messageId: string, reaction: ReactionKey) => void;
  onPin: (messageId: string) => void;
  onToggleAnswered: (messageId: string) => void;
  onVote: (messageId: string, optionId: string) => void;
  onClosePoll: (messageId: string) => void;
  onAskAiReply?: (messageId: string, questionText: string) => void;
  aiReplyingId?: string | null;
  aiAutoReplyEnabled?: boolean;
  compact?: boolean;
}

const REACTIONS: { key: ReactionKey; label: string; Icon: React.FC<{ className?: string }> }[] = [
  { key: 'like', label: 'Utile', Icon: ThumbsUp },
  { key: 'check', label: 'Compris', Icon: Check },
  { key: 'question', label: 'À revoir', Icon: HelpCircle },
  { key: 'applause', label: 'Bravo', Icon: Award },
];

export function InteractiveMessagesPanel({
  messages,
  userId,
  effectiveRole,
  connected,
  onSendMessage,
  onReact,
  onPin,
  onToggleAnswered,
  onVote,
  onClosePoll,
  onAskAiReply,
  aiReplyingId = null,
  aiAutoReplyEnabled = false,
  compact = false,
}: InteractiveMessagesPanelProps) {
  const isTeacher = effectiveRole === 'teacher';
  const [filter, setFilter] = useState<'all' | 'question' | 'poll' | 'announcement'>('all');
  const [composeKind, setComposeKind] = useState<MessageKind>('text');
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);

  // Poll composer state
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);

  const pinnedMessages = useMemo(() => messages.filter((m) => m.pinned), [messages]);
  const messageById = useMemo(() => {
    const map = new Map<string, ChatMessage>();
    for (const m of messages) map.set(m.id, m);
    return map;
  }, [messages]);

  const filteredMessages = useMemo(() => {
    if (filter === 'all') return messages;
    return messages.filter((m) => m.kind === filter);
  }, [messages, filter]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (composeKind === 'poll') {
      const cleanQ = pollQuestion.trim();
      const cleanOpts = pollOptions.map((o) => o.trim()).filter(Boolean);
      if (!cleanQ || cleanOpts.length < 2) return;
      onSendMessage({
        text: cleanQ,
        kind: 'poll',
        poll: { question: cleanQ, options: cleanOpts },
      });
      setPollQuestion('');
      setPollOptions(['', '']);
      setComposeKind('text');
      return;
    }

    if (!text.trim()) return;
    onSendMessage({
      text,
      kind: composeKind,
      replyToId: replyTo?.id || null,
    });
    setText('');
    setReplyTo(null);
    if (composeKind !== 'text') setComposeKind('text');
  };

  return (
    <div
      className={`bg-white border border-slate-200 rounded-2xl flex flex-col overflow-hidden ${
        compact ? 'min-h-[460px] max-h-[600px]' : 'min-h-[540px]'
      }`}
    >
      {/* Header + Filters */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold font-display text-slate-900">
          <MessageSquare className="w-4 h-4 text-blue-700" />
          <span>Fil interactif</span>
          <span className="text-xs font-normal text-slate-500">
            · {connected ? `${messages.length} msg` : 'Connexion…'}
          </span>
          {aiAutoReplyEnabled && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-violet-100 text-violet-800 border border-violet-200">
              <Sparkles className="w-3 h-3" />
              IA Vokam active
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto max-w-full">
          {[
            { id: 'all', label: 'Tout' },
            { id: 'question', label: 'Questions' },
            { id: 'poll', label: 'Sondages' },
            { id: 'announcement', label: 'Annonces' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as typeof filter)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[32px] ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Pinned Banner */}
      {pinnedMessages.length > 0 && (
        <div className="px-4 sm:px-5 py-2.5 bg-blue-50/70 border-b border-blue-100 space-y-1.5">
          {pinnedMessages.slice(-2).map((pm) => (
            <div key={`pin-${pm.id}`} className="flex items-start justify-between gap-2 text-xs">
              <div className="flex items-start gap-2 min-w-0">
                <Pin className="w-3.5 h-3.5 text-blue-700 shrink-0 mt-0.5" />
                <p className="text-slate-800 leading-snug">
                  <span className="font-semibold text-blue-900">{pm.senderName} :</span> {pm.text}
                </p>
              </div>
              {isTeacher && (
                <button
                  type="button"
                  onClick={() => onPin(pm.id)}
                  className="text-slate-500 hover:text-slate-900 shrink-0 text-[11px] font-medium"
                >
                  Retirer
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Feed */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
        {filteredMessages.length === 0 ? (
          <div className="py-12 text-center max-w-sm mx-auto space-y-2">
            <MessageSquare className="w-7 h-7 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-700">Aucun message dans ce filtre</p>
            <p className="text-xs text-slate-500 leading-relaxed">
              Posez une question, lancez un sondage rapide pour vérifier la compréhension ou partagez une annonce épinglée.
            </p>
          </div>
        ) : (
          filteredMessages.map((msg) => {
            const replied = msg.replyToId ? messageById.get(msg.replyToId) : null;
            const totalVotes = msg.poll
              ? msg.poll.options.reduce((sum, opt) => sum + opt.voterIds.length, 0)
              : 0;

            return (
              <article
                key={msg.id}
                className={`rounded-2xl border p-4 transition-colors ${
                  msg.kind === 'announcement'
                    ? 'border-blue-200 bg-blue-50/40'
                    : msg.kind === 'question' && !msg.answered
                      ? 'border-amber-200 bg-amber-50/30'
                      : msg.kind === 'poll'
                        ? 'border-slate-200 bg-slate-50/60'
                        : 'border-slate-200/80 bg-white'
                }`}
              >
                {/* Header metadata */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 ${
                        msg.isAiGenerated
                          ? 'bg-violet-700 text-white'
                          : msg.role === 'teacher'
                            ? 'bg-blue-700 text-white'
                            : 'bg-slate-200 text-slate-800'
                      }`}
                    >
                      {msg.isAiGenerated ? <Sparkles className="w-4 h-4" /> : getInitials(msg.senderName)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="font-semibold text-slate-900 truncate">
                          {msg.senderName}
                        </span>
                        <span className="text-slate-400" aria-hidden="true">·</span>
                        {msg.isAiGenerated ? (
                          <span className="font-medium text-violet-700 inline-flex items-center gap-1">
                            <Sparkles className="w-3 h-3" />
                            Assistant IA Vokam
                          </span>
                        ) : (
                          <span className="text-slate-500">
                            {msg.role === 'teacher' ? 'Enseignant' : 'Étudiant'}
                          </span>
                        )}
                        <span className="text-slate-400" aria-hidden="true">·</span>
                        <span className="text-slate-400 tabular-nums">
                          {formatShortTime(msg.createdAt)}
                        </span>
                        {msg.kind === 'question' && (
                          <>
                            <span className="text-slate-400" aria-hidden="true">·</span>
                            <span
                              className={`font-medium ${
                                msg.answered ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {msg.answered ? 'Question résolue' : 'Question ouverte'}
                            </span>
                          </>
                        )}
                        {msg.kind === 'announcement' && (
                          <>
                            <span className="text-slate-400" aria-hidden="true">·</span>
                            <span className="font-medium text-blue-800">Annonce</span>
                          </>
                        )}
                        {msg.kind === 'poll' && (
                          <>
                            <span className="text-slate-400" aria-hidden="true">·</span>
                            <span className="font-medium text-slate-700">
                              {msg.poll?.closed ? 'Sondage clos' : 'Sondage en direct'}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Action icons */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      title="Répondre"
                      aria-label="Répondre à ce message"
                      onClick={() => setReplyTo(msg)}
                      className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 min-w-[34px] min-h-[34px] flex items-center justify-center"
                    >
                      <CornerUpLeft className="w-3.5 h-3.5" />
                    </button>
                    {msg.kind === 'question' && isTeacher && onAskAiReply && (
                      <button
                        type="button"
                        disabled={aiReplyingId === msg.id}
                        title="Répondre avec Assistant IA Vokam"
                        aria-label="Répondre avec Assistant IA Vokam"
                        onClick={() => onAskAiReply(msg.id, msg.text)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-violet-700 bg-violet-50 hover:bg-violet-100 border border-violet-200 disabled:opacity-50 min-h-[32px] cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">
                          {aiReplyingId === msg.id ? 'IA…' : 'IA Vokam'}
                        </span>
                      </button>
                    )}
                    {msg.kind === 'question' && (isTeacher || msg.userId === userId) && (
                      <button
                        type="button"
                        title={msg.answered ? 'Rouvrir la question' : 'Marquer résolue'}
                        aria-label="Marquer comme résolue"
                        onClick={() => onToggleAnswered(msg.id)}
                        className={`p-2 rounded-lg min-w-[34px] min-h-[34px] flex items-center justify-center ${
                          msg.answered
                            ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                            : 'text-slate-500 hover:text-emerald-700 hover:bg-slate-100'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {isTeacher && (
                      <button
                        type="button"
                        title={msg.pinned ? 'Désépingler' : 'Épingler'}
                        aria-label="Épingler le message"
                        onClick={() => onPin(msg.id)}
                        className={`p-2 rounded-lg min-w-[34px] min-h-[34px] flex items-center justify-center ${
                          msg.pinned
                            ? 'text-blue-700 bg-blue-100'
                            : 'text-slate-500 hover:text-blue-700 hover:bg-slate-100'
                        }`}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Reply preview */}
                {replied && (
                  <div className="mt-2.5 px-3 py-1.5 rounded-lg bg-slate-100 text-xs text-slate-600 truncate">
                    En réponse à <span className="font-medium text-slate-800">{replied.senderName}</span> : « {replied.text} »
                  </div>
                )}

                {/* Body or Poll */}
                {msg.kind === 'poll' && msg.poll ? (
                  <div className="mt-3 space-y-2.5">
                    <p className="text-sm font-semibold text-slate-900">{msg.poll.question}</p>
                    <div className="space-y-2">
                      {msg.poll.options.map((opt) => {
                        const votes = opt.voterIds.length;
                        const pct = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
                        const votedByMe = opt.voterIds.includes(userId);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={msg.poll?.closed}
                            onClick={() => onVote(msg.id, opt.id)}
                            className={`relative w-full text-left overflow-hidden rounded-xl border px-3.5 py-2.5 text-sm transition-colors min-h-[44px] ${
                              votedByMe
                                ? 'border-blue-700 bg-white'
                                : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                          >
                            <div
                              className={`absolute inset-y-0 left-0 transition-all ${
                                votedByMe ? 'bg-blue-100/80' : 'bg-slate-100/80'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                            <div className="relative flex items-center justify-between gap-3">
                              <span className="font-medium text-slate-900 flex items-center gap-2">
                                {votedByMe && <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0" />}
                                {opt.text}
                              </span>
                              <span className="text-xs font-mono tabular-nums text-slate-700 shrink-0">
                                {pct}% · {votes}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                      <span className="tabular-nums">
                        {totalVotes} vote{totalVotes > 1 ? 's' : ''}
                      </span>
                      {isTeacher && !msg.poll.closed && (
                        <button
                          type="button"
                          onClick={() => onClosePoll(msg.id)}
                          className="font-medium text-slate-700 hover:text-slate-900"
                        >
                          Clôturer le sondage
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="mt-2.5 text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                    {msg.text}
                  </p>
                )}

                {/* Reaction bar */}
                <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
                  {REACTIONS.map(({ key, label, Icon }) => {
                    const voters = msg.reactions?.[key] || [];
                    const active = voters.includes(userId);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => onReact(msg.id, key)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors min-h-[32px] ${
                          active
                            ? 'border-blue-700 bg-blue-50 text-blue-900'
                            : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{label}</span>
                        {voters.length > 0 && (
                          <span className="font-mono tabular-nums">{voters.length}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Composer */}
      <form onSubmit={handleSubmit} className="p-3.5 sm:p-4 border-t border-slate-200 bg-slate-50/70 space-y-3">
        {/* Reply banner */}
        {replyTo && (
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-600">
            <span className="truncate">
              Réponse à <strong className="text-slate-900">{replyTo.senderName}</strong> : « {replyTo.text} »
            </span>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              aria-label="Annuler la réponse"
              className="text-slate-400 hover:text-slate-700 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Interactive type switcher */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setComposeKind('text')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors min-h-[34px] ${
              composeKind === 'text'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Message
          </button>
          <button
            type="button"
            onClick={() => setComposeKind('question')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors min-h-[34px] ${
              composeKind === 'question'
                ? 'bg-amber-700 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            Question
          </button>
          <button
            type="button"
            onClick={() => setComposeKind('poll')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors min-h-[34px] ${
              composeKind === 'poll'
                ? 'bg-blue-700 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Sondage
          </button>
          {isTeacher && (
            <button
              type="button"
              onClick={() => setComposeKind('announcement')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors min-h-[34px] ${
                composeKind === 'announcement'
                  ? 'bg-blue-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Megaphone className="w-3.5 h-3.5" />
              Annonce
            </button>
          )}
        </div>

        {composeKind === 'poll' ? (
          <div className="space-y-2.5 bg-white border border-slate-200 rounded-xl p-3.5">
            <input
              required
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder="Question du sondage express…"
              maxLength={240}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
            />
            {pollOptions.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  required
                  value={opt}
                  onChange={(e) => {
                    const next = [...pollOptions];
                    next[idx] = e.target.value;
                    setPollOptions(next);
                  }}
                  placeholder={`Option ${idx + 1}`}
                  maxLength={120}
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900"
                />
                {pollOptions.length > 2 && (
                  <button
                    type="button"
                    aria-label="Supprimer cette option"
                    onClick={() => setPollOptions(pollOptions.filter((_, i) => i !== idx))}
                    className="p-2 text-slate-400 hover:text-red-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
            <div className="flex items-center justify-between pt-1">
              {pollOptions.length < 5 ? (
                <button
                  type="button"
                  onClick={() => setPollOptions([...pollOptions, ''])}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Ajouter un choix
                </button>
              ) : (
                <span />
              )}
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 min-h-[40px]"
              >
                <Send className="w-3.5 h-3.5" />
                Publier le sondage
              </button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                composeKind === 'question'
                  ? 'Posez votre question à la classe…'
                  : composeKind === 'announcement'
                    ? 'Rédigez une annonce (épinglée automatiquement)…'
                    : 'Écrire un message…'
              }
              maxLength={800}
              className="flex-1 min-h-[44px] rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 bg-white"
            />
            <button
              type="submit"
              aria-label="Envoyer"
              className="min-w-[44px] min-h-[44px] px-4 text-white bg-blue-700 rounded-xl hover:bg-blue-800 flex items-center justify-center shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
