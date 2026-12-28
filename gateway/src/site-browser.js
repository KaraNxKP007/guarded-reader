// Works on the website with a real Chromium. Two jobs: sign in once, and read with a saved login.
// It reuses the guarded reader's browser and gate, so the same protections apply.
import { startGate } from '../../src/gate.js';
import { openTab } from '../../src/browser.js';
import { statusBlock } from '../../src/block-check.js';
import { limits, ROOM_BOARD as SITE } from './config.js';
import { copyTable } from './rooms.js';

export const stats = { loginAttempts: 0 };
// The browser may reach this one site and nothing else.
const rules = { allowTestSite: true, testOrigin: SITE.origin, sites: [] };

async function withTab(options, work) {
  const started = Date.now(), facts = { blockedWrites: 0, browserMs: 0 };
  let gate, tab, timer;
  const tooSlow = new Promise((done) => { timer = setTimeout(done, limits.read, { problem: 'too_slow' }); });
  const job = (async () => {
    gate = await startGate(rules);
    tab = await openTab(gate.address, options);
    tab.context.on('request', (r) => { if (r.method() !== 'GET' && !options.maySend?.(r)) facts.blockedWrites++; });
    return work(tab.page, tab.context);
  })().catch((e) => { if (!/net::|closed|Timeout/.test(e.message)) console.error(e); return { problem: 'unreachable' }; });
  const result = await Promise.race([job, tooSlow]);
  clearTimeout(timer);
  const cleanUp = () => { gate?.close(); return tab?.context.close().catch(() => {}); };   // the gate first, so nothing slips out
  cleanUp();
  job.then(cleanUp);
  facts.browserMs = Date.now() - started;
  return { ...result, facts };
}

const pathOf = (page) => new URL(page.url()).pathname;

// Types the login into the website, once. Returns { cookies } or { problem }.
export function signIn(email, password) {
  // The only thing this tab may send is the login form itself.
  const maySend = (r) => r.method() === 'POST' && r.url() === SITE.origin + '/login';
  return withTab({ maySend }, async (page, context) => {
    const answer = await page.goto(SITE.origin + '/login');
    if (!answer.ok()) return { problem: 'site_error', detail: `Status ${answer.status()}.` };
    const parts = [page.locator('input[type="email"]:visible'), page.locator('input[type="password"]:visible'), page.locator('form button:visible')];
    for (const part of parts) if (await part.count() !== 1) return { problem: 'login_page_changed' };
    await parts[0].fill(email);
    await parts[1].fill(password);
    stats.loginAttempts++;
    await Promise.all([page.waitForEvent('framenavigated', (f) => f === page.mainFrame()), parts[2].click()]);
    if (pathOf(page) === '/code') return { problem: 'needs_code' };
    if (pathOf(page) !== '/rooms') return { problem: 'wrong_password' };     // only the rooms page proves the login worked
    return { cookies: await context.storageState() };
  });
}

// Opens the rooms page with a saved login. Returns { copy, picture } or { problem }.
export function readRooms(cookies, date) {
  return withTab({ savedLogin: cookies }, async (page) => {
    const answer = await page.goto(`${SITE.origin}/rooms?date=${date}`);
    const status = answer.status(), picture = await page.screenshot({ type: 'jpeg', quality: 70 });
    if (statusBlock(status)) return { problem: 'site_refused', detail: `Status ${status}.`, status, picture };
    if (!answer.ok()) return { problem: 'site_error', detail: `Status ${status}.`, status, picture };
    if (pathOf(page) === '/login') return { problem: 'signed_out', status, picture };
    return { copy: await page.evaluate(copyTable), status, picture };
  });
}
