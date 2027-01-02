# ConstructsBot

[![CI](https://github.com/philipmather/constructsbot.philipmather.me.uk/actions/workflows/ci.yml/badge.svg)](https://github.com/philipmather/constructsbot.philipmather.me.uk/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/philipmather/constructsbot.philipmather.me.uk/badge)](https://scorecard.dev/viewer/?uri=github.com/philipmather/constructsbot.philipmather.me.uk)

ConstructsBot reveals what an AWS CDK construct really creates before you use it: IAM permissions, Lambda runtimes, dependencies and Well-Architected Security and Reliability checks, published as an SBOM and README badges.

> **Status: proof of concept.** The CLI does not audit anything yet. Progress is tracked in the [issues](https://github.com/philipmather/constructsbot.philipmather.me.uk/issues).

ConstructsBot is a personal project. It is not affiliated with AWS or Construct Hub (constructs.dev), and its checks are not an AWS review or certification.

## Develop

Needs Node.js 22.12 or later to run. Use the version in `.node-version` to develop.

```bash
npm ci
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
node dist/cli.js check aws-cdk-lib@2.1.0
```

## Dependencies

- npm packages are exact versions in `package.json`, and `package-lock.json` holds an integrity hash for each one, which `npm ci` verifies.
- GitHub Actions are pinned to full commit SHAs.
- Node.js (`.node-version`) and the runner image are pinned by version, as they cannot be pinned by hash here. Update `.node-version` by hand.
- Dependabot proposes npm and Actions updates weekly, after a 7-day cooldown.
