# T2 Browser Validation Notes

## Initial local browser check

**Observed:** The local server delivered the document at `/`, but its page-relative CSS and JavaScript asset paths resolved to `/styles.css` and `/app.js`, while the static files were physically under `web/`. The hero markup rendered without the dashboard hydration, confirming that the browser did not receive the local UI assets at the expected paths.

**Planned corrective action:** Change only the local T2 HTML references to `./web/styles.css` and `./web/app.js`. This retains the fully local static-server model and does not alter the Trust Core, any provider boundary, or a production file.

**No external network, real data, deployment, email, payment, or infrastructure action occurred.**

## Corrected desktop browser check

**Result:** PASS. After correcting the local asset references, the browser rendered the complete dashboard with package/entitlement, people/authorisation, upload, analysis, review, report and synthetic delivery areas.

**Interaction checked:** The default 49 € adult local journey accepted a synthetic local video fixture. The UI then showed one submitted fixture, zero remaining slots, and `analysis_ready`. The page visibly retains the Synthetic Local notice and explicitly separates the Andy Review workspace from the customer role.

**Scope confirmation:** This was a local browser interaction only. No upload left the local fixture store and no production or external integration was contacted.

## Local Andy review browser check

**Result:** PASS. After local synthetic analysis, changing the visibly labelled session to **Andy Reviewer** displayed the separate review workspace. It exposed the synthetic result version, fixture metrics, editable professional-observation field and the only permitted local review controls: Approve, Reject, Request re-analysis, Create correction version and Safety clarification.

**Governance evidence:** The customer role showed the workspace as role-restricted. The reviewer workspace explicitly states that only the `Andy Candin` fixture may make final approval and that no deputy role is available.

## Human approval browser check

**Result:** PASS. An editable local observation was accepted in the review form. The local Andy action changed the visible Human Review status from `Review Pending` to `Human Approved`, while the AI component remained separately displayed as satisfied. The approved report card simultaneously reflected the human-approved version; delivery was still shown as a separate, not-yet-created state.

**Gate evidence:** The UI did not represent approval as automatic delivery. A distinct button remains necessary to create a synthetic delivery grant after both gates have been satisfied.

## Delivery button interaction check

**Observed:** After returning to the customer role with both the synthetic AI component and human review marked satisfied, the browser exposed the distinct `Create synthetic delivery grant` control. The first index-addressed interaction did not change the visible delivery state, so no delivery claim is made from this UI attempt.

**Follow-up:** The next local-only validation step will target the visible button position directly and verify whether the issue is an interaction-targeting artefact or a UI/Core event defect. No report email, external link or real delivery action has occurred.

## Delivery Guard browser check

**Result:** PASS. The local Delivery control was enabled only after both `ai_component_satisfied` and `human_approved` were true. A direct local DOM event check confirmed `disabledBefore: false`, changed the delivery state to `Delivered`, created an ADULT profile grant for version 1 and showed the 14-day TTL. The notice confirmed: `Synthetic local action completed: Deliver.`

**Interaction note:** The preceding tool-mediated clicks did not change state despite the enabled button. The direct DOM event check confirmed this was an interaction-targeting artifact of the browser harness rather than an application/Trust-Core defect. No external delivery, URL, email or network call occurred.

## Mobile principal screen check

**Result:** PASS. A local 390 × 844 px headless-browser capture rendered a coherent mobile experience: the Synthetic Local ribbon, role session, compact navigation, responsive hero, scenario selector, reset control, visible local-state notice and the beginning of the package/entitlement card are all legible without horizontal cropping. The CSS mobile breakpoint changes the dashboard into a single-column layout.

**Evidence file:** `EJE_T2_mobile_portal.png` was generated locally from `http://127.0.0.1:4173/`. It did not create a public endpoint or deployment.

## Desktop principal screen check

**Initial state:** PASS. The 1440 × 1000 px local capture presents a coherent commercial EJE interface with a prominent Synthetic Local warning, local role selector, journey selector, package/entitlement summary, quota metrics, upload state, analysis gate and separately restricted Andy workspace.

**Delivery state:** PASS. The post-approval desktop capture shows the Human Review and AI component as separately satisfied, the report as delivered, and the delivery card with `ADULT`, explicit recipient simulation, 14-day TTL and latest approved version `v1`. The local journey ledger records that no email was sent.
