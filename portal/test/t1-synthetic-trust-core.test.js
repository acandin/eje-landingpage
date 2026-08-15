import test from 'node:test';
import assert from 'node:assert/strict';
import { PACKAGE_CODES, ANALYSIS_STATUS, DELIVERY_PROFILE, DELIVERY_STATUS, RETENTION_STATUS, UPLOAD_STATUS } from '../src/core/types.js';
import { PILOT_1_POLICY } from '../src/core/policy-registry.js';
import { activateOrder, analyze, createCore, syntheticAsset, uploadAndReady } from './fixtures/fixture-factory.js';
import { AndyReviewWorkspace } from '../src/review/andy-review-workspace.js';

function completeApprovedDelivery(core, entitlement, correlationId, assetId = 'asset_001') {
  const upload = uploadAndReady(core, entitlement.id, correlationId, assetId);
  const job = analyze(core, upload.id, correlationId);
  core.humanApprove({ jobId: job.id, reviewerId: 'andy_candin', resultVersion: 1, rationale: 'Synthetic Pilot-1 review', correlationId });
  return { upload, job, delivery: core.deliverReport({ jobId: job.id, resultVersion: 1, correlationId }) };
}

test('T1-S01 — 49 EUR adult purchaser=rider: contractual entitlement, upload, analysis, human review and delivery', () => {
  const { core } = createCore();
  const { entitlement, correlationId } = activateOrder(core, { packageCode: PACKAGE_CODES.ENTRY_49 });
  const complete = completeApprovedDelivery(core, entitlement, correlationId);
  assert.equal(complete.delivery.grant.profile, DELIVERY_PROFILE.ADULT);
  assert.equal(complete.delivery.feedback.kind, 'clarification_exercise');
  assert.equal(core.snapshot().entitlements[0].quota.consumed, 1);
  assert.equal(core.snapshot().audit.some((event) => event.action === 'human_approved'), true);
});

test('T1-S02 — purchaser and adult rider remain separate; pending authorization permits passive upload but not analysis, delivery recipient remains explicitly authorized purchaser', () => {
  const { core } = createCore();
  const { entitlement, correlationId } = activateOrder(core, { purchaserId: 'contracting_customer_a', riderId: 'adult_rider_b', recipientId: 'contracting_customer_a' });
  const auth = core.issueUploadAuthorization({ entitlementId: entitlement.id, slotPurpose: 'pre_authorization_storage', correlationId });
  const pendingUpload = core.receiveSyntheticUpload({ uploadAuthorization: auth, asset: syntheticAsset('asset_pending_adult'), correlationId });
  assert.equal(pendingUpload.status, UPLOAD_STATUS.UPLOADED_WAITING_FOR_AUTHORIZATION);
  assert.throws(() => core.validateUploadPackage({ uploadId: pendingUpload.id, correlationId }), /waiting for required authorization/);
  core.setAdultRiderAuthorization({ entitlementId: entitlement.id, authorizationRecordId: 'adult_authorization_fixture', riderId: 'adult_rider_b', correlationId });
  const validated = core.validateUploadPackage({ uploadId: pendingUpload.id, correlationId });
  const ready = core.markAnalysisReady({ uploadId: validated.id, correlationId });
  const job = analyze(core, ready.id, correlationId);
  core.humanApprove({ jobId: job.id, reviewerId: 'andy_candin', resultVersion: 1, rationale: 'Synthetic review', correlationId });
  const delivery = core.deliverReport({ jobId: job.id, resultVersion: 1, correlationId });
  assert.equal(delivery.grant.recipientId, 'contracting_customer_a');
  assert.notEqual(delivery.grant.recipientId, 'adult_rider_b');
});

test('T1-S03 — corrected 399 EUR quota accepts videos 4, 5 and 6, and rejects video 7', () => {
  const { core } = createCore();
  const { entitlement, correlationId } = activateOrder(core, { packageCode: PACKAGE_CODES.DEVELOPMENT_399 });
  assert.equal(entitlement.quota.minExpected, 4);
  assert.equal(entitlement.quota.maxPermitted, 6);
  for (let index = 1; index <= 6; index += 1) {
    const upload = uploadAndReady(core, entitlement.id, correlationId, `asset_399_${index}`);
    assert.equal(upload.status, UPLOAD_STATUS.ANALYSIS_READY);
  }
  assert.equal(core.snapshot().entitlements[0].quota.consumed, 6);
  assert.throws(() => core.issueUploadAuthorization({ entitlementId: entitlement.id, slotPurpose: 'seventh_video', correlationId }), /quota is exhausted/);
});

