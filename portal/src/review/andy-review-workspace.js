import { assert, clone } from '../core/types.js';

/**
 * Local Pilot-1 review facade. It deliberately exposes no deputy, provider or delivery action.
 * It delegates state transitions to the Trust Core, which remains the sole enforcement point.
 */
export class AndyReviewWorkspace {
  constructor({ core, reviewerId = 'andy_candin' }) {
    assert(core, 'Trust Core is required');
    assert(reviewerId === 'andy_candin', 'Pilot 1 has no active deputy reviewer');
    this.core = core;
    this.reviewerId = reviewerId;
  }

  queue() {
    return clone(this.core.snapshot().jobs
      .filter((job) => job.review.status === 'review_pending')
      .map((job) => ({
        jobId: job.id,
        resultVersions: job.resultVersions.map((result) => ({ version: result.version, aiComponentSatisfied: result.aiComponentSatisfied, humanApproved: result.humanApproved })),
        deliveryStatus: job.delivery.status,
      })));
  }

  recordManualFallback({ uploadId, rationale, correlationId }) {
    return this.core.recordManualFallbackReview({ uploadId, reviewerId: this.reviewerId, rationale, correlationId });
  }

  resolveManualFallbackAiComponent({ jobId, resultVersion, remediationReference, correlationId }) {
    return this.core.resolveManualFallbackAiComponent({ jobId, reviewerId: this.reviewerId, resultVersion, remediationReference, correlationId });
  }

  approve({ jobId, resultVersion, rationale, correlationId }) {
    return this.core.humanApprove({ jobId, reviewerId: this.reviewerId, resultVersion, rationale, correlationId });
  }

  reject({ jobId, resultVersion, rationale, correlationId }) {
    return this.core.rejectReview({ jobId, reviewerId: this.reviewerId, resultVersion, rationale, correlationId });
  }

  requestReanalysis({ jobId, resultVersion, rationale, correlationId }) {
    return this.core.requestReanalysis({ jobId, reviewerId: this.reviewerId, resultVersion, rationale, correlationId });
  }

  setSafetyClarification({ jobId, resultVersion, flagged, note, correlationId }) {
    return this.core.setSafetyClarificationFlag({ jobId, reviewerId: this.reviewerId, resultVersion, flagged, note, correlationId });
  }

  markUnavailable({ jobId, correlationId }) {
    return this.core.setReviewerUnavailable({ jobId, correlationId });
  }
}
