import { parseTarget } from './args.js';

const USAGE = 'Usage: constructsbot check <package>@<version>';

/** Returns the process exit code: 2 means nothing was checked. */
export function run(argv: string[], log: (line: string) => void): number {
  const [command, spec, ...rest] = argv;
  if (command !== 'check' || !spec || rest.length > 0) {
    log(USAGE);
    return 2;
  }
  try {
    const { name, version } = parseTarget(spec);
    log(`Checks are not implemented yet. Nothing was audited for ${name}@${version}.`);
  } catch (error) {
    log((error as Error).message);
  }
  return 2;
}
