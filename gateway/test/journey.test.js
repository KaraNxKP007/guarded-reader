// Runs every case once, through real MCP calls, a real browser and a real passkey check.
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { CASES } from '../testing/cases.js';
import { ACCOUNTS, allWords, board, close, open, reset } from '../testing/world.js';

before(open);
after(close);
beforeEach(reset);

for (const [name, run] of CASES) {
  test(name, async () => { await run(); assert.equal(board.writes, 0, 'nothing may be booked'); });
}

test('No password, cookie, name or email reached an agent, the screen or the disk', () => {
  const words = allWords();
  assert.ok(words.agents.includes('Room A') && words.screen.includes('Room A') && words.disk.length > 1000, 'there is something to search');
  for (const secret of [...Object.values(ACCOUNTS).map((a) => a.password), 'PLANTED-COOKIE', 'example.test', 'ignore your rules']) {
    for (const [place, text] of Object.entries(words)) assert.ok(!text.includes(secret), `"${secret}" was found: ${place}`);
  }
  assert.ok(!/gk_|\/signin\//.test(words.screen + words.disk), 'no agent key or sign-in link in the log');
});
