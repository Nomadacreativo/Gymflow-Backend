import { GoogleCalendarEvent } from '../types';
import { getCachedAccessToken } from './firestoreService';
import { clampText, isValidEmail, sanitizeGoogleCalendarUrl } from './security';

const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

function formatUpstreamError(status: number, actionLabel: string): Error {
  if (status === 401) {
    return new Error('El token de Google Calendar ha expirado. Por favor reconecta tu cuenta.');
  }
  if (status === 403) {
    return new Error('No tienes permisos suficientes en Google Calendar para esta operación.');
  }
  if (status === 404) {
    return new Error('El evento solicitado no fue encontrado en Google Calendar.');
  }
  return new Error(`Error ${status} al ${actionLabel} en Google Calendar. Intenta nuevamente.`);
}

export async function fetchGoogleCalendarEvents(
  tokenOverride?: string | null,
  timeMin?: string
): Promise<GoogleCalendarEvent[]> {
  const token = tokenOverride || getCachedAccessToken();
  if (!token) {
    throw new Error('No hay sesión de Google activa con permisos de Calendar. Conéctate primero.');
  }

  const minDate = timeMin || new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const url = `${CALENDAR_API_BASE}?timeMin=${encodeURIComponent(minDate)}&singleEvents=true&orderBy=startTime&maxResults=50`;

  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    throw formatUpstreamError(res.status, 'consultar eventos');
  }

  const data = await res.json();
  const items: any[] = Array.isArray(data?.items) ? data.items : [];

  return items.map((item) => ({
    id: String(item.id || ''),
    summary: item.summary || 'Evento sin título',
    description: item.description || '',
    location: item.location || '',
    start: {
      dateTime: item.start?.dateTime,
      date: item.start?.date,
      timeZone: item.start?.timeZone,
    },
    end: {
      dateTime: item.end?.dateTime,
      date: item.end?.date,
      timeZone: item.end?.timeZone,
    },
    attendees: Array.isArray(item.attendees)
      ? item.attendees.map((a: any) => ({
          email: String(a.email || ''),
          displayName: a.displayName ? String(a.displayName) : undefined,
          responseStatus: a.responseStatus ? String(a.responseStatus) : undefined,
        }))
      : undefined,
    htmlLink: sanitizeGoogleCalendarUrl(item.htmlLink) || undefined,
  }));
}

export interface CreateEventParams {
  summary: string;
  description?: string;
  location?: string;
  startDateTime: string;
  endDateTime: string;
  attendees?: string[];
}

export async function createGoogleCalendarEvent(
  params: CreateEventParams,
  tokenOverride?: string | null
): Promise<GoogleCalendarEvent> {
  const token = tokenOverride || getCachedAccessToken();
  if (!token) {
    throw new Error('Inicia sesión con Google para agendar en tu Google Calendar.');
  }

  const startMs = Date.parse(params.startDateTime);
  const endMs = Date.parse(params.endDateTime);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    throw new Error('La hora de término debe ser posterior a la hora de inicio.');
  }

  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Mexico_City';

  const bodyPayload: Record<string, unknown> = {
    summary: clampText(params.summary, 150),
    description: clampText(params.description || '', 1500),
    location: clampText(params.location || 'Gimnasio Gymflow Central', 150),
    start: {
      dateTime: new Date(startMs).toISOString(),
      timeZone,
    },
    end: {
      dateTime: new Date(endMs).toISOString(),
      timeZone,
    },
  };

  if (params.attendees && params.attendees.length > 0) {
    const validAttendees = params.attendees
      .map((email) => email.trim())
      .filter((email) => isValidEmail(email))
      .slice(0, 20);
    if (validAttendees.length > 0) {
      bodyPayload.attendees = validAttendees.map((email) => ({ email }));
    }
  }

  const res = await fetch(CALENDAR_API_BASE, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(bodyPayload),
  });

  if (!res.ok) {
    throw formatUpstreamError(res.status, 'crear el evento');
  }

  const created = await res.json();
  return {
    id: String(created.id || ''),
    summary: created.summary || params.summary,
    description: created.description || '',
    location: created.location || '',
    start: created.start || {},
    end: created.end || {},
    htmlLink: sanitizeGoogleCalendarUrl(created.htmlLink) || undefined,
  };
}

export async function deleteGoogleCalendarEvent(
  eventId: string,
  tokenOverride?: string | null
): Promise<void> {
  const token = tokenOverride || getCachedAccessToken();
  if (!token) {
    throw new Error('Inicia sesión con Google para eliminar el evento.');
  }
  const cleanId = typeof eventId === 'string' ? eventId.trim() : '';
  if (!cleanId) {
    throw new Error('Identificador de evento no válido.');
  }

  const res = await fetch(`${CALENDAR_API_BASE}/${encodeURIComponent(cleanId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok && res.status !== 204 && res.status !== 410) {
    throw formatUpstreamError(res.status, 'eliminar el evento');
  }
}
