import type { Template } from './inventory.js';

export interface Statement {
  template: string;
  /** Logical ID of the resource that declares the policy. */
  logicalId: string;
  effect: string;
  action: string;
  resource: string;
}

export interface IamFinding {
  template: string;
  logicalId: string;
  rule: 'CB-IAM-PASSROLE' | 'CB-IAM-ADMIN' | 'CB-IAM-UNEVALUATED';
  detail: string;
}

export interface IamScan {
  statements: Statement[];
  findings: IamFinding[];
}

/** Stands for a value that cannot be worked out from the template. */
const UNRESOLVED = '<unresolved>';
const ADMIN_POLICIES = ['AdministratorAccess', 'IAMFullAccess'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function list(value: unknown): unknown[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

/** Shows a reference the way `Fn::Sub` writes one. */
function placeholder(name: string): string {
  return '$' + `{${name}}`;
}

/** Turns the common intrinsic functions into readable text. */
function render(value: unknown): string {
  if (typeof value === 'string') return value;
  if (!isRecord(value)) return UNRESOLVED;
  if (typeof value.Ref === 'string') return placeholder(value.Ref);
  const getAtt = value['Fn::GetAtt'];
  if (Array.isArray(getAtt)) return placeholder(getAtt.join('.'));
  const sub = value['Fn::Sub'];
  if (typeof sub === 'string') return sub;
  const join = value['Fn::Join'];
  if (Array.isArray(join) && typeof join[0] === 'string' && Array.isArray(join[1])) {
    return join[1].map(render).join(join[0]);
  }
  return UNRESOLVED;
}

/** IAM action patterns are case insensitive and allow `*` and `?`. */
export function actionMatches(pattern: string, action: string): boolean {
  const source = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replaceAll('*', '.*')
    .replaceAll('?', '.');
  return new RegExp(`^${source}$`, 'i').test(action);
}

function documents(type: string, properties: Record<string, unknown>): unknown[] {
  if (/^AWS::IAM::(Policy|ManagedPolicy|RolePolicy|UserPolicy|GroupPolicy)$/.test(type)) {
    return [properties.PolicyDocument];
  }
  if (/^AWS::IAM::(Role|User|Group)$/.test(type)) {
    return list(properties.Policies).map((policy) => (isRecord(policy) ? policy.PolicyDocument : policy));
  }
  return [];
}

/**
 * Flattens identity policies to one row per action and resource.
 *
 * Not evaluated: `Deny` statements, conditions, permissions boundaries, service
 * control policies and resource-based policies. `NotAction`, `NotResource` and
 * values that cannot be resolved are reported as unevaluated.
 */
export function scanIam(templates: Template[]): IamScan {
  const statements: Statement[] = [];
  const findings: IamFinding[] = [];

  for (const { file, body } of templates) {
    const resources = isRecord(body) && isRecord(body.Resources) ? body.Resources : {};
    for (const [logicalId, resource] of Object.entries(resources)) {
      if (!isRecord(resource) || typeof resource.Type !== 'string' || !isRecord(resource.Properties)) continue;
      const add = (rule: IamFinding['rule'], detail: string) =>
        findings.push({ template: file, logicalId, rule, detail });

      if (/^AWS::IAM::(Role|User|Group)$/.test(resource.Type)) {
        for (const arn of list(resource.Properties.ManagedPolicyArns).map(render)) {
          const admin = ADMIN_POLICIES.find((name) => arn.endsWith(`:policy/${name}`));
          if (admin) add('CB-IAM-ADMIN', `attaches ${admin}`);
        }
      }

      for (const document of documents(resource.Type, resource.Properties)) {
        if (!isRecord(document) || document.Statement === undefined) {
          add('CB-IAM-UNEVALUATED', 'policy document cannot be read');
          continue;
        }
        for (const statement of list(document.Statement)) {
          if (!isRecord(statement) || (statement.Effect !== 'Allow' && statement.Effect !== 'Deny')) {
            add('CB-IAM-UNEVALUATED', 'statement cannot be read');
            continue;
          }
          const effect = statement.Effect;
          if (statement.NotAction !== undefined || statement.NotResource !== undefined) {
            if (effect === 'Allow') add('CB-IAM-UNEVALUATED', 'Allow with NotAction or NotResource');
            continue;
          }
          for (const action of list(statement.Action).map(render)) {
            for (const target of list(statement.Resource).map(render)) {
              statements.push({ template: file, logicalId, effect, action, resource: target });
              if (effect !== 'Allow') continue;
              if (action.includes(UNRESOLVED)) {
                add('CB-IAM-UNEVALUATED', 'action cannot be resolved');
              } else if (action === '*' || action.toLowerCase() === 'iam:*') {
                add('CB-IAM-ADMIN', `allows ${action} on ${target}`);
              }
              if (actionMatches(action, 'iam:PassRole') && (target.includes('*') || target.includes(UNRESOLVED))) {
                add('CB-IAM-PASSROLE', `allows iam:PassRole through ${action} on ${target}`);
              }
            }
          }
        }
      }
    }
  }
  return { statements, findings };
}
