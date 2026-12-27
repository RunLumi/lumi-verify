import {parseArgs} from 'node:util';
export async function runtime(command,args){
  const {values:v}=parseArgs({args,options:{
    gate:{type:'string',multiple:true},base:{type:'string',multiple:true},
    policy:{type:'string',multiple:true},out:{type:'string',multiple:true},
    json:{type:'boolean',multiple:true},'trust-project':{type:'boolean',multiple:true}
  }});
  if(Object.values(v).some(a=>a.length!==1))throw Error('Duplicate runtime option');
  const policy=v.policy?.[0];
  if(!!v.policy!==!!v['trust-project'] || (v.policy&&!policy) || (command==='web'&&!policy))
    throw Error('Browser execution requires both --policy PATH and --trust-project');
  if(!!v.gate!==!!v.base || (v.gate&&(!v.gate[0]||!v.base[0])))throw Error('Supply --gate and --base together');
  if(command==='mcp'&&(v.out||v.json||v.gate))throw Error('MCP uses stdio only');
  try{
    if(command==='mcp'){
      await (await import('../integrations/runtime/mcp.mjs')).serve(policy);
      return 0;
    }
    const {runWeb}=await import('../integrations/runtime/web.mjs');
    const r=await runWeb(policy,v.out?.[0],null,v.gate&&{policyPath:v.gate[0],base:v.base[0]});
    const issues=r.checks.filter(c=>c.status!=='pass').map(c=>c.id+'='+c.status);
    console.log(v.json?JSON.stringify(r):['Lumi web',r.verdict,r.id,...issues,r.evidence].filter(Boolean).join(' '));
    return {pass:0,fail:1,unknown:2}[r.verdict];
  }catch(e){
    if(e.code==='ERR_MODULE_NOT_FOUND')throw Error('Install optional runtime per docs/web.md');
    throw Error('Runtime unavailable. Check policy, trusted inputs and output directory.');
  }
}
