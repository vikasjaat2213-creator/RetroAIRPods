import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const mingitCmd = path.join(
  os.homedir(),
  'AppData',
  'Local',
  'Microsoft',
  'WinGet',
  'Packages',
  'Git.MinGit_Microsoft.Winget.Source_8wekyb3d8bbwe',
  'cmd'
);
const ghBin = path.join(
  os.homedir(),
  'AppData',
  'Local',
  'Microsoft',
  'WinGet',
  'Packages',
  'GitHub.cli_Microsoft.Winget.Source_8wekyb3d8bbwe',
  'bin'
);

const extraDirs = [mingitCmd, ghBin].filter((dir) => fs.existsSync(dir));
const envWithTools = {
  ...process.env,
  PATH: `${extraDirs.join(path.delimiter)}${path.delimiter}${process.env.PATH || ''}`,
};

function resolveGitBinary() {
  const candidates = [
    path.join(mingitCmd, 'git.exe'),
    'C:\\Program Files\\Git\\cmd\\git.exe',
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return 'git';
}

const gitExe = resolveGitBinary();

const message =
  process.argv.slice(2).join(' ').trim() ||
  `Update RetroPods (${new Date().toISOString().slice(0, 16).replace('T', ' ')})`;

function runGit(args) {
  return execFileSync(gitExe, args, {
    cwd: path.resolve(process.cwd()),
    env: envWithTools,
    stdio: 'inherit',
  });
}

runGit(['add', '-A']);

const status = execFileSync(gitExe, ['status', '--porcelain'], {
  env: envWithTools,
  encoding: 'utf8',
}).trim();

if (status) {
  // Guard against accidentally staged secret or database files
  if (/(\.env($|\.)|\.db$)/im.test(status)) {
    console.error('ABORTED: A .env or .db file appears staged. Check .gitignore before pushing!');
    process.exit(1);
  }
  runGit(['commit', '-m', message]);
} else {
  console.log('Working tree clean; pushing any unpushed commits to origin/main...');
}

runGit(['push', 'origin', 'main']);
