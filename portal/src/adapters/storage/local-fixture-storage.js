import { assert, clone } from '../../core/types.js';

export class LocalFixtureStorage {
  constructor() {
    this.kind = 'LOCAL_SYNTHETIC_FIXTURE_STORAGE';
    this.networkAccess = false;
    this.objects = new Map();
  }

  put({ assetId, content, mimeType, byteLength, signature }) {
    assert(assetId, 'Local fixture assetId is required');
    assert(content === 'SYNTHETIC_VIDEO_FIXTURE', 'Only declared synthetic fixture content is accepted');
    this.objects.set(assetId, { assetId, content, mimeType, byteLength, signature });
    return this.get(assetId);
  }

  get(assetId) {
    const value = this.objects.get(assetId);
    assert(value, `Local fixture asset not found: ${assetId}`);
    return clone(value);
  }

  remove(assetId) {
    this.objects.delete(assetId);
  }
}
