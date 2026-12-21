// One-time setup. Never rotate a live VAPID key on normal redeploys.
import {spawnSync} from 'node:child_process';
const env=process.argv[2];
if(!['preview','production'].includes(env)) throw new Error('Specify preview or production');
function wrangler(args,input) {
  const r=spawnSync('node_modules/.bin/wrangler',
    ['secret',...args,'--config','team/wrangler.toml','--env',env==='production'?'':env],
    {input,encoding:'utf8',timeout:90000});
  if(r.status!==0) throw new Error('Secret operation failed ('+args[0]+')');
  return r.stdout;
}
const exists=()=>JSON.parse(wrangler(['list'])).some(x=>x.name==='REUNION_VAPID');
if(exists()) console.log(env,'already configured');
else {
  const keys=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  const publicKey=Buffer.from(await crypto.subtle.exportKey('raw',keys.publicKey)).toString('base64url');
  const {d:privateKey}=await crypto.subtle.exportKey('jwk',keys.privateKey);
  wrangler(['put','REUNION_VAPID'],JSON.stringify({publicKey,privateKey}));
  if(!exists()) throw new Error('Setup not confirmed');
  console.log(env,'configured');
}
