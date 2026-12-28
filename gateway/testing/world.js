// Starts a complete, separate Genkan for tests: own ports, own data folder, a robot person and robot agents.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { chromium } from 'playwright';

const folder = mkdtempSync(join(tmpdir(), 'genkan-'));
process.env.GENKAN_DATA = folder;
process.env.GENKAN_PORT ??= String(20_000 + (process.pid % 20_000) * 2);      // test files can run side by side

const { start } = await import('../start.js');
export const config = await import('../src/config.js');
export const agents = await import('../src/agents.js');
export const vault = await import('../src/vault.js');
export const log = await import('../src/log.js');
export const signin = await import('../src/signin.js');
export const { stats } = await import('../src/site-browser.js');
export const { setupCode } = await import('../src/owner.js');
export const { board, ACCOUNTS } = await import('../site/room-board.js');
const { ORIGIN, clock, limits } = config;

let stop, robot;
export let person;
const received = [];                 // every word that any agent got

export async function open() {
  stop = await start();
  // The person's browser is separate from Genkan's browser. It has a virtual passkey device.
  robot = await chromium.launch({ chromiumSandbox: process.env.GUARDED_READER_NO_SANDBOX !== '1' });
  const context = await robot.newContext({ viewport: { width: 1440, height: 900 } });
  context.setDefaultTimeout(10_000);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  person = {
    actions: 0,                      // how often the person had to do something
    page, context,
    async setUp() { await page.goto(`${ORIGIN}/?setup=${setupCode}`); await page.locator('#gate-button').click(); await page.locator('#app:not([hidden])').waitFor(); },
    async reach(...states) { await page.locator(states.map((s) => `body[data-state="${s}"]`).join(',')).waitFor(); return page.locator('body').getAttribute('data-state'); },
    async openLink(url) { this.actions++; await page.goto(url); return this.reach('waiting', 'elsewhere', 'done', 'refused', 'expired', 'failed'); },
    async approve() { this.actions++; await page.locator('#approve').click(); return this.reach('approved', 'expired', 'refused'); },
    async refuse() { this.actions++; await page.locator('#refuse').click(); return this.reach('refused'); },
    async signIn(email = 'aiko@example.test', password = ACCOUNTS[email].password) {
      this.actions++;
      await page.locator('#email').fill(email); await page.locator('#password').fill(password); await page.locator('#send').click();
      return this.reach('done', 'failed', 'expired');
    },
    async wholeJourney(url) { await this.openLink(url); await this.approve(); return this.signIn(); },
  };
  await person.setUp();
}
export async function close() { await robot?.close(); await stop?.(); rmSync(folder, { recursive: true, force: true }); }

export function reset() {
  for (const a of agents.list()) agents.remove(a.id);
  signin.requests.clear(); clock.reset(); board.signOutEveryone();
  board.fault = 'none'; board.writes = 0; stats.loginAttempts = 0; limits.read = 15_000;
}

// A robot agent. It makes real MCP calls, but it has no language model: the tests need the same call every time.
export function newAgent(name = 'Test agent') {
  const { id, key } = agents.add(name);
  const call = async (tool, args = {}) => {
    const client = new Client({ name: 'test-agent', version: '1.0.0' });
    await client.connect(new StreamableHTTPClientTransport(new URL(ORIGIN + '/mcp'), { requestInit: { headers: { Authorization: 'Bearer ' + key } } }));
    try {
      const text = (await client.callTool({ name: tool, arguments: args })).content[0].text;
      received.push(text);
      try { return JSON.parse(text); } catch { return { status: 'error', text }; }
    } finally { await client.close(); }
  };
  return { id, key, call, rooms: (day = 'tomorrow') => call('check_rooms', { day }) };
}
export async function signedInAgent(name) {
  const agent = newAgent(name);
  const state = await person.wholeJourney((await agent.rooms()).sign_in_url);
  if (state !== 'done') throw new Error('sign-in ended with ' + state);
  return agent;
}
export const lastRun = (kind = 'read') => [...log.runs.values()].filter((r) => r.kind === kind).at(-1);
export const freeOf = (answer) => Object.fromEntries(answer.rooms.map((r) => [r.room, r.free ?? r.availability]));

// Everything an agent received, everything the screen shows and everything on disk.
export const allWords = () => ({
  agents: received.join('\n'), screen: JSON.stringify([...log.runs.values()]),
  disk: readdirSync(folder).map((f) => readFileSync(join(folder, f), 'latin1')).join('\n'),
});
