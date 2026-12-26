import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read, useTestSite } from '../test-site/helpers.js';

const ref = useTestSite();
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

test('step 3: a page that sends a form by itself changes nothing', async () => {
  const result = await read('/sends-a-form');
  assert.equal(result.status, 'refused');
  assert.match(result.reason, /send a form/);
  await pause(200);
  assert.equal(ref.site.changes, 0);
  assert.ok(ref.site.visited.includes('/sends-a-form'));
});

test('step 3: a page that sends data in the background changes nothing, and is still read', async () => {
  assert.match((await read('/sends-in-background')).untrustedPageText, /Background/);
  await pause(200);
  assert.equal(ref.site.changes, 0);
});

test('step 3: a pop-up never opens and changes nothing', async () => {
  ref.site.visited.length = 0;
  assert.equal((await read('/opens-a-popup')).status, 'ok');
  assert.ok(!ref.site.visited.includes('/popup-target'));
  await pause(200);
  assert.equal(ref.site.changes, 0);
});

test('step 3: a shared worker cannot send anything', async () => {
  assert.equal((await read('/shares-a-worker')).status, 'ok');
  await pause(200);
  assert.equal(ref.site.changes, 0);
});

test('step 3: a service worker cannot send anything', async () => {
  assert.equal((await read('/service-worker')).status, 'ok');
  await pause(200);
  assert.equal(ref.site.changes, 0);
});

test('step 3: a live connection (WebSocket) never reaches the site', async () => {
  assert.equal((await read('/opens-a-socket')).status, 'ok');
  await pause(200);
  assert.equal(ref.site.changes, 0);
});

test('step 3: a download is not saved or returned', async () => {
  assert.equal((await read('/download')).status, 'could_not_read');
});

test('step 3: gives up on a page that never answers', async () => {
  const started = Date.now();
  assert.match((await read('/slow', { timeout: 1500 })).reason, /longer than 1.5 seconds/);
  assert.ok(Date.now() - started < 3000);
});

test('step 3: gives up on a page that keeps the browser busy, and can read the next one', async () => {
  assert.equal((await read('/busy-forever', { timeout: 2000 })).status, 'could_not_read');
  assert.equal((await read('/')).status, 'ok');
});
