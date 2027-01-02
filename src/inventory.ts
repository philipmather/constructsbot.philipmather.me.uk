import { runtimeStatus, type RuntimeStatus } from './runtimes.js';

export interface Template {
  file: string;
  body: unknown;
}

export interface Resource {
  template: string;
  logicalId: string;
  type: string;
  /** Present for Lambda functions that are not container images. */
  runtime?: { name: string; status: RuntimeStatus };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function lambdaRuntime(properties: Record<string, unknown>, today: Date): Resource['runtime'] {
  if (properties.PackageType === 'Image') return undefined;
  const name = properties.Runtime;
  // An intrinsic function, or nothing at all, cannot be checked.
  if (typeof name !== 'string') return { name: 'unresolved', status: 'unknown' };
  return { name, status: runtimeStatus(name, today) };
}

export function inventory(templates: Template[], today: Date): Resource[] {
  return templates.flatMap(({ file, body }) => {
    const resources = isRecord(body) ? (body.Resources ?? {}) : undefined;
    if (!isRecord(resources)) throw new Error(`${file} is not a CloudFormation template`);
    return Object.entries(resources).map(([logicalId, resource]): Resource => {
      if (!isRecord(resource) || typeof resource.Type !== 'string') {
        throw new Error(`${file}: resource ${logicalId} has no type`);
      }
      const runtime =
        resource.Type === 'AWS::Lambda::Function'
          ? lambdaRuntime(isRecord(resource.Properties) ? resource.Properties : {}, today)
          : undefined;
      return { template: file, logicalId, type: resource.Type, ...(runtime && { runtime }) };
    });
  });
}