test('T1-S04 — minor authority pending permits controlled passive storage but blocks validation, analysis, review and delivery', () => {
  const { core } = createCore();
  const { entitlement, correlationId } = activateOrder(core, { purchaserId: 'minor_authority_a', riderId: 'minor_rider_b', riderMinor: true, recipientId: 'minor_authority_a' });
  const auth = core.issueUploadAuthorization({ entitlementId: entitlement.id, slotPurpose: 'minor_passive_storage', correlationId });
  const upload = core.receiveSyntheticUpload({ uploadAuthorization: auth, asset: syntheticAsset('asset_minor_pending'), correlationId });
  assert.equal(upload.status, UPLOAD_STATUS.UPLOADED_WAITING_FOR_AUTHORIZATION);
  assert.throws(() => core.validateUploadPackage({ uploadId: upload.id, correlationId }), /waiting for required authorization/);
  assert.equal(core.snapshot().entitlements[0].authorization.minorRiderObjects, true);
});

test('T1-S05 — satisfied minor authority unlocks substantive processing and MINOR delivery profile with seven-day link TTL', () => {
  const { core } = createCore();
  const { entitlement, correlationId } = activateOrder(core, { purchaserId: 'minor_authority_a', riderId: 'minor_rider_b', riderMinor: true, recipientId: 'minor_authority_a' });
  core.satisfyMinorAuthorityRecord({ entitlementId: entitlement.id, authorityRecordId: 'minor_authority_fixture', authorityActorId: 'minor_authority_a', correlationId });
  const complete = completeApprovedDelivery(core, entitlement, correlationId, 'asset_minor_authorized');
  assert.equal(complete.delivery.grant.profile, DELIVERY_PROFILE.MINOR);
  assert.equal(new Date(complete.delivery.grant.expiresAt).getTime() - new Date(complete.delivery.grant.deliveredAt).getTime(), 7 * 86_400_000);
});

test('T1-S06 — authoritative input window is open through day 30, grace through day 37 and expired at day 38', () => {
  const { core, clock } = createCore();
  const { entitlement } = activateOrder(core);
  clock.addDays(30);
  assert.equal(core.currentInputWindow({ entitlementId: entitlement.id }).status, 'open');
  clock.addDays(1);
  assert.equal(core.currentInputWindow({ entitlementId: entitlement.id }).status, 'grace');
  clock.addDays(6);
  assert.equal(core.currentInputWindow({ entitlementId: entitlement.id }).status, 'grace');
  clock.addDays(1);
  assert.equal(core.currentInputWindow({ entitlementId: entitlement.id }).status, 'expired');
});

test('T1-S07 — invalid media and replayed authorization are rejected without enabling analysis', () => {
  const { core } = createCore();
  const { entitlement, correlationId } = activateOrder(core);
  const authorization = core.issueUploadAuthorization({ entitlementId: entitlement.id, slotPurpose: 'security_case', correlationId });
  const upload = core.receiveSyntheticUpload({ uploadAuthorization: authorization, asset: syntheticAsset('asset_invalid_signature', { signature: 'MZ' }), correlationId });
  const rejected = core.validateUploadPackage({ uploadId: upload.id, correlationId });
  assert.equal(rejected.status, UPLOAD_STATUS.REJECTED);
  assert.throws(() => core.receiveSyntheticUpload({ uploadAuthorization: authorization, asset: syntheticAsset('asset_replay'), correlationId }), /already been used/);
});

test('T1-S08 — successful synthetic adapter output satisfies only the separate AI component gate', () => {
  const { core, adapter } = createCore();
  const { entitlement, correlationId } = activateOrder(core);
  const upload = uploadAndReady(core, entitlement.id, correlationId, 'asset_adapter_success');
  const job = analyze(core, upload.id, correlationId);
  assert.equal(job.status, ANALYSIS_STATUS.AI_COMPONENT_SATISFIED);
  assert.equal(adapter.networkAccess, false);
  assert.equal(core.evaluateDeliveryGuard({ jobId: job.id, resultVersion: 1, correlationId }).passes, false);
});

test('T1-S09 — synthetic adapter failure cannot create human approval or delivery eligibility', () => {
  const { core } = createCore();
  const { entitlement, correlationId } = activateOrder(core);
  const upload = uploadAndReady(core, entitlement.id, correlationId, 'asset_adapter_failure');
  const job = core.runSyntheticAnalysis({ uploadId: upload.id, correlationId, forceFailure: true });
  assert.equal(job.status, ANALYSIS_STATUS.FAILED);
  assert.throws(() => core.humanApprove({ jobId: job.id, reviewerId: 'andy_candin', resultVersion: 1, rationale: 'not possible', correlationId }), /AI component must be satisfied/);
});

