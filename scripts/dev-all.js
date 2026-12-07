import { spawn } from 'node:child_process';
import process from 'node:process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const viteBin = path.join(root, '..', 'node_modules', 'vite', 'bin', 'vite.js');
const jobs = [
  spawn(process.execPath, ['server.js'], { stdio: 'inherit', env: process.env, cwd: path.join(root, '..') }),
  spawn(process.execPath, [viteBin, '--host', '0.0.0.0'], { stdio: 'inherit', env: process.env, cwd: path.join(root, '..') })
];
for (const child of jobs) child.on('exit', code => {
  if (code && code !== 0) { for (const c of jobs) if (c.pid) c.kill(); process.exit(code); }
});
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => {
  for (const c of jobs) if (c.pid) c.kill(sig);
  process.exit(0);
});
