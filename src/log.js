// One line per call: time, host, decision, reason. Never the page text or the full address,
// because an address can contain a token.
import { appendFileSync, mkdirSync } from 'node:fs';

const folder = new URL('../logs/', import.meta.url);

export function logCall(address, { status, reason }, write = toFile) {
  let host = 'unknown';
  try { host = new URL(address).hostname || 'none'; } catch {}
  write(JSON.stringify({ time: new Date().toISOString(), host, decision: status, reason: reason ?? 'page was read' }));
}

function toFile(line) {
  mkdirSync(folder, { recursive: true });
  appendFileSync(new URL('calls.jsonl', folder), line + '\n');
}
