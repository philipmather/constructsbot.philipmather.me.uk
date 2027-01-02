import { fileURLToPath } from 'node:url';
import { parseTarget, type Target } from './args.js';
import { inventory, type Resource, type Template } from './inventory.js';
import { synthesize } from './synth.js';

const USAGE = 'Usage: constructsbot check <package>@<version> [--fixture <file.ts>]';

/** Packages that ship with a fixture. Any other package needs `--fixture`. */
const FIXTURES = new Map([['aws-cdk-lib', fileURLToPath(new URL('../fixtures/codepipeline.ts', import.meta.url))]]);

export interface Dependencies {
  log: (line: string) => void;
  error: (line: string) => void;
  today?: Date;
  synthesize?: (target: Target, fixture: string) => Template[];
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
  log('Only resources and Lambda runtimes are checked so far. IAM, Well-Architected and CVE checks are not run.');
}

/**
 * Returns the process exit code: 0 when every runtime is supported, 1 when one
 * is deprecated or cannot be verified, and 2 when nothing was checked.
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
    const resources = inventory((dependencies.synthesize ?? synthesize)(target, fixture), today);
    report(resources, log);
    return resources.some(({ runtime }) => runtime && runtime.status !== 'supported') ? 1 : 0;
  } catch (cause) {
    error((cause as Error).message);
    return 2;
  }
}
