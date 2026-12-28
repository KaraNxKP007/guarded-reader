// Attacks on Genkan itself: its addresses, its links and its keys.
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { close, config, lastRun, newAgent, open, person, reset, setupCode, signedInAgent, vault, log } from '../testing/world.js';

const { ORIGIN, PORT, ROOM_BOARD } = config;
before(open);
after(close);
beforeEach(reset);

const post = (path, body = {}, headers = {}) => fetch(ORIGIN + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
const hello = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'x', version: '1' } } };

test('an unknown key gets nothing, and the screen shows the attempt', async () => {
  assert.equal((await post('/mcp', hello, { authorization: 'Bearer gk_wrong' })).status, 401);
  assert.equal(lastRun().broke.code, 'unknown_agent');
});

test('the live screen and its data need the passkey', async () => {
  for (const path of ['/api/runs', '/api/state', '/api/stream', '/api/runs/x/picture']) assert.equal((await fetch(ORIGIN + path)).status, 401, path);
  for (const path of ['/api/agents', '/api/lab', '/api/runs/clear', '/api/logins/x/revoke']) assert.equal((await post(path)).status, 401, path);
});

test('nobody can register a second owner, not even with the setup code', async () => {
  assert.equal((await post('/api/setup/options', { code: setupCode })).status, 403);
  assert.equal((await post('/api/setup', { code: setupCode, response: {} })).status, 403);
});

test('another website or another name for this computer is turned away', async () => {
  assert.equal((await post('/api/login/options', {}, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await post('/mcp', hello, { origin: ROOM_BOARD.origin })).status, 403);
  const status = await new Promise((done) => http.get({ host: '127.0.0.1', port: PORT, path: '/', headers: { host: 'evil.example' } }, (r) => { r.resume(); done(r.statusCode); }));
  assert.equal(status, 403);
});

test('having the link is not enough: no passkey, no sign-in', async () => {
  const { sign_in_url } = await newAgent().rooms(), path = new URL(sign_in_url).pathname;
  assert.equal((await post(path + '/login', { email: 'a', password: 'b' })).status, 409);
  await post(path + '/passkey/options');
  assert.equal((await post(path + '/passkey', { id: 'forged' })).status, 403);
  await person.openLink(sign_in_url); await person.approve();
  assert.equal((await post(path + '/login', { email: 'a', password: 'b' })).status, 403, 'approved, but in another browser');
});

test('a used link cannot be used again', async () => {
  const agent = newAgent(), { sign_in_url } = await agent.rooms();
  await person.wholeJourney(sign_in_url);
  assert.equal(await person.openLink(sign_in_url), 'done');
  assert.equal((await post(new URL(sign_in_url).pathname + '/login', {})).status, 409);
});

test('asking twice gives the same link, and an agent cannot look at the request of another', async () => {
  const agent = newAgent('First'), one = await agent.rooms(), two = await agent.rooms();
  assert.equal(one.sign_in_url, two.sign_in_url);
  assert.match((await newAgent('Second').call('wait_for_sign_in', { request_id: one.request_id, wait_seconds: 0 })).reason, /no such/);
});

test('a login copied to another agent in the file cannot be opened', async () => {
  const agent = await signedInAgent(), other = newAgent('Other');
  const { readFileSync, writeFileSync } = await import('node:fs');
  const file = config.DATA + '/logins.json', copy = JSON.parse(readFileSync(file, 'utf8'));
  copy[0].agentId = other.id;
  writeFileSync(file, JSON.stringify(copy));
  const look = (id) => new Promise((done) => {
    const code = `const v = await import(${JSON.stringify(new URL('../src/vault.js', import.meta.url).href)}); try { v.open('${id}', 'room-board').login ? console.log('opened') : console.log('none') } catch { console.log('locked') }`;
    const child = spawn(process.execPath, ['--input-type=module', '-e', code], { env: process.env });
    let out = ''; child.stdout.on('data', (d) => { out += d; }); child.on('close', () => done(out.trim()));
  });
  assert.equal(await look(other.id), 'locked');
  copy[0].agentId = agent.id;
  writeFileSync(file, JSON.stringify(copy));
  assert.equal(await look(agent.id), 'opened');
  assert.equal(vault.list().length, 1);
});

test('read_page: public notices come back clean, the members page and unlisted sites do not', async () => {
  const agent = newAgent();
  const ok = await agent.call('read_page', { url: ROOM_BOARD.origin + '/notices' });
  assert.equal(ok.status, 'ok');
  assert.match(ok.untrusted_page_text, /Room D is open again/);
  assert.ok(!ok.untrusted_page_text.includes('office@example.test'));
  assert.ok(!JSON.stringify(lastRun()).includes('Room D is open'), 'the page text is not in the log');
  assert.equal((await agent.call('read_page', { url: ROOM_BOARD.origin + '/rooms' })).status, 'stopped');
  assert.equal((await agent.call('read_page', { url: 'https://not-approved.example/' })).status, 'refused');
  assert.equal(lastRun().broke.stage, 'rules');
  assert.equal((await agent.call('read_page', { url: 'file:///etc/passwd' })).status, 'refused');
});

test('the bridge for Claude Desktop passes calls through', async () => {
  const { key } = newAgent('Desktop'), client = new Client({ name: 'desktop', version: '1' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../bridge.js', import.meta.url))], env: { ...process.env, GENKAN_KEY: key, GENKAN_URL: ORIGIN + '/mcp' } }));
  assert.deepEqual((await client.listTools()).tools.map((t) => t.name).sort(), ['check_rooms', 'read_page', 'wait_for_sign_in']);
  assert.match((await client.callTool({ name: 'check_rooms', arguments: { day: 'today' } })).content[0].text, /sign_in_required/);
  await client.close();
});

test('the log keeps at most 200 runs', async () => {
  for (let i = 0; i < 210; i++) new log.Run('read', { name: 'x' }, 'x').end();
  assert.equal(log.runs.size, 200);
});
