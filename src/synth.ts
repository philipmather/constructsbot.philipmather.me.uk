import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import type { Target } from './args.js';
import type { Template } from './inventory.js';

export type Exec = (command: string, args: string[], cwd: string, env: Record<string, string>) => void;

const TIMEOUT_MS = 5 * 60_000;
/** Needed to reach the npm registry. Never passed to the synth step. */
const NETWORK_VARIABLES = ['HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'NODE_EXTRA_CA_CERTS', 'npm_config_registry'];

export const defaultExec: Exec = (command, args, cwd, env) => {
  try {
    execFileSync(command, args, { cwd, env, timeout: TIMEOUT_MS, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (error) {
    const stderr = String((error as { stderr?: Buffer }).stderr ?? '').trim();
    throw new Error(`${command} ${args[0] ?? ''} failed:\n${stderr.split('\n').slice(-15).join('\n')}`, {
      cause: error,
    });
  }
};

const RUNNER = `import { App } from 'aws-cdk-lib';
import fixture from './fixture.ts';
const app = new App({ outdir: process.argv[2] });
fixture(app);
app.synth();
`;

function pick(names: string[]): Record<string, string> {
  return Object.fromEntries(names.flatMap((name) => (process.env[name] ? [[name, process.env[name]]] : [])));
}

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, 'utf8'));
}

/** Nested stages have their own directories; asset directories are not templates. */
function templateFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith('asset.')) return [];
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return templateFiles(path);
    return entry.name.endsWith('.template.json') ? [path] : [];
  });
}

/**
 * Installs the target without lifecycle scripts, then synthesizes the fixture
 * against it with a minimal environment.
 *
 * This is NOT a sandbox: synthesizing runs the package's code as the current user.
 */
export function synthesize(target: Target, fixture: string, exec: Exec = defaultExec): Template[] {
  const work = mkdtempSync(join(tmpdir(), 'constructsbot-'));
  try {
    const home = join(work, 'home');
    const out = join(work, 'cdk.out');
    mkdirSync(home);
    writeFileSync(join(work, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
    writeFileSync(join(work, 'run.mjs'), RUNNER);
    copyFileSync(fixture, join(work, 'fixture.ts'));

    const env = { ...pick(['PATH']), HOME: home };
    exec(
      'npm',
      ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--save-exact', `${target.name}@${target.version}`],
      work,
      { ...env, ...pick(NETWORK_VARIABLES) },
    );
    exec(process.execPath, ['run.mjs', out], work, env);

    const manifest = readJson(join(out, 'manifest.json')) as { missing?: unknown[] };
    if (manifest.missing?.length) {
      throw new Error('The fixture needs context lookups, so its templates are incomplete');
    }
    return templateFiles(out).map((file) => ({ file: relative(out, file), body: readJson(file) }));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
