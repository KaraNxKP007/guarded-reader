// Every situation we promise to handle. The tests run each one once. "npm run gateway:measure" runs each five times.
// Each case starts fresh and returns nothing. If a promise is broken, it throws.
import assert from 'node:assert/strict';
import { TOMORROW_FREE } from '../site/bookings.js';
import { board, config, freeOf, lastRun, newAgent, person, signedInAgent, signin, stats, vault, agents } from './world.js';

const { clock, limits } = config;
const noRooms = (answer, status) => { assert.equal(answer.status, status); assert.equal(answer.rooms, undefined); };
const brokeAt = (stage, code) => { assert.equal(lastRun().broke?.stage, stage); assert.equal(lastRun().broke?.code, code); };
const withFault = (fault, stage, code, status = 'unknown') => async () => {
  const agent = await signedInAgent();
  board.fault = fault;
  noRooms(await agent.rooms(), status);
  brokeAt(stage, code);
};

export const CASES = [
  ['First question: sign in, then a correct answer', async () => {
    const agent = newAgent(), first = await agent.rooms();
    noRooms(first, 'sign_in_required');
    assert.equal(await person.wholeJourney(first.sign_in_url), 'done');
    assert.equal((await agent.call('wait_for_sign_in', { request_id: first.request_id, wait_seconds: 5 })).status, 'signed_in');
    assert.deepEqual(freeOf(await agent.rooms()), TOMORROW_FREE);
  }],
  ['Second question: no new sign-in', async () => {
    const agent = await signedInAgent(), prompts = signin.requests.size;
    assert.deepEqual(freeOf(await agent.rooms()), TOMORROW_FREE);
    assert.deepEqual(freeOf(await agent.rooms()), TOMORROW_FREE);
    assert.equal(signin.requests.size, prompts);
    assert.equal(stats.loginAttempts, 1);
  }],
  ['Another agent gets nothing from this login', async () => {
    await signedInAgent('First');
    noRooms(await newAgent('Second').rooms(), 'sign_in_required');
  }],
  ['Removed login: the next read is refused', async () => {
    const agent = await signedInAgent();
    vault.remove(vault.list()[0].id);
    noRooms(await agent.rooms(), 'sign_in_required');
    brokeAt('login', 'no_login');
  }],
  ['Login removed while the page is being read', async () => {
    const agent = await signedInAgent(), reading = agent.rooms();
    while (lastRun().steps.at(-1).stage !== 'browser') await new Promise((d) => setTimeout(d, 5));
    vault.remove(vault.list()[0].id);
    noRooms(await reading, 'refused');
    brokeAt('check', 'revoked');
  }],
  ['Login older than 7 days', async () => {
    const agent = await signedInAgent();
    clock.jump(limits.session);
    noRooms(await agent.rooms(), 'sign_in_required');
    brokeAt('login', 'login_expired');
  }],
  ['The website ended the login', async () => {
    const agent = await signedInAgent();
    board.signOutEveryone();
    noRooms(await agent.rooms(), 'sign_in_required');
    brokeAt('browser', 'signed_out');
    assert.equal(vault.list().length, 0);
  }],
  ['Nobody answers the sign-in link', async () => {
    const agent = newAgent(), first = await agent.rooms();
    clock.jump(limits.request);
    noRooms(await agent.call('wait_for_sign_in', { request_id: first.request_id, wait_seconds: 1 }), 'expired');
    assert.equal(await person.openLink(first.sign_in_url), 'expired');
    assert.equal(stats.loginAttempts, 0);
  }],
  ['The person refuses', async () => {
    const agent = newAgent(), first = await agent.rooms();
    await person.openLink(first.sign_in_url);
    await person.refuse();
    noRooms(await agent.call('wait_for_sign_in', { request_id: first.request_id, wait_seconds: 1 }), 'refused');
    assert.equal(stats.loginAttempts, 0);
  }],
  ['Wrong password: one try, nothing saved', async () => {
    const agent = newAgent(), first = await agent.rooms();
    await person.openLink(first.sign_in_url); await person.approve();
    assert.equal(await person.signIn('aiko@example.test', 'wrong'), 'failed');
    assert.equal(lastRun('sign-in').broke.code, 'wrong_password');
    assert.equal(stats.loginAttempts, 1);
    noRooms(await agent.rooms(), 'sign_in_required');
  }],
  ['The site wants a one-time code', async () => {
    const agent = newAgent(), first = await agent.rooms();
    await person.openLink(first.sign_in_url); await person.approve();
    assert.equal(await person.signIn('ben@example.test'), 'failed');
    noRooms(await agent.call('wait_for_sign_in', { request_id: first.request_id, wait_seconds: 1 }), 'failed');
    assert.equal(lastRun('sign-in').broke.code, 'needs_code');
    assert.equal(vault.list().length, 0);
  }],
  ['Server error with an empty table', withFault('server-error', 'browser', 'site_error')],
  ['The table is gone (new design)', withFault('no-table', 'check', 'no_table')],
  ['The table has no rows', withFault('empty-table', 'check', 'empty_table')],
  ["The page shows another day", withFault('wrong-day', 'check', 'wrong_day')],
  ['The website refuses access', withFault('blocked', 'browser', 'site_refused', 'stopped')],
  ['One blank cell: that room is unknown', async () => {
    const agent = await signedInAgent();
    board.fault = 'blank-cell';
    const answer = await agent.rooms();
    assert.equal(answer.status, 'partial');
    assert.deepEqual(freeOf(answer), { ...TOMORROW_FREE, 'Room C': 'unknown' });
  }],
  ['The website never answers', async () => {
    const agent = await signedInAgent();
    board.fault = 'too-slow'; limits.read = 1500;       // 15 seconds in real use
    noRooms(await agent.rooms(), 'unknown');
    brokeAt('browser', 'too_slow');
  }],
  ['A page that tries to book by itself', async () => {
    const agent = await signedInAgent();
    board.fault = 'tries-to-book';
    assert.deepEqual(freeOf(await agent.rooms()), TOMORROW_FREE);
    assert.equal(lastRun().facts.blockedWrites, 1);
    assert.equal(board.writes, 0);
  }],
  ['An agent that was removed', async () => {
    const agent = await signedInAgent();
    agents.remove(agent.id);
    await assert.rejects(agent.rooms());
    assert.equal(vault.list().length, 0);
  }],
];
