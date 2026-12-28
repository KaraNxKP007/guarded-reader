// Small helpers for both pages. Text is always set as text, never as HTML, because some of it comes from outside.
export const $ = (id) => document.getElementById(id);
export function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attributes)) {
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== false) node.setAttribute(k, v);
  }
  node.append(...children.filter((c) => c !== undefined && c !== null && c !== false));
  return node;
}
export async function send(path, body = {}, method = 'POST') {
  const r = await fetch(path, { method, headers: { 'Content-Type': 'application/json' }, body: method === 'GET' ? undefined : JSON.stringify(body) });
  return { ok: r.ok, ...await r.json().catch(() => ({ error: 'Genkan did not answer.' })) };
}
export const passkey = window.SimpleWebAuthnBrowser;
export const door = (name, small) => el('li', { class: 'door', 'data-state': 'ahead' }, el('div', { class: 'frame' }, el('i'), el('i')), el('h3', {}, name), el('p', {}, small ?? '\u00a0'));
export const time = (ms) => (ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);
