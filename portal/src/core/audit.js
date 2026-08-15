import { clone, assert } from './types.js';

export class AuditLog {
  #events = [];
  #counter = 0;

  record({ at, actorType, actorId, objectType, objectId, action, before = null, after = null, reason = null, correlationId }) {
    assert(at, 'Audit event requires at');
    assert(actorType, 'Audit event requires actorType');
    assert(objectType && objectId, 'Audit event requires object identity');
    assert(action, 'Audit event requires action');
    assert(correlationId, 'Audit event requires correlationId');
    const event = Object.freeze({
      id: `audit_${String(++this.#counter).padStart(5, '0')}`,
      at: new Date(at).toISOString(),
      actorType,
      actorId: actorId ?? 'system',
      objectType,
      objectId,
      action,
      before: before === undefined ? null : clone(before),
      after: after === undefined ? null : clone(after),
      reason,
      correlationId,
    });
    this.#events.push(event);
    return event;
  }

  all() {
    return clone(this.#events);
  }

  byObject(objectType, objectId) {
    return this.#events.filter((event) => event.objectType === objectType && event.objectId === objectId).map(clone);
  }
}
