// Removes one protection at a time and checks that a test notices. It works on copies, never on your files.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url)), copies = join(root, '.break-it', 'gateway');

// name, file, text to find, text to put there, test file, start of the name of the test that must fail
const protections = [
  ['A gap is never "free"', 'rooms.js', '!busy.length || busy.some(', '[].some(', 'rooms', 'only the words'],
  ['The page must show the right day', 'rooms.js', 'shownDate !== date', 'false', 'rooms', 'a doubtful table'],
  ['Every announced room must be there', 'rooms.js', 'rooms.length !== Number(count)', 'false', 'rooms', 'a doubtful table'],
  ['An error page is not an empty schedule', 'site-browser.js', "if (!answer.ok()) return { problem: 'site_error', detail: `Status ${status}.`, status, picture };", '', 'journey', 'Server error'],
  ['A login belongs to one agent', 'vault.js', 'x.agentId === agentId && x.site === site', 'x.site === site', 'journey', 'Another agent'],
  ['The locked login is tied to its agent', 'vault.js', 'Buffer.from(`${agentId}|${site}`)', "Buffer.from('same')", 'doors', 'a login copied'],
  ['A saved login expires', 'vault.js', 'if (clock.now() >= l.expires)', 'if (false)', 'journey', 'Login older'],
  ['A login removed during a read stops the answer', 'tools.js', '!vault.stillThere(login.id)', 'false', 'journey', 'Login removed while'],
  ['The website\'s own sign-out is noticed', 'site-browser.js', "if (pathOf(page) === '/login') return { problem: 'signed_out', status, picture };", '', 'journey', 'The website ended'],
  ['A link expires', 'signin.js', 'clock.now() >= r.expires', 'false', 'journey', 'Nobody answers'],
  ['The passkey is checked', 'signin.js', '!await checkPasskey(req.body, challenge)', 'false', 'doors', 'having the link'],
  ['Only the browser that approved may go on', 'signin.js', "only('approved'), ticket,", "only('approved'),", 'doors', 'having the link'],
  ['Only the rooms page proves a login', 'site-browser.js', "pathOf(page) !== '/rooms'", 'false', 'journey', 'Wrong password'],
  ['The reading browser cannot send', '../../src/browser.js', "route.request().method() === 'GET' || maySend(route.request())", 'true', 'journey', 'A page that tries'],
  ['The screen needs the passkey', 'api.js', 'owner.isOwner(req) ? next()', 'true ? next()', 'doors', 'the live screen'],
  ['Only one owner', 'owner.js', 'if (passkey || code !== setupCode) return null;', 'if (code !== setupCode) return null;', 'doors', 'nobody can register'],
  ['Other websites are turned away', 'server.js', 'req.headers.origin && req.headers.origin !== ORIGIN', 'false', 'doors', 'another website'],
  ['The sign-in link stays out of the log', 'tools.js', "k === 'sign_in_url' || ", '', 'journey', ''],
];

const escape = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function runTests(at, file, name) {
  return new Promise((done) => {
    const child = spawn(process.execPath, ['--test', '--test-timeout=60000', '--test-reporter=tap', ...(name ? [`--test-name-pattern=^${escape(name)}`] : []), `gateway/test/${file}.test.js`], { cwd: at });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.on('close', () => done({ passed: Number(/^# pass (\d+)/m.exec(out)?.[1]), failed: Number(/^# fail (\d+)/m.exec(out)?.[1]) }));
  });
}
function copy(name) {
  const at = join(copies, name);
  mkdirSync(at, { recursive: true });
  for (const part of ['src', 'package.json']) cpSync(join(root, part), join(at, part), { recursive: true });
  for (const part of ['src', 'site', 'web', 'test', 'testing', 'start.js', 'bridge.js']) cpSync(join(root, 'gateway', part), join(at, 'gateway', part), { recursive: true });
  return at;
}

rmSync(copies, { recursive: true, force: true });
// First everything must pass. Otherwise a failure would prove nothing.
const whole = copy('whole');
const before = await Promise.all(['rooms', 'journey', 'doors'].map((f) => runTests(whole, f)));
if (before.some((r) => r.failed !== 0 || !r.passed)) throw new Error('A test fails before anything is removed. Run "npm run gateway:test" first.');

const results = [], waiting = protections.map((p, i) => [i, ...p]);
await Promise.all([1, 2, 3].map(async () => {
  for (let next; (next = waiting.shift());) {
    const [i, name, file, find, replacement, testFile, testName] = next, at = copy(String(i)), path = join(at, 'gateway', 'src', file);
    const text = readFileSync(path, 'utf8');
    if (text.split(find).length !== 2) throw new Error(`"${name}": the text to remove was not found exactly once in ${file}`);
    writeFileSync(path, text.replace(find, () => replacement));
    const { failed, passed } = await runTests(at, testFile, testName);
    const caught = failed > 0;
    if (!caught && !passed) throw new Error(`"${name}": its test did not run`);
    results[i] = { protection: name, caught };
    console.log(`${caught ? 'caught    ' : 'NOT CAUGHT'}  ${name}`);
  }
}));
rmSync(copies, { recursive: true, force: true });
writeFileSync(new URL('../results/break-it.json', import.meta.url), JSON.stringify(results, null, 1) + '\n');
const caught = results.filter((r) => r.caught).length;
console.log(`\n${caught} of ${results.length} removed protections were caught.`);
process.exitCode = caught === results.length ? 0 : 1;
