// The record of everything that happens. One "run" is one request, and it has steps.
// The live screen shows runs. Rule: no password, cookie, key or page text may ever enter a run.
import { randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA } from './config.js';
import { OUTCOMES } from './outcomes.js';

const KEEP = 200, KEEP_PICTURES = 20;
const file = join(DATA, 'runs.jsonl');
const listeners = new Set();
export const runs = new Map();          // id -> run, oldest first
export const pictures = new Map();      // run id -> what the browser saw. In memory only, because it shows names.

mkdirSync(DATA, { recursive: true });
if (existsSync(file)) {
  const lines = readFileSync(file, 'utf8').split('\n').filter(Boolean).slice(-KEEP);
  for (const line of lines) { try { const r = JSON.parse(line); runs.set(r.id, r); } catch { /* a half-written last line */ } }
  writeFileSync(file, [...runs.values()].map((r) => JSON.stringify(r) + '\n').join(''));
}

export const listen = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const tell = (type, data) => { for (const fn of listeners) fn(type, data); };
export const clearRuns = () => { runs.clear(); pictures.clear(); writeFileSync(file, ''); tell('cleared', {}); };

export function savePicture(run, jpeg) {
  pictures.set(run.id, jpeg);
  run.data.picture = true;
  if (pictures.size > KEEP_PICTURES) pictures.delete(pictures.keys().next().value);
}

// kind: "read" (an agent's question), "sign-in" (the person's side) or "wait" (the agent waits for a sign-in)
export class Run {
  constructor(kind, agent, title) {
    this.data = { id: randomUUID(), kind, agent, title, state: 'working', startedAt: Date.now(), endedAt: null, steps: [], broke: null, answer: null, facts: {} };
    runs.set(this.data.id, this.data);
    if (runs.size > KEEP) runs.delete(runs.keys().next().value);
    this.show();
  }
  get id() { return this.data.id; }
  show() { tell('run', this.data); }

  // Starts a step. The step before it is finished now.
  step(stage, title, detail = '') {
    this.finishStep('done');
    this.data.steps.push({ stage, title, detail, state: 'working', at: Date.now(), ms: null });
    this.show();
  }
  note(detail) { this.data.steps.at(-1).detail = detail; this.show(); }
  finishStep(state) {
    const last = this.data.steps.at(-1);
    if (last && last.ms === null) Object.assign(last, { state, ms: Date.now() - last.at });
  }

  // Ends the run. With a code from outcomes.js, the last step is where it broke.
  end(code, detail = '') {
    if (this.data.endedAt) return;
    const outcome = OUTCOMES[code];
    this.finishStep(outcome ? outcome.state : 'done');
    if (outcome) this.data.broke = { code, stage: this.data.steps.at(-1)?.stage, what: outcome.what, why: detail ? `${detail} ${outcome.why}` : outcome.why, next: outcome.next };
    this.data.state = outcome?.state ?? 'done';
    this.data.endedAt = Date.now();
    appendFileSync(file, JSON.stringify(this.data) + '\n');
    this.show();
  }
}
