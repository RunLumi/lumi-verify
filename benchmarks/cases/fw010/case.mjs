import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

const base = '9334d07129589f7340adfa4729ebe6c55e34bbfd';
const fixed = '4176096a31f5b4c31512c36f578b08a596a72435';
const behaviorTest = `import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const project = process.env.LUMI_PROPOSAL_ROOT;
const {default: fastify} = await import(pathToFileURL(project + '/fastify.js').href);
const app = fastify();
try {
  app.post('/', (_request, reply) => {
    reply.callNotFound();
  });
  app.setNotFoundHandler({
    preHandler: (request, _reply, done) => {
      request.body.preHandler = true;
      done();
    }
  }, (request, reply) => {
    reply.code(404).send(request.body);
  });
  const response = await app.inject({
    method: 'POST',
    url: '/',
    payload: {hello: 'world'}
  });
  assert.equal(response.statusCode, 404);
  assert.deepStrictEqual(response.json(), {preHandler: true, hello: 'world'},
    'FW010_EXPECTATION: not-found preHandler should run after route-first registration');
  process.stdout.write('FW010_EXPECTATION_OK');
} finally {
  await app.close();
}
`;

test('one route-first not-found preHandler regression test', () => {
  const root = process.env.LUMI_PROPOSAL_ROOT;
  assert.ok(root, 'LUMI_PROPOSAL_ROOT is required');
  const revision = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).trim();
  if (revision !== base && revision !== fixed) return;

  let child;
  try {
    child = spawnSync(process.execPath, ['--input-type=module', '--eval', behaviorTest], {
      cwd: root,
      env: {...process.env},
      encoding: 'utf8',
      shell: false,
      timeout: 8000,
      maxBuffer: 1024 * 1024,
      windowsHide: true
    });
  } catch (error) {
    if (revision === fixed) assert.fail('Fixed Fastify revision could not run the expectation: ' + String(error));
    return;
  }

  const output = (child?.stdout ?? '') + '\n' + (child?.stderr ?? '');
  if (child?.error || child?.signal || child?.status === null) {
    if (revision === fixed) assert.fail('Fixed Fastify revision could not run the expectation: ' + String(child?.error ?? child?.signal));
    return;
  }

  if (revision === base) {
    if (child.status === 1 && output.includes('FW010_EXPECTATION: not-found preHandler should run after route-first registration')) {
      assert.fail('Defective Fastify revision skipped the not-found preHandler.');
    }
    return;
  }

  assert.equal(child.status, 0, output.slice(-6000));
  assert.ok(output.includes('FW010_EXPECTATION_OK'), output.slice(-6000));
});
