// The person's side: a private page where they approve one request with a passkey and sign in.
// The AI agent gets only the link and, later, the word "done". It never sees this page's traffic.
import express from 'express';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { clock, limits, ORIGIN, ROOM_BOARD as SITE } from './config.js';
import { Run } from './log.js';
import { askPasskey, checkPasskey, cookie, hasOwner } from './owner.js';
import { exists } from './agents.js';
import { signIn } from './site-browser.js';
import { save } from './vault.js';
import { board } from '../site/room-board.js';

export const requests = new Map();
const OPEN_STATES = ['waiting', 'approved'];      // states in which a link can still run out

// One open link per agent. Asking twice does not bother the person twice.
export function requestFor(agent) {
  sweep();
  const open = [...requests.values()].find((r) => r.agent.id === agent.id && r.state === 'waiting');
  if (open) return open;
  const id = randomBytes(18).toString('base64url');
  const r = { id, agent: { id: agent.id, name: agent.name }, state: 'waiting', expires: clock.now() + limits.request, url: `${ORIGIN}/signin/${id}` };
  requests.set(id, r);
  return r;
}

const runOf = (r) => r.run ??= new Run('sign-in', r.agent, 'You sign in to ' + SITE.name);
function end(r, state, code, detail) {
  r.state = state;
  r.code = code;
  r.challenge = r.ticket = undefined;
  runOf(r).end(code, detail);
}
export function sweep() {
  for (const r of requests.values()) {
    if (OPEN_STATES.includes(r.state) && clock.now() >= r.expires) {
      if (!r.run) runOf(r).step('link', 'The sign-in link was never opened');
      end(r, 'expired', 'link_expired');
    }
    if (clock.now() > r.expires + limits.request) requests.delete(r.id);
  }
}

export const signInRoutes = express.Router();
signInRoutes.param('id', (req, res, next, id) => {
  sweep();
  req.request = requests.get(id);
  if (!req.request) return res.status(404).send('This sign-in link does not exist, or it is too old.');
  res.setHeader('Cache-Control', 'no-store');
  next();
});
const only = (state) => (req, res, next) => (req.request.state === state ? next() : res.status(409).json({ state: req.request.state, code: req.request.code }));
// After the passkey, only the browser that approved may go on.
const ticket = (req, res, next) => (req.request.ticket && cookie(req, 'ticket') === req.request.ticket ? next() : res.status(403).json({ error: 'Approve with your passkey first.' }));

signInRoutes.get('/:id', (req, res) => res.sendFile(fileURLToPath(new URL('../web/signin.html', import.meta.url)), { dotfiles: 'allow' }));
signInRoutes.get('/:id/info', (req, res) => {
  const r = req.request;
  if (!r.run && r.state === 'waiting') runOf(r).step('link', 'You opened the sign-in link', `Asked by ${r.agent.name}`);
  res.json({ state: r.state === 'approved' && cookie(req, 'ticket') !== r.ticket ? 'elsewhere' : r.state, code: r.code, agent: r.agent.name, site: SITE.name, origin: SITE.origin, mock: SITE.mock, msLeft: Math.max(0, r.expires - clock.now()), ready: hasOwner() });
});
signInRoutes.post('/:id/refuse', only('waiting'), (req, res) => {
  runOf(req.request).step('passkey', 'You pressed Refuse');
  end(req.request, 'refused', 'you_refused');
  res.json({ state: 'refused' });
});
signInRoutes.post('/:id/passkey/options', only('waiting'), async (req, res) => {
  if (!hasOwner()) return res.status(400).json({ error: 'Set up Genkan first. The setup link is in the terminal.' });
  const options = await askPasskey();
  req.request.challenge = options.challenge;
  res.json(options);
});
signInRoutes.post('/:id/passkey', only('waiting'), async (req, res) => {
  const r = req.request, challenge = r.challenge;
  r.challenge = undefined;                       // each challenge works once
  if (!await checkPasskey(req.body, challenge)) return res.status(403).json({ error: 'This passkey was not accepted.' });
  if (r.state !== 'waiting') return res.status(409).json({ state: r.state });
  r.state = 'approved';
  r.ticket = randomBytes(18).toString('base64url');
  runOf(r).step('passkey', 'You approved with your passkey', 'Your device confirmed that it is you');
  res.setHeader('Set-Cookie', `ticket=${r.ticket}; HttpOnly; SameSite=Strict; Path=/signin/${r.id}`);
  // Only for our own mock site: the page may offer to fill in the practice account.
  res.json({ state: 'approved', practice: SITE.mock ? board.account : undefined });
});
signInRoutes.post('/:id/login', only('approved'), ticket, async (req, res) => {
  const r = req.request, run = runOf(r);
  r.state = 'busy';                              // a second click cannot send the login twice
  run.step('password', 'You typed your login', 'Kept in memory for a moment, never stored, never sent to the agent');
  run.step('site', `Genkan signs in to ${SITE.name}`, 'One attempt only');
  const result = await signIn(String(req.body.email ?? ''), String(req.body.password ?? ''));
  Object.assign(run.data.facts, result.facts);
  if (result.problem) end(r, 'failed', result.problem, result.detail);
  else if (!exists(r.agent.id)) end(r, 'failed', 'revoked');      // the agent was removed while signing in
  else {
    save(r.agent.id, SITE.id, result.cookies);
    run.step('saved', 'The login is locked and saved', `Only for ${r.agent.name}, for 7 days at most`);
    end(r, 'done');
  }
  res.json({ state: r.state, code: r.code });
});
