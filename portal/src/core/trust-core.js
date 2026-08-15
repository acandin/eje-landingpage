import {
  ANALYSIS_STATUS,
  AUTHORIZATION_STATUS,
  DELIVERY_PROFILE,
  DELIVERY_STATUS,
  INPUT_WINDOW_STATUS,
  ORDER_STATUS,
  RETENTION_STATUS,
  REVIEW_STATUS,
  REVIEW_SOURCE_MODE,
  UPLOAD_STATUS,
  assert,
  clone,
} from './types.js';
import { PILOT_1_POLICY, addDays, addHours, inputWindowStatus, packagePolicy } from './policy-registry.js';
import { AuditLog } from './audit.js';

const ALLOWED_MEDIA = new Map([
  ['video/mp4', 'ftyp'],
  ['video/quicktime', 'ftyp'],
  ['video/x-msvideo', 'RIFF'],
]);

export class T1SyntheticTrustCore {
  constructor({ clock = () => new Date(), policy = PILOT_1_POLICY, adapter, storage }) {
    assert(adapter, 'A local synthetic analysis adapter is required');
    assert(storage, 'Local fixture storage is required');
    this.clock = clock;
    this.policy = policy;
    this.adapter = adapter;
    this.storage = storage;
    this.audit = new AuditLog();
    this.orders = new Map();
    this.entitlements = new Map();
    this.uploads = new Map();
    this.jobs = new Map();
    this.retentions = new Map();
    this.sequence = 0;
  }

