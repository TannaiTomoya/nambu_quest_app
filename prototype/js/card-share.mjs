import { letters } from './return-trip.mjs';
import { stops } from './camp.mjs';
import { has } from './guide.mjs';
import { art } from './post-office.mjs';

const mark=value=>value==='again'?'おかえり':'またね';
const choose=(attr,i,label)=>`<button type="button" data-${attr}="${i}">${label}</button>`;

export function cardShare(host,{flags,after,send,reveal,propose,notify}){
  let team, key;
  const earned=i=>has(flags.reunited,i)?'again':'plain';
  const title=after?'再会班':'町巡り班';
  function update(state=team){
    team=state;
    if(!state){
      key=null;host.hidden=true;host.replaceChildren();return;
    }
    const next=JSON.stringify([flags.cards,flags.reunited,state.me,!!state.fixed,
      state.members.map(p=>[p.id,p.name,p.cards])]);
    if(next===key) return;
    key=next;
    const shared=state.members.find(p=>p.id===state.me).cards||{};
    const copies=[];
    for(const p of state.members){
      for(const [index,value] of Object.entries(p.cards||{})) copies.push({p,i:Number(index),value});
    }
    const pick=letters.map((letter,i)=>{
      const done=has(flags.cards,i), value=shared[i];
      const give=done && value!==earned(i);
      return `<div class="cs-option"><img src="${art(i)}" alt="">
        <div><strong>${stops[i].name}</strong><small>${value?mark(value)+'を共有中':done?mark(earned(i))+'・未共有':'絵はがき未完成'}</small></div>
        <div>${give?choose('send-card',i,value?'消印を更新':'班に見せる'):''}
        ${value?choose('unshare',i,'取り下げる'):''}
        ${!done?choose('solve-card',i,'絵を完成させる'):''}</div></div>`;
    }).join('');
    host.hidden=false;
    host.innerHTML=`<div class="cs-top"><h3>${title}の絵はがき</h3><span>${copies.length} 枚</span></div>
      ${copies.length?`<div class="cs-grid">${copies.map(({i,value})=>`<article class="cs-print" data-print="${i}">
          <img src="${art(i)}" alt="${letters[i].scene}"><small>${stops[i].name}</small>
          <h4>${letters[i].title}</h4><p>${letters[i].caption}</p>
          <footer><bdi></bdi><span>${mark(value)}</span></footer>
          ${after && !state.fixed?choose('plan-card',i,'ここで会う日を提案'):''}</article>`).join('')}</div>`:''}
      <p>完成した一枚を選ぼう。絵と消印だけをこの班で共有します。消印が変わったら自分で更新できます。</p>
      <div class="cs-options">${pick}</div>
      ${after?'':'<button type="button" data-to="aftercamp">合宿のあとも会える再会班を作る</button>'}`;
    host.querySelectorAll('bdi').forEach((node,i)=>{
      const member=copies[i].p;
      node.textContent=member.name+(member.id===state.me?'（自分）':' より');
    });
  }
  host.addEventListener('click',async e=>{
    const button=e.target.closest('button');
    if(!team || !button || !host.contains(button)) return;
    const {solveCard,sendCard,unshare,planCard}=button.dataset;
    if(solveCard!==undefined) return reveal(Number(solveCard));
    if(planCard!==undefined) return propose(Number(planCard));
    const i=Number(sendCard??unshare);
    if(!letters[i]) return;
    const value=unshare!==undefined?null:earned(i);
    if(value && (!has(flags.cards,i) || !window.confirm(`${title}の仲間に「${letters[i].title}」と「${mark(value)}」の消印を見せますか？`))) return;
    button.disabled=true;
    const success=await send(i,value);
    if(host.isConnected) notify(success?(value?'班に絵はがきが届きました':'共有を取り下げました'):'接続を確認してもう一度お試しください');
    button.disabled=false;
  });
  return {update};
}
