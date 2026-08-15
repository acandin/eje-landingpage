import { T1SyntheticTrustCore } from '../core/trust-core.js';
import { PACKAGE_CODES, UPLOAD_STATUS, assert, clone } from '../core/types.js';
import { SyntheticLocalAdapter } from '../adapters/analysis/synthetic-local.js';
import { LocalFixtureStorage } from '../adapters/storage/local-fixture-storage.js';

export const SYNTHETIC_ROLES = Object.freeze({
  CUSTOMER: 'customer',
  ADULT_RIDER: 'adult_rider',
  PARENT_GUARDIAN: 'parent_guardian',
  ANDY_REVIEWER: 'andy_reviewer',
});

export const SYNTHETIC_SCENARIOS = Object.freeze({
  ADULT_49: 'adult_49',
  ADULT_SEPARATE_149: 'adult_separate_149',
  DEVELOPMENT_399: 'development_399',
  MINOR_PENDING: 'minor_pending',
  MINOR_STOP: 'minor_stop',
});

function testPerson(id, isMinor = false) {
  return { id, isMinor, displayLabel: `Synthetic ${id}` };
}

function syntheticAsset(id) {
  return { assetId: id, content: 'SYNTHETIC_VIDEO_FIXTURE', mimeType: 'video/mp4', byteLength: 1024, signature: 'ftyp' };
}

export class LocalPortalSession {
  constructor() {
    this.role = SYNTHETIC_ROLES.CUSTOMER;
    this.clock = { value: new Date('2026-08-15T09:00:00.000Z') };
    this.reset(SYNTHETIC_SCENARIOS.ADULT_49);
  }

  reset(scenario) {
    assert(Object.values(SYNTHETIC_SCENARIOS).includes(scenario), `Unknown synthetic scenario: ${scenario}`);
    this.scenario = scenario;
    this.clock.value = new Date('2026-08-15T09:00:00.000Z');
    this.adapter = new SyntheticLocalAdapter();
    this.storage = new LocalFixtureStorage();
    this.core = new T1SyntheticTrustCore({ clock: () => new Date(this.clock.value), adapter: this.adapter, storage: this.storage });
    const setup = this.#scenarioSetup(scenario);
    const order = this.core.createOrder(setup);
    this.correlationId = `ui_${scenario}`;
    this.core.verifySyntheticPayment({ orderId: order.id, paymentFixtureId: `fixture_payment_${scenario}`, correlationId: this.correlationId });
    this.core.acceptContract({
      orderId: order.id,
      contractVersion: 'synthetic-ui-contract-v1',
      contentHash: `synthetic_contract_hash_${scenario}`,
      acceptedById: setup.purchaser.id,
      authorizedRecipientId: setup.recipientId,
      recipientRecordId: `synthetic_recipient_record_${setup.recipientId}`,
      correlationId: this.correlationId,
    });
    const entitlement = this.core.activateEntitlement({ orderId: order.id, correlationId: this.correlationId });
    this.orderId = order.id;
    this.entitlementId = entitlement.id;
    this.activity = [`Synthetic entitlement created for ${scenario}.`];
    return this.view();
  }

