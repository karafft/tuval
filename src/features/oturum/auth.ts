import { z } from 'zod';
import { readItem, removeItem, writeItem } from '../depolama/safeStorage';

const USERS_KEY = 'tuval:kullanicilar';
const USERS_BACKUP_KEY = `${USERS_KEY}:yedek`;
const SESSION_KEY = 'tuval:oturum';

const USERNAME_MIN = 3;
const USERNAME_MAX = 24;
const PASSWORD_MIN = 6;
const PBKDF2_ITERATIONS = 210_000;
const SALT_BYTES = 16;
const HASH_BITS = 256;

export type User = { id: string; username: string };

export type AuthErrorCode = 'invalid-username' | 'username-taken' | 'weak-password' | 'bad-credentials' | 'storage';

const ERROR_MESSAGES: Record<AuthErrorCode, string> = {
  'invalid-username': `Kullanıcı adı ${USERNAME_MIN}–${USERNAME_MAX} karakter olmalı.`,
  'username-taken': 'Bu kullanıcı adı alınmış.',
  'weak-password': `Parola en az ${PASSWORD_MIN} karakter olmalı.`,
  'bad-credentials': 'Kullanıcı adı veya parola hatalı.',
  storage: 'Kaydedilemedi. Tarayıcının depolama alanı dolu ya da kapalı.',
};

export class AuthError extends Error {
  readonly code: AuthErrorCode;

  constructor(code: AuthErrorCode) {
    super(ERROR_MESSAGES[code]);
    this.name = 'AuthError';
    this.code = code;
  }
}

const accountSchema = z.object({ id: z.string(), username: z.string(), salt: z.string(), hash: z.string() });
type Account = z.infer<typeof accountSchema>;

const normalizeUsername = (username: string) => username.normalize('NFC').trim();
const sameUsername = (a: string, b: string) => a.toLocaleLowerCase('tr') === b.toLocaleLowerCase('tr');
const toUser = ({ id, username }: Account): User => ({ id, username });

const toHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
const fromHex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));

async function hashPassword(password: string, salt: Uint8Array<ArrayBuffer>): Promise<string> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS },
    material,
    HASH_BITS,
  );
  return toHex(new Uint8Array(bits));
}

/** `corrupt`: kayıt okunamadı ya da bir kısmı geçersiz; üzerine yazmadan önce yedeklenmeli. */
function readAccounts(): { accounts: Account[]; raw: string | null; corrupt: boolean } {
  const raw = readItem(USERS_KEY);
  if (raw === null) return { accounts: [], raw, corrupt: false };

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { accounts: [], raw, corrupt: true };
  }
  if (!Array.isArray(data)) return { accounts: [], raw, corrupt: true };

  const accounts = data.flatMap((entry) => {
    const parsed = accountSchema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  });
  return { accounts, raw, corrupt: accounts.length !== data.length };
}

const findAccount = (accounts: Account[], username: string) =>
  accounts.find((account) => sameUsername(account.username, username));

function startSession(account: Account): User {
  if (!writeItem(SESSION_KEY, account.id)) throw new AuthError('storage');
  return toUser(account);
}

export async function register(username: string, password: string): Promise<User> {
  const name = normalizeUsername(username);
  if (name.length < USERNAME_MIN || name.length > USERNAME_MAX) throw new AuthError('invalid-username');
  if (password.length < PASSWORD_MIN) throw new AuthError('weak-password');

  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const hash = await hashPassword(password, salt);

  // Türetme sürerken aynı ad kaydedilmiş olabilir; okuma, denetim ve yazma burada kesintisiz yapılır.
  const { accounts, raw, corrupt } = readAccounts();
  if (findAccount(accounts, name)) throw new AuthError('username-taken');
  if (corrupt && raw !== null && !writeItem(USERS_BACKUP_KEY, raw)) throw new AuthError('storage');

  const account: Account = { id: crypto.randomUUID(), username: name, salt: toHex(salt), hash };
  if (!writeItem(USERS_KEY, JSON.stringify([...accounts, account]))) throw new AuthError('storage');
  return startSession(account);
}

export async function login(username: string, password: string): Promise<User> {
  const account = findAccount(readAccounts().accounts, normalizeUsername(username));
  // Olmayan kullanıcıda da türetme yapılır; yanıt süresi adın varlığını ele vermez.
  const hash = await hashPassword(password, account ? fromHex(account.salt) : new Uint8Array(SALT_BYTES));
  if (!account || account.hash !== hash) throw new AuthError('bad-credentials');
  return startSession(account);
}

export function logout(): void {
  removeItem(SESSION_KEY);
}

export function currentUser(): User | null {
  const sessionId = readItem(SESSION_KEY);
  const account = readAccounts().accounts.find((candidate) => candidate.id === sessionId);
  return account ? toUser(account) : null;
}
