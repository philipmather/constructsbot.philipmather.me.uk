import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { codePipelineFixture } from '../fixtures/codepipeline.js';

describe('CodePipeline fixture', () => {
  const outdir = mkdtempSync(join(tmpdir(), 'constructsbot-'));
  let template: Template;
  let missing: unknown;

  beforeAll(() => {
    const app = new App({ outdir });
    const stack = codePipelineFixture(app);
    missing = app.synth().manifest.missing;
    template = Template.fromStack(stack);
  }, 60_000);

  afterAll(() => {
    rmSync(outdir, { recursive: true, force: true });
  });

  it('synthesizes without context lookups', () => {
    expect(missing).toBeUndefined();
  });

  it('creates a single V1 pipeline', () => {
    template.resourceCountIs('AWS::CodePipeline::Pipeline', 1);
    template.hasResourceProperties('AWS::CodePipeline::Pipeline', { PipelineType: 'V1' });
  });

  it('creates no KMS key', () => {
    template.resourceCountIs('AWS::KMS::Key', 0);
  });

  it('reads its source from S3', () => {
    template.hasResourceProperties('AWS::CodePipeline::Pipeline', {
      Stages: Match.arrayWith([
        Match.objectLike({
          Name: 'Source',
          Actions: [Match.objectLike({ ActionTypeId: Match.objectLike({ Provider: 'S3' }) })],
        }),
      ]),
    });
  });

  it('expires objects in every bucket', () => {
    const buckets = Object.values(template.findResources('AWS::S3::Bucket'));
    expect(buckets).toHaveLength(2);
    for (const bucket of buckets) {
      expect(bucket).toMatchObject({ Properties: { LifecycleConfiguration: { Rules: [{ ExpirationInDays: 3 }] } } });
    }
  });
});
