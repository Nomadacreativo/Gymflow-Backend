import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  getCountFromServer,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  documentId,
  writeBatch,
  QueryConstraint,
  QueryDocumentSnapshot,
  DocumentData,
} from 'firebase/firestore';
import {
  GoogleAuthProvider,
  browserPopupRedirectResolver,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import { db, auth, isAppCheckConfigured } from './firebase';
import {
  Member,
  PlanItem,
  TerminalDevice,
  Instructor,
  AccessEvent,
  SystemAlert,
  SystemUserDbRecord,
} from '../types';
import { initialPlans, initialTerminals } from '../data/mockData';
import { clampText, sanitizeHttpsUrl } from './security';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export type FirestoreCursor = QueryDocumentSnapshot<DocumentData> | null;

export interface PaginatedResult<T> {
  items: T[];
  lastDoc: FirestoreCursor;
  hasMore: boolean;
}

export interface MemberKpiCounts {
  total: number;
  active: number;
  suspended: number;
  bioPending: number;
}

export interface AccessEventCounts {
  total: number;
  approved: number;
  rejected: number;
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatUserFriendlySyncError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    const detail = String(parsed.error || '');
    if (detail.includes('permission') || detail.includes('PERMISSION_DENIED')) {
      return 'Permisos insuficientes para acceder a los registros. Verifica que tu sesión de Google esté activa.';
    }
    if (detail.includes('failed-precondition') || detail.includes('index')) {
      return 'Se requiere desplegar los índices compuestos de la base de datos para esta consulta.';
    }
    if (parsed.operationType) {
      return `Error al sincronizar datos con la base de datos (${parsed.operationType}).`;
    }
  } catch {
    if (raw.includes('permission') || raw.includes('PERMISSION_DENIED')) {
      return 'Permisos insuficientes para acceder a los registros. Verifica que tu sesión de Google esté activa.';
    }
  }
  return 'No se pudo completar la sincronización con la base de datos. Intenta nuevamente.';
}

function isMissingIndexError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
  return code === 'failed-precondition' || msg.includes('failed-precondition') || msg.includes('requires an index');
}

function requireOwnerUid(explicitUid?: string): string {
  const uid = explicitUid || auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Autenticación requerida para operar sobre tus registros en la base de datos.');
  }
  return uid;
}

// Sanitizes ID for document keys (strictly alphanumeric, underscore, hyphen; max 128 chars)
export function sanitizeDocId(id: string): string {
  const cleaned = id.replace(/#/g, 'm_').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `doc_${Date.now()}`;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      result[k] = v;
    }
  }
  return result as Partial<T>;
}

const MAX_BATCH_OPS = 450;

interface BatchedSetOp {
  collectionName: string;
  docId: string;
  data: Record<string, unknown>;
}

