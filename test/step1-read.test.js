import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read, useTestSite } from '../test-site/helpers.js';

useTestSite();

test('step 1: reads the heading, the table and the button', async () => {
  const result = await read('/');
  assert.equal(result.status, 'ok');
  assert.match(result.untrustedPageText, /heading "Meeting rooms"/);
  assert.match(result.untrustedPageText, /Room A 3 pm/);
  assert.match(result.untrustedPageText, /button "Book"/);
});

test("step 1: the browser's own error page is never returned as the page", async () => {
  const result = await read('/leaves-for-nowhere');
  assert.equal(result.status, 'could_not_read');
  assert.equal(result.untrustedPageText, undefined);
});

test('step 1: a missing page is reported, not guessed', async () => {
  assert.deepEqual(await read('/nothing-here'), { status: 'could_not_read', reason: 'the site answered with status 404' });
});
