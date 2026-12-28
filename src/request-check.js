// [1] Request check: decides if an address may be opened, before anything is opened.
import { BlockList, isIP } from 'node:net';
import { lookup as dnsLookup } from 'node:dns/promises';
import { approvedSites, testSite } from './approved-sites.js';

const no = (reason, host = 'unknown') => ({ ok: false, reason, host });

// Looks only at the text of the address.
export function checkUrl(text, { allowTestSite = false, testOrigin = testSite, sites = approvedSites } = {}) {
  let url;
  try { url = new URL(text); } catch { return no('this is not a valid web address'); }
  const host = url.hostname || 'none';
  if (url.username || url.password) return no('the address contains a user name or password', host);
  if (allowTestSite && url.origin === testOrigin) return { ok: true, url, host };
  if (url.protocol !== 'https:') return no('only https addresses are allowed', host);
  if (!sites.includes(url.hostname)) return no('this site is not on the approved list', host);
  if (url.port) return no('only the normal https port is allowed', host);
  return { ok: true, url, host };
}

// Address ranges that belong to this computer, a home or office network, or special uses.
const privateRanges = new BlockList();
for (const [start, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3],
]) privateRanges.addSubnet(start, bits, 'ipv4');
// For IPv6 it is safer to say what is allowed: public addresses all start with 2 or 3.
const publicV6 = new BlockList();
publicV6.addSubnet('2000::', 3, 'ipv6');
privateRanges.addSubnet('2002::', 16, 'ipv6');   // 6to4: can hide a private IPv4 address

export function isPrivate(ip) {
  if (isIP(ip) === 4) return privateRanges.check(ip, 'ipv4');
  return !publicV6.check(ip, 'ipv6') || privateRanges.check(ip, 'ipv6');
}

// Finds the number behind a name. An approved name can still point to a private machine.
export async function findPublicAddress(host, lookup = dnsLookup) {
  let found;
  try { found = await lookup(host, { all: true }); } catch { return no('the site name could not be found', host); }
  if (!found.length || found.some(({ address }) => isPrivate(address))) return no('the site points to a private address', host);
  return { ok: true, address: found[0].address };
}
