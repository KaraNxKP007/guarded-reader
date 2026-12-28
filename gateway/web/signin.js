// The private sign-in page: approve with a passkey, then type the login. The AI agent never sees this page.
import { $, door, passkey, send } from './tools.js';

const base = location.pathname.replace(/\/$/, '');
const info = await (await fetch(base + '/info')).json();
const names = ['Link', 'Passkey', 'Your login', 'Saved'];
$('doors').append(...names.map((n) => door(n)));
$('agent').textContent = info.agent;
$('site').textContent = `${info.site}, ${info.origin}${info.mock ? ' (our mock site)' : ''}`;

const FAILED = {
  wrong_password: 'The website did not accept this login. Genkan tried once and saved nothing.',
  needs_code: 'The website asked for a one-time code. Genkan cannot do that yet, so it stopped and saved nothing.',
  login_page_changed: 'The login page looks different from what Genkan knows. Your password was not sent.',
  too_slow: 'The website did not answer in time. Nothing was saved.',
  unreachable: 'The website could not be opened. Nothing was saved.',
};
// state: [title, text, state of each door]
const VIEWS = {
  waiting: ['An agent wants to read a website for you', '', ['done', 'needs-you', 'ahead', 'ahead']],
  approved: [`Sign in to ${info.site}`, 'You approved. The agent does not see what you type here.', ['done', 'done', 'needs-you', 'ahead']],
  busy: ['Signing in', 'Genkan is typing your login into the website.', ['done', 'done', 'working', 'ahead']],
  done: ['You are signed in', 'You can close this page and go back to your agent.', ['done', 'done', 'done', 'done']],
  refused: ['You refused', 'The agent gets nothing. No page was opened.', ['done', 'stopped', 'ahead', 'ahead']],
  expired: ['This link is too old', 'A link works for 10 minutes. Ask your agent again to get a new one.', ['stopped', 'ahead', 'ahead', 'ahead']],
  failed: ['The sign-in did not work', '', ['done', 'done', 'stopped', 'ahead']],
  elsewhere: ['This request is open in another tab', 'Go on there, or ask your agent again.', ['done', 'done', 'ahead', 'ahead']],
};
function show(state, code = info.code) {
  const [title, text, doors] = VIEWS[state];
  $('title').textContent = title;
  $('text').textContent = state === 'failed' ? `${FAILED[code] ?? 'Nothing was saved.'} Ask your agent again to get a new link.` : text;
  $('ask').hidden = state !== 'waiting';
  $('login').hidden = state !== 'approved';
  doors.forEach((d, i) => { $('doors').children[i].dataset.state = d; });
  $('say').textContent = '';
  document.body.dataset.state = state;
}
show(info.state);

const ends = Date.now() + info.msLeft;
const tick = setInterval(() => {
  const left = Math.max(0, ends - Date.now()), s = Math.floor(left / 1000);
  $('left').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  if (!left) { clearInterval(tick); if (['waiting', 'approved'].includes(document.body.dataset.state)) show('expired'); }
}, 250);

$('refuse').onclick = async () => { const r = await send(base + '/refuse'); show(r.state, r.code); };
$('approve').onclick = async () => {
  $('say').textContent = '';
  const options = await send(base + '/passkey/options');
  if (!options.ok) return options.state ? show(options.state, options.code) : void ($('say').textContent = options.error);
  let result;
  try { result = await send(base + '/passkey', await passkey.startAuthentication({ optionsJSON: options })); } catch { return void ($('say').textContent = 'The passkey was cancelled. You can try again.'); }
  if (!result.ok) return result.state ? show(result.state, result.code) : void ($('say').textContent = result.error);
  show('approved');
  $('practice').hidden = !result.practice;
  $('practice').onclick = () => { $('email').value = result.practice.email; $('password').value = result.practice.password; };
  $('email').focus();
};
$('login').onsubmit = async (e) => {
  e.preventDefault();
  const login = { email: $('email').value, password: $('password').value };
  $('login').reset();
  show('busy');
  const r = await send(base + '/login', login);
  r.state ? show(r.state, r.code) : ($('say').textContent = r.error);
};