test('T1-S10 — only Andy may set human_approved; reviewer_unavailable produces a delivery hold', () => {
  const { core } = createCore();
  const { entitlement, correlationId } = activateOrder(core);
  const upload = uploadAndReady(core, entitlement.id, correlationId, 'asset_review_role');
  const job = analyze(core, upload.id, correlationId);
  assert.throws(() => core.humanApprove({ jobId: job.id, reviewerId: 'deputy_reviewer', resultVersion: 1, rationale: 'not allowed', correlationId }), /Only Andy Candin/);
  const workspace = new AndyReviewWorkspace({ core });
  assert.equal(workspace.queue().length, 1);
  workspace.markUnavailable({ jobId: job.id, correlationId });
  assert.throws(() => workspace.approve({ jobId: job.id, resultVersion: 1, rationale: 'hold remains', correlationId }), /Reviewer unavailable/);
});

test('T1-S11 — human approval and AI component satisfaction must both apply to the same result version before delivery', () => {
  const { core } = createCore();
  const { entitlement, correlationId } = activateOrder(core);
  const upload = uploadAndReady(core, entitlement.id, correlationId, 'asset_dual_gate');
  const job = analyze(core, upload.id, correlationId);
  assert.equal(core.evaluateDeliveryGuard({ jobId: job.id, resultVersion: 1, correlationId }).status, DELIVERY_STATUS.NOT_ELIGIBLE);
  core.humanApprove({ jobId: job.id, reviewerId: 'andy_candin', resultVersion: 1, rationale: 'approved', correlationId });
  assert.equal(core.evaluateDeliveryGuard({ jobId: job.id, resultVersion: 1, correlationId }).status, DELIVERY_STATUS.DELIVERY_GUARD_PASSED);
});

test('T1-S12 — correction workflow preserves v1 and requires a new Andy approval for v2 before delivery', () => {
  const { core } = createCore();
  const { entitlement, correlationId } = activateOrder(core);
  const { job } = completeApprovedDelivery(core, entitlement, correlationId, 'asset_correction');
  core.requestCorrection({ jobId: job.id, requestedById: 'purchaser_a', reason: 'synthetic correction', correlationId });
  const version2 = core.createCorrectionVersion({ jobId: job.id, correlationId });
  assert.equal(version2.version, 2);
  assert.equal(core.evaluateDeliveryGuard({ jobId: job.id, resultVersion: 2, correlationId }).passes, false);
  core.humanApprove({ jobId: job.id, reviewerId: 'andy_candin', resultVersion: 2, rationale: 'v2 synthetic review', correlationId });
  assert.equal(core.evaluateDeliveryGuard({ jobId: job.id, resultVersion: 2, correlationId }).passes, true);
  assert.equal(core.snapshot().jobs[0].resultVersions.length, 2);
});

test('T1-S13 — adult link TTL is 14 days; expiry denies access and an explicitly authorized recipient can receive a new reissue grant', () => {
  const { core, clock } = createCore();
  const { entitlement, correlationId } = activateOrder(core);
  const { job, delivery } = completeApprovedDelivery(core, entitlement, correlationId, 'asset_ttl');
  assert.equal(new Date(delivery.grant.expiresAt).getTime() - new Date(delivery.grant.deliveredAt).getTime(), 14 * 86_400_000);
  clock.addDays(15);
  assert.deepEqual(core.accessDeliveryGrant({ jobId: job.id, grantId: delivery.grant.id, recipientId: 'purchaser_a', correlationId }), { allowed: false, status: DELIVERY_STATUS.EXPIRED });
  const reissued = core.reissueReport({ jobId: job.id, resultVersion: 1, requestedById: 'purchaser_a', reason: 'synthetic expired-link reissue', correlationId });
  assert.equal(reissued.reissueOf, delivery.grant.id);
  assert.equal(core.accessDeliveryGrant({ jobId: job.id, grantId: reissued.id, recipientId: 'purchaser_a', correlationId }).allowed, true);
});

