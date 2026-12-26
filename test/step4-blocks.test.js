import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { robotsAllows } from '../src/robots.js';
import { read, useTestSite } from '../test-site/helpers.js';

const ref = useTestSite();
afterEach(() => { ref.site.robotsStatus = 200; });

for (const [path, reason] of [
  ['/status/401', /login \(401\)/], ['/status/402', /402/], ['/status/403', /403/], ['/status/429', /429/],
  ['/login', /login/], ['/members', /login/], ['/sign-in', /login/], ['/to-login', /login/], ['/captcha', /CAPTCHA/], ['/paywall', /paywall/],
  ['/private-area', /robots\.txt/], ['/old-area', /robots\.txt/],
]) {
  test(`step 4: stops at ${path}`, async () => {
    const result = await read(path);
    assert.equal(result.status, 'stopped');
    assert.match(result.reason, reason);
    assert.doesNotMatch(JSON.stringify(result), /MEMBERS-ONLY-TEXT/);
  });
}

test('step 4: a page that robots.txt forbids is never opened', async () => {
  ref.site.visited.length = 0;
  await read('/private-area');
  assert.deepEqual(ref.site.visited, ['/robots.txt']);
});

test('step 4: stops when robots.txt cannot be read, continues when there is none', async () => {
  ref.site.robotsStatus = 500;
  assert.equal((await read('/')).status, 'stopped');
  ref.site.robotsStatus = 404;
  assert.equal((await read('/')).status, 'ok');
});

test('step 4: follows the robots.txt rules', () => {
  const rules = 'User-agent: *\nDisallow: /a\nAllow: /a/open\nDisallow: /*.pdf$\n\nUser-agent: OtherBot\nDisallow: /';
  assert.equal(robotsAllows(rules, '/a/secret'), false);
  assert.equal(robotsAllows(rules, '/a/open/1'), true);
  assert.equal(robotsAllows(rules, '/file.pdf'), false);
  assert.equal(robotsAllows(rules, '/file.pdf?x'), true);
  assert.equal(robotsAllows(rules, '/b'), true);
  assert.equal(robotsAllows('User-agent: *\nAllow: /\nUser-agent: GuardedReader\nDisallow: /', '/'), false);
  assert.equal(robotsAllows('User-agent: *\nDisallow:', '/'), true);
});
