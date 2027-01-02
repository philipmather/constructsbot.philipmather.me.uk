import { describe, expect, it } from 'vitest';
import { inventory } from '../src/inventory.js';
import { runtimeStatus } from '../src/runtimes.js';

const today = new Date('2027-01-02T00:00:00Z');
const fn = (properties: object) => ({ Type: 'AWS::Lambda::Function', Properties: properties });
const template = (Resources: object) => [{ file: 'a.template.json', body: { Resources } }];

describe('runtimeStatus', () => {
  it('treats the deprecation date itself as deprecated', () => {
    expect(runtimeStatus('nodejs22.x', new Date('2027-05-29T23:59:59Z'))).toBe('supported');
    expect(runtimeStatus('nodejs22.x', new Date('2027-05-30T00:00:00Z'))).toBe('deprecated');
  });

  it('does not assume an unlisted runtime is supported', () => {
    expect(runtimeStatus('nodejs99.x', today)).toBe('unknown');
  });
});

describe('inventory', () => {
  it('lists resources and checks Lambda runtimes', () => {
    const resources = inventory(
      template({
        Old: fn({ Runtime: 'python3.9' }),
        New: fn({ Runtime: 'nodejs24.x' }),
        Mapped: fn({ Runtime: { 'Fn::FindInMap': [] } }),
        Image: fn({ PackageType: 'Image' }),
        Queue: { Type: 'AWS::SQS::Queue' },
      }),
      today,
    );
    expect(resources.map((r) => [r.logicalId, r.runtime?.status])).toEqual([
      ['Old', 'deprecated'],
      ['New', 'supported'],
      ['Mapped', 'unknown'],
      ['Image', undefined],
      ['Queue', undefined],
    ]);
  });

  it.each([null, [], { Resources: [] }, { Resources: { A: {} } }])('rejects %j', (body) => {
    expect(() => inventory([{ file: 'a.template.json', body }], today)).toThrow('a.template.json');
  });
});
