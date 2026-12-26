// Reads one address: npm run read -- https://example.com
import { connect } from './client.js';

const reader = await connect();
const result = await reader.read(process.argv[2] ?? 'https://example.com');
console.log(result);
process.exitCode = result.status === 'ok' ? 0 : 1;
await reader.close();
