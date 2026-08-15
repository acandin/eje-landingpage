import { LocalPortalSession, SYNTHETIC_ROLES, SYNTHETIC_SCENARIOS } from '../src/ui/portal-session.js';
import { reportFooterForPackage } from '../src/ui/report-footer.js';

const session = new LocalPortalSession();
const dashboard = document.querySelector('#dashboard');
const notice = document.querySelector('#notice');
const roleSelect = document.querySelector('#role-select');
const scenarioSelect = document.querySelector('#scenario-select');

const label = (value) => String(value || 'not_started').replaceAll('_', ' ');
const title = (value) => label(value).replace(/\b\w/g, (character) => character.toUpperCase());
const esc = (value) => String(value ?? '').replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]);
const shortId = (id) => id ? `${id.slice(0, 13)}…` : '—';

function stateTone(value = '') {
  if (/satisfied|authorized|approved|delivered|passed|open|ready|completed/i.test(value)) return 'good';
  if (/pending|waiting|grace|requested|hold|expired/i.test(value)) return 'wait';
  if (/stop|rejected|failed|denied/i.test(value)) return 'stop';
  return 'dark';
}

function badge(value) {
  return `<span class="badge ${stateTone(value)}">${esc(title(value))}</span>`;
}

function setNotice(message, error = false) {
  notice.textContent = message;
  notice.classList.toggle('error', error);
}

function currentResult(view) {
  return view.job?.resultVersions?.at(-1) || null;
}

function packageName(code) {
  const map = { EJE_49: 'Entry Analysis', EJE_149: 'Progress Analysis', EJE_399: 'Four Weeks Development' };
  return map[code] || code;
}

function packagePrice(code) {
  const map = { EJE_49: '49 €', EJE_149: '149 €', EJE_399: '399 €' };
  return map[code] || '—';
}

function renderPackage(view) {
  const { order, entitlement } = view;
  const quota = entitlement.quota;
  const uploaded = view.uploads.length;
  const progress = Math.min(100, quota.maxPermitted ? Math.round((uploaded / quota.maxPermitted) * 100) : 0);
  return `<article class="card">
    <div class="card-header"><div><h2>Package & entitlement</h2><p class="card-sub">Synthetic local order ${shortId(order.id)}</p></div>${badge(order.status)}</div>
    <div class="package-name">${packageName(order.packageCode)}</div>
    <div class="package-price">${packagePrice(order.packageCode)}</div>
    <div class="metric-grid">
      <div class="metric"><strong>${quota.minExpected}–${quota.maxPermitted}</strong><span>Allowed videos</span></div>
      <div class="metric"><strong>${Math.max(0, quota.maxPermitted - quota.consumed - quota.reserved)}</strong><span>Remaining</span></div>
      <div class="metric"><strong>${uploaded}</strong><span>Uploaded local fixtures</span></div>
      <div class="metric"><strong>${entitlement.quota.consumed}</strong><span>Analysis ready</span></div>
    </div>
    <div class="progress-track" aria-label="Package progress"><span style="width:${progress}%"></span></div>
    <div class="progress-caption"><span>Programme progress</span><strong>${uploaded}/${quota.maxPermitted}</strong></div>
    <div class="guard">Policy ${esc(entitlement.policyVersion)} · Input window: ${badge(entitlement.inputWindow.status)} · 30 days plus 7-day grace.</div>
  </article>`;
}

function renderRelationship(view) {
  const { order, entitlement } = view;
  const samePerson = order.purchaser.id === order.rider.id;
  return `<article class="card">
    <div class="card-header"><div><h2>People & authorization</h2><p class="card-sub">Roles are separate by design.</p></div>${badge(entitlement.authorization.status)}</div>
    <ul class="status-list">
      <li><strong>Contracting customer</strong><span>${esc(order.purchaser.displayLabel)} · ${samePerson ? 'also rider' : 'separate from rider'}</span></li>
      <li><strong>${order.rider.isMinor ? 'Minor rider object' : 'Adult rider'}</strong><span>${esc(order.rider.displayLabel)} · ${order.rider.isMinor ? 'minor authority required before analysis' : 'rider relationship recorded'}</span></li>
      <li><strong>Authorised report recipient</strong><span>${esc(order.contract.authorizedRecipientId)} · explicit contract/authorisation record only</span></li>
    </ul>
    ${view.blockedByMinorStop ? `<div class="guard">FOUNDER STOP — minor rider objects are present. This local scenario does not proceed to upload, analysis or delivery.</div>` : ''}
    ${authorizationAction(view)}
  </article>`;
}

