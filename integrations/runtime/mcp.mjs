import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js';
import {review} from '../../src/review.mjs';
import {discover} from '../../src/discover.mjs';
import {VERSION} from '../../src/verify.mjs';
import {prepare,runWeb} from './web.mjs';

export async function serve(policy){
  const server=new McpServer({name:'lumi-verify',version:VERSION});
  let busy=false;
  function tool(name,description,run){
    server.registerTool(name,{description,inputSchema:{}},async()=>{
      const reply=(data,isError=false)=>({content:[{type:'text',text:JSON.stringify(data)}],isError});
      if(busy)return reply({verdict:'unknown',reason:'busy'},true);
      busy=true;
      try{return reply(await run());}
      catch{return reply({verdict:'unknown',reason:'unavailable'},true);}
      finally{busy=false;}
    });
  }
  tool('review','Tracked Git changes only. Advisory, never approval.',()=>{
    const {input,summary,verdict,scope}=review();
    return {input,summary,verdict,scope};
  });
  tool('discover','Count detected test projects without executing them.',()=>{
    const {projects}=discover();
    return {projects:projects.length,verdict:'inconclusive'};
  });
  if(policy){
    const pin=prepare(policy).input;
    tool('verify_web','Run the operator-approved offline browser check in this trusted checkout.',()=>runWeb(policy,null,pin));
  }
  await server.connect(new StdioServerTransport());
}
