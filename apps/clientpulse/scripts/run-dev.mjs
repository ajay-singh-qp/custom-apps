import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';

const rawArgs = process.argv.slice(2);

function getPortFromArgs(args) {
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if ((arg === '-p' || arg === '--port') && args[i + 1]) {
      return Number(args[i + 1]) || 3000;
    }
    if (arg.startsWith('--port=')) {
      return Number(arg.split('=')[1]) || 3000;
    }
  }
  return 3000;
}

function canBindHost(port, host) {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once('error', (err) => {
      if (err && err.code === 'EADDRNOTAVAIL') return resolve(true);
      return resolve(false);
    });
    tester.once('listening', () => {
      tester.close(() => resolve(true));
    });
    tester.listen(port, host);
  });
}

async function isPortFree(port) {
  const hosts = ['0.0.0.0', '127.0.0.1', '::'];
  for (const host of hosts) {
    if (!(await canBindHost(port, host))) return false;
  }
  return true;
}

const port = getPortFromArgs(rawArgs);
const hasPortFlag = rawArgs.some((a) => a === '-p' || a === '--port' || a.startsWith('--port='));
const nextArgs = ['dev', ...(hasPortFlag ? [] : ['-p', String(port)]), ...rawArgs];

const free = await isPortFree(port);
if (!free) {
  console.error(
    `[dev] Port ${port} is already in use (for example by ClientPulseServer). ` +
      `Run "npm run stop" (or stop ClientPulseServer) first, or pass a different port like "-p 3005".`
  );
  process.exit(1);
}

const currentNodeOptions = process.env.NODE_OPTIONS || '';
const nodeOptions = currentNodeOptions.includes('--max-old-space-size')
  ? currentNodeOptions
  : `${currentNodeOptions} --max-old-space-size=4096`.trim();

const nextBin = path.join(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next');
const child = spawn(process.execPath, [nextBin, ...nextArgs], {
  stdio: 'inherit',
  env: {
    ...process.env,
    NODE_OPTIONS: nodeOptions,
  },
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
