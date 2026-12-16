import { SystemUser, SystemUserDbRecord, UserRole } from '../types';

// In-memory session token store (never persisted in localStorage or sessionStorage)
let activeAuthToken: string | null = null;

export function getAuthToken(): string | null {
  return activeAuthToken;
}

export function setAuthToken(token: string | null): void {
  activeAuthToken = token;
}

function buildAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (activeAuthToken) {
    headers.Authorization = `Bearer ${activeAuthToken}`;
  }
  return headers;
}

const AUTH_REQUEST_TIMEOUT_MS = 15_000;

async function fetchWithTimeout(input: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), AUTH_REQUEST_TIMEOUT_MS);
  try {
    return await fetch(input, {
      credentials: 'include',
      cache: 'no-store',
      ...init,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('La conexión tardó demasiado. Verifica tu red e intenta nuevamente.');
    }
    throw new Error(
      'No se pudo conectar con el servidor de autenticación. Recarga la página e intenta de nuevo.'
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

async function parseJsonResponse<T>(res: Response, fallbackError: string): Promise<T> {
  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    if (data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string') {
      throw new Error((data as { error: string }).error);
    }
    if (res.status === 404 || res.status === 405 || res.status >= 502) {
      throw new Error('El servicio de autenticación no respondió correctamente. Recarga la página e intenta nuevamente.');
    }
    throw new Error(fallbackError);
  }

  if (res.redirected || contentType.includes('text/html') || !data || typeof data !== 'object') {
    throw new Error(
      'La sesión de vista previa expiró o devolvió una respuesta inesperada. Recarga la página e intenta iniciar sesión nuevamente.'
    );
  }

  return data as T;
}

export async function fetchBootstrapStatus(): Promise<boolean> {
  try {
    const res = await fetchWithTimeout('/api/auth/bootstrap-status', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return false;
    const data = await res.json().catch(() => null);
    return Boolean(data && typeof data.requiresInitialSetup === 'boolean' && data.requiresInitialSetup);
  } catch {
    return false;
  }
}

export async function loginWithCredentials(
  username: string,
  password: string
): Promise<{ token: string; user: SystemUser }> {
  const res = await fetchWithTimeout('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = await parseJsonResponse<{ token: string; user: SystemUser }>(
    res,
    'Usuario o contraseña incorrectos.'
  );
  if (!data.token || !data.user || !data.user.id) {
    throw new Error('No se recibió una sesión válida del servidor. Intenta nuevamente.');
  }
  activeAuthToken = data.token;
  return data;
}

export async function loginWithGoogleIdToken(
  idToken: string
): Promise<{ token: string; user: SystemUser }> {
  const res = await fetchWithTimeout('/api/auth/google', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ idToken }),
  });
  const data = await parseJsonResponse<{ token: string; user: SystemUser }>(
    res,
    'No se pudo validar tu inicio de sesión con Google.'
  );
  if (!data.token || !data.user || !data.user.id) {
    throw new Error('No se recibió una sesión válida del servidor. Intenta nuevamente.');
  }
  activeAuthToken = data.token;
  return data;
}

export async function fetchSystemUsersDbRecords(): Promise<SystemUserDbRecord[]> {
  const res = await fetchWithTimeout('/api/auth/system-users-sync', {
    method: 'GET',
    headers: buildAuthHeaders(),
  });
  const data = await parseJsonResponse<{ users: SystemUserDbRecord[] }>(
    res,
    'No se pudieron obtener los registros de usuarios para sincronización.'
  );
  return data.users;
}

export async function logoutSession(): Promise<void> {
  try {
    if (activeAuthToken) {
      await fetchWithTimeout('/api/auth/logout', {
        method: 'POST',
        headers: buildAuthHeaders(),
      });
    }
  } catch {
    // Ignore network errors on logout
  } finally {
    activeAuthToken = null;
  }
}

export async function updateSuperAdminCredentials(params: {
  currentPassword: string;
  newUsername: string;
  newPassword: string;
  displayName?: string;
}): Promise<{ token: string; user: SystemUser }> {
  const res = await fetchWithTimeout('/api/auth/credentials', {
    method: 'PUT',
    headers: buildAuthHeaders(),
    body: JSON.stringify(params),
  });
  const data = await parseJsonResponse<{ token: string; user: SystemUser }>(
    res,
    'No se pudieron actualizar las credenciales.'
  );
  activeAuthToken = data.token;
  return data;
}

export async function fetchSystemUsers(): Promise<SystemUser[]> {
  const res = await fetchWithTimeout('/api/users', {
    method: 'GET',
    headers: buildAuthHeaders(),
  });
  const data = await parseJsonResponse<{ users: SystemUser[] }>(
    res,
    'No se pudo obtener la lista de usuarios.'
  );
  return data.users;
}

export async function createSystemUser(params: {
  username: string;
  password: string;
  displayName: string;
  email?: string;
  role: UserRole;
}): Promise<SystemUser> {
  const res = await fetchWithTimeout('/api/users', {
    method: 'POST',
    headers: buildAuthHeaders(),
    body: JSON.stringify(params),
  });
  const data = await parseJsonResponse<{ user: SystemUser }>(
    res,
    'No se pudo crear el perfil de usuario.'
  );
  return data.user;
}

export async function updateSystemUser(
  id: string,
  params: {
    username?: string;
    displayName?: string;
    email?: string;
    role?: UserRole;
    password?: string;
    active?: boolean;
  }
): Promise<SystemUser> {
  const res = await fetchWithTimeout(`/api/users/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: buildAuthHeaders(),
    body: JSON.stringify(params),
  });
  const data = await parseJsonResponse<{ user: SystemUser }>(
    res,
    'No se pudo actualizar el perfil de usuario.'
  );
  return data.user;
}

export async function deleteSystemUser(id: string): Promise<void> {
  const res = await fetchWithTimeout(`/api/users/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(),
  });
  await parseJsonResponse<{ ok: boolean }>(
    res,
    'No se pudo eliminar el perfil de usuario.'
  );
}
