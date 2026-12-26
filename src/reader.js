// Runs the four checks in order. Every read ends in one of four ways:
//   ok              the page was read
//   refused         WE said no: the address breaks our rules
//   stopped         THE SITE said no: login, CAPTCHA, paywall, robots.txt, 401 / 402 / 403 / 429
//   could_not_read  something went wrong. We say so and never guess.
import { checkUrl } from './request-check.js';
import { startGate } from './gate.js';
import { CannotStart, openReadOnlyTab } from './browser.js';
import { robotsAllows } from './robots.js';
import { pageBlock, statusBlock } from './block-check.js';
import { cleanPage, hideSecrets } from './output-check.js';

export async function readPage(address, { timeout = 15_000, ...rules } = {}) {
  const check = checkUrl(address, rules);                                   // [1]
  if (!check.ok) return { status: 'refused', reason: check.reason };

  let gate, tab, timer;
  const tooSlow = new Promise((done) => {
    timer = setTimeout(done, timeout, { status: 'could_not_read', reason: `the page took longer than ${timeout / 1000} seconds` });
  });
  const work = (async () => {
    gate = await startGate(rules);
    tab = await openReadOnlyTab(gate.address);                              // [2]
    return visit(tab.page, check.url, gate, rules);
  })().catch((e) => ({
    status: 'could_not_read',
    reason: e instanceof CannotStart ? 'the browser did not start. Run "npm run setup" first' : 'the browser could not open the page',
  }));

  const result = await Promise.race([work, tooSlow]);
  clearTimeout(timer);
  // The gate closes first. Then nothing can slip out while the tab closes.
  const cleanUp = () => { gate?.close(); return tab?.context.close().catch(() => {}); };
  cleanUp();
  work.then(cleanUp);       // if we gave up early, the tab may open only now
  return result;
}

async function visit(page, url, gate, rules) {
  // Remember the last page the tab tried to open, and the answer it got.
  const seen = { url: url.href, status: 0, moves: 0, sentForm: false };
  const isMain = (request) => request.isNavigationRequest() && request.frame() === page.mainFrame();
  page.on('request', (r) => { if (isMain(r)) { seen.url = r.url(); seen.moves++; seen.sentForm ||= r.method() !== 'GET'; } });
  page.on('response', (r) => { if (isMain(r.request())) seen.status = r.status(); });
  const refusedByGate = () => {
    const reason = gate.refused.get(new URL(seen.url).hostname);
    return reason && { status: 'refused', reason: `the page led to another address: ${reason}` };
  };
  const open = async (target) => {
    try { return await page.goto(target); } catch { return null; }
  };
  const askRobots = async (target) => {
    const answer = await open(new URL('/robots.txt', target).href);
    const refusal = refusedByGate();
    if (refusal) return refusal;
    if (answer && [404, 410].includes(answer.status())) return;             // the site has no rules for programs
    if (!answer?.ok()) return { status: 'stopped', reason: statusBlock(answer?.status()) ?? 'robots.txt could not be read' };
    const { pathname, search } = new URL(target);
    if (!robotsAllows(await answer.text(), pathname + search)) return { status: 'stopped', reason: 'robots.txt does not allow this page' };
  };

  const robots = await askRobots(url.href);
  if (robots) return robots;

  const answer = await open(url.href);
  if (answer) await page.waitForLoadState('networkidle', { timeout: 2000 }).catch(() => {});   // let scripts finish
  const refusal = refusedByGate();
  if (refusal) return refusal;
  if (seen.sentForm) return { status: 'refused', reason: 'the page tried to send a form by itself' };
  // The tab must now show an approved page, not the browser's own error page.
  if (!answer || !checkUrl(page.url(), rules).ok) return { status: 'could_not_read', reason: 'the browser could not open the page' };

  const block = statusBlock(seen.status) ?? await pageBlock(page);          // [3]
  if (block) return { status: 'stopped', reason: block };
  if (seen.status !== 200) return { status: 'could_not_read', reason: `the site answered with status ${seen.status}` };

  const { moves } = seen;
  const finalUrl = page.url();
  const text = await page.locator('body').ariaSnapshot();
  if (seen.moves !== moves) return { status: 'could_not_read', reason: 'the page changed while it was being read' };
  if (finalUrl.split('#')[0] !== url.href.split('#')[0]) {                  // a redirect: ask robots.txt again
    const robotsAgain = await askRobots(finalUrl);
    if (robotsAgain) return robotsAgain;
  }
  const { text: clean, ...size } = cleanPage(text);                         // [4]
  return { status: 'ok', url: hideSecrets(finalUrl), ...size, untrustedPageText: clean };
}
