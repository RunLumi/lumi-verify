// Run a separately installed, pinned Stryker CLI with an explicitly trusted JSON config.
// Arguments: absolute CLI file, trusted JSON config, Lumi-assigned report path.
import {readFileSync,writeFileSync,realpathSync,lstatSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {dirname,join,isAbsolute,relative} from 'node:path';
const [cli,config,report]=process.argv.slice(2);
if(!cli||!config||!report||![cli,config,report].every(isAbsolute))throw Error('Absolute CLI, JSON config and report paths required');
const options=JSON.parse(readFileSync(config,'utf8'));
if(!options||typeof options!=='object'||Array.isArray(options)||!Array.isArray(options.mutate)||!options.mutate.length)throw Error('Trusted config must explicitly select mutation targets');
if(!lstatSync(cli).isFile()||realpathSync(dirname(report))!==dirname(report))throw Error('Invalid runner or report directory');
const generated=join(dirname(report),'stryker.generated.json');
const settings={...options,reporters:['json'],jsonReporter:{fileName:report},thresholds:{high:80,low:60,break:null},incremental:false,inPlace:false,dryRunOnly:false,cleanTempDir:'always',fileLogLevel:'off'};
writeFileSync(generated,JSON.stringify(settings),{flag:'wx',mode:0o600});
const r=spawnSync(process.execPath,[cli,'run',generated],{shell:false,stdio:'inherit',windowsHide:true});
process.exitCode=r.error||r.signal?1:r.status??1;
