import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { synthesize } from '../src/synth.js';
import { defaultExec, type Exec } from '../src/workspace.js';

const target = { name: 'aws-cdk-lib', version: '2.0.0' };
const fixture = new URL('../fixtures/codepipeline.ts', import.meta.url).pathname;

/** Stands in for npm and the synth process, writing what `cdk synth` would. */
function fake(manifest: object) {
  const calls: { command: string; args: string[]; cwd: string; env: Record<string, string> }[] = [];
  const exec: Exec = (command, args, cwd, env) => {
    calls.push({ command, args, cwd, env });
    const out = args[1];
    if (command === 'npm' || !out) return;
    mkdirSync(join(out, 'assembly-Stage'), { recursive: true });
    mkdirSync(join(out, 'asset.abc'));
    writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest));
    writeFileSync(join(out, 'a.template.json'), '{"Resources":{}}');
    writeFileSync(join(out, 'assembly-Stage', 'b.nested.template.json'), '{}');
    writeFileSync(join(out, 'asset.abc', 'c.template.json'), '{}');
  };
  return { calls, exec };
}

describe('synthesize', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('installs without scripts and keeps credentials and proxies away from synth', () => {
    vi.stubEnv('AWS_SECRET_ACCESS_KEY', 'not-a-real-key');
    vi.stubEnv('HTTPS_PROXY', 'http://proxy.invalid');
    const { calls, exec } = fake({});
    const templates = synthesize(target, fixture, exec);

    expect(templates.map((t) => t.file).sort()).toEqual(['a.template.json', 'assembly-Stage/b.nested.template.json']);
    const [install, synth] = calls;
    expect(install?.args).toContain('--ignore-scripts');
    expect(install?.args).toContain('aws-cdk-lib@2.0.0');
    expect(install?.env).not.toHaveProperty('AWS_SECRET_ACCESS_KEY');
    expect(Object.keys(synth?.env ?? {}).sort()).toEqual(['HOME', 'PATH']);
    expect(existsSync(install?.cwd ?? '')).toBe(false);
  });

  it('fails when context lookups are missing', () => {
    expect(() => synthesize(target, fixture, fake({ missing: [{}] }).exec)).toThrow('context lookups');
  });
});

describe('defaultExec', () => {
  it('runs a command and reports why one failed', () => {
    const node = (script: string) => {
      defaultExec(process.execPath, ['-e', script], process.cwd(), {});
    };
    expect(() => {
      node('');
    }).not.toThrow();
    expect(() => {
      node('console.error("boom"); process.exit(1)');
    }).toThrow('boom');
  });
});
