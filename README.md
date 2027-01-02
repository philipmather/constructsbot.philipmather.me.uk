# ConstructsBot

[![CI](https://github.com/philipmather/constructsbot.philipmather.me.uk/actions/workflows/ci.yml/badge.svg)](https://github.com/philipmather/constructsbot.philipmather.me.uk/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/philipmather/constructsbot.philipmather.me.uk/badge)](https://scorecard.dev/viewer/?uri=github.com/philipmather/constructsbot.philipmather.me.uk)

ConstructsBot reveals what an AWS CDK construct really creates before you use it: IAM permissions, Lambda runtimes, dependencies and Well-Architected Security and Reliability checks, published as an SBOM and README badges.

> **Status: proof of concept.** So far the CLI inventories resources, flags deprecated Lambda runtimes and scans IAM policies; it does not check Well-Architected rules or vulnerabilities yet. Progress is tracked in the [issues](https://github.com/philipmather/constructsbot.philipmather.me.uk/issues).

ConstructsBot is a personal project. It is not affiliated with AWS or Construct Hub (constructs.dev), and its checks are not an AWS review or certification.

## Develop

Needs Node.js 24 or later to run. Use the version in `.node-version` to develop.

```bash
npm ci
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
node dist/cli.js check aws-cdk-lib@2.279.0
```

## Check a package

> **This is not a sandbox.** Synthesizing runs the package's code as you. Only check packages you trust, on a machine with no cloud credentials.

`check` installs the package in a temporary directory without lifecycle scripts, synthesizes a fixture against it, and lists every resource and Lambda runtime. `aws-cdk-lib` has a built-in fixture; for other packages, pass `--fixture <file.ts>`, whose default export takes a CDK `App`.

### IAM checks

- [cdk-nag](https://github.com/cdklabs/cdk-nag) `AwsSolutions` findings are listed. It runs on the synthesized templates alone, so a package cannot acknowledge rules to hide its own findings.
- High risk: `iam:PassRole` on a wildcard resource (through exact or wildcard actions), `*` or `iam:*` actions, and the `AdministratorAccess` or `IAMFullAccess` managed policies.
- Not evaluated: `Deny` statements, conditions, permissions boundaries, service control policies and resource-based policies. `Allow` with `NotAction` or `NotResource`, and unresolved actions, are reported as unevaluated.

Exit codes: `0` nothing high risk, `1` a high risk IAM finding or a deprecated or unverified runtime, `2` the check could not be completed. cdk-nag findings alone do not change the exit code.

## Dependencies

- npm packages are exact versions in `package.json`, and `package-lock.json` holds an integrity hash for each one, which `npm ci` verifies.
- GitHub Actions are pinned to full commit SHAs.
- Node.js (`.node-version`) and the runner image are pinned by version, as they cannot be pinned by hash here. Update `.node-version` by hand.
- Dependabot proposes npm and Actions updates weekly, after a 7-day cooldown.
