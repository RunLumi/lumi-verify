import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,symlinkSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';

const root = process.env.LUMI_PROPOSAL_ROOT;
const {sourcePath} = await import(pathToFileURL(join(root, 'src/coverage.mjs')).href);

test('maps an aliased absolute source to its repository-relative path', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lumi-proposal-alias-'));
  try {
    const alias = join(dir, 'checkout');
    symlinkSync(root, alias, process.platform === 'win32' ? 'junction' : 'dir');
    assert.equal(sourcePath(root, join(alias, 'src/coverage.mjs')), 'src/coverage.mjs');
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
});
