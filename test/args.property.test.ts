import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parseTarget } from '../src/args.js';

const segment = fc.stringMatching(/^[a-z0-9][a-z0-9._-]{0,20}$/);
const name = fc.oneof(
  segment,
  fc.tuple(segment, segment).map(([scope, pkg]) => `@${scope}/${pkg}`),
);
const version = fc.tuple(fc.nat(999), fc.nat(999), fc.nat(999)).map((parts) => parts.join('.'));

describe('parseTarget properties', () => {
  it('returns the name and version of any well-formed spec', () => {
    fc.assert(
      fc.property(name, version, (n, v) => {
        expect(parseTarget(`${n}@${v}`)).toEqual({ name: n, version: v });
      }),
    );
  });

  it('either rejects a string or accounts for every character of it', () => {
    fc.assert(
      fc.property(fc.string(), (spec) => {
        let target;
        try {
          target = parseTarget(spec);
        } catch (error) {
          expect(error).toBeInstanceOf(Error);
          return;
        }
        expect(`${target.name}@${target.version}`).toBe(spec);
      }),
    );
  });

  it('rejects a well-formed spec with anything unsafe appended', () => {
    const unsafe = fc.constantFrom(' ', ';', '&', '|', '$', '`', '/', '\\', '\n');
    fc.assert(
      fc.property(name, version, unsafe, fc.string(), (n, v, c, rest) => {
        expect(() => parseTarget(`${n}@${v}${c}${rest}`)).toThrow();
      }),
    );
  });
});