async function commitBatchedSets(ops: BatchedSetOp[], auditPath: string): Promise<void> {
  if (ops.length === 0) return;
  try {
    for (let i = 0; i < ops.length; i += MAX_BATCH_OPS) {
      const chunk = ops.slice(i, i + MAX_BATCH_OPS);
      const batch = writeBatch(db);
      for (const op of chunk) {
        batch.set(doc(db, op.collectionName, op.docId), op.data);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, auditPath);
  }
}

// ==========================================
// SCHEMA-COMPLIANT PAYLOAD SANITIZERS
// ==========================================

function sanitizeMemberPayload(member: Member, ownerUid: string): Record<string, unknown> {
  const safeAvatar = sanitizeHttpsUrl(member.avatar);
  return stripUndefined({
    id: clampText(member.id, 50),
    ownerUid: clampText(ownerUid, 128),
    createdAt: clampText(member.createdAt || new Date().toISOString(), 50),
    name: clampText(member.name, 100),
    email: clampText(member.email, 100),
    avatar: safeAvatar || undefined,
    plan: clampText(member.plan, 50),
    renewalDate: clampText(member.renewalDate || '', 50),
    bioStatus: member.bioStatus === 'Registrada' ? 'Registrada' : 'Pendiente',
    lastAccess: clampText(member.lastAccess || '', 50),
    location: clampText(member.location || '', 100),
    status: member.status === 'Suspendido' ? 'Suspendido' : member.status === 'Pendiente' ? 'Pendiente' : 'Activo',
    phone: member.phone ? clampText(member.phone, 20) : undefined,
  });
}

function sanitizePlanMutableFields(plan: PlanItem): Record<string, unknown> {
  return stripUndefined({
    name: clampText(plan.name, 100),
    tag: clampText(plan.tag || '', 50),
    isPopular: typeof plan.isPopular === 'boolean' ? plan.isPopular : undefined,
    price: Math.max(0, Math.min(1000000, Number(plan.price) || 0)),
    period: clampText(plan.period, 50),
    intervalDescription: clampText(plan.intervalDescription || '', 100),
    discountNote: plan.discountNote ? clampText(plan.discountNote, 100) : undefined,
    benefits: Array.isArray(plan.benefits) ? plan.benefits.slice(0, 30).map((b) => clampText(b, 200)) : [],
    excludedBenefits: Array.isArray(plan.excludedBenefits)
      ? plan.excludedBenefits.slice(0, 30).map((b) => clampText(b, 200))
      : [],
    activeMembers: Math.max(0, Math.trunc(Number(plan.activeMembers) || 0)),
  });
}

function sanitizePlanPayload(plan: PlanItem, ownerUid: string, createdAtOverride?: string): Record<string, unknown> {
  return stripUndefined({
    id: clampText(plan.id, 64),
    ownerUid: clampText(ownerUid, 128),
    createdAt: clampText(createdAtOverride || plan.createdAt || new Date().toISOString(), 50),
    ...sanitizePlanMutableFields(plan),
  });
}

function sanitizeTerminalPayload(
  terminal: TerminalDevice,
  ownerUid: string,
  createdAtOverride?: string
): Record<string, unknown> {
  return stripUndefined({
    id: clampText(terminal.id, 64),
    ownerUid: clampText(ownerUid, 128),
    createdAt: clampText(createdAtOverride || terminal.createdAt || new Date().toISOString(), 50),
    name: clampText(terminal.name, 100),
    model: clampText(terminal.model, 50),
    zone: clampText(terminal.zone, 100),
    ip: clampText(terminal.ip || '', 50),
    port: Math.max(1, Math.min(65535, Math.trunc(Number(terminal.port) || 4370))),
    status:
      terminal.status === 'Fuera de línea' || terminal.status === 'Sincronizando'
        ? terminal.status
        : 'En línea',
    lastPingMs: Math.max(0, Math.min(60000, Math.trunc(Number(terminal.lastPingMs) || 0))),
    hmacKey: clampText(terminal.hmacKey || '', 100),
    capacity: clampText(terminal.capacity || '', 50),
    activeUsers: Math.max(0, Math.trunc(Number(terminal.activeUsers) || 0)),
  });
}

function sanitizeInstructorPayload(instructor: Instructor, ownerUid: string): Record<string, unknown> {
  const safeAvatar = sanitizeHttpsUrl(instructor.avatar);
  return stripUndefined({
    id: clampText(instructor.id, 64),
    ownerUid: clampText(ownerUid, 128),
    createdAt: clampText(instructor.createdAt || new Date().toISOString(), 50),
    name: clampText(instructor.name, 100),
    specialty: clampText(instructor.specialty, 100),
    rating: Math.max(0, Math.min(5, Number(instructor.rating) || 5)),
    activeClasses: Math.max(0, Math.min(200, Math.trunc(Number(instructor.activeClasses) || 0))),
    attendanceRate: clampText(instructor.attendanceRate || '100%', 20),
    bioEnrolled: Boolean(instructor.bioEnrolled),
    terminalsCount: Math.max(0, Math.min(500, Math.trunc(Number(instructor.terminalsCount) || 0))),
    schedule: Array.isArray(instructor.schedule) ? instructor.schedule.slice(0, 30).map((s) => clampText(s, 100)) : [],
    email: clampText(instructor.email, 100),
    phone: instructor.phone ? clampText(instructor.phone, 20) : undefined,
    avatar: safeAvatar || undefined,
  });
}

function sanitizeAccessEventPayload(event: AccessEvent, ownerUid: string): Record<string, unknown> {
  const safeAvatar = sanitizeHttpsUrl(event.avatar);
  return stripUndefined({
    id: clampText(event.id, 64),
    ownerUid: clampText(ownerUid, 128),
    createdAt: clampText(event.createdAt || new Date().toISOString(), 50),
    time: clampText(event.time, 20),
    memberName: clampText(event.memberName, 100),
    memberId: clampText(event.memberId, 50),
    avatar: safeAvatar || undefined,
    terminal: clampText(event.terminal, 100),
    status: event.status === 'RECHAZADO' || event.status === 'VERIFICANDO' ? event.status : 'APROBADO',
    detail: clampText(event.detail, 200),
    isNew: typeof event.isNew === 'boolean' ? event.isNew : undefined,
  });
}

function sanitizeSystemUserPayload(record: SystemUserDbRecord, ownerUid: string): Record<string, unknown> {
  return stripUndefined({
    id: clampText(record.id, 64),
    ownerUid: clampText(ownerUid, 128),
    username: clampText(record.username, 40),
    displayName: clampText(record.displayName, 80),
    email: record.email ? clampText(record.email, 100) : undefined,
    role: record.role === 'superadmin' || record.role === 'admin' ? record.role : 'user',
    active: Boolean(record.active),
    mustChangeCredentials:
      typeof record.mustChangeCredentials === 'boolean' ? record.mustChangeCredentials : undefined,
    passwordHash: clampText(record.passwordHash, 256),
    salt: clampText(record.salt, 128),
    createdAt: clampText(record.createdAt || new Date().toISOString(), 50),
    updatedAt: record.updatedAt ? clampText(record.updatedAt, 50) : undefined,
  });
}

// ==========================================
// AUTHENTICATION & IN-MEMORY OAUTH TOKEN
// ==========================================

let cachedAccessToken: string | null = null;

function buildGoogleProvider(includeCalendarScopes = false): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  if (includeCalendarScopes) {
    provider.addScope('https://www.googleapis.com/auth/calendar.events');
  }
  return provider;
}

