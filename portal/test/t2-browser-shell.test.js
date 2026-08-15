import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const indexPath = fileURLToPath(new URL('../web/index.html', import.meta.url));
const stylesPath = fileURLToPath(new URL('../web/styles.css', import.meta.url));
const appPath = fileURLToPath(new URL('../web/app.js', import.meta.url));

test('T2-14 — browser shell exposes the synthetic local role session, portal areas and responsive mobile layout', async () => {
  const [html, css, app] = await Promise.all([readFile(indexPath, 'utf8'), readFile(stylesPath, 'utf8'), readFile(appPath, 'utf8')]);
  for (const phrase of ['SYNTHETIC LOCAL EXPERIENCE', 'Local role session', 'Customer', 'Adult Rider', 'Parent / Guardian', 'Andy Reviewer']) assert.match(html, new RegExp(phrase));
  for (const phrase of ['Package & entitlement', 'People & authorization', 'Video upload', 'Analysis status', 'Andy review workspace', 'Approved report', 'Secure synthetic delivery']) assert.match(app, new RegExp(phrase));
  assert.match(app, /minor rider objects/i);
  assert.match(app, /latest approved version/i);
  assert.match(css, /@media \(max-width: 740px\)/);
  assert.match(css, /grid-template-columns: 1fr/);
});
