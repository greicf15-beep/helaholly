import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const DATA_DIR = path.join(process.cwd(), 'data');
const TABLET_USERS_FILE = path.join(DATA_DIR, 'tablet_users.json');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12h shift
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000; // 5 min
const MAX_FAILED_ATTEMPTS = 8;

export type StoreConcept = 'soft' | 'gelateria';
export const ALLOWED_CASHIER_USERS = ['1', '2', '3', '4', '5'] as const;
export type CashierUserNumber = (typeof ALLOWED_CASHIER_USERS)[number];
export const DEFAULT_TERMINAL_ID = 'CAJA02';

export interface StoreRegistryEntry {
  storeId: string;
  storeCode: string;
  storeName: string;
  warehouseCode: string;
  storeType: StoreConcept;
  city: string;
  defaultUsername: string;
}

export const STORE_REGISTRY: StoreRegistryEntry[] = [
  {
    storeId: 'mcbo-72',
    storeCode: '00000',
    storeName: 'Hollywood Sede 72 (5 de Julio)',
    warehouseCode: '01B',
    storeType: 'soft',
    city: 'Maracaibo',
    defaultUsername: 'sede72',
  },
  {
    storeId: 'mcbo-cima',
    storeCode: '00001',
    storeName: 'Hollywood CC Cima Gelato',
    warehouseCode: '01B',
    storeType: 'gelateria',
    city: 'Maracaibo',
    defaultUsername: 'cimagelato',
  },
  {
    storeId: 'mcbo-cima-soft',
    storeCode: '00002',
    storeName: 'Hollywood CC Cima Soft',
    warehouseCode: '01B',
    storeType: 'soft',
    city: 'Maracaibo',
    defaultUsername: 'cimasoft',
  },
  {
    storeId: 'mcbo-farmavid',
    storeCode: '00003',
    storeName: 'Hollywood Farmavid',
    warehouseCode: '01B',
    storeType: 'gelateria',
    city: 'Maracaibo',
    defaultUsername: 'farmavid',
  },
  {
    storeId: 'mcbo-zonanorte',
    storeCode: '00004',
    storeName: 'Hollywood Zona Norte',
    warehouseCode: '01B',
    storeType: 'gelateria',
    city: 'Maracaibo',
    defaultUsername: 'zonanorte',
  },
  {
    storeId: 'mcbo-mallpaseo',
    storeCode: '00005',
    storeName: 'Hollywood CC Mall Paseo',
    warehouseCode: '01B',
    storeType: 'soft',
    city: 'Maracaibo',
    defaultUsername: 'mallpaseo',
  },
  {
    storeId: 'mcbo-sanfelipe',
    storeCode: '00006',
    storeName: 'Hollywood San Felipe',
    warehouseCode: '01B',
    storeType: 'soft',
    city: 'Maracaibo',
    defaultUsername: 'sanfelipe',
  },
  {
    storeId: 'cab-farmak',
    storeCode: '00007',
    storeName: 'Hollywood Farmak',
    warehouseCode: '01B',
    storeType: 'gelateria',
    city: 'Cabimas',
    defaultUsername: 'farmak',
  },
  {
    storeId: 'cab-costamall',
    storeCode: '00008',
    storeName: 'Hollywood CC Costa Mall',
    warehouseCode: '01B',
    storeType: 'soft',
    city: 'Cabimas',
    defaultUsername: 'costamall',
  },
  {
    storeId: 'val-naguanagua',
    storeCode: '00009',
    storeName: 'Hollywood Naguanagua',
    warehouseCode: '01B',
    storeType: 'soft',
    city: 'Valencia',
    defaultUsername: 'naguanagua',
  },
];

interface StoredHashedSecret {
  salt: string;
  hash: string;
}

interface StoredStoreUser extends StoredHashedSecret {
  username: string;
  storeCode: string;
  updatedAt: string;
}

interface StoredUsersFile {
  admin: StoredHashedSecret;
  stores: StoredStoreUser[];
  createdAt: string;
  updatedAt: string;
}