export function formatGoogleAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Se cerró la ventana de acceso de Google antes de completar el inicio de sesión.';
    case 'auth/popup-blocked':
      return 'El navegador bloqueó la ventana emergente de Google. Permite ventanas emergentes e intenta de nuevo.';
    case 'auth/unauthorized-domain':
      return 'Este dominio no está autorizado para el inicio de sesión con Google en la configuración del proyecto.';
    case 'auth/network-request-failed':
      return 'Error de conexión al contactar con Google. Verifica tu red e intenta nuevamente.';
    case 'auth/internal-error':
      return isAppCheckConfigured
        ? 'No se pudo completar la autenticación con Google (verifica la configuración de App Check / reCAPTCHA o intenta abrir en una pestaña independiente).'
        : 'El servicio de autenticación con Google tiene App Check exigido sin clave reCAPTCHA configurada. Desactiva la exigencia de App Check en Autenticación o configura la clave reCAPTCHA, o ingresa ahora con tu usuario y contraseña.';
    default:
      if (err instanceof Error && err.message && !err.message.includes('Firebase:')) {
        return err.message;
      }
      return 'No se pudo iniciar sesión con Google. Intenta nuevamente o accede con tu usuario y contraseña.';
  }
}

export async function loginWithGoogle(options: {
  includeCalendarScopes?: boolean;
} = {}): Promise<{ user: User; accessToken: string | null }> {
  const provider = buildGoogleProvider(Boolean(options.includeCalendarScopes));
  try {
    const result = await signInWithPopup(auth, provider, browserPopupRedirectResolver);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedAccessToken = credential?.accessToken || null;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || 'unknown')
        : 'unknown';
    console.warn('Google Sign-In did not complete:', code);
    throw err;
  }
}

export function getCachedAccessToken(): string | null {
  return cachedAccessToken;
}

export function setCachedAccessToken(token: string | null): void {
  cachedAccessToken = token;
}

export async function logoutUser(): Promise<void> {
  try {
    cachedAccessToken = null;
    await signOut(auth);
  } catch (err) {
    console.error('Error during logout:', err);
    throw err;
  }
}

export function subscribeToAuth(onUserChanged: (user: User | null) => void) {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedAccessToken = null;
    }
    onUserChanged(user);
  });
}

// ==========================================
// SERVER-SIDE PAGINATED QUERIES (LARGE COLLECTIONS)
// ==========================================

