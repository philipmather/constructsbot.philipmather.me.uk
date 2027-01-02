import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Template } from './inventory.js';
import { readJson } from './synth.js';
import { defaultExec, withWorkspace, type Exec } from './workspace.js';

/** Kept equal to `devDependencies` by a test. */
export const SCANNER_PACKAGES = { 'aws-cdk-lib': '2.279.0', constructs: '10.8.1', 'cdk-nag': '3.1.0' };

export interface NagFinding {
  template: string;
  logicalId: string;
  rule: string;
  severity: string;
  description: string;
}

/*
 * cdk-nag runs here against the templates alone, in a process that never loads
 * the audited package. Run alongside it, the package could acknowledge rules and
 * hide its own findings.
 */
const RUNNER = `import { existsSync } from 'node:fs';
import { App, DefaultStackSynthesizer, Stack, Validations } from 'aws-cdk-lib';
import { CfnInclude } from 'aws-cdk-lib/cloudformation-include';
import { AwsSolutionsChecks } from 'cdk-nag';
const app = new App({ outdir: 'cdk.out' });
for (let i = 0; i < Number(process.argv[2]); i++) {
  const synthesizer = new DefaultStackSynthesizer({ generateBootstrapVersionRule: false });
  const stack = new Stack(app, 'T' + i, { synthesizer });
  new CfnInclude(stack, 'Included', { templateFile: i + '.json' });
}
Validations.of(app).addPlugins(new AwsSolutionsChecks(app));
try {
  app.synth();
} catch (error) {
  // Findings make synth throw after the report is written.
  if (!existsSync('cdk.out/validation-report.json')) throw error;
}
// Synth also marks the process as failed when there are findings.
process.exitCode = 0;
`;

interface Report {
  pluginReports?: {
    pluginName: string;
    conclusion: string;
    violations: {
      ruleName: string;
      description: string;
      severity: string;
      violatingConstructs: { constructPath: string }[];
    }[];
  }[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function withoutKey(record: Record<string, unknown>, key: string): Record<string, unknown> {
  return Object.fromEntries(Object.entries(record).filter(([name]) => name !== key));
}

/** Removes metadata, which is where a template could carry rule suppressions. */
export function withoutMetadata(body: unknown): unknown {
  if (!isRecord(body)) return body;
  const { Resources } = body;
  const rest = withoutKey(body, 'Metadata');
  if (!isRecord(Resources)) return rest;
  const resources = Object.entries(Resources).map(([id, resource]): [string, unknown] => [
    id,
    isRecord(resource) ? withoutKey(resource, 'Metadata') : resource,
  ]);
  return { ...rest, Resources: Object.fromEntries(resources) };
}

export function parseReport(report: Report, templates: Template[]): NagFinding[] {
  const plugin = report.pluginReports?.find(({ pluginName }) => pluginName === 'AwsSolutions');
  if (!plugin || (plugin.conclusion !== 'success' && plugin.violations.length === 0)) {
    throw new Error('cdk-nag did not complete');
  }
  return plugin.violations.flatMap(({ ruleName, description, severity, violatingConstructs }) =>
    violatingConstructs.map(({ constructPath }) => {
      const [stack = '', , logicalId = ''] = constructPath.split('/');
      const template = templates[Number(stack.slice(1))]?.file ?? constructPath;
      return { template, logicalId, rule: ruleName, severity, description };
    }),
  );
}

export function scanWithNag(templates: Template[], exec: Exec = defaultExec): NagFinding[] {
  return withWorkspace(exec, ({ directory, install, node }) => {
    templates.forEach(({ body }, index) => {
      writeFileSync(join(directory, `${String(index)}.json`), JSON.stringify(withoutMetadata(body)));
    });
    writeFileSync(join(directory, 'scan.mjs'), RUNNER);
    install(Object.entries(SCANNER_PACKAGES).map(([name, version]) => `${name}@${version}`));
    node(['scan.mjs', String(templates.length)]);
    return parseReport(readJson(join(directory, 'cdk.out', 'validation-report.json')) as Report, templates);
  });
}
