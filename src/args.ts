export interface Target {
  name: string;
  version: string;
}

const EXACT = /^((?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*)@(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/;

/** Parses `<package>@<version>`. Only exact versions, so that results are reproducible. */
export function parseTarget(spec: string): Target {
  const match = EXACT.exec(spec);
  if (!match) {
    throw new Error(`Expected <package>@<exact version>, got "${spec}"`);
  }
  return { name: match[1]!, version: match[2]! };
}
