import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseReport, scanWithNag, SCANNER_PACKAGES, withoutMetadata } from '../src/nag.js';
import type { Exec } from '../src/workspace.js';

const templates = [{ file: 'a.template.json', body: { Resources: {} } }];
const violation = {
  ruleName: 'AwsSolutions-IAM5[Resource::*]',
  description: 'wildcard',
  severity: 'error',
  violatingConstructs: [{ constructPath: 'T0/Included/MyPolicy' }],
};
const report = (conclusion: string, violations: (typeof violation)[]) => ({
  pluginReports: [{ pluginName: 'AwsSolutions', conclusion, violations }],
});

describe('nag', () => {
  it('uses the same versions as the lockfile', () => {
    const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
      devDependencies: Record<string, string>;
    };
    expect(manifest.devDependencies).toMatchObject(SCANNER_PACKAGES);
  });

  it('strips metadata that could suppress rules', () => {
    const body = { Metadata: {}, Resources: { A: { Type: 'T', Metadata: { cdk_nag: {} } }, B: null } };
    expect(withoutMetadata(body)).toEqual({ Resources: { A: { Type: 'T' }, B: null } });
    expect(withoutMetadata({ Metadata: {} })).toEqual({});
    expect(withoutMetadata(null)).toBeNull();
  });

  it('maps findings back to their template and logical ID', () => {
    expect(parseReport(report('failure', [violation]), templates)).toMatchObject([
      { template: 'a.template.json', logicalId: 'MyPolicy', severity: 'error' },
    ]);
    expect(parseReport(report('success', []), templates)).toEqual([]);
  });

  it.each([{}, report('failure', [])])('fails when cdk-nag did not complete: %j', (broken) => {
    expect(() => parseReport(broken, templates)).toThrow('did not complete');
  });

  it('installs only its own pinned packages and reads the report', () => {
    const installed: string[] = [];
    const exec: Exec = (command, args, cwd) => {
      if (command === 'npm') {
        installed.push(...args.filter((arg) => arg.includes('@')));
        return;
      }
      mkdirSync(join(cwd, 'cdk.out'));
      writeFileSync(join(cwd, 'cdk.out', 'validation-report.json'), JSON.stringify(report('failure', [violation])));
    };
    expect(scanWithNag(templates, exec)).toHaveLength(1);
    expect(installed).toEqual(['aws-cdk-lib@2.279.0', 'constructs@10.8.1', 'cdk-nag@3.1.0']);
  });
});
