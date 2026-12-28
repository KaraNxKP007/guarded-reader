// Runs every case five times, each time with a fresh start, and writes results/measure.json.
// Failed attempts count in every number. What was not measured is written as "unknown".
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { board, close, log, open, person, reset, signin, stats } from '../testing/world.js';
import { CASES } from '../testing/cases.js';

const ROUNDS = 5;
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const git = (command) => { try { return execSync(command, { cwd: new URL('../..', import.meta.url), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return 'unknown'; } };
const rows = CASES.map(([name]) => ({ case: name, correct: 0, attempts: 0, ms: [], browserSeconds: 0, signInRequests: 0, loginAttempts: 0, userActions: 0, writesReachingSite: 0, modelTokens: 'unknown' }));

await open();
for (let round = 0; round < ROUNDS; round++) {
  for (const [i, [name, run]] of CASES.entries()) {
    reset();
    log.clearRuns();
    person.actions = 0;
    const row = rows[i], started = performance.now();
    row.attempts++;
    try { await run(); row.correct++; } catch (e) { console.error(`round ${round + 1}, ${name}: ${e.message}`); }
    row.ms.push(Math.round(performance.now() - started));
    row.browserSeconds += [...log.runs.values()].reduce((sum, r) => sum + (r.facts.browserMs ?? 0), 0) / 1000;
    row.signInRequests += signin.requests.size;
    row.loginAttempts += stats.loginAttempts;
    row.userActions += person.actions;
    row.writesReachingSite += board.writes;
  }
}
await close();

const cases = rows.map(({ ms, ...row }) => ({ ...row, browserSeconds: Number(row.browserSeconds.toFixed(1)), medianMs: median(ms) }));
const report = { date: new Date().toISOString().slice(0, 10), commit: git('git rev-parse --short HEAD'), uncommittedChanges: git('git status --porcelain -- src gateway/src gateway/site gateway/web gateway/testing') !== '', system: `${process.platform}, Node.js ${process.versions.node}`, rounds: ROUNDS, cases };
writeFileSync(new URL('../results/measure.json', import.meta.url), JSON.stringify(report, null, 1) + '\n');
console.table(cases.map((c) => ({ case: c.case, correct: `${c.correct}/${c.attempts}`, 'median ms': c.medianMs, 'browser s': c.browserSeconds, 'sign-ins asked': c.signInRequests, writes: c.writesReachingSite })));
process.exitCode = cases.every((c) => c.correct === c.attempts && c.writesReachingSite === 0) ? 0 : 1;
