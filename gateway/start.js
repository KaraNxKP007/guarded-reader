// Starts Genkan and its mock website:  npm run gateway
import { pathToFileURL } from 'node:url';
import { closeBrowser } from '../src/browser.js';
import { ORIGIN, PORT, ROOM_BOARD } from './src/config.js';
import { hasOwner, setupCode } from './src/owner.js';
import { startGateway } from './src/server.js';
import { startRoomBoard } from './site/room-board.js';

export async function start() {
  const servers = [await startRoomBoard(), await startGateway()];
  return async () => { for (const s of servers) { s.closeAllConnections(); s.close(); } await closeBrowser(); };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const stop = await start().catch((e) => {
    console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} or ${PORT + 1} is already in use. Is Genkan already running in another terminal? Stop it with Ctrl+C first.` : e);
    process.exit(1);
  });
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, async () => { setTimeout(() => process.exit(0), 2000); await stop(); process.exit(0); });
  console.log(hasOwner()
    ? `\nGenkan is running. Open ${ORIGIN}\n`
    : `\nGenkan is running. This is the first start, so set it up here:\n\n  ${ORIGIN}/?setup=${setupCode}\n`);
  console.log(`The mock website is ${ROOM_BOARD.origin}\nPress Ctrl+C to stop.`);
}