  #scenarioSetup(scenario) {
    if (scenario === SYNTHETIC_SCENARIOS.ADULT_SEPARATE_149) return { packageCode: PACKAGE_CODES.PROGRESS_149, purchaser: testPerson('customer_a'), rider: testPerson('adult_rider_b'), recipientId: 'customer_a', correlationId: `ui_${scenario}` };
    if (scenario === SYNTHETIC_SCENARIOS.DEVELOPMENT_399) return { packageCode: PACKAGE_CODES.DEVELOPMENT_399, purchaser: testPerson('customer_399'), rider: testPerson('customer_399'), recipientId: 'customer_399', correlationId: `ui_${scenario}` };
    if (scenario === SYNTHETIC_SCENARIOS.MINOR_PENDING || scenario === SYNTHETIC_SCENARIOS.MINOR_STOP) return { packageCode: PACKAGE_CODES.ENTRY_49, purchaser: testPerson('guardian_a'), rider: testPerson('minor_rider_b', true), recipientId: 'guardian_a', correlationId: `ui_${scenario}` };
    return { packageCode: PACKAGE_CODES.ENTRY_49, purchaser: testPerson('customer_a'), rider: testPerson('customer_a'), recipientId: 'customer_a', correlationId: `ui_${scenario}` };
  }

  setRole(role) {
    assert(Object.values(SYNTHETIC_ROLES).includes(role), `Unknown local role: ${role}`);
    this.role = role;
    this.activity.unshift(`Synthetic local role session switched to ${role}.`);
    return this.view();
  }

  uploadSyntheticVideo() {
    this.#assertCustomerFacingRole();
    if (this.scenario === SYNTHETIC_SCENARIOS.MINOR_STOP) throw new Error('FOUNDER STOP: minor rider objects require authority resolution before the portal proceeds.');
    const auth = this.core.issueUploadAuthorization({ entitlementId: this.entitlementId, slotPurpose: 'synthetic_local_video', correlationId: this.correlationId });
    const upload = this.core.receiveSyntheticUpload({ uploadAuthorization: auth, asset: syntheticAsset(`synthetic_asset_${Date.now()}_${this.core.snapshot().uploads.length + 1}`), correlationId: this.correlationId });
    if (upload.status === UPLOAD_STATUS.UPLOADED_WAITING_FOR_AUTHORIZATION) {
      this.activity.unshift('Synthetic video stored in controlled pending state; substantive processing remains blocked.');
      return this.view();
    }
    this.#validateAndReady(upload.id);
    this.activity.unshift('Synthetic video validated and marked analysis_ready.');
    return this.view();
  }

  authorizeRider() {
    const snapshot = this.core.snapshot();
    const entitlement = snapshot.entitlements.find((entry) => entry.id === this.entitlementId);
    if (entitlement.authorization.status === 'adult_rider_authorization_pending') {
      assert(this.role === SYNTHETIC_ROLES.ADULT_RIDER, 'Only the synthetic adult rider role may complete adult rider authorization.');
      this.core.setAdultRiderAuthorization({ entitlementId: this.entitlementId, authorizationRecordId: 'synthetic_adult_authorization', riderId: 'adult_rider_b', correlationId: this.correlationId });
      this.activity.unshift('Synthetic adult rider authorization is now satisfied.');
      return this.view();
    }
    if (entitlement.authorization.status === 'minor_authority_pending') {
      assert(this.role === SYNTHETIC_ROLES.PARENT_GUARDIAN, 'Only the synthetic parent/guardian role may satisfy minor authority.');
      this.core.satisfyMinorAuthorityRecord({ entitlementId: this.entitlementId, authorityRecordId: 'synthetic_minor_authority', authorityActorId: 'guardian_a', correlationId: this.correlationId });
      this.activity.unshift('Synthetic minor authority record is now satisfied.');
      return this.view();
    }
    throw new Error('No pending rider/minor authorization exists in this synthetic scenario.');
  }

  preparePendingUpload() {
    this.#assertCustomerFacingRole();
    const pending = this.core.snapshot().uploads.find((upload) => upload.status === UPLOAD_STATUS.UPLOADED);
    assert(pending, 'No authorized pending upload is ready for validation.');
    this.#validateAndReady(pending.id);
    this.activity.unshift('Previously pending synthetic upload is now package_validated and analysis_ready.');
    return this.view();
  }

  runSyntheticAnalysis() {
    this.#assertCustomerFacingRole();
    const upload = this.core.snapshot().uploads.find((entry) => entry.status === UPLOAD_STATUS.ANALYSIS_READY);
    assert(upload, 'A synthetic analysis_ready upload is required.');
    this.core.runSyntheticAnalysis({ uploadId: upload.id, correlationId: this.correlationId });
    this.activity.unshift('SyntheticLocalAdapter completed the local fixture result.');
    return this.view();
  }

  andyAction(action, note = 'Synthetic professional observation') {
    assert(this.role === SYNTHETIC_ROLES.ANDY_REVIEWER, 'Only the synthetic Andy reviewer role may execute review actions.');
    if (action === 'manual_fallback') {
      const upload = this.core.snapshot().uploads.find((entry) => entry.status === UPLOAD_STATUS.ANALYSIS_READY);
      assert(upload, 'An analysis_ready local upload is required before a manual fallback review can be recorded.');
      this.core.recordManualFallbackReview({ uploadId: upload.id, reviewerId: 'andy_candin', rationale: note, correlationId: this.correlationId });
      this.activity.unshift('Andy manual fallback review recorded; AI component remains unsatisfied.');
      return this.view();
    }
    const job = this.#job();
    const resultVersion = job.resultVersions.at(-1).version;
    if (action === 'resolve_ai') this.core.resolveManualFallbackAiComponent({ jobId: job.id, reviewerId: 'andy_candin', resultVersion, remediationReference: 'synthetic_controlled_remediation', correlationId: this.correlationId });
    else if (action === 'approve') this.core.humanApprove({ jobId: job.id, reviewerId: 'andy_candin', resultVersion, rationale: note, correlationId: this.correlationId });
    else if (action === 'reject') this.core.rejectReview({ jobId: job.id, reviewerId: 'andy_candin', resultVersion, rationale: note, correlationId: this.correlationId });
    else if (action === 'reanalyse') this.core.requestReanalysis({ jobId: job.id, reviewerId: 'andy_candin', resultVersion, rationale: note, correlationId: this.correlationId });
    else if (action === 'safety') this.core.setSafetyClarificationFlag({ jobId: job.id, reviewerId: 'andy_candin', resultVersion, flagged: true, note, correlationId: this.correlationId });
    else if (action === 'correction') this.#createCorrection(job, resultVersion);
    else throw new Error(`Unknown Andy action: ${action}`);
    this.activity.unshift(`Andy synthetic review action recorded: ${action}.`);
    return this.view();
  }

  deliverLatestApprovedReport() {
    this.#assertCustomerFacingRole();
    const job = this.#job();
    const resultVersion = job.resultVersions.at(-1).version;
    this.core.deliverReport({ jobId: job.id, resultVersion, correlationId: this.correlationId });
    this.activity.unshift('Synthetic report delivery grant created; no email was sent.');
    return this.view();
  }

  accessReport() {
    this.#assertCustomerFacingRole();
    const job = this.#job();
    const grant = job.delivery.grants.at(-1);
    assert(grant, 'No synthetic delivery grant exists.');
    const order = this.#order();
    const outcome = this.core.accessDeliveryGrant({ jobId: job.id, grantId: grant.id, recipientId: order.contract.authorizedRecipientId, correlationId: this.correlationId });
    this.activity.unshift(`Synthetic report access: ${outcome.status}.`);
    return { ...this.view(), accessOutcome: outcome };
  }

  reissueLatestReport() {
    this.#assertCustomerFacingRole();
    const job = this.#job();
    const grant = job.delivery.grants.at(-1);
    assert(grant, 'No synthetic delivery grant exists.');
    const order = this.#order();
    this.core.reissueReport({ jobId: job.id, resultVersion: grant.resultVersion, requestedById: order.contract.authorizedRecipientId, reason: 'Synthetic local reissue', correlationId: this.correlationId });
    this.activity.unshift('Synthetic reissue grant created; no email was sent.');
    return this.view();
  }

  advanceLocalDays(days) {
    this.clock.value = new Date(this.clock.value.getTime() + Number(days) * 86_400_000);
    this.activity.unshift(`Synthetic local time advanced by ${days} day(s).`);
    return this.view();
  }

  view() {
    const snapshot = this.core.snapshot();
    const order = snapshot.orders.find((entry) => entry.id === this.orderId);
    const entitlement = snapshot.entitlements.find((entry) => entry.id === this.entitlementId);
    const job = snapshot.jobs.at(-1) || null;
    const uploads = snapshot.uploads;
    const window = this.core.currentInputWindow({ entitlementId: this.entitlementId });
    const activeGrant = job?.delivery.grants.at(-1) || null;
    return clone({
      localOnly: true,
      role: this.role,
      scenario: this.scenario,
      now: this.clock.value.toISOString(),
      order,
      entitlement: { ...entitlement, inputWindow: window },
      uploads,
      job,
      activeGrant,
      activity: this.activity,
      blockedByMinorStop: this.scenario === SYNTHETIC_SCENARIOS.MINOR_STOP,
    });
  }

  #validateAndReady(uploadId) {
    this.core.validateUploadPackage({ uploadId, correlationId: this.correlationId });
    this.core.markAnalysisReady({ uploadId, correlationId: this.correlationId });
  }

  #createCorrection(job, resultVersion) {
    const order = this.#order();
    this.core.requestCorrection({ jobId: job.id, requestedById: order.contract.authorizedRecipientId, reason: 'Synthetic correction requested by local recipient', correlationId: this.correlationId });
    this.core.createCorrectionVersion({ jobId: job.id, correlationId: this.correlationId });
    const next = this.#job().resultVersions.at(-1).version;
    this.core.humanApprove({ jobId: job.id, reviewerId: 'andy_candin', resultVersion: next, rationale: 'Synthetic correction version reviewed by Andy', correlationId: this.correlationId });
  }

  #assertCustomerFacingRole() {
    assert([SYNTHETIC_ROLES.CUSTOMER, SYNTHETIC_ROLES.ADULT_RIDER, SYNTHETIC_ROLES.PARENT_GUARDIAN].includes(this.role), 'This local action requires a synthetic customer-facing role session.');
  }

  #order() {
    const order = this.core.snapshot().orders.find((entry) => entry.id === this.orderId);
    assert(order, 'Synthetic order is unavailable.');
    return order;
  }

  #job() {
    const job = this.core.snapshot().jobs.at(-1);
    assert(job, 'A synthetic analysis result is not yet available.');
    return job;
  }
}
