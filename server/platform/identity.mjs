import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { getDatabase } from './database.mjs';

const scrypt = promisify(scryptCallback);
const requestContext = new AsyncLocalStorage();
export const runWithRequest = (req, fn) => requestContext.run(req, fn);
export const sessionCookie = 'th_local_session';

function cookie(req, name) {
  return (req.headers.get('cookie') || '').split(';').map(x => x.trim()).find(x => x.startsWith(name + '='))?.slice(name.length + 1) || '';
}
export async function getUser() {
  const req = requestContext.getStore();
  if (!req) return null;
  const token = cookie(req, sessionCookie);
  if (!token) return null;
  const tokenHash=createHash('sha256').update(token).digest('hex');
  const row = (await getDatabase().pool.query('SELECT u.email,u.name FROM local_sessions s JOIN local_users u ON u.email=s.email WHERE s.token_hash=$1 AND s.expires_at>now()', [tokenHash])).rows[0];
  return row ? { email: row.email, name: row.name } : null;
}
export async function createSession(email) {
  const token = randomBytes(32).toString('base64url');
  const tokenHash=createHash('sha256').update(token).digest('hex');
  await getDatabase().pool.query('DELETE FROM local_sessions WHERE expires_at<now()');
  await getDatabase().pool.query("INSERT INTO local_sessions(token_hash,email,expires_at) VALUES($1,$2,now()+interval '30 days')",[tokenHash,email.toLowerCase()]);
  return token;
}
export async function destroySession(token) {
  if(!token)return;
  const tokenHash=createHash('sha256').update(token).digest('hex');
  await getDatabase().pool.query('DELETE FROM local_sessions WHERE token_hash=$1',[tokenHash]);
}

export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 8) throw Object.assign(new Error('Mot de passe trop court.'), { status: 422 });
  const salt = randomBytes(16).toString('hex');
  const hash = (await scrypt(password, salt, 64)).toString('hex');
  return `${salt}:${hash}`;
}

export const admin = {
  async createUser({ email, password, data = {} }) {
    const cleanEmail = String(email).trim().toLowerCase();
    const name = data.user_metadata?.full_name || '';
    const passwordHash = await hashPassword(password);
    try {
      await getDatabase().pool.query('INSERT INTO local_users(email,name,password_hash) VALUES($1,$2,$3)', [cleanEmail, name, passwordHash]);
    } catch (error) {
      if (error.code === '23505') throw Object.assign(new Error('Un compte existe déjà avec cette adresse.'), { status: 422 });
      throw error;
    }
    return { email: cleanEmail };
  },
};

export async function authenticate(email, password) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const row = (await getDatabase().pool.query('SELECT email,name,password_hash FROM local_users WHERE email=$1', [cleanEmail])).rows[0];
  if (!row) return null;
  const [salt, expectedHex] = row.password_hash.split(':');
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = Buffer.from(await scrypt(String(password || ''), salt, expected.length));
  return expected.length === actual.length && timingSafeEqual(expected, actual) ? { email: row.email, name: row.name } : null;
}
export async function setPassword(email, password) {
  const salt = randomBytes(16).toString('hex');
  const hash = (await scrypt(String(password), salt, 64)).toString('hex');
  await getDatabase().pool.query('UPDATE local_users SET password_hash=$2 WHERE email=$1', [String(email).toLowerCase(), `${salt}:${hash}`]);
}
export async function createPasswordReset(email) {
  const cleanEmail=String(email||'').trim().toLowerCase();
  const found=(await getDatabase().pool.query('SELECT email FROM local_users WHERE email=$1',[cleanEmail])).rows[0];
  if(!found)return null;
  const token=randomBytes(32).toString('base64url'),hash=createHash('sha256').update(token).digest('hex');
  await getDatabase().pool.query('DELETE FROM local_password_resets WHERE expires_at<now()');
  await getDatabase().pool.query('INSERT INTO local_password_resets(token_hash,email,expires_at) VALUES($1,$2,now()+interval \'30 minutes\')',[hash,cleanEmail]);
  return {token,email:cleanEmail};
}
export async function resetPassword(token,password) {
  const hashToken=createHash('sha256').update(String(token||'')).digest('hex');
  const client=await getDatabase().pool.connect();
  try {
    await client.query('BEGIN');
    const row=(await client.query('SELECT email FROM local_password_resets WHERE token_hash=$1 AND expires_at>now() FOR UPDATE',[hashToken])).rows[0];
    if(!row){await client.query('ROLLBACK');return null}
    const salt=randomBytes(16).toString('hex'),hash=(await scrypt(String(password),salt,64)).toString('hex');
    await client.query('UPDATE local_users SET password_hash=$2 WHERE email=$1',[row.email,`${salt}:${hash}`]);
    await client.query('DELETE FROM local_password_resets WHERE email=$1',[row.email]);
    await client.query('COMMIT');
    return {email:row.email};
  } catch(error) { await client.query('ROLLBACK');throw error } finally { client.release() }
}
