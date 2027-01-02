import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import { GoogleGenAI } from '@google/genai';
import { AccessToken } from 'livekit-server-sdk';

dotenv.config();

const geminiClient = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type Participant = {
  clientId: string;
  userId: string;
  name: string;
  role: 'teacher' | 'student';
  handRaised: boolean;
  inCall: boolean;
  audioMuted: boolean;
  videoOff: boolean;
  screenSharing: boolean;
  joinedAt: number;
};

type PollOption = {
  id: string;
  text: string;
  voterIds: string[];
};

type InteractivePoll = {
  question: string;
  options: PollOption[];
  closed: boolean;
};

type MessageKind = 'text' | 'question' | 'announcement' | 'poll';

type ChatMessage = {
  id: string;
  clientId: string;
  userId: string;
  senderName: string;
  role: 'teacher' | 'student';
  kind: MessageKind;
  text: string;
  pinned: boolean;
  answered: boolean;
  replyToId: string | null;
  reactions: Record<string, string[]>;
  poll: InteractivePoll | null;
  createdAt: number;
};

type BoardPoint = { x: number; y: number };

type BoardStroke = {
  id: string;
  color: string;
  width: number;
  points: BoardPoint[];
  authorId: string;
};

type LiveResponseSummary = {
  studentId: string;
  studentName: string;
  answeredCount: number;
  totalQuestions: number;
  submitted: boolean;
  updatedAt: number;
};

type LiveSessionState = {
  assignmentId: string;
  title: string;
  durationMinutes: number;
  totalQuestions: number;
  startedAt: number;
  endsAt: number;
  status: 'live' | 'ended';
  responses: Record<string, LiveResponseSummary>;
};

type SpotlightLesson = {
  id: string;
  courseId: string;
  title: string;
  objective: string;
};

type RoomState = {
  participants: Map<string, Participant>;
  sockets: Map<string, WebSocket>;
  chat: ChatMessage[];
  strokes: BoardStroke[];
  liveSession: LiveSessionState | null;
  videoLocked: boolean;
  activeLesson: SpotlightLesson | null;
};

const SAFE_ROOM_RE = /^[A-Z0-9-]{3,24}$/;
const ALLOWED_REACTIONS = new Set(['like', 'check', 'question', 'applause']);
const rooms = new Map<string, RoomState>();

function getOrCreateRoom(roomCode: string): RoomState {
  let room = rooms.get(roomCode);
  if (!room) {
    room = {
      participants: new Map(),
      sockets: new Map(),
      chat: [],
      strokes: [],
      liveSession: null,
      videoLocked: false,
      activeLesson: null,
    };
    rooms.set(roomCode, room);
  }
  return room;
}

function safeSend(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcast(room: RoomState, payload: unknown, excludeClientId?: string): void {
  const encoded = JSON.stringify(payload);
  for (const [cid, sock] of room.sockets.entries()) {
    if (cid !== excludeClientId && sock.readyState === WebSocket.OPEN) {
      sock.send(encoded);
    }
  }
}

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function sanitizeRoomCode(raw: unknown): string | null {
  const cleaned = clampString(raw, 24).toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!SAFE_ROOM_RE.test(cleaned)) return null;
  return cleaned;
}