function authorizationAction(view) {
  const status = view.entitlement.authorization.status;
  if (status === 'adult_rider_authorization_pending') return `<div class="action-row"><button class="button button-gold" data-action="authorize">Complete local adult rider authorization</button></div>`;
  if (status === 'minor_authority_pending') return `<div class="action-row"><button class="button button-gold" data-action="authorize">Satisfy local minor authority record</button></div>`;
  return `<div class="guard">${status === 'not_required' ? 'No separate rider authorisation is required in this local adult scenario.' : 'Required authorisation gate is satisfied for this local fixture.'}</div>`;
}

function renderUpload(view) {
  const pending = view.uploads.some((upload) => upload.status === 'uploaded_waiting_for_authorization');
  const canUpload = !view.blockedByMinorStop && view.entitlement.inputWindow.status !== 'expired';
  const quota = view.entitlement.quota;
  const rows = view.uploads.length ? view.uploads.map((upload, index) => `<div class="upload-row"><div><strong>Local video ${index + 1}</strong><br><code>${esc(shortId(upload.assetId))}</code></div>${badge(upload.status)}</div>`).join('') : `<p class="upload-empty">No local video fixture has been submitted.</p>`;
  return `<article class="card">
    <div class="card-header"><div><h2>Video upload</h2><p class="card-sub">Synthetic/local fixtures only. No file leaves this browser experience.</p></div>${badge(view.entitlement.inputWindow.status)}</div>
    <div class="metric-grid"><div class="metric"><strong>${quota.maxPermitted}</strong><span>Package maximum</span></div><div class="metric"><strong>${view.uploads.length}</strong><span>Submitted</span></div></div>
    <div class="action-row">
      <button class="button button-primary" data-action="upload" ${canUpload ? '' : 'disabled'}>Add synthetic local video</button>
      ${pending ? `<button class="button button-secondary" data-action="process-pending">Validate authorized pending video</button>` : ''}
    </div>
    <div class="upload-list">${rows}</div>
  </article>`;
}

function renderAnalysis(view) {
  const job = view.job;
  const analysisReady = view.uploads.some((upload) => upload.status === 'analysis_ready');
  const result = currentResult(view);
  return `<article class="card">
    <div class="card-header"><div><h2>Analysis status</h2><p class="card-sub">Provider-independent SyntheticLocalAdapter.</p></div>${badge(job?.status || 'not_started')}</div>
    <div class="key-value"><span>Input state</span><strong>${analysisReady ? 'analysis_ready' : 'waiting for validated input'}</strong></div>
    <div class="key-value"><span>AI component</span><strong>${result?.aiComponentSatisfied ? 'satisfied' : 'not satisfied'}</strong></div>
    <div class="key-value"><span>Human review</span><strong>${job?.review?.status ? title(job.review.status) : 'not started'}</strong></div>
    <div class="action-row"><button class="button button-primary" data-action="analyse" ${analysisReady ? '' : 'disabled'}>Run synthetic local analysis</button></div>
    <div class="guard">The technical result never triggers delivery by itself. Human review is a separate mandatory gate.</div>
  </article>`;
}

