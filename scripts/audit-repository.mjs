import {execFileSync} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:128*1024*1024});
const history=git('log','--all','--format=commit %H','-p','--no-ext-diff','--no-renames');
const patterns={groqKey:/\bgsk_[A-Za-z0-9]{30,}\b/g,googleKey:/\bAIza[0-9A-Za-z_-]{30,}\b/g,mongoCredentials:/mongodb(?:\+srv)?:\/\/[^\s/:@]+:[^\s/@]+@/g,privateKey:/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g};
const findings=Object.fromEntries(Object.entries(patterns).map(([name,re])=>[name,(history.match(re)??[]).length]));
let commit='',path='';const mongoMatches=[];
for(const line of history.split('\n')){
  if(line.startsWith('commit '))commit=line.slice(7);
  if(line.startsWith('+++ b/'))path=line.slice(6);
  if(line.startsWith('+')&&!line.startsWith('+++')&&/mongodb(?:\+srv)?:\/\/[^\s/:@]+:[^\s/@]+@/.test(line))
    mongoMatches.push({commit,path,example:/mongodb\+srv:\/\/user(?:name)?:password@cluster\/twiggy/i.test(line)});
}
findings.mongoCredentials=mongoMatches.filter(m=>!m.example).length;
const paths=git('rev-list','--objects','--all').split('\n').filter(line=>/\sdata\/twiggy_genie_v1\//.test(line));
async function publicCheck(url){try{const r=await fetch(url,{headers:{'User-Agent':'twiggy-assessment-audit'},signal:AbortSignal.timeout(60000)});return {status:r.status,data:r.ok&&url.includes('api.github.com')?await r.json():undefined};}catch(e){return {error:e.message};}}
const github=await publicCheck('https://api.github.com/repos/manthri-kumar/twiggy-genie');
const frontend=await publicCheck('https://frontend-alpha-rose-16.vercel.app');
let bundleScan;
try{
  const origin='https://frontend-alpha-rose-16.vercel.app';
  const html=await (await fetch(origin)).text();
  const assets=[...html.matchAll(/<script[^>]+src="([^"]+\.js)"/g)].map(m=>new URL(m[1],origin).href);
  const text=(await Promise.all(assets.map(async url=>await (await fetch(url)).text()))).join('\n');
  bundleScan={scripts:assets.length,groqKeys:(text.match(patterns.groqKey)??[]).length,mongoCredentials:(text.match(patterns.mongoCredentials)??[]).length,privateKeys:(text.match(patterns.privateKey)??[]).length,publicGoogleKeyPatterns:(text.match(patterns.googleKey)??[]).length};
}catch(e){bundleScan={error:e.message};}
const result={checkedAt:new Date().toISOString(),scope:'All locally available Git refs and patch history, pattern scan only',findings,mongoMatches,officialDatasetPaths:paths.length,publicLinks:{githubStatus:github.status,public:github.data? !github.data.private:undefined,createdAt:github.data?.created_at,defaultBranch:github.data?.default_branch,frontendStatus:frontend.status},bundleScan,limitations:'Pattern scans cannot detect every credential format or history outside fetched refs. Google browser-key restrictions require console access.'};
await writeFile('evals/results/final-assessment-repository.json',JSON.stringify(result,null,2));
console.log(JSON.stringify(result,null,2));
if(Object.values(findings).some(Boolean)||paths.length||!bundleScan.scripts||bundleScan.groqKeys||bundleScan.mongoCredentials||bundleScan.privateKeys)process.exitCode=1;