export async function fetchMembersPage(
  ownerUid: string,
  options: {
    pageSize?: number;
    cursor?: FirestoreCursor;
    status?: 'Todos' | 'Activo' | 'Suspendido';
    bioStatus?: 'Todos' | 'Registrada' | 'Pendiente';
  } = {}
): Promise<PaginatedResult<Member>> {
  const uid = requireOwnerUid(ownerUid);
  const pageSize = Math.max(1, Math.min(50, options.pageSize ?? 12));
  const colRef = collection(db, 'members');

  const filterConstraints: QueryConstraint[] = [where('ownerUid', '==', uid)];
  if (options.status && options.status !== 'Todos') {
    filterConstraints.push(where('status', '==', options.status));
  }
  if (options.bioStatus && options.bioStatus !== 'Todos') {
    filterConstraints.push(where('bioStatus', '==', options.bioStatus));
  }

  const orderedConstraints: QueryConstraint[] = [
    ...filterConstraints,
    orderBy('createdAt', 'desc'),
    orderBy(documentId(), 'desc'),
  ];
  if (options.cursor) {
    orderedConstraints.push(startAfter(options.cursor));
  }
  orderedConstraints.push(limit(pageSize + 1));

  try {
    const snap = await getDocs(query(colRef, ...orderedConstraints));
    const hasMore = snap.docs.length > pageSize;
    const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    return {
      items: pageDocs.map((d) => d.data() as Member),
      lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
      hasMore,
    };
  } catch (error) {
    if (isMissingIndexError(error)) {
      console.warn('Composite index pending deployment (firestore.indexes.json). Using bounded owner-scoped fallback for members.');
      const fallbackConstraints: QueryConstraint[] = [...filterConstraints, limit(pageSize + 1)];
      if (options.cursor) {
        fallbackConstraints.push(startAfter(options.cursor));
      }
      try {
        const snap = await getDocs(query(colRef, ...fallbackConstraints));
        const hasMore = snap.docs.length > pageSize;
        const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
        return {
          items: pageDocs.map((d) => d.data() as Member),
          lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
          hasMore,
        };
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.LIST, 'members');
      }
    }
    handleFirestoreError(error, OperationType.LIST, 'members');
  }
}

export async function fetchAccessEventsPage(
  ownerUid: string,
  options: {
    pageSize?: number;
    cursor?: FirestoreCursor;
    status?: 'Todos' | 'APROBADO' | 'RECHAZADO' | 'VERIFICANDO';
  } = {}
): Promise<PaginatedResult<AccessEvent>> {
  const uid = requireOwnerUid(ownerUid);
  const pageSize = Math.max(1, Math.min(50, options.pageSize ?? 15));
  const colRef = collection(db, 'accessEvents');

  const filterConstraints: QueryConstraint[] = [where('ownerUid', '==', uid)];
  if (options.status && options.status !== 'Todos') {
    filterConstraints.push(where('status', '==', options.status));
  }

  const orderedConstraints: QueryConstraint[] = [
    ...filterConstraints,
    orderBy('createdAt', 'desc'),
    orderBy(documentId(), 'desc'),
  ];
  if (options.cursor) {
    orderedConstraints.push(startAfter(options.cursor));
  }
  orderedConstraints.push(limit(pageSize + 1));

  try {
    const snap = await getDocs(query(colRef, ...orderedConstraints));
    const hasMore = snap.docs.length > pageSize;
    const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
    return {
      items: pageDocs.map((d) => d.data() as AccessEvent),
      lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
      hasMore,
    };
  } catch (error) {
    if (isMissingIndexError(error)) {
      console.warn('Composite index pending deployment (firestore.indexes.json). Using bounded owner-scoped fallback for accessEvents.');
      const fallbackConstraints: QueryConstraint[] = [...filterConstraints, limit(pageSize + 1)];
      if (options.cursor) {
        fallbackConstraints.push(startAfter(options.cursor));
      }
      try {
        const snap = await getDocs(query(colRef, ...fallbackConstraints));
        const hasMore = snap.docs.length > pageSize;
        const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
        return {
          items: pageDocs.map((d) => d.data() as AccessEvent),
          lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
          hasMore,
        };
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.LIST, 'accessEvents');
      }
    }
    handleFirestoreError(error, OperationType.LIST, 'accessEvents');
  }
}

