# ConstructsBot

ConstructsBot reveals what an AWS CDK construct really creates before you use it: IAM permissions, Lambda runtimes, dependencies and Well-Architected Security and Reliability checks, published as an SBOM and README badges.

> **Status: proof of concept.** The CLI does not audit anything yet. Progress is tracked in the [issues](https://github.com/philipmather/constructsbot.philipmather.me.uk/issues).

ConstructsBot is a personal project. It is not affiliated with AWS or Construct Hub (constructs.dev), and its checks are not an AWS review or certification.

## Develop

Needs Node.js 22.12 or later.

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run build
node dist/cli.js check aws-cdk-lib@2.1.0
```
