// The live screen: opens with a passkey, then listens to Genkan and shows every request as it happens.
import { $, door, el, passkey, send, time } from './tools.js';
import { showAgents, showLab } from './pages.js';

const STAGES = {
  read: { rules: 'Rules', login: 'Login', browser: 'Browser', check: 'Page check', answer: 'Answer' },
  'sign-in': { link: 'Link', passkey: 'Passkey', password: 'Your login', site: 'Website', saved: 'Saved' },
  wait: { login: 'Waiting for you' },
};
const runs = new Map();
let chosen = null, following = true, shown = 0, drawn = null, timer;

// ---------- one request ----------
function show(id, live) {
  chosen = id;
  const run = runs.get(id);
  // A live request plays door by door, or it would be over before you can see it. The times shown are the real ones.
  if (!live) shown = run ? run.steps.length : 0;
  else if (drawn !== id) shown = 1;
  clearTimeout(timer);
  draw();
  if (run && shown < run.steps.length) timer = setTimeout(() => { shown++; show(id, live); }, 420);
}

function draw() {
  const run = runs.get(chosen);
  $('follow').hidden = following;
  if (!run) return drawEmpty();
  const names = STAGES[run.kind], steps = run.steps.slice(0, shown), all = shown >= run.steps.length;
  if (drawn !== run.id) { $('doors').replaceChildren(...Object.values(names).map((n) => door(n))); drawn = run.id; void $('doors').offsetWidth; }
  Object.keys(names).forEach((stage, i) => {
    const step = steps.findLast((s) => s.stage === stage), node = $('doors').children[i];
    node.dataset.state = step ? (step === steps.at(-1) && !all ? 'working' : step.state) : 'ahead';
    node.querySelector('p').textContent = step?.ms != null ? time(step.ms) : '\u00a0';
  });

  const over = all && run.endedAt;
  $('asked').textContent = `${run.agent.name}: ${run.title}`;
  $('headline').textContent = !over ? (steps.at(-1)?.title ?? 'Starting') : run.broke ? run.broke.what : { read: finding(run), 'sign-in': 'Signed in, and the login is saved', wait: run.answer?.status === 'signed_in' ? 'You signed in. The agent goes on' : 'The agent is still waiting for you' }[run.kind];
  $('why').textContent = over && run.broke ? `Stopped at “${names[run.broke.stage]}”. ${run.broke.why}` : over ? `Finished in ${time(run.endedAt - run.startedAt)}.` : steps.at(-1)?.detail ?? '';
  if (over && run.broke?.code === 'some_rooms_unclear') $('why').textContent = run.broke.why;
  $('next').textContent = over && run.broke ? run.broke.next : '';
  const f = run.facts, facts = [];
  if (over && f.browserMs) facts.push(['browser time', time(f.browserMs)]);
  if (over && run.kind === 'read') facts.push(['new sign-in requests', f.newPrompt ? 1 : 0]);
  if (over && f.blockedWrites !== undefined) facts.push(['blocked attempts to send', f.blockedWrites]);
  $('facts').replaceChildren(...facts.map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, String(v)))));

  $('steps').replaceChildren(...steps.map((s) => el('li', { 'data-state': s.state }, el('span', { class: 'sign', 'data-state': s.state }), el('b', {}, s.title), el('time', {}, `${clock(s.at)}  ${s.ms == null ? '' : time(s.ms)}`), s.detail && el('small', {}, s.detail))),
    ...(over && run.broke ? [el('li', { 'data-state': run.state }, el('span', { class: 'sign', 'data-state': run.state }), el('b', {}, run.broke.what), el('time', {}, clock(run.endedAt)), el('small', {}, run.broke.next))] : []));
  drawSees(run, over);
}
function finding({ answer }) {
  if (!answer?.rooms) return 'The page was read';
  return `${answer.rooms.filter((r) => r.free?.length).length} of ${answer.rooms.length} rooms have free time`;
}
// The answer as the agent got it, with each room on one line.
const asText = (answer) => JSON.stringify(answer, (k, v) => (k === 'rooms' ? v.map((r) => JSON.stringify(r)) : v), 1).replace(/"(\{.*\})"/g, (_, room) => room.replaceAll('\\"', '"'));
const clock = (ms) => new Date(ms).toLocaleTimeString([], { hour12: false });

let seesKey;
function drawSees(run, over) {
  const key = `${run.id} ${Boolean(over)}`;
  if (key === seesKey) return;                    // do not load the picture again and again
  seesKey = key;
  const picture = over && run.picture && el('img', { src: `/api/runs/${run.id}/picture`, alt: 'The page as the browser saw it', onerror: (e) => { e.target.replaceWith(el('p', { class: 'quiet' }, 'The picture is gone. Genkan keeps only the last 20, and only until it stops.')); } });
  $('sees').replaceChildren(
    run.kind === 'read' && el('div', {}, el('h3', {}, 'What the browser saw (only you can see this)'), picture || el('p', { class: 'quiet' }, over ? 'No page was opened for you to see.' : 'Nothing yet.')),
    over && run.answer ? el('div', {}, el('h3', {}, `What ${run.agent.name} received`), el('pre', {}, asText(run.answer))) : el('p', { class: 'quiet' }, run.kind === 'sign-in' ? 'The agent sees nothing of this. Genkan does not record what you typed.' : ''));
}

