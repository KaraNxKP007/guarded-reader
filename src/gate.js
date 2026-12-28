// The gate: a small proxy on this computer. The browser has no other way out, so every
// connection passes here: the page, its redirects, its images and its scripts.
// It connects to the exact address it checked, so the name cannot change its meaning in between.
import http from 'node:http';
import net from 'node:net';
import { checkUrl, findPublicAddress } from './request-check.js';

export async function startGate({ allowTestSite, testOrigin, sites, lookup } = {}) {
  const refused = new Map();      // host -> reason
  const sockets = new Set();
  const refuse = (check, socket) => { refused.set(check.host, check.reason); socket.destroy(); };

  // Plain http. Only our own test site may use it.
  const server = http.createServer((req, res) => {
    const check = checkUrl(req.url, { allowTestSite, testOrigin, sites });
    if (!check.ok || check.url.protocol !== 'http:') return refuse({ reason: 'only https addresses are allowed', ...check }, req.socket);
    const { port, pathname, search } = check.url;
    const onward = http.request({ host: '127.0.0.1', port, path: pathname + search, method: req.method, headers: req.headers }, (answer) => {
      res.writeHead(answer.statusCode, answer.headers);
      answer.pipe(res);
    });
    onward.on('error', () => res.destroy());
    res.on('close', () => onward.destroy());
    req.pipe(onward);
  });

  // https. The browser asks for a tunnel to "host:443".
  server.on('connect', async (req, socket, head) => {
    socket.on('error', () => {});
    const check = checkUrl(`https://${req.url}`, { sites });
    if (!check.ok) return refuse(check, socket);
    const found = await findPublicAddress(check.host, lookup);
    if (!found.ok) return refuse(found, socket);
    const onward = net.connect(443, found.address, () => {
      socket.write('HTTP/1.1 200 OK\r\n\r\n');
      onward.write(head);
      onward.pipe(socket).pipe(onward);
    });
    sockets.add(onward);
    onward.on('error', () => socket.destroy());
    onward.on('close', () => { sockets.delete(onward); socket.destroy(); });
    socket.on('close', () => onward.destroy());
  });

  server.on('connection', (s) => { sockets.add(s); s.on('close', () => sockets.delete(s)); });
  await new Promise((done, fail) => server.once('error', fail).listen(0, '127.0.0.1', done));
  return {
    address: `http://127.0.0.1:${server.address().port}`,
    refused,
    close: () => { server.close(); for (const s of sockets) s.destroy(); },
  };
}