// Single bounded live subscription strictly for the active Access Audit view
export function subscribeToRecentAccessEvents(
  ownerUid: string,
  onData: (result: PaginatedResult<AccessEvent>) => void,
  onError?: (err: Error) => void,
  options: { pageSize?: number; status?: 'Todos' | 'APROBADO' | 'RECHAZADO' | 'VERIFICANDO' } = {}
): () => void {
  const uid = requireOwnerUid(ownerUid);
  const pageSize = Math.max(1, Math.min(30, options.pageSize ?? 15));
  const colRef = collection(db, 'accessEvents');

  const filterConstraints: QueryConstraint[] = [where('ownerUid', '==', uid)];
  if (options.status && options.status !== 'Todos') {
    filterConstraints.push(where('status', '==', options.status));
  }

  const orderedQuery = query(
    colRef,
    ...filterConstraints,
    orderBy('createdAt', 'desc'),
    orderBy(documentId(), 'desc'),
    limit(pageSize + 1)
  );

  let activeUnsub: (() => void) | null = null;
  let unsubscribed = false;

  const attachListener = (qToUse: ReturnType<typeof query>, allowFallback: boolean) => {
    activeUnsub = onSnapshot(
      qToUse,
      (snap) => {
        const hasMore = snap.docs.length > pageSize;
        const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
        onData({
          items: pageDocs.map((d) => d.data() as AccessEvent),
          lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
          hasMore,
        });
      },
      (error) => {
        if (allowFallback && isMissingIndexError(error) && !unsubscribed) {
          console.warn('Composite index pending deployment for accessEvents live feed; using bounded fallback.');
          const fallbackQ = query(colRef, ...filterConstraints, limit(pageSize + 1));
          attachListener(fallbackQ, false);
          return;
        }
        try {
          handleFirestoreError(error, OperationType.LIST, 'accessEvents');
        } catch (e) {
          if (onError && e instanceof Error) onError(e);
        }
      }
    );
  };

  attachListener(orderedQuery, true);

  return () => {
    unsubscribed = true;
    if (activeUnsub) activeUnsub();
  };
}

// ==========================================
// SERVER-SIDE AGGREGATE COUNTS (ZERO FULL-COLLECTION READS)
// ==========================================

export async function fetchMemberKpiCounts(ownerUid: string): Promise<MemberKpiCounts> {
  const uid = requireOwnerUid(ownerUid);
  const colRef = collection(db, 'members');
  try {
    const [totalSnap, activeSnap, suspendedSnap, bioPendingSnap] = await Promise.all([
      getCountFromServer(query(colRef, where('ownerUid', '==', uid))),
      getCountFromServer(query(colRef, where('ownerUid', '==', uid), where('status', '==', 'Activo'))),
      getCountFromServer(query(colRef, where('ownerUid', '==', uid), where('status', '==', 'Suspendido'))),
      getCountFromServer(query(colRef, where('ownerUid', '==', uid), where('bioStatus', '==', 'Pendiente'))),
    ]);
    return {
      total: totalSnap.data().count,
      active: activeSnap.data().count,
      suspended: suspendedSnap.data().count,
      bioPending: bioPendingSnap.data().count,
    };
  } catch (error) {
    console.warn('Could not fetch server-side member KPI counts:', error);
    return { total: 0, active: 0, suspended: 0, bioPending: 0 };
  }
}

export async function fetchAccessEventCounts(ownerUid: string): Promise<AccessEventCounts> {
  const uid = requireOwnerUid(ownerUid);
  const colRef = collection(db, 'accessEvents');
  try {
    const [totalSnap, approvedSnap, rejectedSnap] = await Promise.all([
      getCountFromServer(query(colRef, where('ownerUid', '==', uid))),
      getCountFromServer(query(colRef, where('ownerUid', '==', uid), where('status', '==', 'APROBADO'))),
      getCountFromServer(query(colRef, where('ownerUid', '==', uid), where('status', '==', 'RECHAZADO'))),
    ]);
    return {
      total: totalSnap.data().count,
      approved: approvedSnap.data().count,
      rejected: rejectedSnap.data().count,
    };
  } catch (error) {
    console.warn('Could not fetch server-side access event counts:', error);
    return { total: 0, approved: 0, rejected: 0 };
  }
}

// ==========================================
// LAZY ONE-TIME CATALOG LOADERS (NO PERMANENT LISTENERS)
// ==========================================

async function fetchOwnerCatalogOnce<T>(
  collectionName: string,
  ownerUid: string,
  maxItems: number
): Promise<T[]> {
  const uid = requireOwnerUid(ownerUid);
  const colRef = collection(db, collectionName);
  try {
    const snap = await getDocs(
      query(
        colRef,
        where('ownerUid', '==', uid),
        orderBy('createdAt', 'desc'),
        orderBy(documentId(), 'desc'),
        limit(maxItems)
      )
    );
    return snap.docs.map((d) => d.data() as T);
  } catch (error) {
    if (isMissingIndexError(error)) {
      try {
        const snap = await getDocs(query(colRef, where('ownerUid', '==', uid), limit(maxItems)));
        return snap.docs.map((d) => d.data() as T);
      } catch (fallbackErr) {
        handleFirestoreError(fallbackErr, OperationType.LIST, collectionName);
      }
    }
    handleFirestoreError(error, OperationType.LIST, collectionName);
  }
}

