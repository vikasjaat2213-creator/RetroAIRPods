import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';
const npmBin = isWin ? 'npm.cmd' : 'npm';

function runService(name, prefixDir, color) {
  const proc = spawn(npmBin, ['--prefix', prefixDir, 'run', 'dev'], {
    cwd: rootDir,
    stdio: 'pipe',
    shell: isWin,
    env: process.env,
  });

  const prefix = `\x1b[${color}m[${name}]\x1b[0m `;
  proc.stdout?.on('data', (chunk) => {
    for (const line of chunk.toString().split(/\r?\n/)) {
      if (line.trim()) process.stdout.write(prefix + line + '\n');
    }
  });
  proc.stderr?.on('data', (chunk) => {
    for (const line of chunk.toString().split(/\r?\n/)) {
      if (line.trim()) process.stderr.write(prefix + line + '\n');
    }
  });
  proc.on('exit', (code) => {
    console.log(`${prefix}exited with code ${code ?? 0}`);
  });
  return proc;
}

const backend = runService('backend', 'backend', '36');
const frontend = runService('frontend', 'frontend', '35');

function shutdown() {
  backend.kill();
  frontend.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
