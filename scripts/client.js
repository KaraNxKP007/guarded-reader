// A small MCP client. It does what an AI client does: starts the server and calls the tool.
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

export async function connect(...flags) {
  const client = new Client({ name: 'demo-client', version: '1.0.0' });
  const file = fileURLToPath(new URL('../src/server.js', import.meta.url));
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [file, ...flags], env: process.env }));
  return {
    read: async (url) => JSON.parse((await client.callTool({ name: 'read_page', arguments: { url } })).content[0].text),
    close: () => client.close(),
  };
}
