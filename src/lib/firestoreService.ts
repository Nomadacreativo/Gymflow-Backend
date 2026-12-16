import { 
  collection, 
  doc, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  getDocs, 
  onSnapshot, 
  query,
  limit
} from 'firebase/firestore';
import { 
  GoogleAuthProvider, 
  signInWithPopup, 
  signOut, 
  onAuthStateChanged,
  User 
} from 'firebase/auth';
import { db, auth } from './firebase';
import { 
  Member, 
  PlanItem, 
  TerminalDevice, 
  Instructor, 
  AccessEvent, 
  SystemAlert,
  SystemUserDbRecord
} from '../types';
import { 
  initialPlans, 
  initialTerminals
} from '../data/mockData';
import { clampText, sanitizeHttpsUrl } from './security';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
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

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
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
      return 'Permisos insuficientes para acceder a los registros administrativos. Inicia sesión con una cuenta autorizada.';
    }
    if (parsed.operationType) {
      return `Error al sincronizar datos con la base de datos (${parsed.operationType}).`;
    }
  } catch {
    if (raw.includes('permission') || raw.includes('PERMISSION_DENIED')) {
      return 'Permisos insuficientes para acceder a los registros administrativos. Inicia sesión con una cuenta autorizada.';
    }
  }
  return 'No se pudo completar la sincronización con la base de datos. Intenta nuevamente.';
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

