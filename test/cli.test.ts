import { describe, expect, it } from 'vitest';
import { parseTarget } from '../src/args.js';
import { run } from '../src/run.js';

describe('parseTarget', () => {
  it('parses scoped and unscoped packages', () => {
    expect(parseTarget('aws-cdk-lib@2.1.0')).toEqual({ name: 'aws-cdk-lib', version: '2.1.0' });
    expect(parseTarget('@scope/pkg@1.0.0-rc.1')).toEqual({ name: '@scope/pkg', version: '1.0.0-rc.1' });
  });

  it.each(['pkg', 'pkg@latest', 'pkg@^1.0.0', '@scope/pkg', 'pkg@1.0.0; rm -rf /'])('rejects %s', (spec) => {
    expect(() => parseTarget(spec)).toThrow();
  });
});

describe('run', () => {
  it('never reports success while checks are unimplemented', () => {
    const lines: string[] = [];
    expect(run(['check', 'pkg@1.0.0'], (l) => lines.push(l))).toBe(2);
    expect(lines.join()).toContain('Nothing was audited');
  });

  it('prints usage for unknown commands', () => {
    const lines: string[] = [];
    expect(run([], (l) => lines.push(l))).toBe(2);
    expect(lines.join()).toContain('Usage');
  });
});
