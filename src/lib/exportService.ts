import { jsPDF } from 'jspdf';
import type { Course, Lesson } from '../types';

export interface ExportableAIMessage {
  role: 'user' | 'assistant';
  text: string;
}

function slugifyFilename(input: string): string {
  return (
    input
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'vokam-export'
  );
}

function downloadBlob(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([`\uFEFF${content}`], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s+/, '')
    .trim();
}

function formatDateFr(): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      dateStyle: 'long',
      timeStyle: 'short',
    }).format(new Date());
  } catch {
    return new Date().toLocaleString('fr-FR');
  }
}

function createStyledPdf(title: string, subtitle: string, sections: Array<{ heading?: string; body: string }>): jsPDF {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 48;
  const maxTextWidth = pageWidth - marginX * 2;
  let y = 52;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 54) {
      doc.addPage();
      y = 52;
    }
  };

  // Top brand header bar
  doc.setFillColor(29, 78, 216); // blue-700
  doc.rect(0, 0, pageWidth, 8, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(29, 78, 216);
  doc.text('Vokam · Plateforme éducative', marginX, y);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(formatDateFr(), pageWidth - marginX, y, { align: 'right' });
  y += 26;

  // Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  const titleLines = doc.splitTextToSize(title, maxTextWidth) as string[];
  for (const line of titleLines) {
    ensureSpace(24);
    doc.text(line, marginX, y);
    y += 23;
  }

  // Subtitle
  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.setTextColor(71, 85, 105);
    const subLines = doc.splitTextToSize(subtitle, maxTextWidth) as string[];
    for (const line of subLines) {
      ensureSpace(16);
      doc.text(line, marginX, y);
      y += 15;
    }
  }

  y += 6;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(1);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 20;

  // Sections
  for (const section of sections) {
    if (section.heading) {
      ensureSpace(28);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12.5);
      doc.setTextColor(30, 58, 138);
      const headLines = doc.splitTextToSize(stripInlineMarkdown(section.heading), maxTextWidth) as string[];
      for (const line of headLines) {
        ensureSpace(18);
        doc.text(line, marginX, y);
        y += 17;
      }
      y += 3;
    }

    const paragraphs = section.body.split('\n');
    for (const rawLine of paragraphs) {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        y += 6;
        continue;
      }

      const isSubHeading = /^#{1,4}\s+/.test(trimmed);
      const isBullet = /^[-*]\s+/.test(trimmed);
      const cleanLine = isBullet
        ? `•  ${stripInlineMarkdown(trimmed.slice(2))}`
        : stripInlineMarkdown(trimmed);

      doc.setFont('helvetica', isSubHeading ? 'bold' : 'normal');
      doc.setFontSize(isSubHeading ? 11 : 10.2);
      doc.setTextColor(isSubHeading ? 15 : 51, isSubHeading ? 23 : 65, isSubHeading ? 42 : 85);

      const indent = isBullet ? 10 : 0;
      const wrapped = doc.splitTextToSize(cleanLine, maxTextWidth - indent) as string[];
      for (const line of wrapped) {
        ensureSpace(15);
        doc.text(line, marginX + indent, y);
        y += 14.5;
      }
      if (isSubHeading) y += 2;
    }

    y += 12;
  }

  // Page numbering footer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `© 2027 Vokam — Page ${p} / ${totalPages}`,
      pageWidth / 2,
      pageHeight - 24,
      { align: 'center' }
    );
  }

  return doc;
}

// -----------------------------------------------------------------------------
// Course notes export (single lesson or complete course)
// -----------------------------------------------------------------------------
export function buildCourseMarkdown(course: Course, lessons: Lesson[]): string {
  const lines: string[] = [
    `# ${course.title}`,
    '',
    `- **Matière :** ${course.subject}`,
    `- **Niveau :** ${course.level}`,
    `- **Enseignant :** ${course.teacherName}`,
    `- **Code de salle :** ${course.roomCode}`,
    `- **Exporté le :** ${formatDateFr()}`,
    '',
    '## Présentation du cours',
    '',
    course.summary,
    '',
  ];

  if (lessons.length > 0) {
    lines.push('## Notes de cours & chapitres', '');
    lessons.forEach((lesson, idx) => {
      lines.push(`### ${String(idx + 1).padStart(2, '0')}. ${lesson.title}`, '');
      if (lesson.objective) {
        lines.push(`> **Objectif :** ${lesson.objective}`, '');
      }
      lines.push(lesson.content, '');
      if (lesson.quizQuestion && lesson.quizOptions.length > 0) {
        lines.push('**Question de vérification :**', '');
        lines.push(lesson.quizQuestion, '');
        lesson.quizOptions.forEach((opt, optIdx) => {
          const mark = optIdx === lesson.quizCorrectIndex ? '[x]' : '[ ]';
          lines.push(`- ${mark} ${opt}`);
        });
        lines.push('');
      }
    });
  } else {
    lines.push('_Aucun chapitre publié dans ce cours pour le moment._', '');
  }

  return lines.join('\n').trim() + '\n';
}