test('T1-S14 — policy-driven feedback, 399 completion, audiovisual/derivative retention and documented hold are deterministic', () => {
  const { core, clock } = createCore();
  const entry = activateOrder(core, { packageCode: PACKAGE_CODES.ENTRY_49 });
  const entryComplete = completeApprovedDelivery(core, entry.entitlement, entry.correlationId, 'asset_feedback');
  clock.addDays(8);
  assert.equal(core.evaluateFeedbackOrCompletion({ jobId: entryComplete.job.id, correlationId: entry.correlationId }).status, 'feedback_closed');
  const progress = activateOrder(core, { packageCode: PACKAGE_CODES.PROGRESS_149, purchaserId: 'purchaser_149', riderId: 'purchaser_149', recipientId: 'purchaser_149' });
  const progressComplete = completeApprovedDelivery(core, progress.entitlement, progress.correlationId, 'asset_progress_feedback');
  assert.equal(progressComplete.delivery.feedback.kind, 'feedback_exercise');
  assert.equal(new Date(progressComplete.delivery.feedback.closesAt).getTime() - new Date(progressComplete.delivery.grant.deliveredAt).getTime(), 10 * 86_400_000);
  const original = core.createRetentionRecord({ assetId: 'original_asset', kind: 'original_audiovisual', derivativeValidatedAt: clock.now().toISOString(), correlationId: entry.correlationId });
  clock.addHours(73);
  assert.equal(core.applyRetention({ retentionId: original.id, correlationId: entry.correlationId }).status, RETENTION_STATUS.RETENTION_DUE);
  assert.equal(core.markRetentionDeleted({ retentionId: original.id, correlationId: entry.correlationId }).status, RETENTION_STATUS.DELETED);
  const minorDerivative = core.createRetentionRecord({ assetId: 'minor_derivative', kind: 'analysis_derivative', fullyPerformedAt: clock.now().toISOString(), isIntentionalMinorDerivative: true, correlationId: entry.correlationId });
  core.setRetentionHold({ retentionId: minorDerivative.id, reason: 'synthetic documented necessary hold', correlationId: entry.correlationId });
  clock.addDays(15);
  assert.equal(core.applyRetention({ retentionId: minorDerivative.id, correlationId: entry.correlationId }).status, RETENTION_STATUS.RETENTION_HOLD);
  const adultDerivative = core.createRetentionRecord({ assetId: 'adult_derivative', kind: 'analysis_derivative', fullyPerformedAt: clock.now().toISOString(), isIntentionalMinorDerivative: false, correlationId: entry.correlationId });
  clock.addDays(30);
  assert.equal(core.applyRetention({ retentionId: adultDerivative.id, correlationId: entry.correlationId }).status, RETENTION_STATUS.RETENTION_DUE);
  const development = activateOrder(core, { packageCode: PACKAGE_CODES.DEVELOPMENT_399, purchaserId: 'purchaser_399', riderId: 'purchaser_399', recipientId: 'purchaser_399' });
  const developmentComplete = completeApprovedDelivery(core, development.entitlement, development.correlationId, 'asset_399_completion');
  assert.equal(developmentComplete.delivery.feedback.status, 'completion_rule_pending');
  clock.addDays(28);
  assert.equal(core.evaluateFeedbackOrCompletion({ jobId: developmentComplete.job.id, correlationId: development.correlationId }).status, 'completed');
});

test('T1-S15 — adapter and storage are local-only; the implementation declares no provider credentials or network access', () => {
  const { core, adapter, storage } = createCore();
  assert.equal(adapter.networkAccess, false);
  assert.equal(adapter.requiresCredentials, false);
  assert.equal(storage.networkAccess, false);
  assert.equal(storage.kind, 'LOCAL_SYNTHETIC_FIXTURE_STORAGE');
  assert.equal(PILOT_1_POLICY.version, 'pilot-1-2026-08-15');
  assert.equal(core.snapshot().orders.length, 0);
});


test('T1 quota — 149 EUR permits exactly three videos and rejects a fourth', () => {
  const { core } = createCore();
  const { entitlement, correlationId } = activateOrder(core, { packageCode: PACKAGE_CODES.PROGRESS_149 });
  assert.equal(entitlement.quota.maxPermitted, 3);
  for (let index = 1; index <= 3; index += 1) {
    const upload = uploadAndReady(core, entitlement.id, correlationId, `asset_149_${index}`);
    assert.equal(upload.status, UPLOAD_STATUS.ANALYSIS_READY);
  }
  assert.equal(core.snapshot().entitlements[0].quota.consumed, 3);
  assert.throws(() => core.issueUploadAuthorization({ entitlementId: entitlement.id, slotPurpose: 'fourth_video', correlationId }), /quota is exhausted/);
});
