import { copyFileSync, existsSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import net from 'node:net';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const isWindows = process.platform === 'win32';
const children = [];
let shuttingDown = false;

function log(message) {
  process.stdout.write(`\n[dev] ${message}\n`);
}

function fail(message) {
  process.stderr.write(`\n[dev] ${message}\n`);
  process.exit(1);
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    shell: isWindows,
    ...options,
  });
  return result.status ?? 1;
}

function portBusy(port) {
  return new Promise((resolvePort) => {
    const socket = net.connect({ port, host: '127.0.0.1' });
    socket.once('connect', () => {
      socket.destroy();
      resolvePort(true);
    });
    socket.once('error', () => resolvePort(false));
  });
}

function stopChild(child) {
  if (!child || child.killed || !child.pid) return;
  if (isWindows) {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
      stdio: 'ignore',
      shell: true,
    });
    return;
  }
  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch {
    child.kill('SIGTERM');
  }
}

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) stopChild(child);
  process.exit(code);
}

function start(name, command, args, color) {
  const child = spawn(command, args, {
    cwd: root,
    shell: isWindows,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: process.env,
  });
  children.push(child);

  const prefix = `\x1b[${color}m[${name}]\x1b[0m`;
  const pipe = (stream, target) => {
    let buffer = '';
    const writeLine = (line) => target.write(`${prefix} ${line}\n`);
    const flush = () => {
      if (!buffer) return;
      writeLine(buffer.replace(/\r$/, ''));
      buffer = '';
    };
    stream.on('data', (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) writeLine(line.replace(/\r$/, ''));
    });
    stream.on('end', flush);
    stream.on('close', flush);
    return flush;
  };

  const flushStdout = pipe(child.stdout, process.stdout);
  const flushStderr = pipe(child.stderr, process.stderr);

  child.on('exit', (code) => {
    flushStdout();
    flushStderr();
    if (shuttingDown) return;
    log(`${name} stopped with code ${code ?? 0}. Shutting the dev stack down.`);
    shutdown(code ?? 0);
  });

  return child;
}

async function main() {
  if (!existsSync(resolve(root, '.env'))) {
    copyFileSync(resolve(root, '.env.example'), resolve(root, '.env'));
    log('Created .env from .env.example');
  }

  const dockerCheck = spawnSync('docker', ['info'], {
    stdio: 'ignore',
    shell: isWindows,
  });
  if ((dockerCheck.status ?? 1) !== 0) {
    fail(
      'Docker Desktop is not running. Start Docker Desktop, wait for the engine, then run pnpm dev again.',
    );
  }

  log('Starting Postgres and Redis...');
  if (run('docker', ['compose', 'up', '-d', '--wait', 'postgres', 'redis']) !== 0) {
    fail('Could not start Postgres and Redis. Check docker compose logs.');
  }

  // The local API and worker need these ports. Docker copies must not hold them.
  run('docker', ['compose', 'stop', 'api', 'worker'], { stdio: 'ignore' });

  log('Applying database migrations...');
  if (run('pnpm', ['--filter', '@carry-me/api', 'db:migrate']) !== 0) {
    fail('Database migration failed. Fix the error above, then run pnpm dev again.');
  }

  const countResult = spawnSync(
    'docker',
    [
      'compose',
      'exec',
      '-T',
      'postgres',
      'psql',
      '-U',
      'carry',
      '-d',
      'carryme',
      '-tAc',
      'select count(*) from users;',
    ],
    { cwd: root, encoding: 'utf8', shell: isWindows },
  );
  const userCount = Number.parseInt((countResult.stdout ?? '').trim(), 10);
  if (Number.isFinite(userCount) && userCount === 0) {
    log('No users found. Seeding demo accounts...');
    if (run('pnpm', ['--filter', '@carry-me/api', 'db:seed']) !== 0) {
      fail('Seed failed. Fix the error above, then run pnpm dev again.');
    }
  }

  if (await portBusy(3000)) {
    fail('Port 3000 is already in use. Stop the other web server, then run pnpm dev again.');
  }
  if (await portBusy(3001)) {
    fail('Port 3001 is already in use. Stop the other API process, then run pnpm dev again.');
  }

  log('Starting API, worker, and web...');
  start('api', 'pnpm', ['--filter', '@carry-me/api', 'start:dev'], '36');
  start('worker', 'pnpm', ['--filter', '@carry-me/api', 'start:worker:dev'], '33');
  start('web', 'pnpm', ['--filter', '@carry-me/web', 'dev'], '35');

  log('Carry Me is starting: web http://localhost:3000  api http://localhost:3001');
  log('All API, worker, web, Redis, queue, and cron logs stream here with [api] [worker] [web] prefixes. Grep for code= tokens such as REDIS_, QUEUE_, CRON_.');
  log('Press Ctrl+C to stop everything.');
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
process.on('exit', () => {
  if (!shuttingDown) {
    shuttingDown = true;
    for (const child of children) stopChild(child);
  }
});

void main();