function sanitizeMemberPayload(member: Member): Record<string, unknown> {
  const safeAvatar = sanitizeHttpsUrl(member.avatar);
  return stripUndefined({
    id: clampText(member.id, 50),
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

function sanitizePlanPayload(plan: PlanItem): Record<string, unknown> {
  return stripUndefined({
    id: clampText(plan.id, 64),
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

function sanitizeTerminalPayload(terminal: TerminalDevice): Record<string, unknown> {
  return stripUndefined({
    id: clampText(terminal.id, 64),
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

function sanitizeInstructorPayload(instructor: Instructor): Record<string, unknown> {
  const safeAvatar = sanitizeHttpsUrl(instructor.avatar);
  return stripUndefined({
    id: clampText(instructor.id, 64),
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

function sanitizeAccessEventPayload(event: AccessEvent): Record<string, unknown> {
  const safeAvatar = sanitizeHttpsUrl(event.avatar);
  return stripUndefined({
    id: clampText(event.id, 64),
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

// Authentication & OAuth Token In-Memory Storage (never persisted in localStorage)
let cachedAccessToken: string | null = null;

const googleProvider = new GoogleAuthProvider();
// Workspace Scopes for Google Calendar
googleProvider.addScope('https://www.googleapis.com/auth/calendar');
googleProvider.addScope('https://www.googleapis.com/auth/calendar.events');

export async function loginWithGoogle(): Promise<{ user: User; accessToken: string | null }> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedAccessToken = credential?.accessToken || null;
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err) {
    console.error('Error during Google Sign-in:', err);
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

// Bounded Live Subscriptions (quota-safe)
export function subscribeToMembers(
  onData: (members: Member[]) => void,
  onError?: (err: Error) => void
) {
  const colPath = 'members';
  const q = query(collection(db, colPath), limit(200));
  return onSnapshot(q, (snapshot) => {
    const list: Member[] = [];
    snapshot.forEach(docSnap => {
      list.push(docSnap.data() as Member);
    });
    onData(list);
  }, (error) => {
    try {
      handleFirestoreError(error, OperationType.LIST, colPath);
    } catch (e) {
      if (onError && e instanceof Error) onError(e);
    }
  });
}

export function subscribeToPlans(
  onData: (plans: PlanItem[]) => void,
  onError?: (err: Error) => void
) {
  const colPath = 'plans';
  const q = query(collection(db, colPath), limit(50));
  return onSnapshot(q, (snapshot) => {
    const list: PlanItem[] = [];
    snapshot.forEach(docSnap => {
      list.push(docSnap.data() as PlanItem);
    });
    onData(list);
  }, (error) => {
    try {
      handleFirestoreError(error, OperationType.LIST, colPath);
    } catch (e) {
      if (onError && e instanceof Error) onError(e);
    }
  });
}

export function subscribeToTerminals(
  onData: (terminals: TerminalDevice[]) => void,
  onError?: (err: Error) => void
) {
  const colPath = 'terminals';
  const q = query(collection(db, colPath), limit(50));
  return onSnapshot(q, (snapshot) => {
    const list: TerminalDevice[] = [];
    snapshot.forEach(docSnap => {
      list.push(docSnap.data() as TerminalDevice);
    });
    onData(list);
  }, (error) => {
    try {
      handleFirestoreError(error, OperationType.LIST, colPath);
    } catch (e) {
      if (onError && e instanceof Error) onError(e);
    }
  });
}

export function subscribeToInstructors(
  onData: (instructors: Instructor[]) => void,
  onError?: (err: Error) => void
) {
  const colPath = 'instructors';
  const q = query(collection(db, colPath), limit(50));
  return onSnapshot(q, (snapshot) => {
    const list: Instructor[] = [];
    snapshot.forEach(docSnap => {
      list.push(docSnap.data() as Instructor);
    });
    onData(list);
  }, (error) => {
    try {
      handleFirestoreError(error, OperationType.LIST, colPath);
    } catch (e) {
      if (onError && e instanceof Error) onError(e);
    }
  });
}

export function subscribeToAccessEvents(
  onData: (events: AccessEvent[]) => void,
  onError?: (err: Error) => void
) {
  const colPath = 'accessEvents';
  const q = query(collection(db, colPath), limit(200));
  return onSnapshot(q, (snapshot) => {
    const list: AccessEvent[] = [];
    snapshot.forEach(docSnap => {
      list.push(docSnap.data() as AccessEvent);
    });
    onData(list);
  }, (error) => {
    try {
      handleFirestoreError(error, OperationType.LIST, colPath);
    } catch (e) {
      if (onError && e instanceof Error) onError(e);
    }
  });
}

export function subscribeToAlerts(
  onData: (alerts: SystemAlert[]) => void,
  onError?: (err: Error) => void
) {
  const colPath = 'alerts';
  const q = query(collection(db, colPath), limit(50));
  return onSnapshot(q, (snapshot) => {
    const list: SystemAlert[] = [];
    snapshot.forEach(docSnap => {
      list.push(docSnap.data() as SystemAlert);
    });
    onData(list);
  }, (error) => {
    try {
      handleFirestoreError(error, OperationType.LIST, colPath);
    } catch (e) {
      if (onError && e instanceof Error) onError(e);
    }
  });
}

// Mutations with schema-compliant payload sanitization
export async function addMemberToFirestore(member: Member): Promise<void> {
  const docId = sanitizeDocId(member.id);
  const path = `members/${docId}`;
  try {
    await setDoc(doc(db, 'members', docId), sanitizeMemberPayload(member));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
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

export async function updateMemberStatusInFirestore(id: string, status: 'Activo' | 'Suspendido' | 'Pendiente'): Promise<void> {
  const docId = sanitizeDocId(id);
  const path = `members/${docId}`;
  try {
    await updateDoc(doc(db, 'members', docId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addPlanToFirestore(plan: PlanItem): Promise<void> {
  const docId = sanitizeDocId(plan.id);
  const path = `plans/${docId}`;
  try {
    await setDoc(doc(db, 'plans', docId), sanitizePlanPayload(plan));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updatePlanInFirestore(plan: PlanItem): Promise<void> {
  const docId = sanitizeDocId(plan.id);
  const path = `plans/${docId}`;
  try {
    await setDoc(doc(db, 'plans', docId), sanitizePlanPayload(plan));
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

export async function addTerminalToFirestore(terminal: TerminalDevice): Promise<void> {
  const docId = sanitizeDocId(terminal.id);
  const path = `terminals/${docId}`;
  try {
    await setDoc(doc(db, 'terminals', docId), sanitizeTerminalPayload(terminal));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateTerminalInFirestore(terminal: TerminalDevice): Promise<void> {
  const docId = sanitizeDocId(terminal.id);
  const path = `terminals/${docId}`;
  try {
    await setDoc(doc(db, 'terminals', docId), sanitizeTerminalPayload(terminal));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addInstructorToFirestore(instructor: Instructor): Promise<void> {
  const docId = sanitizeDocId(instructor.id);
  const path = `instructors/${docId}`;
  try {
    await setDoc(doc(db, 'instructors', docId), sanitizeInstructorPayload(instructor));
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

export async function addAccessEventToFirestore(event: AccessEvent): Promise<void> {
  const docId = sanitizeDocId(event.id);
  const path = `accessEvents/${docId}`;
  try {
    await setDoc(doc(db, 'accessEvents', docId), sanitizeAccessEventPayload(event));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// Bulk Data Migration Service
export interface MigrationSummary {
  membersCount: number;
  plansCount: number;
  terminalsCount: number;
  instructorsCount: number;
  eventsCount: number;
  alertsCount: number;
  timestamp: string;
}

export async function checkFirestoreHasData(): Promise<boolean> {
  const path = 'plans';
  try {
    const snap = await getDocs(query(collection(db, path), limit(1)));
    return !snap.empty;
  } catch (err) {
    console.warn('Could not check database data status:', err);
    return false;
  }
}

// Initializes standard catalogs (plans and terminals)
export async function initializeDefaultCatalogsInFirestore(): Promise<void> {
  for (const p of initialPlans) {
    await addPlanToFirestore(p);
  }
  for (const t of initialTerminals) {
    await addTerminalToFirestore(t);
  }
}

function sanitizeSystemUserPayload(record: SystemUserDbRecord): Record<string, unknown> {
  return stripUndefined({
    id: clampText(record.id, 64),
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

// Registers the Super Admin RBAC record and syncs hashed system user accounts into the database
export async function registerSuperAdminAndUsersInFirestore(
  firebaseUser: User,
  records: SystemUserDbRecord[]
): Promise<void> {
  const email = (firebaseUser.email || '').trim().toLowerCase();
  const superAdmin = records.find((r) => r.role === 'superadmin') || records[0];

  if (email === 'inoxone.art@gmail.com' && firebaseUser.uid) {
    const adminDocId = sanitizeDocId(firebaseUser.uid);
    const adminPath = `admins/${adminDocId}`;
    try {
      await setDoc(
        doc(db, 'admins', adminDocId),
        stripUndefined({
          role: 'superadmin',
          active: true,
          email,
          username: superAdmin ? clampText(superAdmin.username, 40) : 'admin',
          displayName: superAdmin ? clampText(superAdmin.displayName, 80) : 'Super Administrador',
          updatedAt: new Date().toISOString(),
        })
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, adminPath);
    }
  }

  for (const record of records) {
    const docId = sanitizeDocId(record.id);
    const userPath = `systemUsers/${docId}`;
    try {
      await setDoc(doc(db, 'systemUsers', docId), sanitizeSystemUserPayload(record));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }
  }
}

export async function deleteSystemUserFromFirestore(id: string): Promise<void> {
  const docId = sanitizeDocId(id);
  const path = `systemUsers/${docId}`;
  try {
    await deleteDoc(doc(db, 'systemUsers', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

