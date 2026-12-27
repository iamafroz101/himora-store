import { spawn } from 'node:child_process';

const children = [];
let stopping = false;

function start(name, command, args) {
  const child = spawn(command, args, { stdio: 'inherit', env: process.env, shell: process.platform === 'win32' });
  children.push(child);
  child.on('exit', (code) => {
    if (!stopping) {
      console.error(`[himora] ${name} exited (code ${code}). Stopping dev server.`);
      stop(code || 1);
    }
  });
  return child;
}

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (!child.killed) child.kill('SIGTERM');
  }
  setTimeout(() => process.exit(code), 300).unref();
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));

start('database api', process.execPath, ['server/index.js']);
start('vite', process.execPath, ['node_modules/vite/bin/vite.js']);
