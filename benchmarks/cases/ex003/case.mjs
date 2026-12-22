import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';

const base = '023767fe9872e029271df1418f73401bff20ff40';
const fixed = 'b9d2d1ff81ad55b4e6a6a09e62072f4159a8fc9b';
const expectedEtag = 'W/"5-qvTGHdzF6KLavt4PO0gs2a6pQ00"';

test('res.send preserves its automatic ETag with a pre-existing chunked Transfer-Encoding', async () => {
  const root = process.env.LUMI_PROPOSAL_ROOT;
  assert.ok(root, 'LUMI_PROPOSAL_ROOT is required');

  const revision = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).trim();
  assert.ok(revision === base || revision === fixed, `Unexpected Express revision: ${revision}`);

  const requireProject = createRequire(join(root, 'package.json'));
  const express = requireProject(root);
  const request = requireProject('supertest');
  const app = express();
  app.use((_request, response) => {
    response.set('Transfer-Encoding', 'chunked').send('hello');
  });

  const response = await request(app).get('/');

  assert.equal(response.status, 200);
  assert.equal(response.headers['content-length'], undefined);
  assert.equal(response.headers['transfer-encoding'], 'chunked');
  assert.equal(response.headers.etag, expectedEtag);
  assert.equal(response.text, 'hello');
  process.stdout.write('EX003_EXPECTATION_OK');
});