  #id(prefix) {
    return `${prefix}_${String(++this.sequence).padStart(5, '0')}`;
  }

  #now() {
    return new Date(this.clock());
  }

  #event(event) {
    return this.audit.record({ at: this.#now(), ...event });
  }

  #order(orderId) {
    const order = this.orders.get(orderId);
    assert(order, `Unknown order: ${orderId}`);
    return order;
  }

  #entitlement(entitlementId) {
    const value = this.entitlements.get(entitlementId);
    assert(value, `Unknown entitlement: ${entitlementId}`);
    return value;
  }

  createOrder({ packageCode, purchaser, rider, correlationId }) {
    const packageSpec = packagePolicy(packageCode, this.policy);
    assert(purchaser?.id && rider?.id, 'Purchaser and rider identities are required');
    const order = {
      id: this.#id('order'),
      packageCode,
      packageVersion: this.policy.version,
      priceEur: packageSpec.priceEur,
      purchaser: clone(purchaser),
      rider: clone(rider),
      status: ORDER_STATUS.PAYMENT_PENDING,
      contract: null,
      authorization: null,
      entitlementId: null,
      createdAt: this.#now().toISOString(),
    };
    this.orders.set(order.id, order);
    this.#event({ actorType: 'system', objectType: 'order', objectId: order.id, action: 'order_created', after: { status: order.status, packageCode }, correlationId });
    return clone(order);
  }

  verifySyntheticPayment({ orderId, paymentFixtureId, correlationId }) {
    const order = this.#order(orderId);
    assert(order.status === ORDER_STATUS.PAYMENT_PENDING, 'Order is not pending payment');
    const before = { status: order.status };
    order.status = ORDER_STATUS.PAYMENT_VERIFIED;
    order.paymentEvidence = { kind: 'SYNTHETIC_FIXTURE_ONLY', paymentFixtureId, verifiedAt: this.#now().toISOString() };
    this.#event({ actorType: 'synthetic_payment_adapter', objectType: 'order', objectId: orderId, action: 'payment_verified', before, after: { status: order.status }, correlationId });
    return clone(order);
  }

  acceptContract({ orderId, contractVersion, contentHash, acceptedById, authorizedRecipientId, recipientRecordId, correlationId }) {
    const order = this.#order(orderId);
    assert(order.status === ORDER_STATUS.PAYMENT_VERIFIED, 'Verified payment is required before contract acceptance');
    assert(contractVersion && contentHash && acceptedById, 'Versioned contract acceptance evidence is required');
    assert(authorizedRecipientId && recipientRecordId, 'An explicit report-recipient authorization record is required');
    assert([order.purchaser.id, order.rider.id].includes(authorizedRecipientId), 'Recipient must be an identified purchaser or rider');
    const before = { status: order.status };
    order.status = ORDER_STATUS.CONTRACT_ACCEPTED;
    order.contract = {
      contractVersion,
      contentHash,
      acceptedById,
      acceptedAt: this.#now().toISOString(),
      authorizedRecipientId,
      recipientRecordId,
    };
    this.#event({ actorType: 'contracting_customer', actorId: acceptedById, objectType: 'order', objectId: orderId, action: 'contract_accepted', before, after: { status: order.status, contractVersion, authorizedRecipientId }, correlationId });
    return clone(order);
  }

  activateEntitlement({ orderId, correlationId }) {
    const order = this.#order(orderId);
    assert(order.status === ORDER_STATUS.CONTRACT_ACCEPTED, 'Contract acceptance is required before entitlement activation');
    const packageSpec = packagePolicy(order.packageCode, this.policy);
    const authorization = this.#initialAuthorization(order);
    const now = this.#now();
    const entitlement = {
      id: this.#id('entitlement'),
      orderId,
      packageCode: order.packageCode,
      policyVersion: this.policy.version,
      activatedAt: now.toISOString(),
      inputWindow: { status: INPUT_WINDOW_STATUS.OPEN, opensAt: now.toISOString(), graceUntil: addDays(now, this.policy.inputWindowDays + this.policy.expiryGraceDays).toISOString() },
      quota: { minExpected: packageSpec.minExpectedVideos, maxPermitted: packageSpec.maxPermittedVideos, reserved: 0, consumed: 0 },
      authorization,
      deliveryProfile: order.rider.isMinor ? DELIVERY_PROFILE.MINOR : DELIVERY_PROFILE.ADULT,
    };
    const before = { status: order.status };
    order.status = ORDER_STATUS.ENTITLEMENT_ACTIVE;
    order.entitlementId = entitlement.id;
    this.entitlements.set(entitlement.id, entitlement);
    this.#event({ actorType: 'system', objectType: 'entitlement', objectId: entitlement.id, action: 'entitlement_activated', before, after: { orderStatus: order.status, authorization: authorization.status, quota: entitlement.quota }, correlationId });
    return clone(entitlement);
  }

  #initialAuthorization(order) {
    if (order.rider.isMinor) {
      return { status: AUTHORIZATION_STATUS.MINOR_AUTHORITY_PENDING, minorRiderObjects: true, authorityRecord: null };
    }
    if (order.purchaser.id !== order.rider.id) {
      return { status: AUTHORIZATION_STATUS.ADULT_RIDER_AUTHORIZATION_PENDING, minorRiderObjects: false, authorityRecord: null };
    }
    return { status: AUTHORIZATION_STATUS.NOT_REQUIRED, minorRiderObjects: false, authorityRecord: null };
  }

  setAdultRiderAuthorization({ entitlementId, authorizationRecordId, riderId, correlationId }) {
    const entitlement = this.#entitlement(entitlementId);
    const order = this.#order(entitlement.orderId);
    assert(order.rider.isMinor === false, 'Adult rider authorization cannot be used for a minor rider');
    assert(order.rider.id === riderId, 'Adult rider authorization must name the contracted rider');
    assert(entitlement.authorization.status === AUTHORIZATION_STATUS.ADULT_RIDER_AUTHORIZATION_PENDING, 'Adult rider authorization is not pending');
    const before = { status: entitlement.authorization.status };
    entitlement.authorization = { status: AUTHORIZATION_STATUS.ADULT_RIDER_AUTHORIZED, minorRiderObjects: false, authorityRecord: { id: authorizationRecordId, riderId, authorizedAt: this.#now().toISOString() } };
    this.#event({ actorType: 'adult_rider', actorId: riderId, objectType: 'entitlement', objectId: entitlementId, action: 'adult_rider_authorized', before, after: { status: entitlement.authorization.status }, correlationId });
    this.#promotePendingUploads(entitlement, correlationId);
    return clone(entitlement);
  }

  satisfyMinorAuthorityRecord({ entitlementId, authorityRecordId, authorityActorId, correlationId }) {
    const entitlement = this.#entitlement(entitlementId);
    const order = this.#order(entitlement.orderId);
    assert(order.rider.isMinor === true, 'Minor authority is only permitted for minor riders');
    assert(entitlement.authorization.status === AUTHORIZATION_STATUS.MINOR_AUTHORITY_PENDING, 'Minor authority is not pending');
    const before = { status: entitlement.authorization.status };
    entitlement.authorization = {
      status: AUTHORIZATION_STATUS.MINOR_AUTHORITY_RECORD_SATISFIED,
      minorRiderObjects: true,
      authorityRecord: { id: authorityRecordId, authorityActorId, satisfiedAt: this.#now().toISOString() },
    };
    this.#event({ actorType: 'minor_authority', actorId: authorityActorId, objectType: 'entitlement', objectId: entitlementId, action: 'minor_authority_record_satisfied', before, after: { status: entitlement.authorization.status }, correlationId });
    this.#promotePendingUploads(entitlement, correlationId);
    return clone(entitlement);
  }

  #promotePendingUploads(entitlement, correlationId) {
    for (const upload of this.uploads.values()) {
      if (upload.entitlementId === entitlement.id && upload.status === UPLOAD_STATUS.UPLOADED_WAITING_FOR_AUTHORIZATION) {
        const before = { status: upload.status };
        upload.status = UPLOAD_STATUS.UPLOADED;
        this.#event({ actorType: 'system', objectType: 'upload', objectId: upload.id, action: 'pending_upload_authorized', before, after: { status: upload.status }, correlationId });
      }
    }
  }

  currentInputWindow({ entitlementId }) {
    const entitlement = this.#entitlement(entitlementId);
    const status = inputWindowStatus(this.#now(), entitlement.activatedAt, this.policy);
    entitlement.inputWindow.status = status;
    return clone(entitlement.inputWindow);
  }

  issueUploadAuthorization({ entitlementId, slotPurpose, correlationId }) {
    const entitlement = this.#entitlement(entitlementId);
    const window = this.currentInputWindow({ entitlementId });
    assert(window.status !== INPUT_WINDOW_STATUS.EXPIRED, 'Input window is expired');
    assert(entitlement.quota.reserved + entitlement.quota.consumed < entitlement.quota.maxPermitted, 'Package quota is exhausted');
    entitlement.quota.reserved += 1;
    const authorization = {
      id: this.#id('upload_auth'),
      entitlementId,
      slotPurpose,
      issuedAt: this.#now().toISOString(),
      expiresAt: addHours(this.#now(), 1).toISOString(),
      used: false,
    };
    this.#event({ actorType: 'system', objectType: 'upload_authorization', objectId: authorization.id, action: 'upload_authorized', after: { entitlementId, window: window.status, quotaReserved: entitlement.quota.reserved }, correlationId });
    return clone(authorization);
  }

  receiveSyntheticUpload({ uploadAuthorization, asset, correlationId }) {
    const entitlement = this.#entitlement(uploadAuthorization.entitlementId);
    assert(uploadAuthorization.used === false, 'Upload authorization has already been used');
    assert(this.#now() <= new Date(uploadAuthorization.expiresAt), 'Upload authorization expired');
    uploadAuthorization.used = true;
    const upload = {
      id: this.#id('upload'),
      entitlementId: entitlement.id,
      assetId: asset.assetId,
      status: this.#analysisAuthorizationSatisfied(entitlement) ? UPLOAD_STATUS.UPLOADED : UPLOAD_STATUS.UPLOADED_WAITING_FOR_AUTHORIZATION,
      validation: null,
      createdAt: this.#now().toISOString(),
    };
    this.storage.put(asset);
    this.uploads.set(upload.id, upload);
    this.#event({ actorType: 'customer_portal', objectType: 'upload', objectId: upload.id, action: 'synthetic_upload_received', after: { status: upload.status, assetId: upload.assetId }, correlationId });
    return clone(upload);
  }

  #analysisAuthorizationSatisfied(entitlement) {
    return [AUTHORIZATION_STATUS.NOT_REQUIRED, AUTHORIZATION_STATUS.ADULT_RIDER_AUTHORIZED, AUTHORIZATION_STATUS.MINOR_AUTHORITY_RECORD_SATISFIED].includes(entitlement.authorization.status);
  }

  validateUploadPackage({ uploadId, correlationId }) {
    const upload = this.uploads.get(uploadId);
    assert(upload, `Unknown upload: ${uploadId}`);
    assert(upload.status === UPLOAD_STATUS.UPLOADED, 'Upload is waiting for required authorization or is in an invalid state');
    const asset = this.storage.get(upload.assetId);
    const acceptedSignature = ALLOWED_MEDIA.get(asset.mimeType);
    const valid = asset.content === 'SYNTHETIC_VIDEO_FIXTURE' && asset.byteLength > 0 && asset.byteLength <= 200 * 1024 * 1024 && acceptedSignature === asset.signature;
    upload.validation = { valid, checkedAt: this.#now().toISOString(), mimeType: asset.mimeType, signature: asset.signature };
    const before = { status: upload.status };
    if (!valid) {
      upload.status = UPLOAD_STATUS.REJECTED;
      this.#event({ actorType: 'system', objectType: 'upload', objectId: uploadId, action: 'package_validation_rejected', before, after: { status: upload.status }, reason: 'invalid_synthetic_asset', correlationId });
      return clone(upload);
    }
    upload.status = UPLOAD_STATUS.PACKAGE_VALIDATED;
    this.#event({ actorType: 'system', objectType: 'upload', objectId: uploadId, action: 'package_validated', before, after: { status: upload.status }, correlationId });
    return clone(upload);
  }

  markAnalysisReady({ uploadId, correlationId }) {
    const upload = this.uploads.get(uploadId);
    assert(upload, `Unknown upload: ${uploadId}`);
    assert(upload.status === UPLOAD_STATUS.PACKAGE_VALIDATED, 'A package-validated upload is required');
    const entitlement = this.#entitlement(upload.entitlementId);
    assert(this.#analysisAuthorizationSatisfied(entitlement), 'Required rider/minor authorization is missing');
    const before = { status: upload.status };
    upload.status = UPLOAD_STATUS.ANALYSIS_READY;
    entitlement.quota.reserved -= 1;
    entitlement.quota.consumed += 1;
    this.#event({ actorType: 'system', objectType: 'upload', objectId: uploadId, action: 'analysis_ready', before, after: { status: upload.status, quotaConsumed: entitlement.quota.consumed }, correlationId });
    return clone(upload);
  }

  runSyntheticAnalysis({ uploadId, correlationId, forceFailure = false }) {
    const upload = this.uploads.get(uploadId);
    assert(upload, `Unknown upload: ${uploadId}`);
    assert(upload.status === UPLOAD_STATUS.ANALYSIS_READY, 'analysis_ready is required');
    const entitlement = this.#entitlement(upload.entitlementId);
    const submission = this.adapter.submit({ assetId: upload.assetId, packageCode: entitlement.packageCode, correlationId, forceFailure });
    const job = {
      id: this.#id('analysis_job'),
      uploadId,
      entitlementId: entitlement.id,
      adapter: { id: submission.adapterId, version: submission.adapterVersion },
      runId: submission.runId,
      status: ANALYSIS_STATUS.QUEUED,
      resultVersions: [],
      review: { status: REVIEW_STATUS.REVIEW_PENDING, decision: null, sourceMode: REVIEW_SOURCE_MODE.AI_ASSISTED },
      delivery: { status: DELIVERY_STATUS.NOT_ELIGIBLE, grants: [] },
      createdAt: this.#now().toISOString(),
    };
    this.jobs.set(job.id, job);
    this.#event({ actorType: 'system', objectType: 'analysis_job', objectId: job.id, action: 'analysis_queued', after: { status: job.status, adapter: job.adapter }, correlationId });
    const outcome = this.adapter.status(job.runId);
    if (outcome.status === 'failed') {
      job.status = ANALYSIS_STATUS.FAILED;
      this.#event({ actorType: 'synthetic_adapter', objectType: 'analysis_job', objectId: job.id, action: 'analysis_failed', before: { status: ANALYSIS_STATUS.QUEUED }, after: { status: job.status }, correlationId });
      return clone(job);
    }
    const result = this.adapter.result(job.runId);
    job.status = ANALYSIS_STATUS.AI_COMPONENT_SATISFIED;
    job.resultVersions.push({
      version: 1,
      resultVersion: result.resultVersion,
      source: result.source,
      schemaVersion: result.schemaVersion,
      aiComponentSatisfied: true,
      reviewSourceMode: REVIEW_SOURCE_MODE.AI_ASSISTED,
      humanApproved: false,
      createdAt: this.#now().toISOString(),
    });
    this.#event({ actorType: 'synthetic_adapter', objectType: 'analysis_job', objectId: job.id, action: 'ai_component_satisfied', before: { status: ANALYSIS_STATUS.QUEUED }, after: { status: job.status, resultVersion: result.resultVersion }, correlationId });
    return clone(job);
  }

  recordManualFallbackReview({ uploadId, reviewerId, rationale, correlationId }) {
    assert(reviewerId === 'andy_candin', 'Only Andy Candin may record a manual fallback review in Pilot 1');
    const upload = this.uploads.get(uploadId);
    assert(upload, `Unknown upload: ${uploadId}`);
    assert(upload.status === UPLOAD_STATUS.ANALYSIS_READY, 'A package-validated analysis_ready upload is required for manual fallback review');
    const entitlement = this.#entitlement(upload.entitlementId);
    assert(this.#analysisAuthorizationSatisfied(entitlement), 'Required rider/minor authorization is missing');
    const existing = [...this.jobs.values()].find((job) => job.uploadId === uploadId && job.status !== ANALYSIS_STATUS.FAILED);
    assert(!existing, 'An active non-failed analysis job already exists for this upload');
    const now = this.#now().toISOString();
    const job = {
      id: this.#id('analysis_job'),
      uploadId,
      entitlementId: entitlement.id,
      adapter: null,
      runId: null,
      status: ANALYSIS_STATUS.MANUAL_FALLBACK_REVIEW,
      resultVersions: [{
        version: 1,
        resultVersion: `manual_fallback_${uploadId}_v1`,
        source: 'MANUAL_FALLBACK_LOCAL_TEST_ONLY',
        schemaVersion: 'eje.manual-fallback-review.v1',
        reviewSourceMode: REVIEW_SOURCE_MODE.MANUAL_FALLBACK,
        aiComponentSatisfied: false,
        humanApproved: true,
        humanApprovedBy: reviewerId,
        humanApprovedAt: now,
        createdAt: now,
      }],
      review: { status: REVIEW_STATUS.HUMAN_APPROVED, sourceMode: REVIEW_SOURCE_MODE.MANUAL_FALLBACK, decision: { reviewerId, resultVersion: 1, rationale, sourceMode: REVIEW_SOURCE_MODE.MANUAL_FALLBACK, at: now } },
      delivery: { status: DELIVERY_STATUS.NOT_ELIGIBLE, grants: [] },
      createdAt: now,
    };
    this.jobs.set(job.id, job);
    this.#event({ actorType: 'human_reviewer', actorId: reviewerId, objectType: 'analysis_job', objectId: job.id, action: 'manual_fallback_review_recorded', after: { status: job.status, sourceMode: REVIEW_SOURCE_MODE.MANUAL_FALLBACK, aiComponentSatisfied: false, humanApproved: true }, reason: rationale, correlationId });
    return clone(job);
  }

  resolveManualFallbackAiComponent({ jobId, reviewerId, resultVersion, remediationReference, correlationId }) {
    const job = this.#job(jobId);
    assert(reviewerId === 'andy_candin', 'Only Andy Candin may resolve a manual fallback AI component in Pilot 1');
    assert(job.status === ANALYSIS_STATUS.MANUAL_FALLBACK_REVIEW, 'Controlled remediation applies only to a manual fallback review');
    const result = this.#result(job, resultVersion);
    assert(result.reviewSourceMode === REVIEW_SOURCE_MODE.MANUAL_FALLBACK, 'Controlled remediation requires a manual fallback result');
    assert(result.humanApproved === true, 'Controlled remediation requires an existing human approval');
    assert(result.aiComponentSatisfied === false, 'AI component is already satisfied');
    assert(remediationReference, 'A controlled remediation reference is required');
    result.aiComponentSatisfied = true;
    result.aiComponentSatisfiedAt = this.#now().toISOString();
    result.aiComponentResolution = { kind: 'controlled_synthetic_remediation', remediationReference, resolvedBy: reviewerId, resolvedAt: this.#now().toISOString() };
    job.status = ANALYSIS_STATUS.AI_COMPONENT_SATISFIED;
    this.#event({ actorType: 'human_reviewer', actorId: reviewerId, objectType: 'analysis_job', objectId: job.id, action: 'manual_fallback_ai_component_resolved', after: { status: job.status, resultVersion, aiComponentSatisfied: true }, reason: remediationReference, correlationId });
    return clone(job);
  }

  setReviewerUnavailable({ jobId, correlationId }) {
    const job = this.#job(jobId);
    const before = { review: job.review.status };
    job.review.status = REVIEW_STATUS.REVIEWER_UNAVAILABLE;
    job.delivery.status = DELIVERY_STATUS.NOT_ELIGIBLE;
    this.#event({ actorType: 'system', objectType: 'analysis_job', objectId: job.id, action: 'reviewer_unavailable_delivery_hold', before, after: { review: job.review.status, delivery: REVIEW_STATUS.DELIVERY_HOLD }, correlationId });
    return clone(job);
  }

  humanApprove({ jobId, reviewerId, resultVersion, rationale, correlationId }) {
    const job = this.#job(jobId);
    assert(reviewerId === 'andy_candin', 'Only Andy Candin may set human_approved in Pilot 1');
    assert(job.status === ANALYSIS_STATUS.AI_COMPONENT_SATISFIED, 'AI component must be satisfied before human approval');
    assert(job.review.status !== REVIEW_STATUS.REVIEWER_UNAVAILABLE, 'Reviewer unavailable requires delivery hold');
    const result = this.#result(job, resultVersion);
    assert(result.aiComponentSatisfied === true, 'Human approval requires a satisfied AI component for the same version');
    const before = { review: job.review.status, humanApproved: result.humanApproved };
    result.humanApproved = true;
    result.humanApprovedBy = reviewerId;
    result.humanApprovedAt = this.#now().toISOString();
    job.review = { status: REVIEW_STATUS.HUMAN_APPROVED, sourceMode: result.reviewSourceMode || REVIEW_SOURCE_MODE.AI_ASSISTED, decision: { reviewerId, resultVersion, rationale, sourceMode: result.reviewSourceMode || REVIEW_SOURCE_MODE.AI_ASSISTED, at: this.#now().toISOString() } };
    this.#event({ actorType: 'human_reviewer', actorId: reviewerId, objectType: 'analysis_job', objectId: job.id, action: 'human_approved', before, after: { review: job.review.status, resultVersion }, correlationId });
    return clone(job);
  }

  rejectReview({ jobId, reviewerId, resultVersion, rationale, correlationId }) {
    const job = this.#job(jobId);
    assert(reviewerId === 'andy_candin', 'Only Andy Candin may reject a review in Pilot 1');
    const result = this.#result(job, resultVersion);
    assert(result.aiComponentSatisfied === true, 'A review rejection requires an existing AI component result');
    const before = { review: job.review.status };
    job.review = { status: REVIEW_STATUS.REVIEW_REJECTED, decision: { reviewerId, resultVersion, rationale, at: this.#now().toISOString() } };
    job.delivery.status = DELIVERY_STATUS.NOT_ELIGIBLE;
    this.#event({ actorType: 'human_reviewer', actorId: reviewerId, objectType: 'analysis_job', objectId: job.id, action: 'review_rejected', before, after: { review: job.review.status, resultVersion }, correlationId });
    return clone(job);
  }

  requestReanalysis({ jobId, reviewerId, resultVersion, rationale, correlationId }) {
    const job = this.#job(jobId);
    assert(reviewerId === 'andy_candin', 'Only Andy Candin may request re-analysis in Pilot 1');
    const result = this.#result(job, resultVersion);
    assert(result.aiComponentSatisfied === true, 'Re-analysis requires an existing AI component result');
    const before = { review: job.review.status };
    job.review = { status: REVIEW_STATUS.REANALYSIS_REQUESTED, decision: { reviewerId, resultVersion, rationale, at: this.#now().toISOString() } };
    job.delivery.status = DELIVERY_STATUS.NOT_ELIGIBLE;
    this.#event({ actorType: 'human_reviewer', actorId: reviewerId, objectType: 'analysis_job', objectId: job.id, action: 'reanalysis_requested', before, after: { review: job.review.status, resultVersion }, correlationId });
    return clone(job);
  }

  setSafetyClarificationFlag({ jobId, reviewerId, resultVersion, flagged, note, correlationId }) {
    const job = this.#job(jobId);
    assert(reviewerId === 'andy_candin', 'Only Andy Candin may set a safety clarification flag in Pilot 1');
    const result = this.#result(job, resultVersion);
    result.safetyClarification = { flagged: Boolean(flagged), note: note || null, setBy: reviewerId, at: this.#now().toISOString() };
    this.#event({ actorType: 'human_reviewer', actorId: reviewerId, objectType: 'analysis_job', objectId: job.id, action: 'safety_clarification_flag_set', after: { resultVersion, flagged: result.safetyClarification.flagged }, reason: result.safetyClarification.note, correlationId });
    return clone(job);
  }

  evaluateDeliveryGuard({ jobId, resultVersion, correlationId }) {
    const job = this.#job(jobId);
    const entitlement = this.#entitlement(job.entitlementId);
    const order = this.#order(entitlement.orderId);
    const result = this.#result(job, resultVersion);
    const passes = result.aiComponentSatisfied === true && result.humanApproved === true && this.#analysisAuthorizationSatisfied(entitlement) && Boolean(order.contract?.authorizedRecipientId);
    const before = { status: job.delivery.status };
    job.delivery.status = passes ? DELIVERY_STATUS.DELIVERY_GUARD_PASSED : DELIVERY_STATUS.NOT_ELIGIBLE;
    this.#event({ actorType: 'system', objectType: 'analysis_job', objectId: job.id, action: 'delivery_guard_evaluated', before, after: { status: job.delivery.status, resultVersion, passes }, reason: passes ? null : 'delivery_gates_not_satisfied', correlationId });
    return { passes, status: job.delivery.status };
  }

  deliverReport({ jobId, resultVersion, correlationId }) {
    const job = this.#job(jobId);
    const guard = this.evaluateDeliveryGuard({ jobId, resultVersion, correlationId });
    assert(guard.passes, 'Delivery guard denied report delivery');
    const entitlement = this.#entitlement(job.entitlementId);
    const order = this.#order(entitlement.orderId);
    const spec = packagePolicy(entitlement.packageCode, this.policy);
    const ttlDays = entitlement.deliveryProfile === DELIVERY_PROFILE.MINOR ? spec.minorReportLinkTtlDays : spec.adultReportLinkTtlDays;
    const deliveredAt = this.#now();
    const grant = {
      id: this.#id('delivery_grant'),
      resultVersion,
      profile: entitlement.deliveryProfile,
      recipientId: order.contract.authorizedRecipientId,
      recipientRecordId: order.contract.recipientRecordId,
      deliveredAt: deliveredAt.toISOString(),
      expiresAt: addDays(deliveredAt, ttlDays).toISOString(),
      reissueOf: null,
    };
    job.delivery.grants.push(grant);
    job.delivery.status = DELIVERY_STATUS.DELIVERED;
    const postDelivery = spec.postDeliveryWindow.days > 0 ? { status: 'feedback_open', kind: spec.postDeliveryWindow.kind, closesAt: addDays(deliveredAt, spec.postDeliveryWindow.days).toISOString() } : { status: 'completion_rule_pending', kind: spec.postDeliveryWindow.kind, closesAt: null };
    job.feedback = postDelivery;
    this.#event({ actorType: 'system', objectType: 'delivery_grant', objectId: grant.id, action: 'report_delivered', after: { resultVersion, profile: grant.profile, recipientId: grant.recipientId, expiresAt: grant.expiresAt }, correlationId });
    return clone({ grant, feedback: postDelivery });
  }

  accessDeliveryGrant({ jobId, grantId, recipientId, correlationId }) {
    const job = this.#job(jobId);
    const grant = job.delivery.grants.find((entry) => entry.id === grantId);
    assert(grant, `Unknown delivery grant: ${grantId}`);
    assert(recipientId === grant.recipientId, 'Delivery access requires the explicitly authorized recipient');
    if (this.#now() > new Date(grant.expiresAt)) {
      this.#event({ actorType: 'authorized_recipient', actorId: recipientId, objectType: 'delivery_grant', objectId: grant.id, action: 'delivery_access_denied_expired', after: { status: DELIVERY_STATUS.EXPIRED }, correlationId });
      return { allowed: false, status: DELIVERY_STATUS.EXPIRED };
    }
    this.#event({ actorType: 'authorized_recipient', actorId: recipientId, objectType: 'delivery_grant', objectId: grant.id, action: 'delivery_access_granted', after: { status: DELIVERY_STATUS.DELIVERED }, correlationId });
    return { allowed: true, status: DELIVERY_STATUS.DELIVERED };
  }

  evaluateFeedbackOrCompletion({ jobId, correlationId }) {
    const job = this.#job(jobId);
    assert(job.feedback, 'Feedback or completion state is available only after delivery');
    const entitlement = this.#entitlement(job.entitlementId);
    const spec = packagePolicy(entitlement.packageCode, this.policy);
    if (job.feedback.kind === 'four_week_completion_rule') {
      const completesAt = addDays(entitlement.activatedAt, spec.servicePeriodDays);
      if (this.#now() >= completesAt) {
        job.feedback = { status: 'completed', kind: 'four_week_completion_rule', completedAt: this.#now().toISOString() };
        this.#event({ actorType: 'system', objectType: 'analysis_job', objectId: job.id, action: 'four_week_service_completed', after: { feedback: job.feedback.status }, correlationId });
      }
      return clone(job.feedback);
    }
    if (this.#now() > new Date(job.feedback.closesAt)) {
      job.feedback = { ...job.feedback, status: 'feedback_closed' };
      this.#event({ actorType: 'system', objectType: 'analysis_job', objectId: job.id, action: 'feedback_window_closed', after: { feedback: job.feedback.status }, correlationId });
    }
    return clone(job.feedback);
  }

  reissueReport({ jobId, resultVersion, requestedById, reason, correlationId }) {
    const job = this.#job(jobId);
    const entitlement = this.#entitlement(job.entitlementId);
    const order = this.#order(entitlement.orderId);
    assert(requestedById === order.contract.authorizedRecipientId, 'Reissue requires the explicitly authorized recipient');
    const result = this.#result(job, resultVersion);
    assert(result.aiComponentSatisfied && result.humanApproved, 'Reissue requires a fully approved result version');
    const spec = packagePolicy(entitlement.packageCode, this.policy);
    const ttlDays = entitlement.deliveryProfile === DELIVERY_PROFILE.MINOR ? spec.minorReportLinkTtlDays : spec.adultReportLinkTtlDays;
    const previous = job.delivery.grants.at(-1);
    const issuedAt = this.#now();
    const grant = {
      id: this.#id('delivery_grant'),
      resultVersion,
      profile: entitlement.deliveryProfile,
      recipientId: order.contract.authorizedRecipientId,
      recipientRecordId: order.contract.recipientRecordId,
      deliveredAt: issuedAt.toISOString(),
      expiresAt: addDays(issuedAt, ttlDays).toISOString(),
      reissueOf: previous?.id ?? null,
      reason,
    };
    job.delivery.grants.push(grant);
    this.#event({ actorType: 'authorized_recipient', actorId: requestedById, objectType: 'delivery_grant', objectId: grant.id, action: 'report_reissued', after: { reissueOf: grant.reissueOf, expiresAt: grant.expiresAt }, reason, correlationId });
    return clone(grant);
  }

  requestCorrection({ jobId, requestedById, reason, correlationId }) {
    const job = this.#job(jobId);
    const entitlement = this.#entitlement(job.entitlementId);
    const order = this.#order(entitlement.orderId);
    assert(requestedById === order.contract.authorizedRecipientId, 'Correction requests require the explicitly authorized recipient');
    job.review = { status: REVIEW_STATUS.CORRECTION_REQUESTED, decision: { requestedById, reason, at: this.#now().toISOString() } };
    this.#event({ actorType: 'authorized_recipient', actorId: requestedById, objectType: 'analysis_job', objectId: job.id, action: 'correction_requested', after: { review: job.review.status }, reason, correlationId });
    return clone(job);
  }

  createCorrectionVersion({ jobId, correlationId }) {
    const job = this.#job(jobId);
    assert(job.review.status === REVIEW_STATUS.CORRECTION_REQUESTED, 'A correction request is required');
    const prior = job.resultVersions.at(-1);
    const version = prior.version + 1;
    const result = { version, resultVersion: `${prior.resultVersion}_correction_v${version}`, source: 'SYNTHETIC_LOCAL_TEST_ONLY', schemaVersion: prior.schemaVersion, reviewSourceMode: REVIEW_SOURCE_MODE.AI_ASSISTED, aiComponentSatisfied: true, humanApproved: false, createdAt: this.#now().toISOString() };
    job.resultVersions.push(result);
    job.review = { status: REVIEW_STATUS.REVIEW_PENDING, decision: null };
    job.delivery.status = DELIVERY_STATUS.NOT_ELIGIBLE;
    this.#event({ actorType: 'system', objectType: 'analysis_job', objectId: job.id, action: 'correction_version_created', after: { resultVersion: version, review: job.review.status }, correlationId });
    return clone(result);
  }

  createRetentionRecord({ assetId, kind, derivativeValidatedAt = null, fullyPerformedAt = null, isIntentionalMinorDerivative = false, correlationId }) {
    assert(['original_audiovisual', 'analysis_derivative'].includes(kind), 'Unknown retention asset kind');
    const record = { id: this.#id('retention'), assetId, kind, derivativeValidatedAt, fullyPerformedAt, isIntentionalMinorDerivative, status: RETENTION_STATUS.ACTIVE, holdReason: null };
    this.retentions.set(record.id, record);
    this.#event({ actorType: 'system', objectType: 'retention', objectId: record.id, action: 'retention_registered', after: { assetId, kind }, correlationId });
    return clone(record);
  }

  setRetentionHold({ retentionId, reason, correlationId }) {
    const record = this.#retention(retentionId);
    record.status = RETENTION_STATUS.RETENTION_HOLD;
    record.holdReason = reason;
    this.#event({ actorType: 'system', objectType: 'retention', objectId: record.id, action: 'retention_hold_set', after: { status: record.status }, reason, correlationId });
    return clone(record);
  }

  applyRetention({ retentionId, correlationId }) {
    const record = this.#retention(retentionId);
    if (record.status === RETENTION_STATUS.RETENTION_HOLD) return clone(record);
    const now = this.#now();
    const dueAt = record.kind === 'original_audiovisual'
      ? addHours(record.derivativeValidatedAt, this.policy.retention.originalAudiovisualHoursAfterDerivativeValidated)
      : addDays(record.fullyPerformedAt, record.isIntentionalMinorDerivative ? this.policy.retention.intentionalMinorDerivativeDaysAfterFullyPerformed : this.policy.retention.adultAnalysisDerivativeDaysAfterFullyPerformed);
    if (now < dueAt) return clone(record);
    const before = { status: record.status };
    record.status = RETENTION_STATUS.RETENTION_DUE;
    this.#event({ actorType: 'system', objectType: 'retention', objectId: record.id, action: 'retention_due', before, after: { status: record.status, dueAt: dueAt.toISOString() }, correlationId });
    return clone(record);
  }

  markRetentionDeleted({ retentionId, correlationId }) {
    const record = this.#retention(retentionId);
    assert(record.status === RETENTION_STATUS.RETENTION_DUE, 'Only retention_due test records may be marked deleted');
    record.status = RETENTION_STATUS.DELETED;
    this.#event({ actorType: 'system', objectType: 'retention', objectId: record.id, action: 'synthetic_retention_deleted', after: { status: record.status }, correlationId });
    return clone(record);
  }

  #job(jobId) {
    const job = this.jobs.get(jobId);
    assert(job, `Unknown analysis job: ${jobId}`);
    return job;
  }

  #result(job, version) {
    const result = job.resultVersions.find((entry) => entry.version === version);
    assert(result, `Unknown result version: ${version}`);
    return result;
  }

  #retention(retentionId) {
    const record = this.retentions.get(retentionId);
    assert(record, `Unknown retention record: ${retentionId}`);
    return record;
  }

  snapshot() {
    return clone({
      orders: [...this.orders.values()],
      entitlements: [...this.entitlements.values()],
      uploads: [...this.uploads.values()],
      jobs: [...this.jobs.values()],
      retentions: [...this.retentions.values()],
      audit: this.audit.all(),
    });
  }
}
