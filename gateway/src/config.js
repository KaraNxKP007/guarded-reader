// Every setting in one place.
import { fileURLToPath } from 'node:url';

export const PORT = Number(process.env.GENKAN_PORT ?? 4800);
export const SITE_PORT = PORT + 1;
export const ORIGIN = `http://localhost:${PORT}`;
export const DATA = process.env.GENKAN_DATA ?? fileURLToPath(new URL('../.data/', import.meta.url));

// The website the agent asks about. It is our own mock site, with made-up people and bookings.
// It uses 127.0.0.1, not localhost: browsers share cookies between ports of the same name, and
// the website must never receive the cookie of Genkan's own screen.
export const ROOM_BOARD = { id: 'room-board', name: 'Room Board', origin: `http://127.0.0.1:${SITE_PORT}`, mock: true };
export const OPEN = '09:00', CLOSE = '18:00';          // office hours at Room Board

export const limits = {
  request: 10 * 60_000,            // a sign-in link works for 10 minutes
  session: 7 * 24 * 60 * 60_000,   // a saved login is kept for 7 days at most
  read: 15_000,                    // give up on a page after 15 seconds
};

// How old a link or a login is. Tests move this clock forward instead of waiting 7 days.
let ahead = 0;
export const clock = { now: () => Date.now() + ahead, jump: (ms) => { ahead += ms; }, reset: () => { ahead = 0; } };
