import { PACKAGE_CODES, assert } from './types.js';

export const PILOT_1_POLICY = Object.freeze({
  version: 'pilot-1-2026-08-15',
  inputWindowDays: 30,
  expiryGraceDays: 7,
  packages: Object.freeze({
    [PACKAGE_CODES.ENTRY_49]: Object.freeze({
      code: PACKAGE_CODES.ENTRY_49,
      priceEur: 49,
      minExpectedVideos: 1,
      maxPermittedVideos: 1,
      adultReportLinkTtlDays: 14,
      minorReportLinkTtlDays: 7,
      postDeliveryWindow: Object.freeze({ kind: 'clarification_exercise', days: 7 }),
    }),
    [PACKAGE_CODES.PROGRESS_149]: Object.freeze({
      code: PACKAGE_CODES.PROGRESS_149,
      priceEur: 149,
      minExpectedVideos: 2,
      maxPermittedVideos: 3,
      adultReportLinkTtlDays: 14,
      minorReportLinkTtlDays: 7,
      postDeliveryWindow: Object.freeze({ kind: 'feedback_exercise', days: 10 }),
    }),
    [PACKAGE_CODES.DEVELOPMENT_399]: Object.freeze({
      code: PACKAGE_CODES.DEVELOPMENT_399,
      priceEur: 399,
      minExpectedVideos: 4,
      maxPermittedVideos: 6,
      servicePeriodDays: 28,
      adultReportLinkTtlDays: 14,
      minorReportLinkTtlDays: 7,
      postDeliveryWindow: Object.freeze({ kind: 'four_week_completion_rule', days: 0 }),
    }),
  }),
  retention: Object.freeze({
    originalAudiovisualHoursAfterDerivativeValidated: 72,
    adultAnalysisDerivativeDaysAfterFullyPerformed: 30,
    intentionalMinorDerivativeDaysAfterFullyPerformed: 14,
  }),
});

export function packagePolicy(code, policy = PILOT_1_POLICY) {
  const value = policy.packages[code];
  assert(value, `Unknown package code: ${code}`);
  return value;
}

export function inputWindowStatus(now, activatedAt, policy = PILOT_1_POLICY) {
  const elapsedMs = now.getTime() - new Date(activatedAt).getTime();
  const days = elapsedMs / 86_400_000;
  if (days <= policy.inputWindowDays) return 'open';
  if (days <= policy.inputWindowDays + policy.expiryGraceDays) return 'grace';
  return 'expired';
}

export function addDays(date, days) {
  return new Date(new Date(date).getTime() + days * 86_400_000);
}

export function addHours(date, hours) {
  return new Date(new Date(date).getTime() + hours * 3_600_000);
}
