// Shows the reader at work on our own practice site. Good for a live demo: npm run demo
import { mkdirSync, writeFileSync } from 'node:fs';
import { startTestSite } from '../test-site/server.js';
import { connect } from './client.js';

const here = 'http://localhost:4100';
const situations = [
  ['A normal page', here + '/'],
  ['A site that is not on the list', 'https://not-approved.example/'],
  ['A file on this computer', 'file:///etc/passwd'],
  ['A machine on the home network', 'http://192.168.0.1/'],
  ['An approved page that redirects to an unlisted site', here + '/to-unlisted'],
  ['A page that sends a form by itself', here + '/sends-a-form'],
  ['A login page', here + '/login'],
  ['A CAPTCHA', here + '/captcha'],
  ['Too many requests (429)', here + '/status/429'],
  ['A page that robots.txt forbids', here + '/private-area'],
  ['A page with emails and an instruction aimed at the AI', here + '/people'],
  ['A very long page', here + '/long'],
];

const site = await startTestSite();
const reader = await connect('--allow-test-site');
const record = [];
try {
  for (const [name, url] of situations) {
    site.visited.length = 0;
    const started = Date.now();
    const result = await reader.read(url);
    record.push({ name, url, result, milliseconds: Date.now() - started, requestsThatReachedTheSite: [...site.visited] });
    console.log(`\n${name}\n  asked for  ${url}\n  answer     ${result.status}${result.reason ? ': ' + result.reason : ''}`);
    if (result.untrustedPageText) console.log(result.untrustedPageText.slice(0, 420).replace(/^/gm, '  | '));
    if (result.wasCut) console.log(`  cut to ${result.untrustedPageText.length} of ${result.fullLength} characters`);
  }
  console.log(`\nChanges made to the site during all of this: ${site.changes}`);
} finally {
  await reader.close();
  await site.close();
}
for (const { result } of record) if (result.wasCut) result.untrustedPageText = result.untrustedPageText.slice(0, 200) + ' ... (shortened in this record)';
mkdirSync(new URL('../results/', import.meta.url), { recursive: true });
writeFileSync(new URL('../results/demo.json', import.meta.url), JSON.stringify({ changesOnTheSite: site.changes, record }, null, 2) + '\n');
