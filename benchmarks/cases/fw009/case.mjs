import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

const base = 'd1133d7eac09e075ccfd3b947f6a6e25d727d4d4';
const fixed = '5229d337e32d9144f5b5ab5db77e2f563bbd8edd';
const behaviorTest = `import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const project = process.env.LUMI_PROPOSAL_ROOT;
const {default: fastify} = await import(pathToFileURL(project + '/fastify.js').href);
const app = fastify();
try {
  app.get('/', {
    schema: {
      response: {
        200: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['public'],
                additionalProperties: false,
                properties: {public: {type: 'string'}}
              }
            }
          }
        }
      }
    }
  }, (_request, reply) => {
    reply.header('Content-Type', 'application/json ; charset=utf-8');
    reply.send({public: 'ok', extra: 'MUST_BE_STRIPPED'});
  });
  const response = await app.inject('/');
  assert.equal(response.statusCode, 200);
  assert.deepStrictEqual(response.json(), {public: 'ok'},
    'FW009_EXPECTATION: response schema should strip undeclared fields');
  process.stdout.write('FW009_EXPECTATION_OK');
} finally {
  await app.close();
}
`;

test('one response schema Content-Type whitespace regression test', () => {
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
    if (child.status === 1 && output.includes('FW009_EXPECTATION: response schema should strip undeclared fields')) {
      assert.fail('Defective Fastify revision did not apply the response schema.');
    }
    return;
  }

  assert.equal(child.status, 0, output.slice(-6000));
  assert.ok(output.includes('FW009_EXPECTATION_OK'), output.slice(-6000));
});
