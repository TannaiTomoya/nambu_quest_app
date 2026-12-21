import { buildPushPayload } from '@block65/webcrypto-web-push';
import { hour, validSubscription } from './room.mjs';

export function getPushKeys(raw){
  try{
    const {publicKey,privateKey}=JSON.parse(raw);
    if(typeof publicKey==='string' && /^[a-zA-Z0-9_-]{87}$/.test(publicKey) &&
      typeof privateKey==='string' && /^[a-zA-Z0-9_-]{43}$/.test(privateKey)){
      return {publicKey,privateKey,subject:'https://nambu-moguri.com/about/'};
    }
  }catch{}
  return null;
}

// Invite cleanup, expiry and all current participants share one Durable Object alarm.
export function nextAlarm(room){
  let at=room.invite?Math.min(room.inviteUntil,room.expires):room.expires;
  for(const item of Object.values(room.fixed?.reminders||{})) at=Math.min(at,item.nextAt);
  return at;
}

function stillEligible(room,round,id,item,at){
  return room?.reunion && at<room.expires && room.fixed===round &&
    round.reminders[id]===item && round.players.includes(id) &&
    room.people.some(p=>p.id===id && !p.waiting);
}

// Re-read the live object after asynchronous signing. A cancellation during
// signing or another delivery must win over the snapshot that woke the alarm.
export async function deliverDue(getRoom,keys,save,{now=Date.now,post=fetch,sign=buildPushPayload}={}){
  const room=getRoom(), round=room?.fixed;
  if(!room?.reunion || !round?.reminders) return;
  const entries=Object.entries(round.reminders);
  for(const [id,item] of entries){
    const due=item.nextAt;
    if(due>now() || !stillEligible(getRoom(),round,id,item,now())) continue;
    const final=item.start-2*hour;
    const hours=now()>=final?2:24;
    let payload;
    if(keys && now()<item.start && validSubscription(item.subscription)){
      try{
        payload=await sign({data:{kind:'hirono-reunion',hours},
          options:{ttl:Math.min(1800,Math.max(1,Math.floor((item.start-now())/1000))),urgency:'normal'}},
          item.subscription,keys);
      }catch{ /* Do not log push capabilities or key material. */ }
    }
    if(!stillEligible(getRoom(),round,id,item,now()) || item.nextAt!==due) continue;
    // Advance before issuing the request, including on alarm retry or network failure.
    if(hours===24 && validSubscription(item.subscription)) item.nextAt=final;
    else delete round.reminders[id];
    save();
    if(!payload || now()>=item.start || (hours===24 && now()>=final)) continue;
    try{
      const response=await post(item.subscription.endpoint,{...payload,redirect:'error',signal:AbortSignal.timeout(6000)});
      if([404,410].includes(response.status) && stillEligible(getRoom(),round,id,item,now())){
        delete round.reminders[id];
        save();
      }
    }catch{ /* A push may already be queued. Never resend the same slot. */ }
  }
}
