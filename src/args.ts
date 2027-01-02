export interface Target {
  name: string;
  version: string;
}

const EXACT = /^((?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*)@(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/;

/** Parses `<package>@<version>`. Only exact versions, so that results are reproducible. */
export function parseTarget(spec: string): Target {
  const match = EXACT.exec(spec);
  const [, name, version] = match ?? [];
  if (!name || !version) {
    throw new Error(`Expected <package>@<exact version>, got "${spec}"`);
  }
  return { name, version };
}