export function fetchPlansOnce(ownerUid: string, maxItems = 25): Promise<PlanItem[]> {
  return fetchOwnerCatalogOnce<PlanItem>('plans', ownerUid, maxItems);
}

export function fetchTerminalsOnce(ownerUid: string, maxItems = 25): Promise<TerminalDevice[]> {
  return fetchOwnerCatalogOnce<TerminalDevice>('terminals', ownerUid, maxItems);
}

export function fetchInstructorsOnce(ownerUid: string, maxItems = 30): Promise<Instructor[]> {
  return fetchOwnerCatalogOnce<Instructor>('instructors', ownerUid, maxItems);
}

export function fetchAlertsOnce(ownerUid: string, maxItems = 20): Promise<SystemAlert[]> {
  return fetchOwnerCatalogOnce<SystemAlert>('alerts', ownerUid, maxItems);
}

// ==========================================
// ATOMIC BATCHED WRITES & TARGETED UPDATES
// ==========================================

// Atomically writes a new member and its initial enrollment access event in one writeBatch
export async function createMemberWithAccessEventBatch(
  member: Member,
  event: AccessEvent,
  ownerUid?: string
): Promise<void> {
  const uid = requireOwnerUid(ownerUid);
  const memberDocId = sanitizeDocId(member.id);
  const eventDocId = sanitizeDocId(event.id);
  const nowIso = new Date().toISOString();

  await commitBatchedSets(
    [
      {
        collectionName: 'members',
        docId: memberDocId,
        data: sanitizeMemberPayload({ ...member, createdAt: member.createdAt || nowIso }, uid),
      },
      {
        collectionName: 'accessEvents',
        docId: eventDocId,
        data: sanitizeAccessEventPayload({ ...event, createdAt: event.createdAt || nowIso }, uid),
      },
    ],
    `members/${memberDocId}+accessEvents/${eventDocId}`
  );
}

