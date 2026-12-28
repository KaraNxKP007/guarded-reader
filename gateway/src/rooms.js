// The page check for Room Board. It decides what may be believed.
// The rule: a gap in the page is never "free". It is "unknown".
import { CLOSE, OPEN } from './config.js';

// Runs inside the web page and copies out only the text we need. No decisions here.
export const copyTable = () => {
  const table = document.querySelector('table#bookings');
  if (!table) return null;
  const text = (el) => el?.innerText.trim() ?? '';
  return {
    caption: text(table.caption),
    rows: [...table.querySelectorAll('tbody tr')].map((tr) => ({ room: text(tr.querySelector('th')), cell: text(tr.querySelector('td')), lines: [...tr.querySelectorAll('td li')].map(text) })),
  };
};

const TIME = /^([01]\d|2[0-3]):([0-5]\d)\s*[–-]\s*([01]\d|2[0-3]):([0-5]\d)\b/;

// Returns { problem } or { rooms, unclear }.
export function checkTable(copy, date) {
  if (!copy) return { problem: 'no_table' };
  const [, shownDate, count] = /(\d{4}-\d{2}-\d{2}).*?(\d+) rooms/s.exec(copy.caption) ?? [];
  if (!shownDate) return { problem: 'no_table' };
  if (shownDate !== date) return { problem: 'wrong_day' };
  if (!copy.rows.length) return { problem: 'empty_table' };
  const rooms = copy.rows.map(readRow);
  // Rooms the page announced but did not show, or rows without a name, make the whole table doubtful.
  if (rooms.length !== Number(count) || new Set(rooms.map((r) => r.room)).size !== rooms.length || rooms.some((r) => !/^Room [A-Z]$/.test(r.room))) return { problem: 'no_table' };
  if (rooms.every((r) => r.availability === 'unknown')) return { problem: 'no_table' };
  return { rooms, unclear: rooms.filter((r) => r.availability === 'unknown').map((r) => r.room) };
}

function readRow({ room, cell, lines }) {
  if (cell === 'No bookings') return answer(room, []);
  const busy = lines.map((line) => TIME.exec(line)).map((m) => m && [`${m[1]}:${m[2]}`, `${m[3]}:${m[4]}`]);
  if (!busy.length || busy.some((b) => !b || b[0] >= b[1])) return { room, availability: 'unknown' };
  return answer(room, busy);
}

function answer(room, busy) {
  const free = freeTimes(busy);
  return { room, availability: free.length ? 'has free time' : 'fully booked', free };
}

// Turns booked times into free times. Booked 10:00–11:00 gives 09:00–10:00 and 11:00–18:00.
export function freeTimes(busy) {
  const free = [];
  let from = OPEN;
  for (const [start, end] of [...busy].sort()) {
    if (start > from) free.push(`${from}-${start < CLOSE ? start : CLOSE}`);
    if (end > from) from = end;
    if (from >= CLOSE) return free;
  }
  free.push(`${from}-${CLOSE}`);
  return free;
}
