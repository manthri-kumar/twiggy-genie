import {writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const expected=process.env.EXPECTED_COMMIT;
const gh='https://api.github.com/repos/manthri-kumar/twiggy-genie';
async function get(url){const r=await fetch(url,{headers:{'User-Agent':'twiggy-assessment-audit','Accept':'application/json'},signal:AbortSignal.timeout(90000)});if(!r.ok)return {status:r.status};return {status:r.status,data:await r.json()};}
const [health,main]=await Promise.all([get('https://twiggy-genie-k3lg.onrender.com/api/health'),get(gh+'/commits/main')]);
const sha=expected??main.data?.sha;
const [checks,deployments]=await Promise.all([get(gh+'/commits/'+sha+'/check-runs'),get(gh+'/deployments?sha='+sha)]);
const web=await fetch('https://frontend-alpha-rose-16.vercel.app',{signal:AbortSignal.timeout(90000)});
let frontendBuild;
try{const r=await fetch('https://frontend-alpha-rose-16.vercel.app/assets/build-info.json',{cache:'no-store',signal:AbortSignal.timeout(30000)});frontendBuild=r.ok?await r.json():{status:r.status};}catch(e){frontendBuild={error:e.message};}
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
let frontendAssets;
try{
 const html=await web.text(),publicPath=html.match(/<script[^>]+src="([^"]+\.js)"/)?.[1];
 const localHtml=await readFile('frontend/dist/index.html','utf8'),localPath=localHtml.match(/<script[^>]+src="([^"]+\.js)"/)?.[1];
 if(!publicPath||!localPath)throw Error('Build asset not found');
 const publicBytes=Buffer.from(await(await fetch(new URL(publicPath,'https://frontend-alpha-rose-16.vercel.app'))).arrayBuffer());
 const localBytes=await readFile('frontend/dist'+localPath);
 frontendAssets={publicPath,localPath,publicSha256:digest(publicBytes),localSha256:digest(localBytes),identical:digest(publicBytes)===digest(localBytes)};
}catch(e){frontendAssets={error:e.message};}
let schemaCheck;
try{
 const tokenResponse=await fetch('https://twiggy-genie-k3lg.onrender.com/api/eval/token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({diet:'veg',allergens:[],city:'Bengaluru',budget:500})});
 if(!tokenResponse.ok)throw Error('Token HTTP '+tokenResponse.status);
 const {token}=await tokenResponse.json(),client=new Client({name:'deployment-audit',version:'1'});
 try{await client.connect(new StreamableHTTPClientTransport(new URL('https://twiggy-genie-k3lg.onrender.com/mcp'),{requestInit:{headers:{Authorization:'Bearer '+token}}}));
  const tools=(await client.listTools()).tools;
  schemaCheck=Object.fromEntries([['get_menu','restaurantId'],['add_to_cart','dishId'],['place_order','confirmationId']].map(([name,field])=>[name,!!tools.find(t=>t.name===name)?.inputSchema.required?.includes(field)]));
 }finally{await client.close();}
}catch(e){schemaCheck={error:e.message};}
const result={checkedAt:new Date().toISOString(),expectedCommit:sha,githubMain:main.data?.sha,renderCommit:health.data?.commit,database:health.data?.database,frontendStatus:web.status,frontendBuild,frontendAssets,schemaCheck,checks:checks.data?.check_runs?.map(c=>({name:c.name,conclusion:c.conclusion,detailsUrl:c.details_url}))??[],deployments:Array.isArray(deployments.data)?deployments.data.map(d=>({environment:d.environment,sha:d.sha})):[],limitations:'Asset hashes can differ with deployment build configuration. Frontend build metadata identifies the Vercel Git revision when available.'};
if(process.env.AUDIT_DEPLOYMENT_NO_WRITE!=='1')await writeFile('evals/results/final-assessment-deployment.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
if(!sha||result.githubMain!==sha||result.renderCommit!==sha||result.database!=='connected'||!web.ok||!schemaCheck.get_menu||!schemaCheck.add_to_cart||!schemaCheck.place_order)process.exitCode=1;
if(process.env.REQUIRE_FRONTEND_COMMIT==='1'&&frontendBuild.commit!==sha)process.exitCode=1;
