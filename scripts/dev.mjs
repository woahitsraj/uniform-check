import { spawn } from 'node:child_process';
import { createServer } from 'vite';
import electron from 'electron';

const server = await createServer({ server: { host: '127.0.0.1', port: 5173, strictPort: true } });
await server.listen();
const { ELECTRON_RUN_AS_NODE, ...env } = process.env;
const child = spawn(electron, ['.'], {
  stdio: 'inherit', env: { ...env, UNIFORM_DEV_URL: 'http://127.0.0.1:5173' }
});
async function stop() {
  child.kill();
  await server.close();
}
child.on('exit', async (code) => { await server.close(); process.exit(code ?? 0); });
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