function renderReview(view) {
  if (view.role !== SYNTHETIC_ROLES.ANDY_REVIEWER) return `<article class="card"><div class="card-header"><div><h2>Andy review workspace</h2><p class="card-sub">Separated from the customer view.</p></div>${badge('role_restricted')}</div><div class="role-wall">Switch the clearly labelled <strong>Synthetic Local Role Session</strong> to <strong>Andy Reviewer</strong> to review a local fixture. No deputy review role exists.</div></article>`;
  const job = view.job;
  if (!job) {
    const readyUpload = view.uploads.some((upload) => upload.status === 'analysis_ready');
    return `<article class="card"><div class="card-header"><div><h2>Andy review workspace</h2><p class="card-sub">Only the local Andy role may approve.</p></div>${badge(readyUpload ? 'manual_fallback_available' : 'waiting_for_analysis')}</div><div class="role-wall">${readyUpload ? 'A package-validated local upload is available. Andy may record a professional manual fallback review; this does not satisfy the promised AI component.' : 'An analysis_ready local upload is required before review actions appear.'}</div>${readyUpload ? '<div class="action-row"><button class="button button-outline" data-action="manual-fallback">Record manual fallback review</button></div>' : ''}</article>`;
  }
  const result = currentResult(view);
  return `<article class="card">
    <div class="card-header"><div><h2>Andy review workspace</h2><p class="card-sub">Local review of ${esc(packageName(view.order.packageCode))} · result v${result.version}</p></div>${badge(job.review.status)}</div>
    <div class="metric-grid"><div class="metric"><strong>v${result.version}</strong><span>Result version</span></div><div class="metric"><strong>${result.aiComponentSatisfied ? 'Yes' : 'No'}</strong><span>AI component</span></div><div class="metric"><strong>${title(result.reviewSourceMode || 'ai_assisted')}</strong><span>Review source</span></div></div>
    <div class="report-shell"><div class="report-section"><h4>${result.reviewSourceMode === 'manual_fallback' ? 'Professional manual fallback' : 'Synthetic AI result'}</h4><p>${result.reviewSourceMode === 'manual_fallback' ? 'Andy may record professional local observations where operationally required. This does not create or imply an AI component result.' : 'Rhythm 7 · Line consistency 6 · Rider balance 7. Fixture content only — no real assessment.'}</p></div><div class="report-section"><h4>Professional observations</h4><textarea id="observation" class="observation" placeholder="Enter a synthetic professional observation for this local test."></textarea></div></div>
    <div class="action-row">
      ${result.reviewSourceMode === 'manual_fallback' && !result.aiComponentSatisfied ? '<button class="button button-gold" data-action="resolve-ai">Resolve AI component (controlled local remediation)</button>' : '<button class="button button-primary" data-action="approve">Approve</button>'}
      <button class="button button-danger" data-action="reject">Reject</button>
      <button class="button button-outline" data-action="reanalyse">Request re-analysis</button>
      <button class="button button-outline" data-action="correction">Create correction version</button>
      <button class="button button-gold" data-action="safety">Safety clarification</button>
    </div>
    <div class="guard">Only the fixture identity <strong>Andy Candin</strong> may execute final approval. No deputy approval is available.</div>
  </article>`;
}

function renderReport(view) {
  const job = view.job;
  const result = currentResult(view);
  if (!job || !result) return `<article class="card"><div class="card-header"><div><h2>Approved report</h2><p class="card-sub">The report experience becomes available after a synthetic result exists.</p></div>${badge('not_started')}</div><div class="role-wall">No report is available until the required technical and human gates have been satisfied.</div></article>`;
  return `<article class="card">
    <div class="card-header"><div><h2>Approved report</h2><p class="card-sub">Synthetic local delivery only.</p></div>${badge(job.delivery.status)}</div>
    <div class="report-shell">
      <div class="report-title"><div><h3>EJE Performance Reflection</h3><p class="report-meta">${esc(packageName(view.order.packageCode))} · version ${result.version} · ${new Date(view.now).toLocaleDateString('en-GB')}</p></div>${badge(result.humanApproved ? 'human_approved' : 'review_pending')}</div>
      <div class="report-section"><h4>Human review</h4><p>${result.humanApproved ? `${result.reviewSourceMode === 'manual_fallback' ? 'Andy has recorded a professional manual fallback review for this synthetic result version.' : 'Andy review has approved this synthetic result version.'}` : 'This synthetic result is not human-approved and cannot be delivered.'}</p></div>
      <div class="report-section"><h4>Review source</h4><p>${result.reviewSourceMode === 'manual_fallback' ? 'Manual fallback review: professional observations are recorded, but this mode does not substitute for the promised AI component.' : 'AI-assisted review: the technical component and human review remain separate controls.'}</p></div>
      <div class="report-section"><h4>AI component</h4><p>${result.aiComponentSatisfied ? 'Synthetic local technical component satisfied.' : 'Technical component has not been satisfied. Normal AI-supported delivery remains blocked until controlled remediation resolves this condition.'}</p></div>
      <div class="report-section"><h4>Structured analysis</h4><p>Rhythm, line consistency and rider balance are fixture values for interface testing only.</p></div>
      <div class="report-section"><h4>Version integrity</h4><p>${result.version > 1 ? `Correction notice: version ${result.version} is the latest reviewed local version.` : 'This is the first local result version.'}</p></div>
      ${result.safetyClarification?.flagged ? `<div class="report-section"><h4>Safety clarification</h4><p>${esc(result.safetyClarification.note || 'Synthetic clarification flagged by Andy.')}</p></div>` : ''}
      <div class="report-footer">${esc(reportFooterForPackage(view.order.packageCode))}</div>
    </div>
    <div class="action-row"><button class="button button-primary" data-action="deliver" ${result.humanApproved && result.aiComponentSatisfied ? '' : 'disabled'}>Create synthetic delivery grant</button></div>
  </article>`;
}