export function createApiApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline security headers (no X-Frame-Options so iframe embeds work smoothly)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), display-capture=(self), geolocation=(self)');
    const proto = req.headers['x-forwarded-proto'];
    if (req.secure || proto === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  app.use(express.json({ limit: '256kb' }));

  // Lightweight sliding-window rate limiter on AI endpoints to protect quota in production
  const AI_RATE_WINDOW_MS = 60_000;
  const AI_RATE_MAX_REQUESTS = 30;
  const aiHits = new Map<string, number[]>();
  const aiRateLimit: express.RequestHandler = (req, res, next) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const recent = (aiHits.get(ip) || []).filter((ts) => now - ts < AI_RATE_WINDOW_MS);
    if (recent.length >= AI_RATE_MAX_REQUESTS) {
      res.status(429).json({
        error: 'Trop de requêtes vers Assistant IA Vokam. Patientez une minute avant de réessayer.',
      });
      return;
    }
    recent.push(now);
    aiHits.set(ip, recent);
    if (aiHits.size > 5000) {
      for (const [key, list] of aiHits.entries()) {
        if (list.every((ts) => now - ts >= AI_RATE_WINDOW_MS)) aiHits.delete(key);
      }
    }
    next();
  };
  app.use('/api/ai', aiRateLimit);

  app.get('/api/health', (_req, res) => {
    const livekitUrl = (process.env.LIVEKIT_URL || process.env.VITE_LIVEKIT_URL || '').trim();
    const livekitConfigured = Boolean(
      process.env.LIVEKIT_API_KEY && process.env.LIVEKIT_API_SECRET && livekitUrl
    );
    const cloudinaryConfigured = Boolean(
      (process.env.VITE_CLOUDINARY_CLOUD_NAME || process.env.CLOUDINARY_CLOUD_NAME) &&
        (process.env.VITE_CLOUDINARY_UPLOAD_PRESET || process.env.CLOUDINARY_UPLOAD_PRESET)
    );
    const saspayConfigured = Boolean(
      (process.env.SASPAY_API_KEY || '').trim() ||
        (process.env.SASPAY_PAYMENT_LINK || '').trim()
    );
    res.json({
      ok: true,
      status: 'ready',
      uptimeSec: Math.round(process.uptime()),
      rooms: rooms.size,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
      livekitConfigured,
      cloudinaryConfigured,
      saspayConfigured,
      firestoreProject: 'guard-fb75b',
    });
  });

  const sanitizeWebUrl = (raw: unknown): string | null => {
    if (typeof raw !== 'string') return null;
    try {
      const parsed = new URL(raw.trim());
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
      return parsed.toString();
    } catch {
      return null;
    }
  };

  const extractInteractionTextAndSources = (interaction: {
    output_text?: string;
    steps?: Array<{
      type?: string;
      content?: Array<{
        type?: string;
        text?: string;
        annotations?: Array<{ type?: string; url?: string; title?: string }>;
      }>;
    }>;
  }): { text: string; sources: Array<{ url: string; title: string }> } => {
    let text = interaction.output_text?.trim() || '';
    const sourcesMap = new Map<string, { url: string; title: string }>();

    if (Array.isArray(interaction.steps)) {
      const fallbackParts: string[] = [];
      for (const step of interaction.steps) {
        if (step.type !== 'model_output') continue;
        for (const block of step.content || []) {
          if (block.type === 'text') {
            if (typeof block.text === 'string' && !text) {
              fallbackParts.push(block.text);
            }
            for (const ann of block.annotations || []) {
              if (ann.type === 'url_citation') {
                const safeUrl = sanitizeWebUrl(ann.url);
                if (safeUrl && !sourcesMap.has(safeUrl)) {
                  let fallbackTitle = safeUrl;
                  try {
                    fallbackTitle = new URL(safeUrl).hostname.replace(/^www\./, '');
                  } catch {
                    // keep safeUrl
                  }
                  sourcesMap.set(safeUrl, {
                    url: safeUrl,
                    title: clampString(ann.title, 120) || fallbackTitle,
                  });
                }
              }
            }
          }
        }
      }
      if (!text && fallbackParts.length > 0) {
        text = fallbackParts.join('\n').trim();
      }
    }

    return { text, sources: Array.from(sourcesMap.values()).slice(0, 8) };
  };

  app.post('/api/ai/chat', async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'La clé API Gemini n’est pas configurée. Vérifiez le panneau Settings > Secrets.',
      });
      return;
    }

    const body = (req.body || {}) as {
      message?: unknown;
      history?: unknown;
      role?: unknown;
      lang?: unknown;
      concoursName?: unknown;
      courseTitle?: unknown;
      courseSubject?: unknown;
      useWebSearch?: unknown;
    };

    const userMessage = clampString(body.message, 2500);
    if (!userMessage) {
      res.status(400).json({ error: 'Veuillez écrire une question ou une consigne.' });
      return;
    }

    const lang = body.lang === 'en' ? 'en' : 'fr';
    const useWebSearch = Boolean(body.useWebSearch);
    const userRole = body.role === 'teacher' ? 'teacher' : 'student';
    const courseTitle = clampString(body.courseTitle, 140);
    const courseSubject = clampString(body.courseSubject, 100);
    const concoursName = clampString(body.concoursName, 120);
    const courseLine = courseTitle
      ? lang === 'en'
        ? `Active course: "${courseTitle}"${courseSubject ? ` (${courseSubject})` : ''}.`
        : `Cours actif : « ${courseTitle} »${courseSubject ? ` (${courseSubject})` : ''}.`
      : '';
    const concoursLine = concoursName
      ? lang === 'en'
        ? `Target competitive exam: ${concoursName}. Adapt examples and tips to this exam.`
        : `Concours visé : ${concoursName}. Adapte tes conseils et exercices à ce concours.`
      : '';

    const systemInstruction =
      userRole === 'teacher'
        ? lang === 'en'
          ? [
              'You are Assistant IA Vokam, the bilingual educational assistant for Vokam (school tutoring in Francophone & Anglophone Cameroon systems, practical trainings, and competitive exam prep).',
              'Help teachers prepare lessons, design exercises, draft quizzes, and write supportive grading feedback.',
              useWebSearch ? 'Use Google Search when up-to-date information or references are needed.' : '',
              courseLine,
              concoursLine,
              'Always reply in clear, structured English.',
            ]
              .filter(Boolean)
              .join(' ')
          : [
              'Tu es Assistant IA Vokam, l’assistant pédagogique bilingue de Vokam (répétitions scolaires systèmes Francophone et Anglophone, formations pratiques, prépa concours Cameroun et international).',
              'Tu aides les enseignants à préparer leurs séances, créer des exercices et quiz, et rédiger des appréciations bienveillantes.',
              useWebSearch ? 'Utilise la recherche Google lorsque la question nécessite des informations récentes.' : '',
              courseLine,
              concoursLine,
              'Réponds toujours en français clair, structuré et directement utilisable.',
            ]
              .filter(Boolean)
              .join(' ')
        : lang === 'en'
        ? [
            'You are Assistant IA Vokam, the supportive tutor for Vokam (school tutoring, practical trainings, and competitive exam prep).',
            'IMPORTANT: For homework questions, guide the student step by step with hints and method, NEVER just give the final answer directly.',
            useWebSearch ? 'Use Google Search when current information or official documentation is needed.' : '',
            courseLine,
            concoursLine,
            'Reply in clear, concise, encouraging English. Never mention API keys or internal tools.',
          ]
            .filter(Boolean)
            .join(' ')
        : [
            'Tu es Assistant IA Vokam, le tuteur pédagogique bienveillant de Vokam (répétitions scolaires, formations pratiques, prépa concours Cameroun et international).',
            'IMPORTANT : Pour les devoirs, guide l’élève étape par étape avec des indices et la méthode, sans donner directement la réponse finale toute faite.',
            useWebSearch ? 'Utilise la recherche Google lorsque la question porte sur un sujet d’actualité ou une référence officielle.' : '',
            courseLine,
            concoursLine,
            'Réponds en français clair, concis et encourageant. Ne mentionne jamais de clés API ni d’outils internes.',
          ]
            .filter(Boolean)
            .join(' ');

    const rawHistory = Array.isArray(body.history) ? body.history.slice(-10) : [];
    const inputTurns: Array<
      | { type: 'user_input'; content: Array<{ type: 'text'; text: string }> }
      | { type: 'model_output'; content: Array<{ type: 'text'; text: string }> }
    > = [];

    for (const turn of rawHistory) {
      if (!turn || typeof turn !== 'object') continue;
      const t = turn as { role?: unknown; text?: unknown };
      const text = clampString(t.text, 2500);
      if (!text) continue;
      if (t.role === 'user') {
        inputTurns.push({ type: 'user_input', content: [{ type: 'text', text }] });
      } else if (t.role === 'assistant') {
        inputTurns.push({ type: 'model_output', content: [{ type: 'text', text }] });
      }
    }

    inputTurns.push({
      type: 'user_input',
      content: [{ type: 'text', text: userMessage }],
    });

    try {
      let interaction;
      let webSearchFallback = false;
      try {
        interaction = await geminiClient.interactions.create({
          model: 'gemini-helium',
          input: inputTurns,
          system_instruction: systemInstruction,
          generation_config: { thinking_level: 'low' },
          ...(useWebSearch ? { tools: [{ type: 'google_search' as const }] } : {}),
          store: false,
        });
      } catch (firstErr) {
        const msg = firstErr instanceof Error ? firstErr.message : '';
        if (useWebSearch && (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429'))) {
          webSearchFallback = true;
          interaction = await geminiClient.interactions.create({
            model: 'gemini-helium',
            input: inputTurns,
            system_instruction: systemInstruction,
            generation_config: { thinking_level: 'low' },
            store: false,
          });
        } else {
          throw firstErr;
        }
      }

      const { text: reply, sources } = extractInteractionTextAndSources(
        interaction as Parameters<typeof extractInteractionTextAndSources>[0]
      );

      if (!reply) {
        res.status(502).json({ error: 'Assistant IA Vokam n’a pas retourné de réponse. Veuillez réessayer.' });
        return;
      }

      res.json({ reply, sources, ...(webSearchFallback ? { webSearchFallback: true } : {}) });
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : '';
      if (rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('429')) {
        console.warn('Assistant IA Vokam rate-limited (429).');
        res.status(429).json({
          error:
            'Limite de requêtes atteinte pour Assistant IA Vokam. Patientez quelques instants.',
        });
        return;
      }
      if (rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('PERMISSION_DENIED') || rawMsg.includes('403')) {
        console.warn('Assistant IA Vokam key/permission error (403).');
        res.status(403).json({
          error: 'Service IA momentanément indisponible. Réessayez plus tard.',
        });
        return;
      }
      console.error('Assistant IA Vokam error:', rawMsg || 'unknown error');
      res.status(500).json({
        error: 'Impossible de contacter Assistant IA Vokam pour le moment. Réessayez dans un instant.',
      });
    }
  });

  app.post('/api/ai/search', async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'La clé API Gemini n’est pas configurée. Vérifiez le panneau Settings > Secrets.',
      });
      return;
    }

    const body = (req.body || {}) as {
      query?: unknown;
      role?: unknown;
      courseTitles?: unknown;
    };

    const queryText = clampString(body.query, 400);
    if (!queryText) {
      res.status(400).json({ error: 'Saisissez un sujet ou un cours à rechercher.' });
      return;
    }

    const courseTitles = Array.isArray(body.courseTitles)
      ? body.courseTitles
          .map((t) => clampString(t, 100))
          .filter(Boolean)
          .slice(0, 12)
      : [];

    const catalogContext =
      courseTitles.length > 0
        ? `Cours actuellement disponibles sur Vokam : ${courseTitles.join(', ')}.`
        : '';

    const systemInstruction = [
      'Tu es le moteur de recherche intelligent et pédagogique de la plateforme Vokam.',
      'Pour chaque recherche, combine tes connaissances IA et des recherches Google actualisées sur tout Internet pour fournir une réponse fiable, claire et directement utile.',
      'Structure ta réponse avec : 1) une synthèse rapide en 2-3 phrases, 2) les points clés essentiels en liste courte, 3) des pistes pratiques pour apprendre ou approfondir.',
      catalogContext,
      'Si un cours Vokam correspond au sujet, mentionne-le brièvement. Reste concis, pédagogique et cite des sources récentes.',
    ]
      .filter(Boolean)
      .join(' ');

    try {
      let interaction;
      let fallbackMode = false;
      try {
        interaction = await geminiClient.interactions.create({
          model: 'gemini-helium',
          input: `Recherche complète (Web + IA) sur : ${queryText}`,
          system_instruction: systemInstruction,
          tools: [{ type: 'google_search' as const }],
          generation_config: { thinking_level: 'low' },
          store: false,
        });
      } catch (firstErr) {
        const msg = firstErr instanceof Error ? firstErr.message : '';
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
          fallbackMode = true;
          interaction = await geminiClient.interactions.create({
            model: 'gemini-helium',
            input: `Explique clairement et de façon structurée : ${queryText}`,
            system_instruction: systemInstruction,
            generation_config: { thinking_level: 'low' },
            store: false,
          });
        } else {
          throw firstErr;
        }
      }

      const { text: answer, sources } = extractInteractionTextAndSources(
        interaction as Parameters<typeof extractInteractionTextAndSources>[0]
      );

      if (!answer) {
        res.status(502).json({ error: 'Aucun résultat retourné pour cette recherche.' });
        return;
      }

      res.json({ answer, sources, ...(fallbackMode ? { fallbackMode: true } : {}) });
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : '';
      if (rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('429')) {
        console.warn('Vokam AI web search rate-limited (429).');
        res.status(429).json({
          error: 'Limite de requêtes atteinte. Patientez quelques instants avant de relancer la recherche.',
        });
        return;
      }
      if (rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('PERMISSION_DENIED') || rawMsg.includes('403')) {
        console.warn('Vokam AI web search key/permission error (403).');
        res.status(403).json({
          error: 'Service de recherche momentanément indisponible. Réessayez plus tard.',
        });
        return;
      }
      console.error('Vokam AI web search error:', rawMsg || 'unknown error');
      res.status(500).json({
        error: 'La recherche Web & IA est momentanément indisponible. Réessayez.',
      });
    }
  });

  app.post('/api/ai/flashcards', async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'La clé API Gemini n’est pas configurée. Vérifiez le panneau Settings > Secrets.',
      });
      return;
    }

    const body = (req.body || {}) as {
      courseTitle?: unknown;
      courseSubject?: unknown;
      lessonTitle?: unknown;
      lessonObjective?: unknown;
      lessonContent?: unknown;
      count?: unknown;
    };

    const courseTitle = clampString(body.courseTitle, 140);
    const courseSubject = clampString(body.courseSubject, 80);
    const lessonTitle = clampString(body.lessonTitle, 140);
    const lessonObjective = clampString(body.lessonObjective, 300);
    const lessonContent = clampString(body.lessonContent, 4000);
    const rawCount = typeof body.count === 'number' ? Math.round(body.count) : 6;
    const count = Math.min(Math.max(rawCount, 3), 10);

    if (!lessonTitle && !lessonContent && !courseTitle) {
      res.status(400).json({ error: 'Sélectionnez une leçon ou saisissez un contenu à transformer en cartes.' });
      return;
    }

    const prompt = [
      `Génère exactement ${count} flashcards (cartes mémoire recto/verso) en français clair et pédagogique pour préparer un examen.`,
      courseTitle ? `Cours : ${courseTitle} (${courseSubject || 'Formation Vokam'}).` : '',
      lessonTitle ? `Leçon : ${lessonTitle}.` : '',
      lessonObjective ? `Objectif : ${lessonObjective}.` : '',
      lessonContent ? `Contenu source :\n${lessonContent}` : '',
      'Chaque carte doit avoir un recto ("front" : question courte, terme clé ou mini-problème) et un verso ("back" : réponse précise, concise et mémorisable en moins de 3 phrases).',
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const interaction = await geminiClient.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'Tu es Assistant IA Vokam. Tu génères des flashcards recto/verso de haute qualité pédagogique en français uniquement, structurées en JSON strict.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                front: { type: 'string', description: 'Question courte ou concept clé au recto.' },
                back: { type: 'string', description: 'Réponse claire et concise au verso.' },
              },
              required: ['front', 'back'],
            },
          },
        },
      });

      const rawJson = interaction.output_text?.trim() || '[]';
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawJson);
      } catch {
        res.status(502).json({ error: 'Format de flashcards invalide retourné par Assistant IA Vokam.' });
        return;
      }

      if (!Array.isArray(parsed) || parsed.length === 0) {
        res.status(502).json({ error: 'Aucune flashcard générée. Réessayez avec une autre leçon.' });
        return;
      }

      const cards = parsed
        .slice(0, 12)
        .map((c, idx) => {
          const item = (c || {}) as { front?: unknown; back?: unknown };
          const front = clampString(item.front, 300);
          const back = clampString(item.back, 600);
          if (!front || !back) return null;
          return {
            id: `fc-${Date.now()}-${idx}`,
            front,
            back,
            ease: 2.5,
            intervalDays: 0,
            repetitions: 0,
            nextReviewAt: Date.now(),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      if (cards.length === 0) {
        res.status(502).json({ error: 'Les cartes générées étaient vides. Veuillez réessayer.' });
        return;
      }

      res.json({ cards });
    } catch (err) {
      console.error('Vokam AI flashcards error:', err);
      const rawMsg = err instanceof Error ? err.message : '';
      if (rawMsg.includes('API_KEY_INVALID') || rawMsg.includes('PERMISSION_DENIED') || rawMsg.includes('403')) {
        res.status(403).json({
          error: 'Clé API Gemini invalide ou non autorisée. Vérifiez la configuration dans Settings > Secrets.',
        });
        return;
      }
      if (rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('429')) {
        res.status(429).json({
          error: 'Limite de requêtes atteinte pour Assistant IA Vokam. Patientez quelques instants.',
        });
        return;
      }
      res.status(500).json({
        error: 'Impossible de générer les flashcards pour le moment. Réessayez.',
      });
    }
  });

  // Vokam end-of-session AI summary + ~3 min audio script
  app.post('/api/ai/vokam-summary', async (req, res) => {
    const body = (req.body || {}) as {
      lang?: unknown;
      subject?: unknown;
      topicCovered?: unknown;
      homeworkText?: unknown;
      realMinutes?: unknown;
    };
    const lang = body.lang === 'en' ? 'en' : 'fr';
    const subject = clampString(body.subject, 120) || (lang === 'en' ? 'Lesson' : 'Cours');
    const topicCovered = clampString(body.topicCovered, 1000) || subject;
    const homeworkText = clampString(body.homeworkText, 500);
    const realMinutes = typeof body.realMinutes === 'number' ? Math.max(0, Math.round(body.realMinutes)) : 0;

    if (!process.env.GEMINI_API_KEY) {
      res.json({
        summarySheet:
          lang === 'en'
            ? `Vokam Study Sheet — ${subject} (${realMinutes} min)\n• Covered: ${topicCovered}${homeworkText ? `\n• Homework: ${homeworkText}` : ''}`
            : `Fiche Vokam — ${subject} (${realMinutes} min)\n• Vu en séance : ${topicCovered}${homeworkText ? `\n• Devoir : ${homeworkText}` : ''}`,
        audioScript:
          lang === 'en'
            ? `Hello! Here is your Vokam recap for ${subject}. Today you worked for ${realMinutes} minutes on ${topicCovered}. ${homeworkText ? `Remember your homework: ${homeworkText}.` : 'Keep practicing!'} See you at your next lesson.`
            : `Bonjour ! Voici ton résumé audio Vokam pour ${subject}. Aujourd'hui tu as travaillé pendant ${realMinutes} minutes sur ${topicCovered}. ${homeworkText ? `Pense à faire ton devoir : ${homeworkText}.` : 'Continue à réviser !'} À très bientôt.`,
      });
      return;
    }

    try {
      const prompt =
        lang === 'en'
          ? `Create a concise study recap sheet and a natural ~2-3 minute spoken audio summary script in English for a student and parent.\nSubject: ${subject}\nActual duration: ${realMinutes} min\nTopics covered: ${topicCovered}\nHomework: ${homeworkText || 'None'}`
          : `Crée une fiche courte de révision et un script audio naturel d'environ 2 à 3 minutes en français pour l'élève et son parent.\nMatière : ${subject}\nDurée réelle : ${realMinutes} min\nNotions vues : ${topicCovered}\nDevoir : ${homeworkText || 'Aucun'}`;

      const interaction = await geminiClient.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'You are Assistant IA Vokam. Return strict JSON with keys "summarySheet" (concise bullet recap) and "audioScript" (warm spoken recap ready for text-to-speech, plain text no markdown).',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summarySheet: { type: 'string' },
              audioScript: { type: 'string' },
            },
            required: ['summarySheet', 'audioScript'],
          },
        },
      });
      const raw = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(raw) as { summarySheet?: string; audioScript?: string };
      res.json({
        summarySheet: clampString(parsed.summarySheet, 2000),
        audioScript: clampString(parsed.audioScript, 3000),
      });
    } catch (err) {
      console.error('Vokam summary error:', err);
      res.json({
        summarySheet:
          lang === 'en'
            ? `Vokam Study Sheet — ${subject} (${realMinutes} min)\n• Covered: ${topicCovered}${homeworkText ? `\n• Homework: ${homeworkText}` : ''}`
            : `Fiche Vokam — ${subject} (${realMinutes} min)\n• Vu en séance : ${topicCovered}${homeworkText ? `\n• Devoir : ${homeworkText}` : ''}`,
        audioScript:
          lang === 'en'
            ? `Hello! Here is your Vokam recap for ${subject}. Today we covered ${topicCovered}. ${homeworkText ? `Homework: ${homeworkText}.` : ''}`
            : `Bonjour ! Voici ton résumé Vokam pour ${subject}. Aujourd'hui nous avons vu ${topicCovered}. ${homeworkText ? `Devoir : ${homeworkText}.` : ''}`,
      });
    }
  });

  // Vokam homework AI pre-grading (always validated by teacher)
  app.post('/api/ai/pregrade', async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({ error: 'Clé API Gemini absente.' });
      return;
    }
    const body = (req.body || {}) as {
      lang?: unknown;
      subject?: unknown;
      instructions?: unknown;
      modelCorrection?: unknown;
      studentAnswer?: unknown;
    };
    const lang = body.lang === 'en' ? 'en' : 'fr';
    const subject = clampString(body.subject, 100);
    const instructions = clampString(body.instructions, 1200);
    const modelCorrection = clampString(body.modelCorrection, 1200);
    const studentAnswer = clampString(body.studentAnswer, 2500);

    if (!studentAnswer) {
      res.status(400).json({ error: lang === 'en' ? 'Empty student answer.' : 'Copie vide.' });
      return;
    }

    try {
      const prompt =
        lang === 'en'
          ? `Pre-grade this student submission for ${subject}. Instructions: ${instructions}. ${modelCorrection ? `Model answer: ${modelCorrection}.` : ''} Student answer: ${studentAnswer}. Propose a score out of 20 and concise constructive feedback for the teacher to validate.`
          : `Pré-corrige cette copie d'élève en ${subject}. Consigne : ${instructions}. ${modelCorrection ? `Correction modèle : ${modelCorrection}.` : ''} Réponse de l'élève : ${studentAnswer}. Propose une note sur 20 et une appréciation constructive que l'enseignant validera.`;

      const interaction = await geminiClient.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'You are Assistant IA Vokam helping a teacher pre-grade homework. Return strict JSON with "suggestedScore" (number 0..20) and "feedback" (concise teacher-ready comment).',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              suggestedScore: { type: 'number' },
              feedback: { type: 'string' },
            },
            required: ['suggestedScore', 'feedback'],
          },
        },
      });
      const parsed = JSON.parse(interaction.output_text?.trim() || '{}') as {
        suggestedScore?: number;
        feedback?: string;
      };
      const score =
        typeof parsed.suggestedScore === 'number'
          ? Math.max(0, Math.min(20, Math.round(parsed.suggestedScore * 2) / 2))
          : null;
      res.json({
        suggestedScore: score,
        feedback: clampString(parsed.feedback, 800),
      });
    } catch (err) {
      console.error('Vokam pregrade error:', err);
      res.status(500).json({ error: 'Pré-correction IA indisponible.' });
    }
  });

  // Dedicated AI Writing Studio endpoint (returns clean editable plain text for .txt download)
  app.post('/api/ai/write', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'Le service de rédaction IA n’est pas encore configuré.',
        });
        return;
      }
      const prompt = clampString(req.body?.prompt, 3000);
      const docType = clampString(req.body?.docType, 60) || 'texte';
      const lang = req.body?.lang === 'en' ? 'en' : 'fr';
      const tone = clampString(req.body?.tone, 40) || 'clair et structuré';
      if (!prompt) {
        res.status(400).json({ error: 'Veuillez décrire le texte que vous souhaitez rédiger.' });
        return;
      }

      const instruction =
        lang === 'en'
          ? `You are a skilled writing assistant for Vokam learners and teachers. Write a complete, polished, ready-to-edit ${docType} in English with a ${tone} tone. Return clean plain text with clear headings and line breaks, without markdown code fences or meta-commentary.`
          : `Tu es un assistant de rédaction expert pour les apprenants et enseignants Vokam. Rédige un(e) ${docType} complet(e), propre et prêt(e) à modifier en français, avec un ton ${tone}. Retourne un texte clair et structuré (titres simples, paragraphes aérés, listes avec "- "), sans blocs de code markdown ni commentaire superflu avant ou après.`;

      const interaction = await geminiClient.interactions.create({
        model: 'gemini-3-flash-preview',
        input: prompt,
        system_instruction: instruction,
      });

      const extracted = extractInteractionTextAndSources(
        interaction as {
          output_text?: string;
          steps?: Array<{
            type?: string;
            content?: Array<{
              type?: string;
              text?: string;
              annotations?: Array<{ type?: string; url?: string; title?: string }>;
            }>;
          }>;
        }
      );

      if (!extracted.text) {
        res.status(502).json({ error: 'Aucun texte n’a pu être généré. Reformulez votre demande.' });
        return;
      }

      const slugBase = prompt
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 36);

      res.json({
        text: extracted.text,
        suggestedFilename: `${slugBase || 'redaction-vokam'}.txt`,
      });
    } catch (err) {
      console.error('Vokam AI write error:', err);
      res.status(500).json({ error: 'Impossible de générer la rédaction pour le moment.' });
    }
  });

  // LiveKit token minting endpoint (never exposes API secret to browser)
  app.post('/api/livekit/token', async (req, res) => {
    try {
      const apiKey = (process.env.LIVEKIT_API_KEY || '').trim();
      const apiSecret = (process.env.LIVEKIT_API_SECRET || '').trim();
      const livekitUrl = (process.env.LIVEKIT_URL || process.env.VITE_LIVEKIT_URL || '').trim();

      if (!apiKey || !apiSecret || !livekitUrl) {
        res.status(503).json({
          configured: false,
          error:
            'La visioconférence LiveKit n’est pas encore configurée sur ce serveur. Ajoutez LIVEKIT_URL, LIVEKIT_API_KEY et LIVEKIT_API_SECRET dans vos variables d’environnement.',
        });
        return;
      }

      const roomName = sanitizeRoomCode(req.body?.roomName);
      const participantIdentity = clampString(req.body?.participantIdentity, 128).replace(/[^a-zA-Z0-9._-]/g, '');
      const participantName = clampString(req.body?.participantName, 80) || 'Participant';
      const role = req.body?.role === 'teacher' ? 'teacher' : 'student';

      if (!roomName || !participantIdentity) {
        res.status(400).json({ error: 'Paramètres de salle ou participant invalides.' });
        return;
      }

      const token = new AccessToken(apiKey, apiSecret, {
        identity: participantIdentity,
        name: participantName,
        ttl: '4h',
        metadata: JSON.stringify({ role }),
      });

      token.addGrant({
        roomJoin: true,
        room: `vokam-${roomName}`,
        canPublish: true,
        canSubscribe: true,
        canPublishData: true,
        roomAdmin: role === 'teacher',
      });

      const jwt = await token.toJwt();
      res.json({
        configured: true,
        token: jwt,
        url: livekitUrl,
        room: `vokam-${roomName}`,
      });
    } catch (err) {
      console.error('LiveKit token error:', err);
      res.status(500).json({ error: 'Impossible de générer le jeton de visioconférence.' });
    }
  });

  // SasPay payments (server-side only: SASPAY_API_KEY is never exposed to the client)
  const paymentHits = new Map<string, number[]>();
  const paymentRateLimit: express.RequestHandler = (req, res, next) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const recent = (paymentHits.get(ip) || []).filter((ts) => now - ts < 60_000);
    if (recent.length >= 20) {
      res.status(429).json({
        error: 'Trop de tentatives de paiement. Veuillez patienter une minute.',
      });
      return;
    }
    recent.push(now);
    paymentHits.set(ip, recent);
    if (paymentHits.size > 5000) {
      for (const [key, list] of paymentHits.entries()) {
        if (list.every((ts) => now - ts >= 60_000)) paymentHits.delete(key);
      }
    }
    next();
  };
  app.use('/api/payments', paymentRateLimit);

  const isAllowedReturnUrl = (raw: unknown, req: express.Request): string | null => {
    const safe = sanitizeWebUrl(raw);
    if (!safe) return null;
    try {
      const target = new URL(safe);
      const allowedHosts = new Set<string>();
      const appUrlEnv = sanitizeWebUrl(process.env.APP_URL);
      if (appUrlEnv) allowedHosts.add(new URL(appUrlEnv).host);
      const hostHeader = req.headers['x-forwarded-host'] || req.headers.host;
      if (typeof hostHeader === 'string' && hostHeader.trim()) {
        allowedHosts.add(hostHeader.split(',')[0].trim());
      }
      if (!allowedHosts.has(target.host)) return null;
      return target.toString();
    } catch {
      return null;
    }
  };

  app.get('/api/payments/saspay/status', (_req, res) => {
    const hasApiKey = Boolean((process.env.SASPAY_API_KEY || '').trim());
    const hasPaymentLink = Boolean(sanitizeWebUrl(process.env.SASPAY_PAYMENT_LINK));
    res.json({
      configured: hasApiKey || hasPaymentLink,
      hasApiKey,
      hasPaymentLink,
    });
  });

  app.post('/api/payments/saspay/checkout', async (req, res) => {
    try {
      const apiKey = (process.env.SASPAY_API_KEY || '').trim();
      const basePaymentLink = sanitizeWebUrl(process.env.SASPAY_PAYMENT_LINK);
      const rawBaseApiUrl = (process.env.SASPAY_API_BASE_URL || 'https://api.saspay.me').trim();
      const apiBaseUrl = sanitizeWebUrl(rawBaseApiUrl);

      if (!apiKey && !basePaymentLink) {
        res.status(503).json({
          configured: false,
          error:
            'SasPay n’est pas encore configuré sur ce serveur. Ajoutez SASPAY_API_KEY et SASPAY_PAYMENT_LINK dans vos variables d’environnement.',
        });
        return;
      }

      const amountRaw = Number(req.body?.amountXaf);
      const amountXaf = Math.round(amountRaw);
      if (!Number.isFinite(amountRaw) || amountXaf < 100 || amountXaf > 10_000_000) {
        res.status(400).json({ error: 'Montant invalide (entre 100 et 10 000 000 FCFA).' });
        return;
      }

      const label = clampString(req.body?.label, 120) || 'Paiement Vokam';
      const rawRef = clampString(req.body?.reference, 64).replace(/[^a-zA-Z0-9_-]/g, '');
      const reference = rawRef.length >= 4 ? rawRef : `SASPAY-${Date.now()}`;
      const customerName = clampString(req.body?.customerName, 80);
      const customerEmail = clampString(req.body?.customerEmail, 120);
      const customerPhone = clampString(req.body?.customerPhone, 32).replace(/[^0-9+]/g, '');
      const returnUrl = isAllowedReturnUrl(req.body?.returnUrl, req);

      // 1) If SASPAY_API_KEY is configured, attempt server-to-server checkout link creation
      if (apiKey && apiBaseUrl && apiBaseUrl.startsWith('https://')) {
        try {
          const endpoint = new URL('/api/v1/payment-links', apiBaseUrl).toString();
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 7000);
          const apiRes = await fetch(endpoint, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({
              amount: amountXaf,
              currency: 'XAF',
              reference,
              description: label,
              customer: {
                name: customerName || undefined,
                email: customerEmail || undefined,
                phone: customerPhone || undefined,
              },
              return_url: returnUrl || undefined,
            }),
            signal: controller.signal,
          });
          clearTimeout(timeoutId);

          if (apiRes.ok) {
            const payload = (await apiRes.json().catch(() => null)) as Record<string, unknown> | null;
            const nested =
              payload && typeof payload.data === 'object' && payload.data !== null
                ? (payload.data as Record<string, unknown>)
                : null;
            const candidateUrl =
              sanitizeWebUrl(payload?.payment_url) ||
              sanitizeWebUrl(payload?.checkout_url) ||
              sanitizeWebUrl(payload?.url) ||
              sanitizeWebUrl(nested?.payment_url) ||
              sanitizeWebUrl(nested?.checkout_url) ||
              sanitizeWebUrl(nested?.url);

            if (candidateUrl && candidateUrl.startsWith('https://')) {
              res.json({
                configured: true,
                mode: 'api',
                paymentUrl: candidateUrl,
                reference,
                amountXaf,
              });
              return;
            }
          }
        } catch {
          // Gracefully fall back to SASPAY_PAYMENT_LINK below when API endpoint is unavailable
        }
      }

      // 2) Fallback / direct hosted payment link from SASPAY_PAYMENT_LINK
      if (basePaymentLink) {
        const enriched = new URL(basePaymentLink);
        enriched.searchParams.set('amount', String(amountXaf));
        enriched.searchParams.set('currency', 'XAF');
        enriched.searchParams.set('reference', reference);
        enriched.searchParams.set('description', label);
        if (customerName) enriched.searchParams.set('name', customerName);
        if (customerEmail) enriched.searchParams.set('email', customerEmail);
        if (customerPhone) enriched.searchParams.set('phone', customerPhone);
        if (returnUrl) enriched.searchParams.set('return_url', returnUrl);

        res.json({
          configured: true,
          mode: 'link',
          paymentUrl: enriched.toString(),
          reference,
          amountXaf,
        });
        return;
      }

      res.status(502).json({
        configured: true,
        error:
          'Impossible de joindre le service SasPay pour le moment. Vérifiez SASPAY_PAYMENT_LINK ou réessayez plus tard.',
      });
    } catch (err) {
      console.error('SasPay checkout error:', err);
      res.status(500).json({ error: 'Erreur lors de la préparation du paiement SasPay.' });
    }
  });

  app.get('/api/rooms/active', (_req, res) => {
    const active = Array.from(rooms.entries())
      .filter(([, r]) => r.participants.size > 0 || r.activeLesson !== null || r.videoLocked)
      .map(([roomCode, r]) => {
        const list = Array.from(r.participants.values());
        return {
          roomCode,
          participantCount: list.length,
          inCallCount: list.filter((p) => p.inCall).length,
          raisedHandsCount: list.filter((p) => p.handRaised).length,
          videoLocked: r.videoLocked,
          activeLesson: r.activeLesson,
        };
      });
    res.json({ rooms: active });
  });

  app.get('/api/rooms/:roomCode/state', (req, res) => {
    const code = sanitizeRoomCode(req.params.roomCode);
    if (!code) {
      res.status(400).json({ error: 'Code de salle invalide.' });
      return;
    }
    const room = rooms.get(code);
    if (!room) {
      res.json({
        roomCode: code,
        participantCount: 0,
        inCallCount: 0,
        videoLocked: false,
        activeLesson: null,
        liveSession: null,
      });
      return;
    }
    res.json({
      roomCode: code,
      participantCount: room.participants.size,
      inCallCount: Array.from(room.participants.values()).filter((p) => p.inCall).length,
      videoLocked: room.videoLocked,
      activeLesson: room.activeLesson,
      liveSession: room.liveSession,
    });
  });

  // Explicit JSON 404 for unknown API routes before SPA fallback
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'Route API introuvable.' });
  });

  return app;
}

