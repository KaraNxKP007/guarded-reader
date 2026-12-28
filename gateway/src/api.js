// What the live screen can ask for. Everything here needs the owner's passkey.
import express from 'express';
import { fileURLToPath } from 'node:url';
import * as agents from './agents.js';
import { ORIGIN, ROOM_BOARD } from './config.js';
import { approvedSites } from '../../src/approved-sites.js';
import { board, FAULTS } from '../site/room-board.js';
import { clearRuns, listen, pictures, runs, tell } from './log.js';
import * as owner from './owner.js';
import { stats } from './site-browser.js';
import * as vault from './vault.js';

export const api = express.Router();
api.use((_, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });

// ---------- open to everyone: becoming the owner, and proving it ----------
let loginChallenge;
api.get('/me', (req, res) => res.json({ hasOwner: owner.hasOwner(), isOwner: owner.isOwner(req) }));
api.post('/setup/options', async (req, res) => {
  const options = await owner.setupOptions(req.body.code);
  options ? res.json(options) : res.status(403).json({ error: 'This setup link does not work. Use the newest one from the terminal.' });
});
api.post('/setup', async (req, res) => {
  if (!await owner.setup(req.body.code, req.body.response).catch(() => false)) return res.status(403).json({ error: 'The passkey could not be registered.' });
  owner.openScreen(res);
  res.json({ ok: true });
});
api.post('/login/options', async (_, res) => {
  if (!owner.hasOwner()) return res.status(400).json({ error: 'Set up Genkan first. The setup link is in the terminal.' });
  const options = await owner.askPasskey();
  loginChallenge = options.challenge;
  res.json(options);
});
api.post('/login', async (req, res) => {
  const challenge = loginChallenge;
  loginChallenge = undefined;
  if (!await owner.checkPasskey(req.body, challenge)) return res.status(403).json({ error: 'This passkey was not accepted.' });
  owner.openScreen(res);
  res.json({ ok: true });
});

// ---------- only for the owner ----------
api.use((req, res, next) => (owner.isOwner(req) ? next() : res.status(401).json({ error: 'Sign in with your passkey.' })));

const state = () => ({
  agents: agents.list(), logins: vault.list(),
  sites: [{ name: ROOM_BOARD.name, address: ROOM_BOARD.origin, login: true, mock: true }, ...approvedSites.map((s) => ({ name: s, address: 'https://' + s, login: false, mock: false }))],
  lab: { fault: board.fault, faults: FAULTS, writes: board.writes, loginAttempts: stats.loginAttempts, account: board.account },
});
api.get('/state', (_, res) => res.json(state()));
api.get('/runs', (_, res) => res.json([...runs.values()]));
api.get('/runs/:id/picture', (req, res) => {
  const jpeg = pictures.get(req.params.id);
  jpeg ? res.type('jpeg').send(jpeg) : res.status(404).end();
});
api.get('/stream', (req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', Connection: 'keep-alive' });
  const write = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify(type === 'state' ? state() : data)}\n\n`);
  write('state');
  const stop = listen(write), beat = setInterval(() => res.write(':\n\n'), 20_000);
  req.on('close', () => { stop(); clearInterval(beat); });
});

api.post('/agents', (req, res) => {
  const name = String(req.body.name ?? '').trim().slice(0, 40);
  if (!name) return res.status(400).json({ error: 'Give the agent a name.' });
  const { id, key } = agents.add(name);
  const bridge = fileURLToPath(new URL('../bridge.js', import.meta.url));
  res.json({
    id, key,
    claudeCode: `claude mcp add --transport http genkan ${ORIGIN}/mcp --header "Authorization: Bearer ${key}"`,
    claudeDesktop: JSON.stringify({ mcpServers: { genkan: { command: 'node', args: [bridge], env: { GENKAN_KEY: key } } } }, null, 2),
  });
});
api.delete('/agents/:id', (req, res) => { agents.remove(req.params.id); res.json({ ok: true }); });
api.post('/logins/:id/revoke', (req, res) => res.json({ ok: vault.remove(req.params.id) }));
api.post('/logins/:id/expire', (req, res) => res.json({ ok: vault.expireNow(req.params.id) }));
api.post('/runs/clear', (_, res) => { clearRuns(); res.json({ ok: true }); });

// The test lab: break our own mock website on purpose.
api.post('/lab', (req, res) => {
  if (req.body.signOutEveryone) board.signOutEveryone();
  else if (FAULTS.some((f) => f.id === req.body.fault)) board.fault = req.body.fault;
  else return res.status(400).json({ error: 'Unknown fault.' });
  tell('state', {});
  res.json({ ok: true });
});
