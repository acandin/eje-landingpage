import test from 'node:test';
import assert from 'node:assert/strict';
import { LocalPortalSession, SYNTHETIC_ROLES, SYNTHETIC_SCENARIOS } from '../src/ui/portal-session.js';
import { DELIVERY_PROFILE, DELIVERY_STATUS, UPLOAD_STATUS } from '../src/core/types.js';

function runApprovedAdultJourney(session) {
  session.setRole(SYNTHETIC_ROLES.CUSTOMER);
  session.uploadSyntheticVideo();
  session.runSyntheticAnalysis();
  session.setRole(SYNTHETIC_ROLES.ANDY_REVIEWER);
  session.andyAction('approve', 'Synthetic professional observation.');
  session.setRole(SYNTHETIC_ROLES.CUSTOMER);
  return session.deliverLatestApprovedReport();
}

test('T2-01 — 49 EUR customer browser journey reaches synthetic local delivery after both gates', () => {
  const session = new LocalPortalSession();
  const view = runApprovedAdultJourney(session);
  assert.equal(view.order.packageCode, 'EJE_49');
  assert.equal(view.job.resultVersions[0].aiComponentSatisfied, true);
  assert.equal(view.job.resultVersions[0].humanApproved, true);
  assert.equal(view.activeGrant.profile, DELIVERY_PROFILE.ADULT);
});

test('T2-02 — purchaser ≠ adult rider supports pending upload but requires adult rider authorisation before validation', () => {
  const session = new LocalPortalSession();
  session.reset(SYNTHETIC_SCENARIOS.ADULT_SEPARATE_149);
  session.setRole(SYNTHETIC_ROLES.CUSTOMER);
  let view = session.uploadSyntheticVideo();
  assert.equal(view.uploads[0].status, UPLOAD_STATUS.UPLOADED_WAITING_FOR_AUTHORIZATION);
  session.setRole(SYNTHETIC_ROLES.ADULT_RIDER);
  session.authorizeRider();
  session.setRole(SYNTHETIC_ROLES.CUSTOMER);
  view = session.preparePendingUpload();
  assert.equal(view.uploads[0].status, UPLOAD_STATUS.ANALYSIS_READY);
  session.runSyntheticAnalysis();
  session.setRole(SYNTHETIC_ROLES.ANDY_REVIEWER);
  session.andyAction('approve');
  session.setRole(SYNTHETIC_ROLES.CUSTOMER);
  view = session.deliverLatestApprovedReport();
  assert.equal(view.activeGrant.recipientId, 'customer_a');
  assert.notEqual(view.activeGrant.recipientId, 'adult_rider_b');
});

test('T2-03 — 399 EUR browser experience permits 4–6 local videos and blocks video 7 in the Trust Core', () => {
  const session = new LocalPortalSession();
  session.reset(SYNTHETIC_SCENARIOS.DEVELOPMENT_399);
  for (let index = 0; index < 6; index += 1) session.uploadSyntheticVideo();
  const view = session.view();
  assert.equal(view.entitlement.quota.maxPermitted, 6);
  assert.equal(view.uploads.length, 6);
  assert.equal(view.entitlement.quota.consumed, 6);
  assert.throws(() => session.uploadSyntheticVideo(), /quota is exhausted/);
});

test('T2-04 — authorization-pending upload remains controlled passive storage', () => {
  const session = new LocalPortalSession();
  session.reset(SYNTHETIC_SCENARIOS.ADULT_SEPARATE_149);
  session.setRole(SYNTHETIC_ROLES.CUSTOMER);
  const view = session.uploadSyntheticVideo();
  assert.equal(view.uploads[0].status, UPLOAD_STATUS.UPLOADED_WAITING_FOR_AUTHORIZATION);
  assert.throws(() => session.runSyntheticAnalysis(), /analysis_ready upload/);
});

test('T2-05 — minor pending remains blocked for substantive analysis until the guardian-local authority step', () => {
  const session = new LocalPortalSession();
  session.reset(SYNTHETIC_SCENARIOS.MINOR_PENDING);
  session.setRole(SYNTHETIC_ROLES.PARENT_GUARDIAN);
  let view = session.uploadSyntheticVideo();
  assert.equal(view.uploads[0].status, UPLOAD_STATUS.UPLOADED_WAITING_FOR_AUTHORIZATION);
  session.authorizeRider();
  view = session.preparePendingUpload();
  assert.equal(view.uploads[0].status, UPLOAD_STATUS.ANALYSIS_READY);
  assert.equal(view.entitlement.deliveryProfile, DELIVERY_PROFILE.MINOR);
});

test('T2-06 — minor rider objects scenario triggers the explicit Founder STOP', () => {
  const session = new LocalPortalSession();
  session.reset(SYNTHETIC_SCENARIOS.MINOR_STOP);
  assert.equal(session.view().blockedByMinorStop, true);
  assert.throws(() => session.uploadSyntheticVideo(), /FOUNDER STOP/);
});

