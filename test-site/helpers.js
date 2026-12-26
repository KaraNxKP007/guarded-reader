// Shared by the browser tests: starts the practice site and closes everything afterwards.
import { after, before } from 'node:test';
import { startTestSite } from './server.js';
import { readPage } from '../src/reader.js';
import { closeBrowser } from '../src/browser.js';

export const SITE = 'http://localhost:4100';
export const read = (path, options) => readPage(SITE + path, { allowTestSite: true, ...options });

export function useTestSite() {
  const ref = {};
  before(async () => { Object.assign(ref, { site: await startTestSite() }); });
  after(async () => { await closeBrowser(); await ref.site.close(); });
  return ref;
}
