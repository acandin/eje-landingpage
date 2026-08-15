export const PACKAGE_CODES = Object.freeze({
  ENTRY_49: 'EJE_49',
  PROGRESS_149: 'EJE_149',
  DEVELOPMENT_399: 'EJE_399',
});

export const ORDER_STATUS = Object.freeze({
  PAYMENT_PENDING: 'payment_pending',
  PAYMENT_VERIFIED: 'payment_verified',
  CONTRACT_ACCEPTED: 'contract_accepted',
  ENTITLEMENT_ACTIVE: 'entitlement_active',
  PAYMENT_FAILED: 'payment_failed',
  REFUNDED: 'refunded',
});

export const AUTHORIZATION_STATUS = Object.freeze({
  NOT_REQUIRED: 'not_required',
  ADULT_RIDER_AUTHORIZATION_PENDING: 'adult_rider_authorization_pending',
  ADULT_RIDER_AUTHORIZED: 'adult_rider_authorized',
  MINOR_AUTHORITY_PENDING: 'minor_authority_pending',
  MINOR_AUTHORITY_RECORD_SATISFIED: 'minor_authority_record_satisfied',
  MINOR_RIDER_OBJECTS_STOP: 'minor_rider_objects_stop',
});

export const INPUT_WINDOW_STATUS = Object.freeze({
  OPEN: 'open',
  GRACE: 'grace',
  EXPIRED: 'expired',
});

export const UPLOAD_STATUS = Object.freeze({
  AUTHORIZED: 'authorized',
  UPLOADED_WAITING_FOR_AUTHORIZATION: 'uploaded_waiting_for_authorization',
  UPLOADED: 'uploaded',
  PACKAGE_VALIDATED: 'package_validated',
  ANALYSIS_READY: 'analysis_ready',
  REJECTED: 'rejected',
});

export const ANALYSIS_STATUS = Object.freeze({
  QUEUED: 'queued',
  SYNTHETIC_COMPLETED: 'synthetic_completed',
  AI_COMPONENT_SATISFIED: 'ai_component_satisfied',
  FAILED: 'failed',
  NEEDS_REUPLOAD: 'needs_reupload',
  MANUAL_FALLBACK_REVIEW: 'manual_fallback_review',
});

export const REVIEW_SOURCE_MODE = Object.freeze({
  AI_ASSISTED: 'ai_assisted',
  MANUAL_FALLBACK: 'manual_fallback',
});

export const REVIEW_STATUS = Object.freeze({
  REVIEW_PENDING: 'review_pending',
  REVIEWER_UNAVAILABLE: 'reviewer_unavailable',
  DELIVERY_HOLD: 'delivery_hold',
  HUMAN_APPROVED: 'human_approved',
  CORRECTION_REQUESTED: 'correction_requested',
  REVISION_IN_PROGRESS: 'revision_in_progress',
  REVIEW_REJECTED: 'review_rejected',
  REANALYSIS_REQUESTED: 'reanalysis_requested',
});

export const DELIVERY_STATUS = Object.freeze({
  NOT_ELIGIBLE: 'not_eligible',
  DELIVERY_GUARD_PASSED: 'delivery_guard_passed',
  DELIVERED: 'delivered',
  EXPIRED: 'expired',
});

export const DELIVERY_PROFILE = Object.freeze({
  ADULT: 'ADULT',
  MINOR: 'MINOR',
});

export const RETENTION_STATUS = Object.freeze({
  ACTIVE: 'active',
  RETENTION_DUE: 'retention_due',
  RETENTION_HOLD: 'retention_hold',
  DELETED: 'deleted',
});

export function assert(value, message) {
  if (!value) throw new Error(message);
}

export function assertEnum(value, values, label) {
  assert(Object.values(values).includes(value), `${label} is invalid: ${value}`);
}

export function clone(value) {
  return structuredClone(value);
}