export async function deleteMemberFromFirestore(id: string): Promise<void> {
  const docId = sanitizeDocId(id);
  const path = `members/${docId}`;
  try {
    await deleteDoc(doc(db, 'members', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateMemberStatusInFirestore(
  id: string,
  status: 'Activo' | 'Suspendido' | 'Pendiente'
): Promise<void> {
  const docId = sanitizeDocId(id);
  const path = `members/${docId}`;
  try {
    await updateDoc(doc(db, 'members', docId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addPlanToFirestore(plan: PlanItem, ownerUid?: string): Promise<void> {
  const uid = requireOwnerUid(ownerUid);
  const docId = sanitizeDocId(plan.id);
  const path = `plans/${docId}`;
  try {
    await setDoc(doc(db, 'plans', docId), sanitizePlanPayload(plan, uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// Targeted field-only update (preserves immutable ownerUid and createdAt)
export async function updatePlanInFirestore(plan: PlanItem): Promise<void> {
  const docId = sanitizeDocId(plan.id);
  const path = `plans/${docId}`;
  try {
    await updateDoc(doc(db, 'plans', docId), sanitizePlanMutableFields(plan));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePlanFromFirestore(id: string): Promise<void> {
  const docId = sanitizeDocId(id);
  const path = `plans/${docId}`;
  try {
    await deleteDoc(doc(db, 'plans', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addTerminalToFirestore(terminal: TerminalDevice, ownerUid?: string): Promise<void> {
  const uid = requireOwnerUid(ownerUid);
  const docId = sanitizeDocId(terminal.id);
  const path = `terminals/${docId}`;
  try {
    await setDoc(doc(db, 'terminals', docId), sanitizeTerminalPayload(terminal, uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// Targeted update of terminal online status & latency (avoids full-document overwrite)
export async function updateTerminalStatusInFirestore(
  id: string,
  status: TerminalDevice['status'],
  lastPingMs: number
): Promise<void> {
  const docId = sanitizeDocId(id);
  const path = `terminals/${docId}`;
  try {
    await updateDoc(doc(db, 'terminals', docId), {
      status,
      lastPingMs: Math.max(0, Math.min(60000, Math.trunc(Number(lastPingMs) || 0))),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addInstructorToFirestore(instructor: Instructor, ownerUid?: string): Promise<void> {
  const uid = requireOwnerUid(ownerUid);
  const docId = sanitizeDocId(instructor.id);
  const path = `instructors/${docId}`;
  try {
    await setDoc(doc(db, 'instructors', docId), sanitizeInstructorPayload(instructor, uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteInstructorFromFirestore(id: string): Promise<void> {
  const docId = sanitizeDocId(id);
  const path = `instructors/${docId}`;
  try {
    await deleteDoc(doc(db, 'instructors', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addAccessEventToFirestore(event: AccessEvent, ownerUid?: string): Promise<void> {
  const uid = requireOwnerUid(ownerUid);
  const docId = sanitizeDocId(event.id);
  const path = `accessEvents/${docId}`;
  try {
    await setDoc(doc(db, 'accessEvents', docId), sanitizeAccessEventPayload(event, uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// Batched initialization of default plans and terminals in a single atomic writeBatch commit
export async function initializeDefaultCatalogsInFirestore(
  ownerUid?: string
): Promise<{ plans: PlanItem[]; terminals: TerminalDevice[] }> {
  const uid = requireOwnerUid(ownerUid);
  const uidPrefix = sanitizeDocId(uid.slice(0, 12));
  const baseTime = Date.now();
  const ops: BatchedSetOp[] = [];
  const createdPlans: PlanItem[] = [];
  const createdTerminals: TerminalDevice[] = [];

  initialPlans.forEach((p, idx) => {
    const scopedId = sanitizeDocId(`${uidPrefix}_${p.id}`);
    const createdAt = new Date(baseTime - idx * 1000).toISOString();
    const scopedPlan: PlanItem = { ...p, id: scopedId, ownerUid: uid, createdAt };
    createdPlans.push(scopedPlan);
    ops.push({
      collectionName: 'plans',
      docId: scopedId,
      data: sanitizePlanPayload(scopedPlan, uid, createdAt),
    });
  });

  initialTerminals.forEach((t, idx) => {
    const scopedId = sanitizeDocId(`${uidPrefix}_${t.id}`);
    const createdAt = new Date(baseTime - idx * 1000).toISOString();
    const scopedTerminal: TerminalDevice = { ...t, id: scopedId, ownerUid: uid, createdAt };
    createdTerminals.push(scopedTerminal);
    ops.push({
      collectionName: 'terminals',
      docId: scopedId,
      data: sanitizeTerminalPayload(scopedTerminal, uid, createdAt),
    });
  });

  await commitBatchedSets(ops, 'plans+terminals(batch)');
  return { plans: createdPlans, terminals: createdTerminals };
}

// Atomically registers self-owned admin profile + system user accounts in one writeBatch
export async function registerSuperAdminAndUsersInFirestore(
  firebaseUser: User,
  records: SystemUserDbRecord[]
): Promise<void> {
  const uid = requireOwnerUid(firebaseUser.uid);
  const email = (firebaseUser.email || '').trim().toLowerCase();
  const superAdmin = records.find((r) => r.role === 'superadmin') || records[0];
  const ops: BatchedSetOp[] = [];

  if (email) {
    ops.push({
      collectionName: 'admins',
      docId: sanitizeDocId(uid),
      data: stripUndefined({
        ownerUid: clampText(uid, 128),
        role: email === 'inoxone.art@gmail.com' ? 'superadmin' : 'admin',
        active: true,
        email: clampText(email, 100),
        username: superAdmin ? clampText(superAdmin.username, 40) : 'admin',
        displayName: superAdmin ? clampText(superAdmin.displayName, 80) : 'Administrador',
        updatedAt: new Date().toISOString(),
      }),
    });
  }

  for (const record of records) {
    ops.push({
      collectionName: 'systemUsers',
      docId: sanitizeDocId(`${uid}_${record.id}`),
      data: sanitizeSystemUserPayload(record, uid),
    });
  }

  await commitBatchedSets(ops, `admins/${uid}+systemUsers(batch)`);
}

export async function deleteSystemUserFromFirestore(id: string, ownerUid?: string): Promise<void> {
  const uid = requireOwnerUid(ownerUid);
  const docId = sanitizeDocId(`${uid}_${id}`);
  const path = `systemUsers/${docId}`;
  try {
    await deleteDoc(doc(db, 'systemUsers', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
