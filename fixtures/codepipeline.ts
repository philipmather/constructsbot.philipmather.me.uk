import { Duration, RemovalPolicy, Stack, type App } from 'aws-cdk-lib';
import { PipelineType } from 'aws-cdk-lib/aws-codepipeline';
import { BlockPublicAccess, Bucket, BucketEncryption } from 'aws-cdk-lib/aws-s3';
import { CodePipeline, CodePipelineSource, ShellStep } from 'aws-cdk-lib/pipelines';

/**
 * `pipelines.CodePipeline` configured as ConstructsBot intends to use it:
 * one V1 pipeline, no customer managed KMS key, and source uploaded to S3.
 *
 * The stack has no account or region, and imports nothing, so it synthesizes
 * without credentials or context lookups.
 */
export default function codePipelineFixture(app: App): Stack {
  const stack = new Stack(app, 'CodePipelineFixture');

  const bucket = (id: string, versioned: boolean) =>
    new Bucket(stack, id, {
      versioned,
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      encryption: BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: RemovalPolicy.DESTROY,
      lifecycleRules: [
        { expiration: Duration.days(3), ...(versioned && { noncurrentVersionExpiration: Duration.days(3) }) },
      ],
    });

  // An S3 source action needs a versioned bucket.
  const source = bucket('SourceBucket', true);
  const artifacts = bucket('ArtifactBucket', false);

  new CodePipeline(stack, 'Pipeline', {
    pipelineType: PipelineType.V1,
    crossAccountKeys: false,
    artifactBucket: artifacts,
    synth: new ShellStep('Synth', {
      input: CodePipelineSource.s3(source, 'source.zip'),
      commands: ['npm ci --ignore-scripts', 'npx cdk synth'],
    }),
  });

  return stack;
}
