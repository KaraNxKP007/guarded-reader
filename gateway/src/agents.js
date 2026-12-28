// The AI agents that may connect. Each has its own key, and Genkan stores only a fingerprint of the key.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA } from './config.js';
import { tell } from './log.js';
import { removeAgent } from './vault.js';

const file = join(DATA, 'agents.json');
mkdirSync(DATA, { recursive: true });
let agents = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
const fingerprint = (key) => createHash('sha256').update(key).digest('hex');
const write = () => { writeFileSync(file, JSON.stringify(agents, null, 1), { mode: 0o600 }); tell('state', {}); };

// The key is returned once, here, and never again.
export function add(name) {
  const key = 'gk_' + randomBytes(24).toString('base64url');
  const agent = { id: randomUUID(), name, fingerprint: fingerprint(key), program: null, lastSeen: null, addedAt: Date.now() };
  agents.push(agent);
  write();
  return { id: agent.id, key };
}
export function remove(id) {
  agents = agents.filter((a) => a.id !== id);
  removeAgent(id);          // its saved logins go too
  write();
}
export const exists = (id) => agents.some((a) => a.id === id);

// Who is calling? Decided by the key, so an agent cannot claim to be another one.
export function fromRequest(req) {
  const key = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1];
  return key && agents.find((a) => a.fingerprint === fingerprint(key));
}
// "program" is what the client calls itself, for example "claude-code 2.1". It is shown, never trusted.
export function seen(agent, hello) {
  agent.lastSeen = Date.now();
  if (hello?.name) agent.program = `${hello.title ?? hello.name} ${hello.version ?? ''}`.trim().slice(0, 60);
  write();
}
export const list = () => agents.map(({ fingerprint: _, ...rest }) => rest);