function drawEmpty() {
  drawn = seesKey = null;
  $('asked').textContent = 'Ready';
  $('headline').textContent = 'Nobody is at the door';
  $('why').textContent = 'Connect an agent on the Agents page and ask it: “Which meeting rooms are free tomorrow?”';
  $('next').textContent = '';
  $('facts').replaceChildren();
  $('steps').replaceChildren(el('li', {}, el('span'), el('span', { class: 'quiet' }, 'Every step of a request appears here, with its time.')));
  $('sees').replaceChildren(el('p', { class: 'quiet' }, 'Here you compare the page that the browser saw with the answer that the agent received.'));
  $('doors').replaceChildren(...Object.values(STAGES.read).map((n) => door(n)));
}

function drawList() {
  $('runs').replaceChildren(...[...runs.values()].reverse().map((r) => el('li', {}, el('button', { 'aria-pressed': String(r.id === chosen), onclick: () => { following = false; show(r.id, false); drawList(); } },
    el('span', { class: 'sign', 'data-state': r.state }), el('b', {}, r.title), el('small', {}, `${clock(r.startedAt)}  ${r.broke?.what ?? (r.state === 'working' ? 'Working' : 'Done')}`)))));
}

// ---------- the connection to Genkan ----------
async function enter() {
  $('gate').hidden = true;
  $('app').hidden = false;
  const before = await (await fetch('/api/runs')).json();
  for (const r of before) runs.set(r.id, r);
  show(before.at(-1)?.id ?? null, false);
  drawList();
  const stream = new EventSource('/api/stream');
  stream.addEventListener('run', ({ data }) => {
    const run = JSON.parse(data), isNew = !runs.has(run.id);
    runs.set(run.id, run);
    // The newest request takes the stage. A finished one does not come back.
    if (following && (isNew || run.id === chosen)) show(run.id, true);
    else if (run.id === chosen) show(run.id, false);
    drawList();
  });
  stream.addEventListener('state', ({ data }) => {
    const state = JSON.parse(data), last = state.agents.filter((a) => a.lastSeen).sort((a, b) => b.lastSeen - a.lastSeen)[0];
    $('now').textContent = last ? `${last.name}${last.program ? ` (${last.program})` : ''}, last seen ${clock(last.lastSeen)}` : 'No agent yet';
    $('now').dataset.on = last ? 'yes' : 'no';
    showAgents(state);
    showLab(state);
  });
  stream.addEventListener('cleared', () => { runs.clear(); show(null, false); drawList(); });
  stream.onerror = async () => {
    $('now').textContent = 'Genkan is not running';
    $('now').dataset.on = 'no';
    const me = await fetch('/api/me').then((r) => r.json()).catch(() => null);
    if (me && !me.isOwner) location.reload();       // Genkan was restarted: open the door again
  };
}

$('follow').onclick = () => { following = true; show([...runs.keys()].at(-1) ?? null, false); drawList(); };
for (const b of document.querySelectorAll('nav button')) b.onclick = () => {
  for (const x of document.querySelectorAll('nav button')) { x.toggleAttribute('aria-current', x === b); if (x === b) x.setAttribute('aria-current', 'page'); $(x.dataset.page).hidden = x !== b; }
};

// ---------- the front door ----------
const me = await (await fetch('/api/me')).json();
const code = new URLSearchParams(location.search).get('setup');
if (me.isOwner) enter();
else {
  $('gate').hidden = false;
  const first = !me.hasOwner;
  $('gate-title').textContent = first ? 'Welcome to Genkan' : 'Genkan';
  $('gate-text').textContent = !first ? 'This screen shows what your AI agents do. Only you may open it.' : code ? 'First, make this place yours. Your device creates a passkey and keeps it. Genkan stores only the public half.' : 'Genkan is not set up yet. Open the setup link that is printed in the terminal.';
  $('gate-button').textContent = first ? 'Create your passkey' : 'Open with your passkey';
  $('gate-button').hidden = first && !code;
  $('gate-button').onclick = async () => {
    $('gate-say').textContent = '';
    const options = await send(first ? '/api/setup/options' : '/api/login/options', { code });
    if (!options.ok) return void ($('gate-say').textContent = options.error);
    let result;
    try {
      const response = first ? await passkey.startRegistration({ optionsJSON: options }) : await passkey.startAuthentication({ optionsJSON: options });
      result = await send(first ? '/api/setup' : '/api/login', first ? { code, response } : response);
    } catch { return void ($('gate-say').textContent = 'The passkey was cancelled. Try again.'); }
    if (!result.ok) return void ($('gate-say').textContent = result.error);
    history.replaceState(null, '', '/');
    $('gate-door').dataset.state = 'done';
    setTimeout(enter, 380);
  };
}
