import { copyFileSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Target } from './args.js';
import type { Template } from './inventory.js';
import { defaultExec, withWorkspace, type Exec } from './workspace.js';

const RUNNER = `import { App } from 'aws-cdk-lib';
import fixture from './fixture.ts';
const app = new App({ outdir: process.argv[2] });
fixture(app);
app.synth();
`;

export function readJson(file: string): unknown {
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
  return withWorkspace(exec, ({ directory, install, node }) => {
    const out = join(directory, 'cdk.out');
    writeFileSync(join(directory, 'run.mjs'), RUNNER);
    copyFileSync(fixture, join(directory, 'fixture.ts'));
    install([`${target.name}@${target.version}`]);
    node(['run.mjs', out]);

    const manifest = readJson(join(out, 'manifest.json')) as { missing?: unknown[] };
    if (manifest.missing?.length) {
      throw new Error('The fixture needs context lookups, so its templates are incomplete');
    }
    return templateFiles(out).map((file) => ({ file: relative(out, file), body: readJson(file) }));
  });
}
