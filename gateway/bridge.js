// For AI apps that can only start a local program, such as Claude Desktop.
// It passes messages between the app and Genkan and changes nothing. Genkan must be running.
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const address = process.env.GENKAN_URL ?? 'http://localhost:4800/mcp';
const app = new StdioServerTransport();
const genkan = new StreamableHTTPClientTransport(new URL(address), { requestInit: { headers: { Authorization: `Bearer ${process.env.GENKAN_KEY}` } } });

genkan.onmessage = (message) => app.send(message);
app.onmessage = async (message) => {
  try { await genkan.send(message); } catch (e) {
    console.error(e.message);
    if (message.id !== undefined) app.send({ jsonrpc: '2.0', id: message.id, error: { code: -32000, message: `Genkan did not answer. Is it running at ${address}?` } });
  }
};
app.onclose = () => process.exit(0);
process.stdin.on('end', () => process.exit(0));
await genkan.start();
await app.start();