export function exportCourseNotesMarkdown(course: Course, lessons: Lesson[], singleLesson?: Lesson | null): void {
  const targetLessons = singleLesson ? [singleLesson] : lessons;
  const md = buildCourseMarkdown(course, targetLessons);
  const namePart = singleLesson ? `${course.roomCode}-${singleLesson.title}` : `${course.roomCode}-${course.title}`;
  downloadBlob(md, `notes-${slugifyFilename(namePart)}.md`, 'text/markdown;charset=utf-8;');
}

export function exportCourseNotesPdf(course: Course, lessons: Lesson[], singleLesson?: Lesson | null): void {
  const targetLessons = singleLesson ? [singleLesson] : lessons;
  const subtitle = `${course.subject} · ${course.level} · Enseignant : ${course.teacherName} · Salle ${course.roomCode}`;
  const sections: Array<{ heading?: string; body: string }> = [
    { heading: 'Présentation du cours', body: course.summary },
  ];

  if (targetLessons.length > 0) {
    targetLessons.forEach((lesson, idx) => {
      const parts: string[] = [];
      if (lesson.objective) parts.push(`Objectif : ${lesson.objective}`, '');
      parts.push(lesson.content);
      if (lesson.quizQuestion && lesson.quizOptions.length > 0) {
        parts.push('', 'Question de vérification :', lesson.quizQuestion);
        lesson.quizOptions.forEach((opt, optIdx) => {
          const prefix = optIdx === lesson.quizCorrectIndex ? '[x]' : '[ ]';
          parts.push(`${prefix} ${opt}`);
        });
      }
      sections.push({
        heading: `${String(idx + 1).padStart(2, '0')}. ${lesson.title}`,
        body: parts.join('\n'),
      });
    });
  } else {
    sections.push({ body: 'Aucun chapitre publié dans ce cours pour le moment.' });
  }

  const doc = createStyledPdf(
    singleLesson ? `${course.title} — ${singleLesson.title}` : course.title,
    subtitle,
    sections
  );
  const namePart = singleLesson ? `${course.roomCode}-${singleLesson.title}` : `${course.roomCode}-${course.title}`;
  doc.save(`notes-${slugifyFilename(namePart)}.pdf`);
}

// -----------------------------------------------------------------------------
// Assistant IA Vokam conversation / summary export
// -----------------------------------------------------------------------------
export function buildAiConversationMarkdown(
  messages: ExportableAIMessage[],
  course: Course | null,
  onlyAiSummaries = false
): string {
  const filtered = onlyAiSummaries ? messages.filter((m) => m.role === 'assistant') : messages;
  const title = course ? `Résumés Assistant IA Vokam — ${course.title}` : 'Résumés Assistant IA Vokam';

  const lines: string[] = [
    `# ${title}`,
    '',
    ...(course
      ? [`- **Matière :** ${course.subject}`, `- **Niveau :** ${course.level}`]
      : []),
    `- **Type :** ${onlyAiSummaries ? 'Réponses & résumés IA' : 'Conversation complète'}`,
    `- **Exporté le :** ${formatDateFr()}`,
    '',
  ];

  filtered.forEach((msg, idx) => {
    const label = msg.role === 'assistant' ? 'Assistant IA Vokam' : 'Utilisateur';
    lines.push(`## ${idx + 1}. ${label}`, '', msg.text, '');
  });

  return lines.join('\n').trim() + '\n';
}

export function exportAiMarkdown(
  messages: ExportableAIMessage[],
  course: Course | null,
  onlyAiSummaries = false
): void {
  const md = buildAiConversationMarkdown(messages, course, onlyAiSummaries);
  const suffix = onlyAiSummaries ? 'resumes-ia' : 'vokam-ia';
  const base = course ? `${suffix}-${course.roomCode}` : suffix;
  downloadBlob(md, `${slugifyFilename(base)}.md`, 'text/markdown;charset=utf-8;');
}

export function exportAiPdf(
  messages: ExportableAIMessage[],
  course: Course | null,
  onlyAiSummaries = false
): void {
  const filtered = onlyAiSummaries ? messages.filter((m) => m.role === 'assistant') : messages;
  const title = course ? `Résumés Assistant IA Vokam — ${course.title}` : 'Résumés Assistant IA Vokam';
  const subtitle = course
    ? `${course.subject} · ${course.level} · ${onlyAiSummaries ? 'Synthèses Assistant IA Vokam uniquement' : 'Conversation complète'}`
    : onlyAiSummaries
      ? 'Synthèses générées par Assistant IA Vokam'
      : 'Historique de conversation Assistant IA Vokam';

  const sections = filtered.map((msg, idx) => ({
    heading: `${idx + 1}. ${msg.role === 'assistant' ? 'Assistant IA Vokam' : 'Question / Demande'}`,
    body: msg.text,
  }));

  const doc = createStyledPdf(title, subtitle, sections);
  const suffix = onlyAiSummaries ? 'resumes-ia' : 'vokam-ia';
  const base = course ? `${suffix}-${course.roomCode}` : suffix;
  doc.save(`${slugifyFilename(base)}.pdf`);
}
