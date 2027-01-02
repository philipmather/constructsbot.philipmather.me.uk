# Fixtures

Stacks that ConstructsBot audits to test itself. They use the constructs the project expects to deploy, from the `aws-cdk-lib` version pinned in `package.json`.

| Fixture           | Construct                |
| ----------------- | ------------------------ |
| `codepipeline.ts` | `pipelines.CodePipeline` |

Each one must synthesize with no AWS account, credentials or context lookups.