async function startServer(): Promise<void> {
  const app = createApiApp();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 128 * 1024 });

  wss.on('connection', (ws) => {
    let activeRoomCode: string | null = null;
    let activeClientId: string | null = null;

    ws.on('error', () => {
      // Ignore malformed frame or abrupt peer reset errors
    });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = typeof msg.type === 'string' ? msg.type : '';

      if (type === 'room:join') {
        const roomCode = sanitizeRoomCode(msg.roomCode);
        const clientId = clampString(msg.clientId, 80);
        const userId = clampString(msg.userId, 128);
        const name = clampString(msg.name, 80) || 'Participant';
        const role = msg.role === 'teacher' ? 'teacher' : 'student';

        if (!roomCode || !clientId || !userId) {
          safeSend(ws, { type: 'error', message: 'Paramètres de salle invalides.' });
          return;
        }

        if (activeRoomCode && activeClientId) {
          const prev = rooms.get(activeRoomCode);
          if (prev) {
            prev.participants.delete(activeClientId);
            prev.sockets.delete(activeClientId);
            broadcast(prev, { type: 'participant:left', clientId: activeClientId });
          }
        }

        activeRoomCode = roomCode;
        activeClientId = clientId;

        const room = getOrCreateRoom(roomCode);
        const participant: Participant = {
          clientId,
          userId,
          name,
          role,
          handRaised: false,
          inCall: false,
          audioMuted: true,
          videoOff: true,
          screenSharing: false,
          joinedAt: Date.now(),
        };

        room.participants.set(clientId, participant);
        room.sockets.set(clientId, ws);

        safeSend(ws, {
          type: 'room:init',
          roomCode,
          participants: Array.from(room.participants.values()),
          chat: room.chat,
          strokes: room.strokes,
          liveSession: room.liveSession,
          videoLocked: room.videoLocked,
          activeLesson: room.activeLesson,
          serverTime: Date.now(),
        });

        broadcast(room, { type: 'participant:joined', participant }, clientId);
        return;
      }

      if (!activeRoomCode || !activeClientId) return;
      const room = rooms.get(activeRoomCode);
      if (!room) return;
      const current = room.participants.get(activeClientId);
      if (!current) return;

      if (type === 'participant:update') {
        if (typeof msg.handRaised === 'boolean') current.handRaised = msg.handRaised;
        broadcast(room, { type: 'participant:updated', participant: current });
        return;
      }

      // Teacher room monitoring & active lesson spotlight
      if (type === 'room:lock') {
        if (current.role !== 'teacher') return;
        room.videoLocked = Boolean(msg.locked);
        broadcast(room, {
          type: 'room:state',
          videoLocked: room.videoLocked,
          activeLesson: room.activeLesson,
        });
        return;
      }

      if (type === 'room:spotlight-lesson') {
        if (current.role !== 'teacher') return;
        const rawLesson = msg.lesson as Record<string, unknown> | null | undefined;
        if (!rawLesson || typeof rawLesson !== 'object') {
          room.activeLesson = null;
        } else {
          const id = clampString(rawLesson.id, 128);
          const courseId = clampString(rawLesson.courseId, 128);
          const title = clampString(rawLesson.title, 140);
          const objective = clampString(rawLesson.objective, 300);
          room.activeLesson = id && title ? { id, courseId, title, objective } : null;
        }
        broadcast(room, {
          type: 'room:state',
          videoLocked: room.videoLocked,
          activeLesson: room.activeLesson,
        });
        return;
      }

      if (type === 'rtc:mod-mute') {
        if (current.role !== 'teacher') return;
        const targetClientId = clampString(msg.targetClientId, 80);
        if (!targetClientId) return;

        if (targetClientId === 'all') {
          for (const [cid, p] of room.participants.entries()) {
            if (cid === activeClientId || p.role === 'teacher') continue;
            p.audioMuted = true;
            broadcast(room, { type: 'participant:updated', participant: p });
            const sock = room.sockets.get(cid);
            if (sock) safeSend(sock, { type: 'rtc:force-mute', by: current.name });
          }
          return;
        }

        const target = room.participants.get(targetClientId);
        if (!target || targetClientId === activeClientId) return;
        target.audioMuted = true;
        broadcast(room, { type: 'participant:updated', participant: target });
        const targetSocket = room.sockets.get(targetClientId);
        if (targetSocket) safeSend(targetSocket, { type: 'rtc:force-mute', by: current.name });
        return;
      }

      if (type === 'rtc:mod-lower-hand') {
        if (current.role !== 'teacher') return;
        const targetClientId = clampString(msg.targetClientId, 80);
        if (!targetClientId) return;

        if (targetClientId === 'all') {
          for (const p of room.participants.values()) {
            if (p.handRaised) {
              p.handRaised = false;
              broadcast(room, { type: 'participant:updated', participant: p });
            }
          }
          return;
        }

        const target = room.participants.get(targetClientId);
        if (!target) return;
        target.handRaised = false;
        broadcast(room, { type: 'participant:updated', participant: target });
        return;
      }

      if (type === 'rtc:mod-kick') {
        if (current.role !== 'teacher') return;
        const targetClientId = clampString(msg.targetClientId, 80);
        if (!targetClientId || targetClientId === activeClientId) return;
        const target = room.participants.get(targetClientId);
        if (!target || !target.inCall) return;

        target.inCall = false;
        target.screenSharing = false;
        target.audioMuted = true;
        target.videoOff = true;
        broadcast(room, { type: 'participant:updated', participant: target });
        broadcast(room, { type: 'rtc:peer-left', clientId: targetClientId });
        const targetSocket = room.sockets.get(targetClientId);
        if (targetSocket) safeSend(targetSocket, { type: 'rtc:kicked', by: current.name });
        return;
      }

      if (type === 'rtc:mod-end-all') {
        if (current.role !== 'teacher') return;
        for (const [cid, p] of room.participants.entries()) {
          if (p.inCall) {
            p.inCall = false;
            p.screenSharing = false;
            p.audioMuted = true;
            p.videoOff = true;
            broadcast(room, { type: 'participant:updated', participant: p });
            broadcast(room, { type: 'rtc:peer-left', clientId: cid });
          }
        }
        broadcast(room, { type: 'rtc:call-ended', by: current.name });
        return;
      }

      // Embedded WebRTC signaling
      if (type === 'rtc:join') {
        if (room.videoLocked && current.role !== 'teacher') {
          safeSend(ws, {
            type: 'rtc:join-denied',
            reason: 'La salle est temporairement verrouillée par l’enseignant.',
          });
          return;
        }
        current.inCall = true;
        current.audioMuted = typeof msg.audioMuted === 'boolean' ? msg.audioMuted : false;
        current.videoOff = typeof msg.videoOff === 'boolean' ? msg.videoOff : false;
        current.screenSharing = false;
        broadcast(room, { type: 'participant:updated', participant: current });
        broadcast(room, { type: 'rtc:peer-joined', clientId: current.clientId }, activeClientId);
        return;
      }

      if (type === 'rtc:leave') {
        current.inCall = false;
        current.screenSharing = false;
        current.audioMuted = true;
        current.videoOff = true;
        broadcast(room, { type: 'participant:updated', participant: current });
        broadcast(room, { type: 'rtc:peer-left', clientId: current.clientId }, activeClientId);
        return;
      }

      if (type === 'rtc:media-state') {
        if (typeof msg.audioMuted === 'boolean') current.audioMuted = msg.audioMuted;
        if (typeof msg.videoOff === 'boolean') current.videoOff = msg.videoOff;
        if (typeof msg.screenSharing === 'boolean') current.screenSharing = msg.screenSharing;
        broadcast(room, { type: 'participant:updated', participant: current });
        return;
      }

      if (type === 'rtc:signal') {
        const targetClientId = clampString(msg.targetClientId, 80);
        const signalType = clampString(msg.signalType, 16);
        if (
          !targetClientId ||
          targetClientId === activeClientId ||
          (signalType !== 'offer' && signalType !== 'answer' && signalType !== 'ice')
        ) {
          return;
        }
        const targetSocket = room.sockets.get(targetClientId);
        const targetParticipant = room.participants.get(targetClientId);
        if (!targetSocket || !targetParticipant || !targetParticipant.inCall) return;

        safeSend(targetSocket, {
          type: 'rtc:signal',
          fromClientId: activeClientId,
          signalType,
          data: msg.data,
        });
        return;
      }

      // Rich interactive message create (text, question, announcement, poll)
      if (type === 'chat:message') {
        const id = clampString(msg.id, 80);
        if (!id || room.chat.some((m) => m.id === id)) return;

        const rawKind = typeof msg.kind === 'string' ? msg.kind : 'text';
        const kind: MessageKind =
          rawKind === 'question'
            ? 'question'
            : rawKind === 'announcement' && current.role === 'teacher'
              ? 'announcement'
              : rawKind === 'poll'
                ? 'poll'
                : 'text';

        let text = clampString(msg.text, 800);
        let poll: InteractivePoll | null = null;

        if (kind === 'poll') {
          const rawPoll = msg.poll as Record<string, unknown> | undefined;
          const question = clampString(rawPoll?.question, 240);
          const rawOptions = Array.isArray(rawPoll?.options) ? rawPoll.options : [];
          const options: PollOption[] = rawOptions
            .slice(0, 5)
            .map((opt, idx) => ({
              id: `opt-${idx}`,
              text: clampString(opt, 120),
              voterIds: [],
            }))
            .filter((o) => o.text.length > 0);
          if (!question || options.length < 2) return;
          text = question;
          poll = { question, options, closed: false };
        } else if (!text) {
          return;
        }

        const replyToId = msg.replyToId ? clampString(msg.replyToId, 80) : null;

        const chatMsg: ChatMessage = {
          id,
          clientId: current.clientId,
          userId: current.userId,
          senderName: current.name,
          role: current.role,
          kind,
          text,
          pinned: kind === 'announcement' && current.role === 'teacher',
          answered: false,
          replyToId: replyToId || null,
          reactions: {},
          poll,
          createdAt: Date.now(),
        };

        room.chat.push(chatMsg);
        if (room.chat.length > 150) {
          const pinned = room.chat.filter((m) => m.pinned);
          const others = room.chat.filter((m) => !m.pinned).slice(-120);
          room.chat = [...pinned, ...others].sort((a, b) => a.createdAt - b.createdAt);
        }
        broadcast(room, { type: 'chat:message', message: chatMsg });
        return;
      }

      // Toggle emoji-less semantic reaction
      if (type === 'chat:react') {
        const messageId = clampString(msg.messageId, 80);
        const reaction = clampString(msg.reaction, 20);
        if (!ALLOWED_REACTIONS.has(reaction)) return;
        const target = room.chat.find((m) => m.id === messageId);
        if (!target) return;

        const list = target.reactions[reaction] || [];
        if (list.includes(current.userId)) {
          target.reactions[reaction] = list.filter((u) => u !== current.userId);
        } else {
          target.reactions[reaction] = [...list, current.userId];
        }
        broadcast(room, { type: 'chat:updated', message: target });
        return;
      }

      // Pin / unpin announcement (teacher)
      if (type === 'chat:pin') {
        if (current.role !== 'teacher') return;
        const messageId = clampString(msg.messageId, 80);
        const target = room.chat.find((m) => m.id === messageId);
        if (!target) return;
        target.pinned = !target.pinned;
        broadcast(room, { type: 'chat:updated', message: target });
        return;
      }

      // Mark question answered (teacher or author)
      if (type === 'chat:answer') {
        const messageId = clampString(msg.messageId, 80);
        const target = room.chat.find((m) => m.id === messageId);
        if (!target || target.kind !== 'question') return;
        if (current.role !== 'teacher' && target.userId !== current.userId) return;
        target.answered = !target.answered;
        broadcast(room, { type: 'chat:updated', message: target });
        return;
      }

      // Vote in a live poll (single choice, changeable)
      if (type === 'chat:vote') {
        const messageId = clampString(msg.messageId, 80);
        const optionId = clampString(msg.optionId, 20);
        const target = room.chat.find((m) => m.id === messageId);
        if (!target || !target.poll || target.poll.closed) return;

        for (const opt of target.poll.options) {
          opt.voterIds = opt.voterIds.filter((uid) => uid !== current.userId);
          if (opt.id === optionId) {
            opt.voterIds.push(current.userId);
          }
        }
        broadcast(room, { type: 'chat:updated', message: target });
        return;
      }

      // Close poll (teacher)
      if (type === 'chat:close-poll') {
        if (current.role !== 'teacher') return;
        const messageId = clampString(msg.messageId, 80);
        const target = room.chat.find((m) => m.id === messageId);
        if (!target || !target.poll) return;
        target.poll.closed = true;
        broadcast(room, { type: 'chat:updated', message: target });
        return;
      }

      // Collaborative whiteboard
      if (type === 'board:stroke') {
        const stroke = msg.stroke as Record<string, unknown> | undefined;
        if (!stroke) return;
        const id = clampString(stroke.id, 80);
        const color = clampString(stroke.color, 24) || '#1D4ED8';
        const width = typeof stroke.width === 'number' ? Math.min(Math.max(stroke.width, 1), 16) : 3;
        const rawPoints = Array.isArray(stroke.points) ? stroke.points : [];
        if (!id || rawPoints.length === 0 || room.strokes.some((s) => s.id === id)) return;

        const points: BoardPoint[] = rawPoints
          .slice(0, 500)
          .filter(
            (p): p is { x: number; y: number } =>
              Boolean(p) &&
              typeof p === 'object' &&
              typeof (p as BoardPoint).x === 'number' &&
              typeof (p as BoardPoint).y === 'number' &&
              Number.isFinite((p as BoardPoint).x) &&
              Number.isFinite((p as BoardPoint).y)
          )
          .map((p) => ({
            x: Math.max(0, Math.min(1, p.x)),
            y: Math.max(0, Math.min(1, p.y)),
          }));

        if (points.length === 0) return;

        const cleanStroke: BoardStroke = {
          id,
          color: /^#[0-9A-Fa-f]{3,8}$/.test(color) ? color : '#1D4ED8',
          width,
          points,
          authorId: activeClientId,
        };

        room.strokes.push(cleanStroke);
        if (room.strokes.length > 500) {
          room.strokes = room.strokes.slice(-500);
        }
        broadcast(room, { type: 'board:stroke', stroke: cleanStroke }, activeClientId);
        return;
      }

      if (type === 'board:undo') {
        if (room.strokes.length > 0) {
          const removed = room.strokes.pop();
          if (removed) {
            broadcast(room, { type: 'board:undo', strokeId: removed.id });
          }
        }
        return;
      }

      if (type === 'board:clear') {
        room.strokes = [];
        broadcast(room, { type: 'board:clear' });
        return;
      }

      // Live assignment broadcast (server-authoritative timing)
      if (type === 'live:start') {
        if (current.role !== 'teacher') return;

        const assignmentId = clampString(msg.assignmentId, 128);
        const title = clampString(msg.title, 140) || 'Devoir en direct';
        const durationMinutes =
          typeof msg.durationMinutes === 'number'
            ? Math.min(Math.max(Math.round(msg.durationMinutes), 1), 180)
            : 15;
        const totalQuestions =
          typeof msg.totalQuestions === 'number'
            ? Math.min(Math.max(Math.round(msg.totalQuestions), 1), 20)
            : 3;

        if (!assignmentId) return;

        const startedAt = Date.now();
        const endsAt = startedAt + durationMinutes * 60 * 1000;
        room.liveSession = {
          assignmentId,
          title,
          durationMinutes,
          totalQuestions,
          startedAt,
          endsAt,
          status: 'live',
          responses: {},
        };
        broadcast(room, {
          type: 'live:updated',
          liveSession: room.liveSession,
          serverTime: startedAt,
        });
        return;
      }

      if (type === 'live:end') {
        if (current.role !== 'teacher') return;
        if (room.liveSession) {
          room.liveSession.status = 'ended';
          room.liveSession.endsAt = Date.now();
          broadcast(room, {
            type: 'live:updated',
            liveSession: room.liveSession,
            serverTime: Date.now(),
          });
        }
        return;
      }

      if (type === 'live:progress') {
        if (!room.liveSession) return;
        const assignmentId = clampString(msg.assignmentId, 128);
        if (assignmentId !== room.liveSession.assignmentId) return;

        const answeredCount =
          typeof msg.answeredCount === 'number'
            ? Math.min(Math.max(Math.round(msg.answeredCount), 0), room.liveSession.totalQuestions)
            : 0;
        const submitted = Boolean(msg.submitted);

        room.liveSession.responses[current.userId] = {
          studentId: current.userId,
          studentName: current.name,
          answeredCount,
          totalQuestions: room.liveSession.totalQuestions,
          submitted,
          updatedAt: Date.now(),
        };

        broadcast(room, {
          type: 'live:updated',
          liveSession: room.liveSession,
          serverTime: Date.now(),
        });
        return;
      }
    });

    ws.on('close', () => {
      if (activeRoomCode && activeClientId) {
        const room = rooms.get(activeRoomCode);
        if (room) {
          const wasInCall = room.participants.get(activeClientId)?.inCall;
          room.participants.delete(activeClientId);
          room.sockets.delete(activeClientId);
          if (wasInCall) {
            broadcast(room, { type: 'rtc:peer-left', clientId: activeClientId });
          }
          broadcast(room, { type: 'participant:left', clientId: activeClientId });
          if (room.participants.size === 0 && !room.liveSession && room.chat.length === 0) {
            rooms.delete(activeRoomCode);
          }
        }
      }
    });
  });

  const isProd = process.env.NODE_ENV === 'production' || !fs.existsSync(path.resolve(__dirname, 'src/main.tsx'));
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Vite 8 still injects /@vite/client and attempts a ws://...:24678 HMR connection
    // in middlewareMode even with hmr:false and ws:false. Provide the exact public
    // exports with CSS injection intact and zero HMR WebSocket traffic.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(
        [
          'const sheetsMap = new Map();',
          'export function updateStyle(id, content) {',
          '  let style = sheetsMap.get(id);',
          '  if (!style) {',
          '    style = document.createElement("style");',
          '    style.setAttribute("type", "text/css");',
          '    style.setAttribute("data-vite-dev-id", id);',
          '    document.head.appendChild(style);',
          '    sheetsMap.set(id, style);',
          '  }',
          '  style.textContent = content;',
          '}',
          'export function removeStyle(id) {',
          '  const style = sheetsMap.get(id);',
          '  if (style) {',
          '    style.remove();',
          '    sheetsMap.delete(id);',
          '  }',
          '}',
          'export function injectQuery(url, queryToInject) {',
          '  if (!url || (url[0] !== "." && url[0] !== "/")) return url;',
          '  const pathname = url.replace(/[?#].*$/, "");',
          '  const parsed = new URL(url, "http://vite.dev");',
          '  return pathname + "?" + queryToInject + (parsed.search ? "&" + parsed.search.slice(1) : "") + (parsed.hash || "");',
          '}',
          'export function createHotContext() {',
          '  return {',
          '    data: {},',
          '    accept() {},',
          '    acceptExports() {},',
          '    dispose() {},',
          '    prune() {},',
          '    decline() {},',
          '    invalidate() {},',
          '    on() {},',
          '    off() {},',
          '    send() {},',
          '  };',
          '}',
          'export class ErrorOverlay extends HTMLElement {}',
        ].join('\n')
      );
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(
      express.static(distDir, {
        maxAge: '1y',
        immutable: true,
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith('.html') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('registerSW.js') ||
            filePath.endsWith('.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Vokam server ready on http://localhost:${port}`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, closing Vokam server gracefully…`);
    wss.clients.forEach((client) => client.close(1001, 'Server shutting down'));
    wss.close(() => {
      server.close(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 5000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
