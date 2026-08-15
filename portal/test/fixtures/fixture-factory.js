import { T1SyntheticTrustCore } from '../../src/core/trust-core.js';
import { SyntheticLocalAdapter } from '../../src/adapters/analysis/synthetic-local.js';
import { LocalFixtureStorage } from '../../src/adapters/storage/local-fixture-storage.js';
import { PACKAGE_CODES } from '../../src/core/types.js';

export function createTestClock(iso = '2026-08-15T08:00:00.000Z') {
  let current = new Date(iso);
  return {
    now: () => new Date(current),
    set: (isoDate) => { current = new Date(isoDate); },
    addDays: (days) => { current = new Date(current.getTime() + days * 86_400_000); },
    addHours: (hours) => { current = new Date(current.getTime() + hours * 3_600_000); },
  };
}

export function person(id, { isMinor = false } = {}) {
  return { id, kind: isMinor ? 'minor_rider' : 'adult_person', isMinor, displayLabel: `Synthetic ${id}` };
}

export function syntheticAsset(id, overrides = {}) {
  return {
    assetId: id,
    content: 'SYNTHETIC_VIDEO_FIXTURE',
    mimeType: 'video/mp4',
    byteLength: 1_024,
    signature: 'ftyp',
    ...overrides,
  };
}

export function createCore(iso) {
  const clock = createTestClock(iso);
  const adapter = new SyntheticLocalAdapter();
  const storage = new LocalFixtureStorage();
  const core = new T1SyntheticTrustCore({ clock: clock.now, adapter, storage });
  return { core, clock, adapter, storage };
}

export function activateOrder(core, { packageCode = PACKAGE_CODES.ENTRY_49, purchaserId = 'purchaser_a', riderId = purchaserId, riderMinor = false, recipientId = purchaserId } = {}) {
  const correlationId = `corr_${packageCode}_${purchaserId}_${riderId}`;
  const order = core.createOrder({ packageCode, purchaser: person(purchaserId), rider: person(riderId, { isMinor: riderMinor }), correlationId });
  core.verifySyntheticPayment({ orderId: order.id, paymentFixtureId: 'pay_fixture_001', correlationId });
  core.acceptContract({ orderId: order.id, contractVersion: 'synthetic-contract-v1', contentHash: 'fixture_contract_hash_v1', acceptedById: purchaserId, authorizedRecipientId: recipientId, recipientRecordId: `recipient_record_${recipientId}`, correlationId });
  const entitlement = core.activateEntitlement({ orderId: order.id, correlationId });
  return { correlationId, order, entitlement };
}

export function uploadAndReady(core, entitlementId, correlationId, assetId, { validate = true } = {}) {
  const authorization = core.issueUploadAuthorization({ entitlementId, slotPurpose: 'synthetic_round', correlationId });
  const upload = core.receiveSyntheticUpload({ uploadAuthorization: authorization, asset: syntheticAsset(assetId), correlationId });
  if (validate) {
    const validated = core.validateUploadPackage({ uploadId: upload.id, correlationId });
    const ready = core.markAnalysisReady({ uploadId: validated.id, correlationId });
    return ready;
  }
  return upload;
}

export function analyze(core, uploadId, correlationId) {
  return core.runSyntheticAnalysis({ uploadId, correlationId });
}