export interface TabletSession {
  token: string;
  storeId: string;
  storeCode: string;
  storeName: string;
  warehouseCode: string;
  storeType: StoreConcept;
  username: string;
  terminalId: string;
  cashierUser: CashierUserNumber;
  createdAt: number;
  expiresAt: number;
}

interface AttemptRecord {
  count: number;
  resetAt: number;
}

const sessions = new Map<string, TabletSession>();
const failedAttempts = new Map<string, AttemptRecord>();

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function hashSecret(secret: string, salt: string): Buffer {
  return crypto.scryptSync(secret, salt, 64);
}

function createHashedSecret(secret: string): StoredHashedSecret {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashSecret(secret, salt).toString('hex');
  return { salt, hash };
}

function verifyHashedSecret(candidate: string, stored: StoredHashedSecret): boolean {
  const derived = hashSecret(candidate, stored.salt);
  const expected = Buffer.from(stored.hash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function safeEqualText(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function normalizeUsername(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

export function isValidUsername(username: unknown): username is string {
  const clean = normalizeUsername(username);
  return /^[a-z0-9._-]{3,32}$/.test(clean);
}

export function isValidPassword(password: unknown): password is string {
  return typeof password === 'string' && password.length >= 4 && password.length <= 64;
}

export function isValidCashierUser(value: unknown): value is CashierUserNumber {
  return typeof value === 'string' && (ALLOWED_CASHIER_USERS as readonly string[]).includes(value.trim());
}

export function findStoreByCode(storeCode: string): StoreRegistryEntry | undefined {
  const clean = storeCode.trim();
  return STORE_REGISTRY.find((s) => s.storeCode === clean);
}

interface EnvStoreUser {
  username: string;
  password: string;
  storeCode: string;
}

function getEnvStoreUsers(): EnvStoreUser[] | null {
  const raw = process.env.TABLET_STORE_USERS?.trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const valid = parsed.filter(
      (entry): entry is EnvStoreUser =>
        entry &&
        typeof entry.username === 'string' &&
        typeof entry.password === 'string' &&
        typeof entry.storeCode === 'string' &&
        Boolean(findStoreByCode(entry.storeCode))
    );
    return valid.length > 0 ? valid : null;
  } catch {
    return null;
  }
}

function readStoredUsersFile(): StoredUsersFile | null {
  if (!fs.existsSync(TABLET_USERS_FILE)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(TABLET_USERS_FILE, 'utf-8'));
    if (
      parsed &&
      parsed.admin &&
      typeof parsed.admin.salt === 'string' &&
      typeof parsed.admin.hash === 'string' &&
      Array.isArray(parsed.stores)
    ) {
      return parsed as StoredUsersFile;
    }
    return null;
  } catch {
    return null;
  }
}

export function getTabletAuthStatus(): {
  needsSetup: boolean;
  envManaged: boolean;
  configuredCount: number;
  terminalId: string;
  cashierUsers: readonly string[];
  stores: Array<StoreRegistryEntry & { configured: boolean; username?: string }>;
} {
  const envUsers = getEnvStoreUsers();
  if (envUsers) {
    const envByCode = new Map(envUsers.map((u) => [u.storeCode, u.username.toLowerCase()]));
    return {
      needsSetup: false,
      envManaged: true,
      configuredCount: envByCode.size,
      terminalId: DEFAULT_TERMINAL_ID,
      cashierUsers: ALLOWED_CASHIER_USERS,
      stores: STORE_REGISTRY.map((s) => ({
        ...s,
        configured: envByCode.has(s.storeCode),
        username: envByCode.get(s.storeCode),
      })),
    };
  }

  const file = readStoredUsersFile();
  if (!file || file.stores.length === 0) {
    return {
      needsSetup: true,
      envManaged: false,
      configuredCount: 0,
      terminalId: DEFAULT_TERMINAL_ID,
      cashierUsers: ALLOWED_CASHIER_USERS,
      stores: STORE_REGISTRY.map((s) => ({ ...s, configured: false })),
    };
  }

  const fileByCode = new Map(file.stores.map((u) => [u.storeCode, u.username]));
  return {
    needsSetup: false,
    envManaged: false,
    configuredCount: fileByCode.size,
    terminalId: DEFAULT_TERMINAL_ID,
    cashierUsers: ALLOWED_CASHIER_USERS,
    stores: STORE_REGISTRY.map((s) => ({
      ...s,
      configured: fileByCode.has(s.storeCode),
      username: fileByCode.get(s.storeCode),
    })),
  };
}

export interface InitialSetupInput {
  adminPassword: string;
  storeCode: string;
  username: string;
  password: string;
}

export function setupInitialTabletUsers(input: InitialSetupInput): {
  success: boolean;
  error?: string;
  store?: StoreRegistryEntry;
  username?: string;
} {
  if (getEnvStoreUsers()) {
    return { success: false, error: 'Los usuarios de las sedes ya están gestionados por el servidor.' };
  }
  if (readStoredUsersFile()) {
    return { success: false, error: 'El acceso por sede ya fue configurado inicialmente.' };
  }

  const store = findStoreByCode(input.storeCode);
  if (!store) {
    return { success: false, error: 'Sede no válida.' };
  }
  const cleanUsername = normalizeUsername(input.username);
  if (!isValidUsername(cleanUsername)) {
    return { success: false, error: 'El usuario debe tener entre 3 y 32 caracteres (letras, números, punto o guión).' };
  }
  if (!isValidPassword(input.password)) {
    return { success: false, error: 'La contraseña de la sede debe tener al menos 4 caracteres.' };
  }
  if (!isValidPassword(input.adminPassword)) {
    return { success: false, error: 'La clave maestra administradora debe tener al menos 4 caracteres.' };
  }

  ensureDataDir();
  const now = new Date().toISOString();
  const payload: StoredUsersFile = {
    admin: createHashedSecret(input.adminPassword),
    stores: [
      {
        storeCode: store.storeCode,
        username: cleanUsername,
        ...createHashedSecret(input.password),
        updatedAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  try {
    fs.writeFileSync(TABLET_USERS_FILE, JSON.stringify(payload, null, 2), {
      encoding: 'utf-8',
      flag: 'wx',
    });
    return { success: true, store, username: cleanUsername };
  } catch (err: any) {
    if (err?.code === 'EEXIST') {
      return { success: false, error: 'El acceso por sede ya fue configurado inicialmente.' };
    }
    return { success: false, error: 'No se pudo guardar la configuración de usuarios.' };
  }
}

export function verifyAdminPassword(adminPassword: string): boolean {
  const envAdmin = process.env.TABLET_ADMIN_PASSWORD?.trim();
  if (envAdmin) {
    return safeEqualText(adminPassword, envAdmin);
  }
  const file = readStoredUsersFile();
  if (!file) return false;
  return verifyHashedSecret(adminPassword, file.admin);
}

export function upsertStoreUser(input: {
  adminPassword: string;
  storeCode: string;
  username: string;
  password: string;
}): { success: boolean; status?: number; error?: string; username?: string; store?: StoreRegistryEntry } {
  if (getEnvStoreUsers()) {
    return {
      success: false,
      status: 409,
      error: 'Los usuarios están definidos por variables de entorno del servidor.',
    };
  }
  const file = readStoredUsersFile();
  if (!file) {
    return { success: false, status: 409, error: 'Primero realiza la configuración inicial.' };
  }
  if (!verifyAdminPassword(input.adminPassword)) {
    return { success: false, status: 401, error: 'Clave maestra administradora incorrecta.' };
  }

  const store = findStoreByCode(input.storeCode);
  if (!store) {
    return { success: false, status: 400, error: 'Código de sede inválido.' };
  }
  const cleanUsername = normalizeUsername(input.username);
  if (!isValidUsername(cleanUsername)) {
    return { success: false, status: 400, error: 'Usuario inválido (3 a 32 caracteres: letras, números, . _ -).' };
  }
  if (!isValidPassword(input.password)) {
    return { success: false, status: 400, error: 'La contraseña debe tener al menos 4 caracteres.' };
  }

  // Prevent duplicate username across different stores
  const conflict = file.stores.find(
    (u) => u.username === cleanUsername && u.storeCode !== store.storeCode
  );
  if (conflict) {
    return {
      success: false,
      status: 409,
      error: `El usuario "${cleanUsername}" ya está asignado a otra sede.`,
    };
  }

  const now = new Date().toISOString();
  const nextEntry: StoredStoreUser = {
    storeCode: store.storeCode,
    username: cleanUsername,
    ...createHashedSecret(input.password),
    updatedAt: now,
  };

  const existingIdx = file.stores.findIndex((u) => u.storeCode === store.storeCode);
  if (existingIdx >= 0) {
    file.stores[existingIdx] = nextEntry;
  } else {
    file.stores.push(nextEntry);
  }
  file.updatedAt = now;

  ensureDataDir();
  fs.writeFileSync(TABLET_USERS_FILE, JSON.stringify(file, null, 2), 'utf-8');
  return { success: true, store, username: cleanUsername };
}

export function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const record = failedAttempts.get(ip);
  if (!record) return false;
  if (now > record.resetAt) {
    failedAttempts.delete(ip);
    return false;
  }
  return record.count >= MAX_FAILED_ATTEMPTS;
}

export function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const current = failedAttempts.get(ip);
  if (!current || now > current.resetAt) {
    failedAttempts.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    current.count += 1;
  }
}

export function clearFailedAttempts(ip: string): void {
  failedAttempts.delete(ip);
}

export function verifyTabletCredentials(
  usernameRaw: string,
  password: string
): { store: StoreRegistryEntry; username: string } | null {
  const cleanUsername = normalizeUsername(usernameRaw);
  if (!cleanUsername || !password) return null;

  const envUsers = getEnvStoreUsers();
  if (envUsers) {
    const match = envUsers.find((u) => u.username.trim().toLowerCase() === cleanUsername);
    if (!match) return null;
    if (!safeEqualText(password, match.password)) return null;
    const store = findStoreByCode(match.storeCode);
    if (!store) return null;
    return { store, username: cleanUsername };
  }

  const file = readStoredUsersFile();
  if (!file) return null;
  const entry = file.stores.find((u) => u.username === cleanUsername);
  if (!entry) return null;
  if (!verifyHashedSecret(password, entry)) return null;
  const store = findStoreByCode(entry.storeCode);
  if (!store) return null;
  return { store, username: entry.username };
}

export function issueTabletSession(params: {
  store: StoreRegistryEntry;
  username: string;
  cashierUser: CashierUserNumber;
}): TabletSession {
  const now = Date.now();
  for (const [k, s] of sessions.entries()) {
    if (s.expiresAt <= now) sessions.delete(k);
  }

  const token = crypto.randomBytes(32).toString('hex');
  const session: TabletSession = {
    token,
    storeId: params.store.storeId,
    storeCode: params.store.storeCode,
    storeName: params.store.storeName,
    warehouseCode: params.store.warehouseCode,
    storeType: params.store.storeType,
    username: params.username,
    terminalId: DEFAULT_TERMINAL_ID,
    cashierUser: params.cashierUser,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  sessions.set(token, session);
  return session;
}

export function getTabletSession(token: string | undefined | null): TabletSession | null {
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (session.expiresAt <= Date.now()) {
    sessions.delete(token);
    return null;
  }
  return session;
}

export function validateTabletSession(token: string | undefined | null): boolean {
  return getTabletSession(token) !== null;
}

export function revokeTabletSession(token: string | undefined | null): void {
  if (!token) return;
  sessions.delete(token);
}

export function serializeSessionForClient(session: TabletSession) {
  return {
    storeId: session.storeId,
    storeCode: session.storeCode,
    storeName: session.storeName,
    warehouseCode: session.warehouseCode,
    storeType: session.storeType,
    username: session.username,
    terminalId: session.terminalId,
    cashierUser: session.cashierUser,
    expiresAt: session.expiresAt,
  };
}
