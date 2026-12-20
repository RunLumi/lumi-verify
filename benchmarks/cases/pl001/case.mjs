import assert from 'node:assert/strict';
import test from 'node:test';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

test('limitFunction clears pending calls with rejectOnClear enabled', async () => {
	const projectRoot = process.env.LUMI_PROPOSAL_ROOT;
	assert.ok(projectRoot, 'LUMI_PROPOSAL_ROOT must identify the revision under test');
	const {limitFunction} = await import(pathToFileURL(resolve(projectRoot, 'index.js')).href);

	let releaseRunningCall;
	const runningGate = new Promise(resolveGate => {
		releaseRunningCall = resolveGate;
	});
	const limitedFunction = limitFunction(async value => {
		if (value === 'running') {
			await runningGate;
		}

		return value;
	}, {concurrency: 1, rejectOnClear: true});

	const running = limitedFunction('running');
	const pending = limitedFunction('pending');
	try {
		assert.equal(typeof limitedFunction.clearQueue, 'function');
		const pendingAssertion = assert.rejects(pending, {name: 'AbortError'});
		limitedFunction.clearQueue();
		releaseRunningCall();
		assert.equal(await running, 'running');
		await pendingAssertion;
	} finally {
		releaseRunningCall();
		await Promise.allSettled([running, pending]);
	}
});
