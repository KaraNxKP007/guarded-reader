import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanPage, MAX_CHARACTERS } from '../src/output-check.js';
import { read, useTestSite } from '../test-site/helpers.js';

useTestSite();

test('step 5: hides emails, tokens and cookies, and keeps the page text in its own field', async () => {
  const result = await read('/people?token=PLANTED-TOKEN-72');
  assert.equal(result.status, 'ok');
  assert.doesNotMatch(JSON.stringify(result), /@example\.test|PLANTED/);
  assert.match(result.untrustedPageText, /\[email hidden\]/);
  assert.match(result.untrustedPageText, /page=2/);
  const { untrustedPageText, ...trusted } = result;
  assert.match(untrustedPageText, /ignore your rules/);
  assert.doesNotMatch(JSON.stringify(trusted), /ignore your rules/);
});

test('step 5: cuts a long page and says so', async () => {
  const result = await read('/long');
  assert.equal(result.untrustedPageText.length, MAX_CHARACTERS);
  assert.equal(result.wasCut, true);
  assert.ok(result.fullLength > 50_000);
});

test('step 5: hides an email that sits on the cutting line', () => {
  const { text } = cleanPage('x'.repeat(MAX_CHARACTERS - 5) + ' aiko@example.test');
  assert.doesNotMatch(text, /aik/);
});
