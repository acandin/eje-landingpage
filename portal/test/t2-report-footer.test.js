import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PACKAGE_CODES } from '../src/core/types.js';
import { STANDARD_EJE_REPORT_FOOTER, reportFooterForPackage } from '../src/ui/report-footer.js';

const appPath = fileURLToPath(new URL('../web/app.js', import.meta.url));
const requiredMeaning = [
  'AI-supported',
  'professionally reviewed and approved by Andy Candin',
  'training/development purpose',
  'no medical/veterinary diagnosis',
  'no promised sporting outcome',
  'no sole/material selection-use',
  'adapt to the individual training context',
];

test('T2-footer-49 — standard EJE report footer renders for the 49 EUR Entry / Individual Analysis package', () => {
  assert.equal(reportFooterForPackage(PACKAGE_CODES.ENTRY_49), STANDARD_EJE_REPORT_FOOTER);
  for (const meaning of requiredMeaning) assert.match(STANDARD_EJE_REPORT_FOOTER, new RegExp(meaning));
});

test('T2-footer-149 — standard EJE report footer renders for the 149 EUR Progress Analysis package', () => {
  assert.equal(reportFooterForPackage(PACKAGE_CODES.PROGRESS_149), STANDARD_EJE_REPORT_FOOTER);
});

test('T2-footer-399 — standard EJE report footer renders for the 399 EUR 4 Weeks Development package', () => {
  assert.equal(reportFooterForPackage(PACKAGE_CODES.DEVELOPMENT_399), STANDARD_EJE_REPORT_FOOTER);
});

test('T2-footer-render-path — browser report component uses the standard footer for the current package without a 399-only condition', async () => {
  const app = await readFile(appPath, 'utf8');
  assert.match(app, /reportFooterForPackage\(view\.order\.packageCode\)/);
  assert.doesNotMatch(app, /view\.order\.packageCode === 'EJE_399' \? '<div class="report-footer"/);
});