function renderDelivery(view) {
  const grant = view.activeGrant;
  const job = view.job;
  const profile = view.entitlement.deliveryProfile;
  const ttl = profile === 'MINOR' ? '7 days' : '14 days';
  return `<article class="card delivery-card">
    <div class="card-header"><div><h2>Secure synthetic delivery</h2><p class="card-sub">No email and no external link are created.</p></div>${badge(job?.delivery?.status || 'not_eligible')}</div>
    <div class="key-value"><span>Delivery profile</span><strong>${esc(profile)}</strong></div>
    <div class="key-value"><span>Recipient simulation</span><strong>${esc(view.order.contract.authorizedRecipientId)}</strong></div>
    <div class="key-value"><span>TTL policy</span><strong>${ttl}</strong></div>
    <div class="key-value"><span>Latest approved version</span><strong>${grant ? `v${grant.resultVersion}` : 'not granted'}</strong></div>
    <div class="action-row">
      <button class="button button-primary" data-action="access" ${grant ? '' : 'disabled'}>Verify synthetic recipient access</button>
      <button class="button button-outline" data-action="expire" ${grant ? '' : 'disabled'}>Advance 15 local days</button>
      <button class="button button-gold" data-action="reissue" ${grant ? '' : 'disabled'}>Create local reissue</button>
    </div>
    <div class="guard">Access is granted only to the explicit authorised recipient. Expired grants remain expired; reissue creates a new bounded local grant.</div>
  </article>`;
}

function renderActivity(view) {
  return `<article class="card"><div class="card-header"><div><h2>Journey ledger</h2><p class="card-sub">Local UI activity, supported by Trust Core audit records.</p></div>${badge('synthetic_local')}</div><ul class="timeline">${view.activity.slice(0, 7).map((entry) => `<li>${esc(entry)}</li>`).join('')}</ul></article>`;
}

function render(view) {
  roleSelect.value = view.role;
  scenarioSelect.value = view.scenario;
  dashboard.innerHTML = view.blockedByMinorStop ? `<section class="stop-panel"><h2>Founder STOP — minor rider objects</h2><p>This synthetic local scenario intentionally stops before upload, analysis, review and delivery. A real legal verification process is not simulated or invented.</p></section><section class="dashboard-grid"><div class="column">${renderPackage(view)}${renderRelationship(view)}</div><div class="column">${renderUpload(view)}${renderActivity(view)}</div><div class="column">${renderReview(view)}${renderDelivery(view)}</div></section>` : `<section class="dashboard-grid"><div class="column">${renderPackage(view)}${renderRelationship(view)}${renderActivity(view)}</div><div class="column">${renderUpload(view)}${renderAnalysis(view)}</div><div class="column">${renderReview(view)}${renderReport(view)}${renderDelivery(view)}</div></section>`;
}

function actionNote() {
  return document.querySelector('#observation')?.value.trim() || 'Synthetic professional observation.';
}

function execute(action) {
  try {
    let outcome;
    if (action === 'upload') outcome = session.uploadSyntheticVideo();
    else if (action === 'authorize') outcome = session.authorizeRider();
    else if (action === 'process-pending') outcome = session.preparePendingUpload();
    else if (action === 'analyse') outcome = session.runSyntheticAnalysis();
    else if (['approve', 'reject', 'reanalyse', 'correction', 'safety', 'manual_fallback', 'resolve_ai'].includes(action)) outcome = session.andyAction(action, actionNote());
    else if (action === 'deliver') outcome = session.deliverLatestApprovedReport();
    else if (action === 'access') outcome = session.accessReport();
    else if (action === 'reissue') outcome = session.reissueLatestReport();
    else if (action === 'expire') outcome = session.advanceLocalDays(15);
    else return;
    render(outcome);
    const detail = outcome.accessOutcome ? ` Recipient result: ${outcome.accessOutcome.status}.` : '';
    setNotice(`Synthetic local action completed: ${title(action)}.${detail}`);
  } catch (error) {
    setNotice(error.message, true);
  }
}

roleSelect.addEventListener('change', (event) => { render(session.setRole(event.target.value)); setNotice('Synthetic local role session updated.'); });
scenarioSelect.addEventListener('change', (event) => { render(session.reset(event.target.value)); setNotice('Synthetic local journey reset.'); });
document.querySelector('#reset-button').addEventListener('click', () => { render(session.reset(scenarioSelect.value)); setNotice('Synthetic local journey reset.'); });
dashboard.addEventListener('click', (event) => { const action = event.target.closest('[data-action]')?.dataset.action; if (action) execute(action); });

render(session.view());
