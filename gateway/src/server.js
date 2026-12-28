// Puts the parts behind one address: /mcp for AI agents, /signin for the person, / for the live screen.
import express from 'express';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import * as agents from './agents.js';
import { api } from './api.js';
import { ORIGIN, PORT } from './config.js';
import { Run } from './log.js';
import { signInRoutes, sweep } from './signin.js';
import { toolsFor } from './tools.js';

const web = fileURLToPath(new URL('../web', import.meta.url));
// Sends one file. "allow" is needed when the project sits in a folder whose name starts with a dot.
const file = (...path) => (_, res) => res.sendFile(join(...path), { dotfiles: 'allow' });
const packageFile = (name, ...rest) => {
  const found = createRequire(import.meta.url).resolve(name), at = join('node_modules', ...name.split('/'));
  return file(found.slice(0, found.lastIndexOf(at) + at.length), ...rest);
};

export function startGateway() {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    // Only this computer, by this name. It stops a web page elsewhere from pretending to be localhost.
    if (req.headers.host !== `localhost:${PORT}`) return res.status(403).send(`Open ${ORIGIN} instead.`);
    // Other websites, open in the same browser, may not send anything here.
    if (req.headers.origin && req.headers.origin !== ORIGIN) return res.status(403).json({ error: 'Wrong origin.' });
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });
  app.use(express.json({ limit: '200kb' }));

  app.post('/mcp', async (req, res) => {
    const agent = agents.fromRequest(req);
    if (!agent) {
      if (req.body?.method === 'initialize') { const run = new Run('read', { name: 'Unknown program' }, 'Tried to connect'); run.step('rules', 'Checking the key of the agent'); run.end('unknown_agent'); }
      return res.status(401).json({ error: 'Unknown agent. Connect it on the Agents page first.' });
    }
    agents.seen(agent, req.body?.method === 'initialize' ? req.body.params?.clientInfo : undefined);
    const server = toolsFor(agent), transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => { transport.close(); server.close(); });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  });
  app.all('/mcp', (req, res) => res.set('Allow', 'POST').status(405).end());

  app.use('/signin', signInRoutes);
  app.use('/api', api);
  app.get('/passkey.js', packageFile('@simplewebauthn/browser', 'dist', 'bundle', 'index.umd.min.js'));
  app.get('/fonts/text.woff2', packageFile('@fontsource-variable/instrument-sans', 'files', 'instrument-sans-latin-wdth-normal.woff2'));
  app.get('/fonts/mono.woff2', packageFile('@fontsource-variable/jetbrains-mono', 'files', 'jetbrains-mono-latin-wght-normal.woff2'));
  app.get('/', file(web, 'index.html'));
  app.use('/web', express.static(web));
  // A fault never shows its details to the caller. They go to the terminal.
  app.use((err, req, res, _next) => { console.error(err); res.status(err.status ?? 500).json({ error: 'Something went wrong inside Genkan.' }); });

  const timer = setInterval(sweep, 1000);
  return new Promise((done, fail) => {
    const server = app.listen(PORT, '127.0.0.1', (error) => (error ? fail(error) : done(server)));
    server.on('close', () => clearInterval(timer));
  });
}
