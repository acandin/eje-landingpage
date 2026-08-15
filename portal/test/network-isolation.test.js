import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../src/', import.meta.url));
const prohibited = [
  /openai/i,
  /anthropic/i,
  /gemini/i,
  /api[_-]?key/i,
  /bearer\s+[a-z0-9._-]+/i,
  /fetch\s*\(/i,
  /https?:\/\//i,
  /axios/i,
  /undici/i,
  /stripe/i,
  /cloudflare/i,
  /r2/i,
  /d1/i,
  /n8n/i,
];

async function readTree(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const contents = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) contents.push(...await readTree(path));
    if (entry.isFile() && entry.name.endsWith('.js')) contents.push({ path, content: await readFile(path, 'utf8') });
  }
  return contents;
}

test('T1 network/provider isolation — source contains no provider, credential or remote-network instruction', async () => {
  const files = await readTree(root);
  const violations = [];
  for (const file of files) {
    for (const expression of prohibited) {
      if (expression.test(file.content)) violations.push(`${file.path}: ${expression}`);
    }
  }
  assert.deepEqual(violations, []);
});
