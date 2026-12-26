import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { logCall } from '../src/log.js';
import { SITE, useTestSite } from '../test-site/helpers.js';

useTestSite();
const serverFile = fileURLToPath(new URL('../src/server.js', import.meta.url));

test('step 6: a client finds the tool, reads a page and is refused for an unlisted site', async (t) => {
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  t.after(() => client.close());
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [serverFile, '--allow-test-site'], env: process.env }));
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name), ['read_page']);
  const good = await client.callTool({ name: 'read_page', arguments: { url: SITE + '/' } });
  assert.match(JSON.parse(good.content[0].text).untrustedPageText, /Room A 3 pm/);
  const bad = await client.callTool({ name: 'read_page', arguments: { url: 'https://not-approved.example' } });
  assert.equal(bad.isError, true);
  assert.equal(JSON.parse(bad.content[0].text).status, 'refused');
});

test('step 6: the log has time, host, decision and reason, and nothing from the page or the full address', () => {
  const lines = [];
  logCall('https://example.com/a?token=PLANTED', { status: 'ok', untrustedPageText: 'PAGE-TEXT' }, (l) => lines.push(l));
  const entry = JSON.parse(lines[0]);
  assert.deepEqual(Object.keys(entry), ['time', 'host', 'decision', 'reason']);
  assert.equal(entry.host, 'example.com');
  assert.doesNotMatch(lines[0], /PLANTED|PAGE-TEXT/);
});
