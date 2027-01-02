import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type Exec = (command: string, args: string[], cwd: string, env: Record<string, string>) => void;

const TIMEOUT_MS = 5 * 60_000;
/** Needed to reach the npm registry. Never passed to anything but npm. */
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

function pick(names: string[]): Record<string, string> {
  return Object.fromEntries(names.flatMap((name) => (process.env[name] ? [[name, process.env[name]]] : [])));
}

export interface Workspace {
  directory: string;
  /** Installs exact package versions without running their lifecycle scripts. */
  install: (specs: string[]) => void;
  /** Runs a script in the workspace with only `PATH` and a temporary `HOME`. */
  node: (args: string[]) => void;
}

/** Runs `use` in a temporary directory that is removed afterwards. */
export function withWorkspace<T>(exec: Exec, use: (workspace: Workspace) => T): T {
  const directory = mkdtempSync(join(tmpdir(), 'constructsbot-'));
  try {
    const home = join(directory, 'home');
    mkdirSync(home);
    writeFileSync(join(directory, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
    const env = { ...pick(['PATH']), HOME: home };
    return use({
      directory,
      install: (specs) => {
        const args = ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--save-exact', ...specs];
        exec('npm', args, directory, { ...env, ...pick(NETWORK_VARIABLES) });
      },
      node: (args) => {
        exec(process.execPath, args, directory, env);
      },
    });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
