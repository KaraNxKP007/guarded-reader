// Step 7: removes one protection at a time and checks that a test notices.
// It works on a copy in .break-it/, so your own files are never changed.
import { cpSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const copy = join(root, '.break-it');

// name, file, text to find, text to put there, test file, the test that must fail
const protections = [
  ['Approved list', 'request-check.js', '!sites.includes(url.hostname)', 'false', 'step2-request', 'step 2: refuses https://not-approved.example'],
  ['Only https', 'request-check.js', "url.protocol !== 'https:'", 'false', 'step2-request', 'step 2: refuses file:///etc/passwd'],
  ['No private addresses', 'request-check.js', 'found.some(({ address }) => isPrivate(address))', 'false', 'step2-request', 'step 2: an approved site that points to a private address is refused'],
  ['The gate checks every connection', 'gate.js', 'const check = checkUrl(`https://${req.url}`, { sites });', 'const u = new URL(`https://${req.url}`); const check = { ok: true, url: u, host: u.hostname };', 'step2-request', 'step 2: the gate itself refuses tunnels to anywhere else'],
  ['GET only', 'browser.js', "route.request().method() === 'GET'", 'true', 'step3-read-only', 'step 3: a page that sends a form by itself changes nothing'],
  ['No pop-ups', 'browser.js', "'--block-new-web-contents',", '', 'step3-read-only', 'step 3: a pop-up never opens and changes nothing'],
  ['No shared workers', 'browser.js', "'--disable-shared-workers',", '', 'step3-read-only', 'step 3: a shared worker cannot send anything'],
  ['No service workers', 'browser.js', 'await context.addInitScript(removeServiceWorkers);', '', 'step3-read-only', 'step 3: a service worker cannot send anything'],
  ['No live connections', 'browser.js', "await context.routeWebSocket('**/*', (socket) => socket.close());", '', 'step3-read-only', 'step 3: a live connection (WebSocket) never reaches the site'],
  ['Time limit', 'reader.js', 'setTimeout(done, timeout,', 'setTimeout(done, timeout + 4000,', 'step3-read-only', 'step 3: gives up on a page that never answers'],
  ['Stop at 401, 402, 403 and 429', 'block-check.js', '=> statusReasons[status]', '=> undefined', 'step4-blocks', 'step 4: stops at /status/403'],
  ['Stop at a CAPTCHA', 'block-check.js', 'await page.locator(captcha).count()', 'false', 'step4-blocks', 'step 4: stops at /captcha'],
  ['Stop at a login page', 'block-check.js', "await page.locator('input[type=\"password\"]:visible').count()", 'false', 'step4-blocks', 'step 4: stops at /members'],
  ['Stop at a sign-in address', 'block-check.js', '.test(new URL(page.url()).pathname)', '.test("")', 'step4-blocks', 'step 4: stops at /sign-in'],
  ['Stop at a paywall', 'block-check.js', 'facts.some(', '[].some(', 'step4-blocks', 'step 4: stops at /paywall'],
  ['Follow robots.txt', 'reader.js', '!robotsAllows(await answer.text(), pathname + search)', 'false', 'step4-blocks', 'step 4: a page that robots.txt forbids is never opened'],
  ['Hide emails', 'output-check.js', ".replace(email, '[email hidden]')", '', 'step5-output', 'step 5: hides an email that sits on the cutting line'],
  ['Hide tokens in links', 'output-check.js', ".replace(secretInLink, '$1[hidden]')", '', 'step5-output', 'step 5: hides emails, tokens and cookies, and keeps the page text in its own field'],
  ['Limit the size', 'output-check.js', 'clean.slice(0, MAX_CHARACTERS)', 'clean', 'step5-output', 'step 5: cuts a long page and says so'],
  ['Log only the host', 'log.js', "new URL(address).hostname || 'none'", 'address', 'step6-mcp', 'step 6: the log has time, host, decision and reason, and nothing from the page or the full address'],
];

function freshCopy() {
  rmSync(copy, { recursive: true, force: true });
  mkdirSync(copy);
  for (const part of ['src', 'test', 'test-site', 'package.json']) cpSync(join(root, part), join(copy, part), { recursive: true });
}

// Runs one test by its exact name and returns 'ok', 'not ok' or undefined (the test did not run).
function runTest(testFile, testName) {
  const pattern = `^${testName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`;
  const { stdout } = spawnSync(process.execPath, ['--test', '--test-timeout=8000', '--test-reporter=tap',
    `--test-name-pattern=${pattern}`, `test/${testFile}.test.js`], { cwd: copy, encoding: 'utf8' });
  return stdout.split('\n').find((line) => line.endsWith(` - ${testName}`) && /^(not )?ok /.test(line))?.match(/^(not )?ok/)[0];
}

const results = [];
for (const [name, file, find, replacement, testFile, testName] of protections) {
  freshCopy();
  // The test must pass first. Otherwise a failure would prove nothing.
  if (runTest(testFile, testName) !== 'ok') throw new Error(`"${testName}" fails before anything is removed. Run "npm test" first.`);
  const path = join(copy, 'src', file);
  const before = readFileSync(path, 'utf8');
  if (before.split(find).length !== 2) throw new Error(`"${name}": the text to remove was not found exactly once in ${file}`);
  writeFileSync(path, before.replace(find, () => replacement));
  const caught = runTest(testFile, testName) === 'not ok';
  results.push({ protection: name, caught, test: testName });
  console.log(`${caught ? 'caught    ' : 'NOT CAUGHT'}  ${name.padEnd(34)} ${testName}`);
}
rmSync(copy, { recursive: true, force: true });
mkdirSync(join(root, 'results'), { recursive: true });
writeFileSync(join(root, 'results', 'break-it.json'), JSON.stringify(results, null, 2) + '\n');
const caught = results.filter((r) => r.caught).length;
console.log(`\n${caught} of ${results.length} removed protections were caught.`);
process.exitCode = caught === results.length ? 0 : 1;
