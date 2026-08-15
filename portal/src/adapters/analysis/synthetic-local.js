import { assert, clone } from '../../core/types.js';

export class SyntheticLocalAdapter {
  constructor({ adapterVersion = 'synthetic-local-1.0.0' } = {}) {
    this.adapterId = 'synthetic-local';
    this.adapterVersion = adapterVersion;
    this.networkAccess = false;
    this.requiresCredentials = false;
    this.runs = new Map();
    this.sequence = 0;
  }

  submit(inputManifest) {
    assert(inputManifest?.assetId, 'Synthetic adapter requires a local asset reference');
    assert(inputManifest?.correlationId, 'Synthetic adapter requires a correlationId');
    const runId = `synthetic_run_${String(++this.sequence).padStart(4, '0')}`;
    const run = {
      runId,
      status: inputManifest.forceFailure ? 'failed' : 'completed',
      inputManifest: clone(inputManifest),
      result: inputManifest.forceFailure ? null : {
        schemaVersion: 'eje.synthetic-result.v1',
        resultVersion: `result_${runId}_v1`,
        source: 'SYNTHETIC_LOCAL_TEST_ONLY',
        performanceDimensions: {
          rhythm: 7,
          lineConsistency: 6,
          riderBalance: 7,
        },
        narrative: 'Synthetic fixture only. Not a rider, horse, health, training or safety assessment.',
      },
    };
    this.runs.set(runId, run);
    return { runId, status: run.status, adapterId: this.adapterId, adapterVersion: this.adapterVersion };
  }

  status(runId) {
    const run = this.runs.get(runId);
    assert(run, `Unknown synthetic run: ${runId}`);
    return { runId, status: run.status };
  }

  result(runId) {
    const run = this.runs.get(runId);
    assert(run, `Unknown synthetic run: ${runId}`);
    assert(run.status === 'completed', `Synthetic run ${runId} did not complete`);
    return clone({
      ...run.result,
      adapterId: this.adapterId,
      adapterVersion: this.adapterVersion,
      inputManifest: run.inputManifest,
    });
  }
}
