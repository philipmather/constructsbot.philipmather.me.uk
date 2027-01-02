import { describe, expect, it } from 'vitest';
import { actionMatches, scanIam } from '../src/iam.js';

const scan = (Resources: object) => scanIam([{ file: 'a.template.json', body: { Resources } }]);
const policy = (...Statement: object[]) => ({
  Type: 'AWS::IAM::Policy',
  Properties: { PolicyDocument: { Statement } },
});
const allow = (Action: unknown, Resource: unknown) => ({ Effect: 'Allow', Action, Resource });
const rules = (Resources: object) => scan(Resources).findings.map((f) => f.rule);

describe('actionMatches', () => {
  it.each(['iam:PassRole', 'IAM:passrole', 'iam:*', 'iam:Pass*', '*', 'iam:PassRol?'])('%s matches', (pattern) => {
    expect(actionMatches(pattern, 'iam:PassRole')).toBe(true);
  });

  it.each(['iam:Pass', 's3:*', 'iam.PassRole', 'iam:PassRole.'])('%s does not match', (pattern) => {
    expect(actionMatches(pattern, 'iam:PassRole')).toBe(false);
  });
});

describe('scanIam', () => {
  it('flattens statements to one row per action and resource', () => {
    const { statements } = scan({ P: policy(allow(['s3:GetObject', 's3:PutObject'], ['a', 'b'])) });
    expect(statements).toHaveLength(4);
  });

  it.each(['iam:PassRole', 'iam:Pass*'])('flags %s on a wildcard resource', (action) => {
    expect(rules({ P: policy(allow(action, 'arn:aws:iam::123456789012:role/*')) })).toEqual(['CB-IAM-PASSROLE']);
  });

  it('accepts PassRole scoped to one role, and ignores Deny', () => {
    const role = { 'Fn::GetAtt': ['Role', 'Arn'] };
    expect(rules({ P: policy(allow('iam:PassRole', role), { Effect: 'Deny', Action: '*', Resource: '*' }) })).toEqual(
      [],
    );
  });

  it('renders joined ARNs and flags resources it cannot resolve', () => {
    const joined = { 'Fn::Join': ['', ['arn:', { Ref: 'AWS::Partition' }, ':iam::1:role/*']] };
    expect(scan({ P: policy(allow('iam:PassRole', joined)) }).findings[0]?.detail).toContain(
      'arn:${AWS::Partition}:iam::1:role/*',
    );
    expect(rules({ P: policy(allow('iam:PassRole', { 'Fn::ImportValue': 'x' })) })).toEqual(['CB-IAM-PASSROLE']);
  });

  it('reads inline role policies and admin managed policies', () => {
    const Role = {
      Type: 'AWS::IAM::Role',
      Properties: {
        ManagedPolicyArns: [
          { 'Fn::Join': ['', ['arn:', { Ref: 'AWS::Partition' }, ':iam::aws:policy/AdministratorAccess']] },
        ],
        Policies: [{ PolicyDocument: { Statement: allow('iam:*', 'x') } }],
      },
    };
    expect(rules({ Role })).toEqual(['CB-IAM-ADMIN', 'CB-IAM-ADMIN']);
  });

  it.each([
    [{ Effect: 'Allow', NotAction: 's3:*', Resource: '*' }],
    [{ Effect: 'Allow', Action: { 'Fn::If': [] }, Resource: 'x' }],
    [{ 'Fn::If': [] }],
  ])('reports %j as unevaluated', (statement) => {
    expect(rules({ P: policy(statement) })).toEqual(['CB-IAM-UNEVALUATED']);
  });

  it('reports an unreadable policy document', () => {
    expect(rules({ P: { Type: 'AWS::IAM::ManagedPolicy', Properties: {} } })).toEqual(['CB-IAM-UNEVALUATED']);
  });
});
