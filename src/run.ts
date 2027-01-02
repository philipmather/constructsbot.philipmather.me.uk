import { fileURLToPath } from 'node:url';
import { parseTarget, type Target } from './args.js';
import { scanIam, type IamScan } from './iam.js';
import { inventory, type Resource, type Template } from './inventory.js';
import { scanWithNag, type NagFinding } from './nag.js';
import { synthesize } from './synth.js';

const USAGE = 'Usage: constructsbot check <package>@<version> [--fixture <file.ts>]';

/** Packages that ship with a fixture. Any other package needs `--fixture`. */
const FIXTURES = new Map([['aws-cdk-lib', fileURLToPath(new URL('../fixtures/codepipeline.ts', import.meta.url))]]);

export interface Dependencies {
  log: (line: string) => void;
  error: (line: string) => void;
  today?: Date;
  synthesize?: (target: Target, fixture: string) => Template[];
  scan?: (templates: Template[]) => NagFinding[];
}

/** Names come from untrusted templates, so keep them from driving the terminal. */
function printable(text: string): string {
  return text.replace(/\p{Cc}/gu, '?');
}

function report(resources: Resource[], log: (line: string) => void): void {
  log(`Resources (${String(resources.length)}):`);
  for (const { template, type, logicalId } of resources) log(printable(`  ${type}  ${logicalId}  [${template}]`));

  const functions = resources.filter((resource) => resource.runtime);
  log(`Lambda runtimes (${String(functions.length)}):`);
  for (const { logicalId, runtime } of functions) {
    log(printable(`  ${String(runtime?.name)}  ${String(runtime?.status).toUpperCase()}  ${logicalId}`));
  }
}

function reportIam(iam: IamScan, nag: NagFinding[], log: (line: string) => void): void {
  log(`IAM: ${String(iam.statements.length)} action and resource pairs, ${String(iam.findings.length)} high risk:`);
  for (const { rule, logicalId, detail } of iam.findings) log(printable(`  ${rule}  ${logicalId}  ${detail}`));

  log(`cdk-nag AwsSolutions findings (${String(nag.length)}):`);
  for (const { severity, rule, logicalId } of nag) {
    log(printable(`  ${severity.toUpperCase()}  ${rule}  ${logicalId}`));
  }
  log('IAM limits: Deny statements, conditions, boundaries, SCPs and resource-based policies are not evaluated.');
  log('Well-Architected and CVE checks are not run yet.');
}

/**
 * Returns the process exit code: 0 when there is nothing high risk, 1 when a
 * runtime is deprecated or unverified or there is a high risk IAM finding, and
 * 2 when the check could not be completed. cdk-nag findings are reported but do
 * not change the exit code.
 */
export function run(argv: string[], dependencies: Dependencies): number {
  const { log, error, today = new Date() } = dependencies;
  const [command, spec, flag, file, ...rest] = argv;
  if (command !== 'check' || !spec || (flag !== undefined && (flag !== '--fixture' || !file)) || rest.length > 0) {
    error(USAGE);
    return 2;
  }
  try {
    const target = parseTarget(spec);
    const fixture = file ?? FIXTURES.get(target.name);
    if (!fixture) throw new Error(`No built-in fixture for ${target.name}. Pass one with --fixture.`);

    error(`Warning: this runs code from ${spec} on your machine without a sandbox. Only check packages you trust.`);
    const templates = (dependencies.synthesize ?? synthesize)(target, fixture);
    const resources = inventory(templates, today);
    const iam = scanIam(templates);
    const nag = (dependencies.scan ?? scanWithNag)(templates);
    report(resources, log);
    reportIam(iam, nag, log);
    const unsupported = resources.some(({ runtime }) => runtime && runtime.status !== 'supported');
    return unsupported || iam.findings.length > 0 ? 1 : 0;
  } catch (cause) {
    error((cause as Error).message);
    return 2;
  }
}
