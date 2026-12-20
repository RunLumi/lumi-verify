import test from 'node:test';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const {default: pLimit} = await import(pathToFileURL(join(process.env.LUMI_PROPOSAL_ROOT, 'index.js')));

test('detached map shares its limiter concurrency', async () => {
  const limit = pLimit(1);
  const {map} = limit;
  let running = 0;
  let maximumRunning = 0;

  const mapper = async value => {
    running++;
    maximumRunning = Math.max(maximumRunning, running);
    await new Promise(resolve => setTimeout(resolve, 10));
    running--;
    return value * 2;
  };

  const directResult = limit(mapper, 1);
  const mapResult = map([2, 3], mapper);
  assert.deepEqual(await Promise.all([directResult, mapResult]), [2, [4, 6]]);
  assert.equal(maximumRunning, 1);
});