test('T2-07 — only the local Andy role can execute final approval', () => {
  const session = new LocalPortalSession();
  session.uploadSyntheticVideo();
  session.runSyntheticAnalysis();
  assert.throws(() => session.andyAction('approve'), /Only the synthetic Andy reviewer role/);
  session.setRole(SYNTHETIC_ROLES.ANDY_REVIEWER);
  const view = session.andyAction('approve');
  assert.equal(view.job.resultVersions[0].humanApproved, true);
});

test('T2-08 — AI gate without human review cannot create a delivery grant', () => {
  const session = new LocalPortalSession();
  session.uploadSyntheticVideo();
  session.runSyntheticAnalysis();
  assert.throws(() => session.deliverLatestApprovedReport(), /Delivery guard denied/);
});

test('T2-09 — manual fallback human review is recorded without an AI result, does not satisfy the AI gate, and requires controlled remediation before delivery', () => {
  const session = new LocalPortalSession();
  session.uploadSyntheticVideo();
  session.setRole(SYNTHETIC_ROLES.ANDY_REVIEWER);
  let view = session.andyAction('manual_fallback', 'Synthetic operational fallback observation.');
  const fallbackResult = view.job.resultVersions[0];
  assert.equal(fallbackResult.reviewSourceMode, 'manual_fallback');
  assert.equal(fallbackResult.humanApproved, true);
  assert.equal(fallbackResult.aiComponentSatisfied, false);
  session.setRole(SYNTHETIC_ROLES.CUSTOMER);
  assert.throws(() => session.deliverLatestApprovedReport(), /Delivery guard denied/);
  session.setRole(SYNTHETIC_ROLES.ANDY_REVIEWER);
  view = session.andyAction('resolve_ai');
  assert.equal(view.job.resultVersions[0].aiComponentSatisfied, true);
  session.setRole(SYNTHETIC_ROLES.CUSTOMER);
  view = session.deliverLatestApprovedReport();
  assert.equal(view.activeGrant.resultVersion, 1);
});

test('T2-10 — corrected report version is created, re-reviewed and delivered as the latest approved version', () => {
  const session = new LocalPortalSession();
  session.uploadSyntheticVideo();
  session.runSyntheticAnalysis();
  session.setRole(SYNTHETIC_ROLES.ANDY_REVIEWER);
  let view = session.andyAction('approve');
  assert.equal(view.job.resultVersions.at(-1).version, 1);
  view = session.andyAction('correction');
  assert.equal(view.job.resultVersions.at(-1).version, 2);
  assert.equal(view.job.resultVersions.at(-1).humanApproved, true);
  session.setRole(SYNTHETIC_ROLES.CUSTOMER);
  view = session.deliverLatestApprovedReport();
  assert.equal(view.activeGrant.resultVersion, 2);
});

test('T2-11 — adult synthetic delivery applies 14-day TTL and recipient verification', () => {
  const session = new LocalPortalSession();
  const view = runApprovedAdultJourney(session);
  const ttl = new Date(view.activeGrant.expiresAt).getTime() - new Date(view.activeGrant.deliveredAt).getTime();
  assert.equal(ttl, 14 * 86_400_000);
  assert.deepEqual(session.accessReport().accessOutcome, { allowed: true, status: DELIVERY_STATUS.DELIVERED });
});

test('T2-12 — minor synthetic delivery applies 7-day TTL after authority is satisfied', () => {
  const session = new LocalPortalSession();
  session.reset(SYNTHETIC_SCENARIOS.MINOR_PENDING);
  session.setRole(SYNTHETIC_ROLES.PARENT_GUARDIAN);
  session.uploadSyntheticVideo();
  session.authorizeRider();
  session.preparePendingUpload();
  session.runSyntheticAnalysis();
  session.setRole(SYNTHETIC_ROLES.ANDY_REVIEWER);
  session.andyAction('approve');
  session.setRole(SYNTHETIC_ROLES.PARENT_GUARDIAN);
  const view = session.deliverLatestApprovedReport();
  const ttl = new Date(view.activeGrant.expiresAt).getTime() - new Date(view.activeGrant.deliveredAt).getTime();
  assert.equal(view.activeGrant.profile, DELIVERY_PROFILE.MINOR);
  assert.equal(ttl, 7 * 86_400_000);
});

test('T2-13 — expired synthetic link is denied and reissue creates a fresh local grant', () => {
  const session = new LocalPortalSession();
  runApprovedAdultJourney(session);
  session.advanceLocalDays(15);
  assert.deepEqual(session.accessReport().accessOutcome, { allowed: false, status: DELIVERY_STATUS.EXPIRED });
  const reissued = session.reissueLatestReport();
  assert.ok(reissued.activeGrant.reissueOf);
  assert.deepEqual(session.accessReport().accessOutcome, { allowed: true, status: DELIVERY_STATUS.DELIVERED });
});
