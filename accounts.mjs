import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { createFamilyDatapack } from './meko.mjs';
import { all, batch, run } from './account-db.mjs';

const deriveKey = promisify(scrypt);
const duration = 60 * 60 * 24 * 7;
const hash = value => createHash('sha256').update(value).digest('hex');
const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
const cookie = (token, age) => 'kin_session=' + token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + age + secure;
const tokenFor = request => request.headers.cookie?.match(/(?:^|; *)kin_session=([a-f0-9]{64})(?:;|$)/)?.[1];

export class InputError extends Error {}

export async function getUser(request) {
  const token = tokenFor(request);
  if (!token) return null;
  const [user] = await all(`
    SELECT u.id, u.name, u.family, u.role, f.name AS familyName, f.datapack
    FROM sessions s JOIN users u ON s.user = u.id
    LEFT JOIN families f ON u.family = f.id WHERE s.hash = ? AND s.expires > ?
  `, hash(token), Date.now());
  return user ?? null;
}

export async function profile(user) {
  if (!user) return null;
  const members = user.family ? await all('SELECT name, role FROM users WHERE family = ? ORDER BY name', user.family) : [];
  return { name: user.name, familyName: user.familyName, role: user.role, members };
}

export async function authenticate(body, register, response) {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const password = body.password;
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== 'string' || password.length > 128 || (register && (name.length < 1 || name.length > 70 || password.length < 10))) {
    throw new InputError('Enter a valid email and password. New passwords need at least 10 characters.');
  }
  let [user] = await all('SELECT id, password FROM users WHERE email = ?', email);
  if (register) {
    if (user) throw new InputError('That email is already registered. You can sign in instead.');
    const salt = randomBytes(16).toString('hex');
    const encoded = (await deriveKey(password, salt, 64)).toString('hex');
    user = { id: randomUUID() };
    const inserted = await run('INSERT OR IGNORE INTO users (id, name, email, password) VALUES (?, ?, ?, ?)',
      user.id, name, email, salt + ':' + encoded);
    if (!inserted) throw new InputError('That email is already registered. You can sign in instead.');
  } else {
    const [salt, encoded] = (user?.password ?? ('0'.repeat(32) + ':' + '0'.repeat(128))).split(':');
    const candidate = await deriveKey(password, salt, 64);
    if (!user || !timingSafeEqual(candidate, Buffer.from(encoded, 'hex'))) {
      throw new InputError('That email and password didn’t match.');
    }
  }
  const token = randomBytes(32).toString('hex');
  await batch([
    ['DELETE FROM sessions WHERE expires <= ?', Date.now()],
    ['INSERT INTO sessions VALUES (?, ?, ?)', hash(token), user.id, Date.now() + duration * 1000]
  ]);
  response.setHeader('Set-Cookie', cookie(token, duration));
}

export async function signOut(request, response) {
  const token = tokenFor(request);
  if (token) await run('DELETE FROM sessions WHERE hash = ?', hash(token));
  response.setHeader('Set-Cookie', cookie('', 0));
}

export async function createFamily(user, value) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || name.length > 70) throw new InputError('Enter a family name of up to 70 characters.');
  const now = Date.now();
  const expires = now + 180000;
  const [, acquired] = await batch([
    ['DELETE FROM family_setup WHERE user = ? AND expires <= ?', user.id, now],
    ['INSERT OR IGNORE INTO family_setup SELECT id, ? FROM users WHERE id = ? AND family IS NULL', expires, user.id]
  ]);
  if (!acquired) throw new InputError('Your family space is already set up or being created.');
  try {
    const id = randomUUID();
    const datapack = await createFamilyDatapack(id);
    await batch([
      ['INSERT INTO families VALUES (?, ?, ?)', id, name, datapack],
      ["UPDATE users SET family = ?, role = 'owner' WHERE id = ? AND family IS NULL", id, user.id]
    ]);
  } finally {
    await run('DELETE FROM family_setup WHERE user = ? AND expires = ?', user.id, expires);
  }
}

export async function invite(user, role) {
  if (user.role !== 'owner') throw new InputError('Only the family owner can invite people.');
  if (!['member', 'viewer'].includes(role)) throw new InputError('Choose a family role.');
  const code = randomBytes(12).toString('hex');
  await batch([
    ['DELETE FROM invites WHERE expires <= ?', Date.now()],
    ['INSERT INTO invites VALUES (?, ?, ?, ?)', hash(code), user.family, Date.now() + 86400000, role]
  ]);
  return code;
}

export async function join(user, value) {
  if (user.family) throw new InputError('You already belong to a family space.');
  const code = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!/^[a-f0-9]{24}$/.test(code)) throw new InputError('Enter the invite code from your family.');
  const now = Date.now();
  const inviteHash = hash(code);
  const [joined] = await batch([
    [`UPDATE users SET (family, role) = (SELECT family, role FROM invites WHERE hash = ?)
      WHERE id = ? AND family IS NULL
        AND EXISTS (SELECT 1 FROM invites WHERE hash = ? AND expires > ?)
        AND NOT EXISTS (SELECT 1 FROM family_setup WHERE user = ? AND expires > ?)`,
      inviteHash, user.id, inviteHash, now, user.id, now],
    ['DELETE FROM invites WHERE hash = ? AND changes() = 1', inviteHash]
  ]);
  if (!joined) throw new InputError('This invite has expired, has already been used, or you already have a family space.');
}
