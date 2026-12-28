// Saved logins, locked with AES-256-GCM. One login belongs to one agent and one site.
import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { clock, DATA, limits } from './config.js';
import { tell } from './log.js';

const file = join(DATA, 'logins.json'), keyFile = join(DATA, 'logins.key');
mkdirSync(DATA, { recursive: true });
// On a laptop the key sits beside the locked file. A real service keeps it in a key management service.
if (!existsSync(keyFile)) writeFileSync(keyFile, randomBytes(32), { mode: 0o600 });
const key = readFileSync(keyFile);
let logins = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];

const write = () => { writeFileSync(file, JSON.stringify(logins, null, 1), { mode: 0o600 }); tell('state', {}); };
// Ties the locked data to its agent and site. Moved to another agent's entry, it cannot be opened.
const label = (agentId, site) => Buffer.from(`${agentId}|${site}`);

export function save(agentId, site, cookies) {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(label(agentId, site));
  const locked = Buffer.concat([cipher.update(JSON.stringify(cookies)), cipher.final()]).toString('base64');
  logins = logins.filter((l) => !(l.agentId === agentId && l.site === site));
  logins.push({ id: randomUUID(), agentId, site, savedAt: clock.now(), expires: clock.now() + limits.session, uses: 0, iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), locked });
  write();
}

// Returns { login: { id, cookies } } or { missing: 'no_login' | 'login_expired' }
export function open(agentId, site) {
  const l = logins.find((x) => x.agentId === agentId && x.site === site);
  if (!l) return { missing: 'no_login' };
  if (clock.now() >= l.expires) { remove(l.id); return { missing: 'login_expired' }; }
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(l.iv, 'base64'));
  decipher.setAAD(label(agentId, site));
  decipher.setAuthTag(Buffer.from(l.tag, 'base64'));
  const cookies = JSON.parse(Buffer.concat([decipher.update(Buffer.from(l.locked, 'base64')), decipher.final()]));
  return { login: { id: l.id, cookies } };
}

export const stillThere = (id) => logins.some((l) => l.id === id && clock.now() < l.expires);
export function countUse(id) { const l = logins.find((x) => x.id === id); if (l) { l.uses++; write(); } }
export function remove(id) { const before = logins.length; logins = logins.filter((l) => l.id !== id); if (logins.length !== before) write(); return logins.length !== before; }
export function expireNow(id) { const l = logins.find((x) => x.id === id); if (l) { l.expires = clock.now(); write(); } return Boolean(l); }
export function removeAgent(agentId) { logins = logins.filter((l) => l.agentId !== agentId); write(); }
// For the screen: everything except the locked data.
export const list = () => logins.map(({ id, agentId, site, savedAt, expires, uses }) => ({ id, agentId, site, savedAt, expires, uses, expired: clock.now() >= expires }));
