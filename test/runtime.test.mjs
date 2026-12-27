import test from 'node:test';
import assert from 'node:assert/strict';
import {runtime} from '../src/runtime.mjs';
test('optional adapters refuse ambiguous trust before loading dependencies',async()=>{
  for(const [cmd,args] of [['web',[]],['web',['--policy','a']],['mcp',['--trust-project']],
    ['mcp',['--policy','a']],['mcp',['--json']],['web',['--policy','a','--trust-project','--base','HEAD']],
    ['web',['--policy','a','--trust-project','--trust-project']]])
    await assert.rejects(runtime(cmd,args));
});
