import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { checkUrl, findPublicAddress, isPrivate } from '../src/request-check.js';
import { startGate } from '../src/gate.js';
import { readPage } from '../src/reader.js';
import { read, SITE, useTestSite } from '../test-site/helpers.js';

useTestSite();

for (const [address, reason] of [
  ['file:///etc/passwd', /only https/],
  ['http://192.168.0.1', /only https/],
  ['http://example.com', /only https/],
  ['https://192.168.0.1', /approved list/],
  ['https://not-approved.example', /approved list/],
  ['https://example.com.not-approved.example', /approved list/],
  ['https://example.com@not-approved.example', /user name/],
  ['https://example.com:8443', /port/],
  ['javascript:alert(1)', /only https/],
  ['not an address', /valid/],
]) {
  test(`step 2: refuses ${address}`, async () => {
    const result = await readPage(address);
    assert.equal(result.status, 'refused');
    assert.match(result.reason, reason);
  });
}

test('step 2: allows an approved site', () => assert.equal(checkUrl('https://example.com/a?b=c').ok, true));

test('step 2: the practice site is refused unless a test asks for it', async () => {
  assert.equal((await readPage(SITE)).status, 'refused');
});

test('step 2: knows which addresses are private', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.0.1', '169.254.169.254', '0.0.0.0',
    '100.64.0.1', '::1', '::', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1', '64:ff9b::a00:1', '2002:a00:1::']) assert.equal(isPrivate(ip), true, ip);
  for (const ip of ['93.184.215.14', '172.32.0.1', '172.15.0.1', '2606:4700::1111']) assert.equal(isPrivate(ip), false, ip);
});

test('step 2: refuses a name if any of its addresses is private', async () => {
  const lookup = async () => [{ address: '93.184.215.14' }, { address: '10.0.0.5' }];
  assert.match((await findPublicAddress('example.com', lookup)).reason, /private/);
});

test('step 2: an approved site that points to a private address is refused', async () => {
  const result = await readPage('https://example.com', { lookup: async () => [{ address: '127.0.0.1' }] });
  assert.equal(result.status, 'refused');
  assert.match(result.reason, /private address/);
});

// Asks the gate for a tunnel, the way a browser does. Resolves to true if the gate opens it.
const askTunnel = (gate, target) => new Promise((done) => {
  const { hostname, port } = new URL(gate.address);
  const ask = http.request({ hostname, port, method: 'CONNECT', path: target });
  ask.on('connect', (_, socket) => { socket.destroy(); done(true); }).on('error', () => done(false)).end();
});

test('step 2: the gate itself refuses tunnels to anywhere else', async () => {
  const gate = await startGate({ allowTestSite: true });
  for (const [target, reason] of [
    ['not-approved.example:443', /approved list/], ['127.0.0.1:443', /approved list/],
    ['localhost:4100', /approved list/], ['example.com:22', /port/],
  ]) {
    assert.equal(await askTunnel(gate, target), false, target);
    assert.match(gate.refused.get(target.split(':')[0]), reason);
  }
  gate.close();
});

for (const [path, reason] of [['/to-unlisted', /approved list/], ['/to-private', /only https/], ['/leaves-by-script', /approved list/]]) {
  test(`step 2: refuses the redirect in ${path}`, async () => {
    const result = await read(path);
    assert.equal(result.status, 'refused');
    assert.match(result.reason, reason);
    assert.equal(result.untrustedPageText, undefined);
  });
}

test('step 2: a redirect to a file on this computer is not read', async () => {
  const result = await read('/to-file');
  assert.notEqual(result.status, 'ok');
  assert.equal(result.untrustedPageText, undefined);
});

test('step 2: a redirect inside the approved site still works', async () => {
  const result = await read('/moved');
  assert.equal(result.status, 'ok');
  assert.equal(result.url, SITE + '/');
});

test('step 2: a script from an unlisted site is not loaded, but the page is read', async () => {
  assert.match((await read('/borrows-a-script')).untrustedPageText, /Main text/);
});
