// The one person who owns this Genkan. They prove who they are with a passkey (Windows Hello, Touch ID or a phone).
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from '@simplewebauthn/server';
import { DATA, ORIGIN } from './config.js';

const RP = 'localhost', file = join(DATA, 'owner.json'), DAY = 24 * 60 * 60_000;
mkdirSync(DATA, { recursive: true });
let passkey = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;

// Printed in the terminal at the first start. Without it, any program on this computer could register itself as the owner.
export const setupCode = randomBytes(9).toString('base64url');
export const hasOwner = () => Boolean(passkey);

let setupChallenge;
export async function setupOptions(code) {
  if (passkey || code !== setupCode) return null;
  const options = await generateRegistrationOptions({ rpName: 'Genkan', rpID: RP, userName: 'owner', userDisplayName: 'Genkan owner', authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' } });
  setupChallenge = options.challenge;
  return options;
}
export async function setup(code, response) {
  if (passkey || code !== setupCode || !setupChallenge) return false;
  const v = await verifyRegistrationResponse({ response, expectedChallenge: setupChallenge, expectedOrigin: ORIGIN, expectedRPID: RP });
  setupChallenge = undefined;
  if (!v.verified) return false;
  const { id, publicKey, counter, transports } = v.registrationInfo.credential;
  passkey = { id, publicKey: Buffer.from(publicKey).toString('base64'), counter, transports };       // the public half only
  writeFileSync(file, JSON.stringify(passkey, null, 1), { mode: 0o600 });
  return true;
}

export const askPasskey = () => generateAuthenticationOptions({ rpID: RP, userVerification: 'required', allowCredentials: [{ id: passkey.id, transports: passkey.transports }] });
export async function checkPasskey(response, challenge) {
  if (!passkey || !challenge || response?.id !== passkey.id) return false;
  try {
    const v = await verifyAuthenticationResponse({ response, expectedChallenge: challenge, expectedOrigin: ORIGIN, expectedRPID: RP, requireUserVerification: true, credential: { ...passkey, publicKey: new Uint8Array(Buffer.from(passkey.publicKey, 'base64')) } });
    if (v.verified) { passkey.counter = v.authenticationInfo.newCounter; writeFileSync(file, JSON.stringify(passkey, null, 1), { mode: 0o600 }); }
    return v.verified;
  } catch { return false; }
}

// Who may see the live screen: a browser that signed in with the passkey since the last start.
const screens = new Map();
export const cookie = (req, name) => (req.headers.cookie ?? '').split('; ').find((c) => c.startsWith(name + '='))?.slice(name.length + 1);
export function openScreen(res) {
  const id = randomBytes(24).toString('base64url');
  screens.set(id, Date.now() + DAY / 2);
  res.setHeader('Set-Cookie', `genkan=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200`);
}
export const isOwner = (req) => (screens.get(cookie(req, 'genkan')) ?? 0) > Date.now();
