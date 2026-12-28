// The Agents page and the Test lab page.
import { $, el, send } from './tools.js';

const date = (ms) => new Date(ms).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });

export function showAgents({ agents, logins, sites }) {
  $('agent-list').replaceChildren(...(agents.length ? agents.map((a) => {
    const login = logins.find((l) => l.agentId === a.id);
    return el('li', {},
      el('div', {}, el('h3', {}, a.name), el('small', {}, a.lastSeen ? `${a.program ?? 'Program unknown'}, last seen ${date(a.lastSeen)}` : 'Never connected'),
        el('small', {}, !login ? 'No saved login' : login.expired ? 'Its Room Board login has expired' : `Room Board login until ${date(login.expires)}, used ${login.uses} times`)),
      el('div', { class: 'acts' },
        login && el('button', { class: 'small', onclick: () => send(`/api/logins/${login.id}/revoke`) }, 'Remove login'),
        login && !login.expired && el('button', { class: 'small', onclick: () => send(`/api/logins/${login.id}/expire`) }, 'Let it expire now'),
        el('button', { class: 'small danger', onclick: () => send(`/api/agents/${a.id}`, {}, 'DELETE') }, 'Remove agent')));
  }) : [el('li', {}, el('p', {}, 'No agent is connected yet. Create a key to connect the first one.'))]));
  $('site-list').replaceChildren(...sites.map((s) => el('li', {}, el('div', {}, el('h3', {}, s.name), el('small', {}, s.address)), el('small', {}, `${s.mock ? 'Our mock site' : 'Real site'}, ${s.login ? 'needs your sign-in' : 'public pages only'}`))));
}

$('add').onsubmit = async (e) => {
  e.preventDefault();
  const made = await send('/api/agents', { name: $('agent-name').value });
  $('key').hidden = !made.ok;
  $('key-hint').textContent = made.ok ? 'Then ask your agent: “Which meeting rooms are free tomorrow?”' : made.error;
  if (made.ok) { $('cmd-code').textContent = made.claudeCode; $('cmd-desktop').textContent = made.claudeDesktop; }
};
for (const b of document.querySelectorAll('[data-copy]')) b.onclick = async () => {
  await navigator.clipboard.writeText($(b.dataset.copy).textContent);
  b.textContent = 'Copied';
  setTimeout(() => { b.textContent = 'Copy'; }, 1500);
};

export function showLab({ lab }) {
  $('faults').replaceChildren(...lab.faults.map((f) => el('li', {}, el('button', { 'aria-pressed': String(f.id === lab.fault), onclick: () => send('/api/lab', { fault: f.id }) }, f.name, el('span', {}, f.expect)))));
  $('writes').textContent = lab.writes;
  $('attempts').textContent = lab.loginAttempts;
  $('account').textContent = `${lab.account.email}\n${lab.account.password}`;
}
$('sign-out').onclick = async () => {
  await send('/api/lab', { signOutEveryone: true });
  $('sign-out').textContent = 'Done. Everyone is signed out';
  setTimeout(() => { $('sign-out').textContent = 'Sign everyone out'; }, 2000);
};
