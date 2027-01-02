import { describe, expect, it } from 'vitest';
import { run, type Dependencies } from '../src/run.js';

function invoke(argv: string[], runtime = 'nodejs24.x', overrides: Partial<Dependencies> = {}) {
  const output: string[] = [];
  const code = run(argv, {
    log: (line) => output.push(line),
    error: (line) => output.push(line),
    today: new Date('2027-01-02T00:00:00Z'),
    scan: () => [{ template: 'a', logicalId: 'Fn', rule: 'AwsSolutions-L1', severity: 'error', description: '' }],
    synthesize: () => [
      {
        file: 'a.template.json',
        body: { Resources: { Fn: { Type: 'AWS::Lambda::Function', Properties: { Runtime: runtime } } } },
      },
    ],
    ...overrides,
  });
  return { code, output: output.join('\n') };
}

describe('run', () => {
  it('reports resources and says what was not checked', () => {
    const { code, output } = invoke(['check', 'aws-cdk-lib@2.0.0']);
    expect(code).toBe(0);
    expect(output).toContain('nodejs24.x  SUPPORTED  Fn');
    expect(output).toContain('not run');
    expect(output).toContain('ERROR  AwsSolutions-L1  Fn');
    expect(output).toContain('without a sandbox');
  });

  it.each(['nodejs18.x', 'nodejs99.x'])('exits 1 for %s', (runtime) => {
    expect(invoke(['check', 'aws-cdk-lib@2.0.0'], runtime).code).toBe(1);
  });

  it('accepts a fixture for other packages, and requires one', () => {
    expect(invoke(['check', 'other@1.0.0', '--fixture', 'f.ts']).code).toBe(0);
    expect(invoke(['check', 'other@1.0.0']).output).toContain('--fixture');
  });

  it.each([[[]], [['check']], [['check', 'a@1.0.0', '--fixture']], [['check', 'a@1.0.0', '--nope', 'x']]])(
    'prints usage for %j',
    (argv) => {
      const { code, output } = invoke(argv);
      expect(code).toBe(2);
      expect(output).toContain('Usage');
    },
  );

  it('exits 1 for a high risk IAM finding', () => {
    const Statement = { Effect: 'Allow', Action: 'iam:*', Resource: '*' };
    const { code, output } = invoke(['check', 'aws-cdk-lib@2.0.0'], undefined, {
      synthesize: () => [
        {
          file: 'a.template.json',
          body: { Resources: { P: { Type: 'AWS::IAM::Policy', Properties: { PolicyDocument: { Statement } } } } },
        },
      ],
    });
    expect(code).toBe(1);
    expect(output).toContain('CB-IAM-PASSROLE  P');
  });

  it('strips control characters from names', () => {
    expect(invoke(['check', 'aws-cdk-lib@2.0.0'], 'x\u001b[2J').output).not.toContain('\u001b');
  });

  it('exits 2 when synthesis fails', () => {
    const { code, output } = invoke(['check', 'aws-cdk-lib@2.0.0'], undefined, {
      synthesize: () => {
        throw new Error('npm install failed');
      },
    });
    expect(code).toBe(2);
    expect(output).toContain('npm install failed');
  });
});
