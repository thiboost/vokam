export interface GoogleMeetSpace {
  name: string;
  meetingUri: string;
  meetingCode: string;
}

export async function createGoogleMeetSpace(accessToken: string): Promise<GoogleMeetSpace> {
  const res = await fetch('https://meet.googleapis.com/v2/spaces', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
  });

  if (res.status === 401 || res.status === 403) {
    throw new Error('AUTH_REQUIRED');
  }

  if (!res.ok) {
    let detail = '';
    try {
      const errBody = (await res.json()) as { error?: { message?: string } };
      detail = errBody?.error?.message || '';
    } catch {
      // Ignore parse errors
    }
    throw new Error(
      detail || 'Impossible de créer la salle vidéo pour le moment. Veuillez réessayer.'
    );
  }

  const data = (await res.json()) as {
    name?: string;
    meetingUri?: string;
    meetingCode?: string;
  };

  if (!data.meetingUri) {
    throw new Error('Réponse incomplète lors de la création de la salle vidéo.');
  }

  return {
    name: data.name || '',
    meetingUri: data.meetingUri,
    meetingCode: data.meetingCode || extractMeetCode(data.meetingUri),
  };
}

export function extractMeetCode(uri: string): string {
  const trimmed = uri.trim();
  const match = trimmed.match(/meet\.google\.com\/([a-z0-9-]+)/i);
  if (match && match[1]) return match[1].toLowerCase();
  return '';
}

export function isValidMeetUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'meet.google.com' || parsed.hostname.endsWith('.google.com'))
    );
  } catch {
    return false;
  }
}
