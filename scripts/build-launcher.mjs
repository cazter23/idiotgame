// =============================================================================
// LAUNCHER BUILD: `npm run build:launcher` builds the game and wraps it in one
// self-contained Go binary (launcher/) that serves it locally on 127.0.0.1 and
// opens a browser window. Output binaries land in dist-launcher/.
//
//   npm run build:launcher                 current OS/arch only
//   npm run build:launcher -- --all        Windows, Linux, and macOS (amd64 + arm64)
//   npm run build:launcher -- --no-web     reuse existing dist/ (skips Vite build)
//
// Requires Go 1.22+ (https://go.dev/dl). Set GO=/path/to/go if not on PATH.
// =============================================================================

import { build } from 'vite';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { platform, arch } from 'node:os';

const args = new Set(process.argv.slice(2));
const GAME = 'launcher/game';
const OUT = 'dist-launcher';
const pkgVersion = JSON.parse(readFileSync('package.json', 'utf8')).version;
const version = process.env.RELEASE_VERSION || `v${pkgVersion}`;
const go = process.env.GO || 'go';

const everything = [
  ['windows', 'amd64'],
  ['windows', 'arm64'],
  ['linux', 'amd64'],
  ['linux', 'arm64'],
  ['darwin', 'amd64'],
  ['darwin', 'arm64'],
];
const hostOs = { win32: 'windows', darwin: 'darwin' }[platform()] ?? 'linux';
const hostArch = { x64: 'amd64', arm64: 'arm64' }[arch()] ?? 'amd64';
const targets = args.has('--all') ? everything : [[hostOs, hostArch]];

const probe = spawnSync(go, ['version'], { encoding: 'utf8' });
if (probe.error || probe.status !== 0) {
  console.error('Go was not found. Install it from https://go.dev/dl, or set GO to the path of the go binary.');
  process.exit(1);
}

if (!args.has('--no-web')) {
  const typecheck = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', '--noEmit'], {
    stdio: 'inherit',
  });
  if (typecheck.status !== 0) process.exit(typecheck.status ?? 1);
  rmSync('dist', { recursive: true, force: true });
  await build({ logLevel: 'warn' });
}
if (!existsSync('dist/index.html')) {
  throw new Error('launcher build: dist/index.html is missing (run without --no-web)');
}

// Copy the Vite build into launcher/game/ for //go:embed (preserve .gitkeep).
mkdirSync(GAME, { recursive: true });
for (const name of readdirSync(GAME)) {
  if (name !== '.gitkeep') rmSync(join(GAME, name), { recursive: true, force: true });
}
cpSync('dist', GAME, { recursive: true });

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
for (const [goos, goarch] of targets) {
  const file = `keep-gary-alive-${goos}-${goarch}${goos === 'windows' ? '.exe' : ''}`;
  const result = spawnSync(
    go,
    ['build', '-trimpath', '-ldflags', `-s -w -X main.Version=${version}`, '-o', join('..', OUT, file), '.'],
    {
      cwd: 'launcher',
      stdio: 'inherit',
      env: { ...process.env, GOOS: goos, GOARCH: goarch, CGO_ENABLED: '0' },
    },
  );
  if (result.status !== 0) process.exit(result.status ?? 1);
  console.log(`${file}  ${(statSync(join(OUT, file)).size / 1024 / 1024).toFixed(1)} MB`);
}
