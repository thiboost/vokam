export interface CalendarEventResult {
  id: string;
  htmlLink: string;
  meetUri: string;
}

export interface DriveUploadResult {
  id: string;
  name: string;
  webViewLink: string;
}

export async function createCalendarSessionEvent(
  accessToken: string,
  input: {
    title: string;
    description: string;
    startIso: string;
    endIso: string;
    existingMeetUri?: string;
  }
): Promise<CalendarEventResult> {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Paris';
  const body: Record<string, unknown> = {
    summary: input.title,
    description: input.existingMeetUri
      ? `${input.description}\n\nLien de la séance : ${input.existingMeetUri}`
      : input.description,
    start: { dateTime: input.startIso, timeZone },
    end: { dateTime: input.endIso, timeZone },
    reminders: {
      useDefault: true,
    },
  };

  if (!input.existingMeetUri) {
    body.conferenceData = {
      createRequest: {
        requestId: `cl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        conferenceSolutionKey: { type: 'hangoutsMeet' },
      },
    };
  }

  const res = await fetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }
  );

  if (res.status === 401 || res.status === 403) {
    throw new Error('AUTH_REQUIRED');
  }

  if (!res.ok) {
    let detail = '';
    try {
      const err = (await res.json()) as { error?: { message?: string } };
      detail = err?.error?.message || '';
    } catch {
      // Ignore parse error
    }
    throw new Error(detail || 'Impossible de planifier la séance pour le moment.');
  }

  const data = (await res.json()) as {
    id?: string;
    htmlLink?: string;
    hangoutLink?: string;
    conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] };
  };

  const entryMeet =
    data.hangoutLink ||
    data.conferenceData?.entryPoints?.find((e) => e.entryPointType === 'video')?.uri ||
    input.existingMeetUri ||
    '';

  return {
    id: data.id || '',
    htmlLink: data.htmlLink || '',
    meetUri: entryMeet,
  };
}

export async function deleteCalendarEvent(
  accessToken: string,
  eventId: string
): Promise<void> {
  if (!eventId) return;
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  if (res.status === 401 || res.status === 403) {
    throw new Error('AUTH_REQUIRED');
  }
  if (!res.ok && res.status !== 404) {
    throw new Error('Impossible de supprimer la séance de l’agenda.');
  }
}

export async function uploadExerciseFileToDrive(
  accessToken: string,
  file: File
): Promise<DriveUploadResult> {
  const maxBytes = 15 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error('Le fichier dépasse la limite de 15 Mo.');
  }

  const metadata = {
    name: file.name,
    mimeType: file.type || 'application/octet-stream',
    description: 'Exercice déposé depuis Vokam',
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', file);

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: form,
    }
  );

  if (res.status === 401 || res.status === 403) {
    throw new Error('AUTH_REQUIRED');
  }

  if (!res.ok) {
    let detail = '';
    try {
      const err = (await res.json()) as { error?: { message?: string } };
      detail = err?.error?.message || '';
    } catch {
      // Ignore parse error
    }
    throw new Error(detail || 'Échec de l’envoi du fichier.');
  }

  const data = (await res.json()) as { id?: string; name?: string; webViewLink?: string };
  if (!data.id || !data.webViewLink) {
    throw new Error('Réponse incomplète lors de l’enregistrement du fichier.');
  }

  return {
    id: data.id,
    name: data.name || file.name,
    webViewLink: data.webViewLink,
  };
}
