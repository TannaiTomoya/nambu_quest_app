import { talkCards, mountTalkCards } from './talk-cards.mjs';
import { cardShare } from './card-share.mjs';
import { seasonalLetter } from './season-mission.mjs';
import { letters } from './return-trip.mjs';
import { postOffice } from './post-office.mjs';
import { startTeam } from './team-client.mjs';
import { mountRelay } from './relay.mjs';
import { move, progress, isCoop, hosts, returnLine } from './expedition.mjs';
import { icon } from './icons.mjs';
import { has, count } from './guide.mjs';
import { todayJST, createICS, groupEvent } from './camp-calendar.mjs';
import {
  hubs, themes, stops, unpack, pack, campReport, dayCode, endFromCode,
  schedule, monthlyTask, completeMonth
} from './camp.mjs';

const resources=[
  ['ひろのの栞で記事を選ぶ',hubs.stories,'合宿で話した洋野町のこと、覚えてる？　町の人の記事を一本ずつ選んで、印象に残ったところを話さない？'],
  ['洋野町の催しを探す',hubs.events,'洋野町で気になる催しを見つけたよ。次に一緒に行けそうな日を相談しない？'],
  ['ヒロノットの利用案内',hubs.base,'また洋野町の話をしよう。ヒロノットで集まるか、オンラインで町の近況を一緒に読むのはどう？　都合のいい日を二つ教えてね。']
];

const act=(key,label,cls='plain',extra='')=>`<button type="button" class="${cls}" data-camp="${key}" ${extra}>${label}</button>`;
const smallDate=iso=>iso.split('-').map(Number).join('/');
const cardHead=(n,title)=>`<p class="camp-label">${n}</p><h3>${title}</h3>`;
const goMap=(index,visited)=>act('map'+index,icon('map')+'地点の解説・クイズ'+(visited?' ・ 現地印あり':''),'camp-map');
const check=icon('check');

export function campScreens({flags, save, setCleanup, renderPage, btn, link, showMap, chime, notice, memoryOnly}){
  let selected=-1, mode='talk', current, root, pendingTheme, displayedMonth, draftDate;
  let nav, arrival=-1, relayAction, preferredStop;
  let team,live,office,previewStop;
  function personalCards(self){
    // QR progress belongs to this player only. Never copy the team's aggregate into the personal book.
    for(let i=0;i<3;i++) if(has(self.done,i)) office?.unlock(i);
  }
  const me=state=>state?.members.find(p=>p.id===state.me);
  const coop=()=>!!live || isCoop(flags.relay);
  const raw=()=>live?{theme:live.theme,done:me(live).done,talked:live.talked,returned:live.cleared}:unpack(flags.trail);
  const trail=()=>live?raw():progress(raw(),flags.relay);
  const ready=()=>live?live.ready:count(trail().done)>=2;
  function teamState(next){
    const old=live;
    live=next;
    if(next && (old?.me!==next.me || me(next).done!==me(old).done)) personalCards(me(next));
    if(next?.me!==old?.me){
      relayAction=undefined;pendingTheme=undefined;arrival=-1;mode='talk';
      const self=me(next);
      selected=self && self.stage>=0?self.stage:nextStop(trail());
      // An itinerary preview changes the map only. Never send its destination as a team stage.
      if(previewStop===undefined && selected>=0) nav?.select(selected);
      drawTrail();
      if(next && self.stage!==selected) team?.send('stage',{stage:selected});
      return;
    }
    if(!next) return;
    if(next.cleared && !old.cleared){
      chime(990);notice('チーム全員でクリア！');
      open(3,false);
    }else if(me(next).done!==me(old).done){
      relayAction=undefined;chime(880);drawTrail(true);
    }else if(selected===3 && (next.ready!==old.ready || me(next).reported!==me(old).reported || next.covered!==old.covered || old.cleared!==next.cleared)){
      drawTrail();
    }
  }
  const face=i=>`<span aria-hidden="true" class="host-face face-${i}"></span>`;
  const speech=i=>i===3 && ready() ? returnLine:hosts[i].line;
  const name=i=>i===3?'ヒロノット':stops[i].name;
  const guide=i=>`<div class="host-intro">${face(i)}<div>
    <span>${arrival===i?'現地到着　／　':''}${hosts[i].role}・${hosts[i].name}</span><p>${speech(i)}</p>
    </div></div>`;
  function greet(i){
    const dialog=root.querySelector('.host-meet');
    if(dialog.open) dialog.close();
    arrival=i;
    if(trail().theme<0 && i<3) preferredStop=i;
    save('visits',flags.visits|(1<<i));
    if(live) team.send('stamp',{site:i});
    const s=trail();
    const base=i===3;
    const stage=s.theme<0?-1:base?(ready()?3:-1):i;
    if(stage===selected && root.querySelector('.relay-host')) nav?.select(i);
    else open(stage,false,stage!==-1);
    const intro=s.theme<0?'一緒にテーマを決めよう。':base?
      (stage===3?'最後の発表ミッション！':'次の目的地を決めよう。'):
      has(s.done,i)?'この町の印は獲得済み！':stops[i].title;
    dialog.innerHTML=`<div class="host-medal">${icon('seal')} ${name(i)}に到着</div>
      ${face(i)}
      <p class="camp-label">${hosts[i].role}・${hosts[i].name}</p>
      <h3 id="meet-title">${intro}</h3>
      <p>${speech(i)}</p>
      ${act('meet','安全な場所で続きを見る '+icon('next'),'primary')}
      <small>現地スタンプを獲得済みです。案内役は架空の人物です。</small>`;
    dialog.onclose=()=>{if(dialog.isConnected && !dialog.open) focusBoard('.camp-panel');};
    chime(988);
    dialog.showModal();
  }
  function mountMap(){
    const host=root.querySelector('.camp-nav');
    let cancelled=false;
    setCleanup(()=>{
      cancelled=true;team?.dispose();team=undefined;live=null;
      nav?.dispose();nav=undefined;arrival=-1;
    });
    import('../dist/camp-nav.js').then(({mountNavigator})=>{
      if(cancelled) return;
      nav=mountNavigator(host,{
        target:previewStop??(selected<0?0:selected),
        onChoose(i,scroll){
          previewStop=undefined;
          const s=trail();
          if(s.theme<0){
            preferredStop=i<3?i:undefined;
            if(selected!==-1) open(-1,scroll,false);
            else if(scroll) focusBoard('.camp-panel');
            return;
          }
          open(i===3 && !ready()?-1:i,scroll,false);
        },
        onArrive:greet,
        onShareFix:point=>team?.sendPoint(point),onShareEnd:()=>team?.shareEnd()
      });
      team?.render();
    }).catch(error=>{
      if(cancelled) return;
      console.error(error);
      host.innerHTML=`<p>地図を読み込めません。資料とミッションは利用できます。</p>${act('retryMap','地図を再読み込み')}`;
    });
  }
  const sources=()=>`<details class="camp-info"><summary>移動・防災・交流の注意</summary>
    <p>宿戸のヒロノットと種市駅周辺は離れています。講座の予定と帰りの交通を確認し、班で無理のない行程を相談してください。歩行中や運転中の操作は避け、施設の案内や開館時間を優先しましょう。</p>
    <p>岸辺、車道、立入禁止区域に入らないでください。強い揺れ、長い揺れ、津波警報・注意報のときは遊びをやめて、海を離れ高台へ避難してください。荒天や休館のときは会場で記事を使えます。</p>
    <p>交流は任意です。受け入れの約束がある施設やお店ではありません。相手の同意を得て、忙しい方には声をかけず、撮影や連絡先の収集も控えましょう。見学・購入や位置情報の利用は達成条件に含みません。</p>
    <div class="camp-links">${link(hubs.access,'会場へのアクセス')}${link(hubs.rail,'JR東日本')}${link(hubs.alerts,'気象庁')}${link(hubs.disaster,'洋野町防災マップ')}</div></details>`;
  const privacy=()=>`<p class="camp-privacy">${memoryOnly()?'この環境では、ページを閉じると進捗が消える場合があります。':'個人の手帳はこのブラウザに残り、共用者にも見えます。QRチームでは参加後の進捗と印を仲間と共有します。'} 個人の候補日とパズルは端末に保存します。自分で選んだ絵と消印はその班だけに届きます。再会班では出欠・提案・札・発表状況を共有し、位置は共有しません。共用端末での参加は避けてください。氏名・会話の内容・連絡先は入力不要です。ゲーム内の自己チェックで、主催者への報告はありません。</p>`;

  function scene(after,invitation=null,destination){
    const route=after?'aftercamp':'camp';
    current=route;
    previewStop=destination;
    const title=after?'合宿の、その先へ':'洋野まち巡りクエスト';
    renderPage(route,'SPARTA CAMP　/　HIRONO',title,
      `<div class="camp" id="camp-area">
        <div class="camp-hero"><div><span>洋野町スパルタキャンプ</span>
          <strong>${after?'離れていても、<br>また会える。':'ヒロノットから、<br>町の人に会いに。'}</strong>
        </div></div>
        <nav class="camp-tabs" aria-label="クエストの期間">
          ${btn('camp',icon('map')+'合宿中の町巡り',after?'':'active')}
          ${btn('aftercamp',icon('people')+'合宿のあと',after?'active':'')}
        </nav>
        <div class="${after?'reunion-panel':'team-panel'}" tabindex="-1"></div>
        <section class="card-share" tabindex="-1" aria-label="班の絵はがき" hidden></section>
        ${after?'':`<div class="camp-play"></div>
        <section tabindex="-1" class="camp-nav" aria-label="現在地と各地点の経路"><p>地図を読み込み中…</p></section>
        <dialog class="host-meet" aria-labelledby="meet-title"></dialog>`}
        <section class="post-office" tabindex="-1" aria-label="またね絵はがき"></section>
        <div id="camp-board"></div>
        <div class="camp-bottom">${after?'':sources()}<div id="camp-privacy">${privacy()}</div></div>
      </div>`);
    root=document.getElementById('camp-area');
    root.querySelector('nav .active').setAttribute('aria-current','page');
    root.addEventListener('click',handle);
    const gallery=root.querySelector('.card-share');
    const sharing=cardShare(gallery,{
      flags,after,notify:notice,send:(i,value)=>team?.card(i,value),reveal:i=>office.reveal(i),
      propose(i){
        const form=root.querySelector('.rn-planner');
        if(!form) return;
        root.querySelector('.rn-shell').open=true;
        form.open=true;
        form.querySelector('[name=site]').value=String(i);
        form.querySelector('.rn-suggest').dispatchEvent(new Event('change',{bubbles:true}));
        form.querySelector('[name=date]').focus({preventScroll:true});
        form.scrollIntoView({block:'center'});
      }
    });
    office=postOffice(root.querySelector('.post-office'),{
      flags,save,link,chime,after,memoryOnly,
      onChanged:()=>sharing.update(),
      onShare(i){
        const option=gallery.querySelectorAll('.cs-option')[i];
        if(option){
          const button=option.querySelector('button');
          button.focus({preventScroll:true});button.scrollIntoView({block:'center'});return;
        }
        const panel=root.querySelector(after?'.reunion-panel':'.team-panel');
        const details=panel.querySelector('details');
        if(details) details.open=true;
        focusBoard(after?'.reunion-panel':'.team-panel');
        notice('班に参加してから、見せたい一枚を選ぼう');
      },
      onContinue:()=>focusBoard(after?'.planner':'.camp-panel'),
      onMap:i=>{
        if(after){
          selected=nextStop(trail());preferredStop=undefined;mode='talk';pendingTheme=undefined;relayAction=undefined;
          scene(false,null,i);
        }else {previewStop=i;nav?.select(i);}
        focusBoard('.camp-nav');
      }
    });
    root.addEventListener('submit',scheduleForm);
    if(after){
      root.addEventListener('input',e=>{if(e.target.id==='camp-date') dateEdited();});
      drawAfter();
      team=startTeam(root.querySelector('.reunion-panel'),{
        invitation,reunion:true,notify:notice,onCalendar:downloadTeam,
        onState(state){
          const round=state?.fixed;
          if(round?.cleared && round.players.includes(state.me)){
            office.receive(state.proposals.find(p=>p.id===round.proposal).site);
          }
          sharing.update(state);
        }
      });
      setCleanup(()=>{team?.dispose();team=undefined;});
    } else {
      drawTrail();
      mountMap();
      team=startTeam(root.querySelector('.team-panel'),{
        invitation,getNav:()=>nav,onState:state=>{teamState(state);sharing.update(state);},onMission:()=>focusBoard('.camp-panel'),
        onAfter:()=>scene(true),notify:notice
      });
    }
  }

  function travel(){
    const s=trail();
    const total=count(s.done);
    return `<aside class="camp-route"><div class="camp-topline"><b>${coop()?'協力印':'旅の行程'}</b><span>${s.returned?'帰着済み':total+' / 3 地点'}</span></div>
      <div class="camp-rail">
        ${leg(-1,'ヒロノット','宿戸で出発準備',s.theme>=0)}
        ${stops.map((stop,i)=>leg(i,i===2?'<span class="park-prefix">種市</span>海浜公園':stop.name,has(s.done,i)?(coop()?'暗号を解いた':has(s.talked,i)?'お話を聞いた':'資料で交流'):'町の声を集める',has(s.done,i))).join('')}
        ${leg(3,'ヒロノット','発表・振り返り',s.returned)}
      </div>
      <p class="hint">${live?'上は自分の印です。全員で分担し、班で2地点以上をクリアしよう。':'町の3地点は順不同。2か所以上で発見を集め、拠点で振り返ると達成です。'}</p>
      <div class="camp-stamps">${stops.map((p,i)=>`<span class="${has(s.done,i)?'ink':''}">${icon(['seal','star','anchor'][i])}${p.mark}</span>`).join('')}</div>
      </aside>`;
  }
  function leg(i,label,note,done){
    const active=selected===i;
    return act('leg'+i,`<span class="camp-dot">${done?check:i===-1?'発':i===3?'着':i+1}</span>
      <span>${label}<small>${note}</small></span>`,'camp-leg'+(active?' active':'')+(done?' done':''),active?'aria-current="step"':'');
  }

  function start(s){
    if(live) return cardHead('ヒロノット　／　'+themes[s.theme].name,'どの地点を担当する？')+guide(3)+
      `<p>全員が1問ずつ、チームで2地点以上の暗号を解こう。相手が難しそうなら、もう一方の役で手伝ってみよう。</p>
      ${act('next','次のミッションへ','primary')}${act('panel','仲間の進み具合を見る')}`;
    if(pendingTheme!==undefined) return `${cardHead('ヒロノット　／　テーマ変更','「'+themes[pendingTheme].name+'」で出発し直す？')}
      <p>通常プレイとチームの両方の印・発表結果が消えます。地図の現地スタンプと合宿後の記録は残ります。</p>
      ${act('restart','テーマを変えて出発する','primary')}
      ${act('leg-1','今のテーマを続ける')}`;
    return `${cardHead('出発　／　ヒロノット','今日は何を聞いてみる？')}
      ${guide(3)}
      <p>話したいテーマを選んで、町の人や仲間と一言ずつ。地点ごとに聞く役を交代しよう。ひとりでも遊べます。課題を終えると絵はがきパズルが届くよ。</p>
      <div class="camp-themes">${themes.map((t,i)=>act('theme'+i,`<span>0${i+1}</span><b>${t.name}</b>${s.theme===i?check:icon('next')}`,'camp-theme',s.theme===i?'aria-pressed="true" disabled':'aria-pressed="false"')).join('')}</div>
      ${s.theme>=0?act('next','次の行程へ '+icon('next'),'primary'):'<p class="hint">テーマを押して出発。行きと帰りの交通を先に確認しよう。</p>'}
      <div class="camp-links">${goMap(3,has(flags.visits,3))}${link(hubs.access,'会場・交通')}${link(hubs.origin,'この校舎の物語')}</div>
      <p class="camp-note">歩行中の操作は避け、海辺や車道には近づかないでください。悪天候や移動が難しいときはヒロノットで記事を使って参加できます。</p>`;
  }

  function stopStage(s,i){
    const stop=stops[i];
    const head=cardHead('まち巡り　／　'+stop.name,stop.title)+guide(i)+`<p>${stop.place}</p><div class="camp-links">${goMap(i,has(flags.visits,i))}${i===1?link('https://www.town.hirono.iwate.jp/doc/2015070700031/','開館案内'):''}</div>`;
    if(s.theme<0) return head+`<p class="camp-note">最初にヒロノットでテーマを選ぼう。</p>${act('leg-1','出発準備へ','primary')}`;
    if(coop() && !has(s.done,i) && (relayAction || has(raw().done,i))){
      return cardHead('協力ミッション　／　'+stop.name,'二人の手がかりを合わせよう')+guide(i)+
        '<div class="relay-host"></div>';
    }
    if(has(s.done,i)){
      return head+`<div class="camp-voice earned">${check}<strong>${coop()?'暗号正解！ 協力印':'印'}「${stop.mark}」を獲得</strong><p>${has(s.talked,i)?'対話':'資料'}で見つけた「${stop.token}」を覚えておこう。</p></div>
        ${act('post'+i,icon('seal')+(has(flags.cards,i)?'集めた絵はがきを見る':'届いた絵はがきで遊ぶ')+icon('next'),'po-reward')}
        ${act('next',ready()?'ヒロノットで振り返る':'次の地点へ','primary')}
        <div class="camp-links">${live?act('panel','全員の進捗を見る','camp-text'):act('undo','この印を取り消す','camp-text')}${link(stop.href,stop.source)}</div>`;
    }
    const direct=mode==='talk';
    return head+`${coop()?'<p class="coop-brief">二人で話を聞くか資料を読み、次に聞き手と解き手で暗号を解こう。</p>':''}<div class="camp-modes" role="group" aria-label="交流の方法">
      ${act('conversation','町の人と話す','',`aria-pressed="${direct}"`)}
      ${act('article','資料で交流する','',`aria-pressed="${!direct}"`)}
      </div>
      ${direct?'':`<div class="camp-voice"><small>町の資料から</small><p>${stop.reading}</p>${link(stop.href,stop.source)}</div>`}
      ${talkCards({site:i,theme:s.theme,direct,coop:coop()})}
      <p class="camp-question">${stop.prompt}</p>
      <p class="hint">仲間と一言ずつ交換しよう。一人のときは、帰ってから話す一言を考えよう。</p>
      ${act(direct?'talk':'read',(direct?'話を聞いてお礼を伝えた':'資料を読んで一言を考えた')+(coop()?'　→ 暗号へ':''),'primary')}`;
  }

  function debrief(s){
    if(live){
      const report=campReport({...s,done:live.covered});
      return cardHead('帰着　／　ヒロノット',live.cleared?'全員でクリア！':live.ready?'みんなの発見を発表しよう':'チームの印を集めよう')+
        guide(3)+`<p>${live.cleared?'集めた絵はがきで遊んで、次にまた会う日を決めよう。':live.ready?'ひとりずつ、発見と作りたいものを30秒で紹介しよう。':'全員が1問以上、班で2地点以上の暗号を解いたら発表しよう。'}</p>
        ${report?`<div class="camp-voice"><small>班の発見から考える発表の例</small>${report}</div>`:''}
        ${live.cleared?btn('aftercamp','次の約束へ','primary'):live.ready && !me(live).reported?act('groupReport','自分の発表を終えた','primary'):act('panel',me(live).reported?'発表済み ・ 仲間の状況を見る':'仲間の進捗を見る','primary')}`;
    }
    const report=campReport(s);
    if(!report) return `${cardHead('帰着　／　ヒロノット','町の発見を持ち帰ろう')}
      <p>${s.theme<0?'出発準備をしてから、':''}あと${2-count(s.done)}か所で町の人の話や資料に出会うと、発表の準備ができます。</p>
      ${act(s.theme<0?'leg-1':'next','行程を進める','primary')}`;
    const left=stops.findIndex((_,i)=>!has(s.done,i));
    return `${cardHead('帰着　／　ヒロノット',s.returned?'おかえり、洋野の仲間！':'30秒で発見を話そう')}
      ${guide(3)}
      ${coop()?`<p class="coop-brief">${s.returned?'チームクリア！　協力印 '+count(s.done)+'個':'聞き手は発見を、解き手は作りたいものを一言ずつ。二人で発表しよう。'}</p>`:''}
      ${s.returned?`<p class="camp-badge">${icon('seal')}称号　洋野の${themes[s.theme].role}</p>
      <p>${count(s.done)}か所の発見をつなぎました。絵はがきを完成させて、次にまた会う日を相談しよう。</p>`:
      `<p>ヒロノットで、聞いた話や資料から発見を一つ紹介しよう。相手の名前や発言は伏せて、自分なら何を作れるかを添えてみよう。ひとりのときは、30秒で人に話せるように自分の言葉でまとめよう。</p>`}
      <div class="camp-voice"><small>発表の例　／　自由に言い換えてみよう</small><p>${report}</p></div>
      ${s.returned?btn('aftercamp','合宿後の予定を立てる '+icon('next'),'primary'):act('return',coop()?'チームで発表を終えた':'発表・振り返りを終えた','primary')}
      <div class="camp-links">${goMap(3,has(flags.visits,3))}${left>=0?act('leg'+left,'残りの1か所に挑戦','camp-text'):''}</div>`;
  }

  function focusBoard(selector){
    const panel=root.querySelector(selector);
    if(!panel) return;
    panel.focus({preventScroll:true});
    if(panel.getBoundingClientRect().top<0 || panel.getBoundingClientRect().top>window.innerHeight*.3) {
      panel.scrollIntoView({block:'start'});
    }
  }
  function drawTrail(move=false){
    const s=trail();
    root.querySelector('.camp-play').innerHTML=live?
      `<strong>${themes[live.theme].name}　／　自分の協力印 ${count(s.done)}個</strong>${act('task','ミッションへ ↓','camp-text')}`:
      `<div class="play-mode">
      ${act('solo','通常プレイ','',`aria-pressed="${!coop()}"`)}
      ${act('coop',icon('people')+'チームで協力','',`aria-pressed="${coop()}"`)}
      </div>${act('task',(s.theme<0?'テーマを選ぶ':s.returned?'達成した旅を見る':'ミッションへ')+' ↓','camp-text')}
      ${coop()?'<p>同じテーマと地点を選び、二人で3語の暗号を解こう。1台で交代、または2台で同じ答えを入力。2地点の協力印と発表でクリア！</p>':''}`;
    const content=selected===-1?start(s):selected===3?debrief(s):stopStage(s,selected);
    root.querySelector('#camp-board').innerHTML=`<div class="camp-grid">${travel()}<section class="camp-panel" tabindex="-1" aria-label="今回のミッション">${content}</section></div>`;
    root.querySelector('#camp-privacy').innerHTML=privacy();
    mountTalkCards(root,{chime});
    const box=root.querySelector('.relay-host');
    if(box){
      const site=selected;
      const action=relayAction || (has(raw().talked,site)?'talk':'read');
      mountRelay(box,{site,theme:s.theme,live:!!live,onClear:async answer=>{
        if(!box.isConnected || !coop() || site!==selected) return;
        if(live){
          const ok=await team.send('solve',{site,answer,method:action});
          if(!ok && box.isConnected) drawTrail(true);
        }else updateTrail(action,site,true);
      }});
    }
    const panel=root.querySelector('.camp-panel');
    panel.insertAdjacentHTML('beforeend',`<div class="camp-links">${act('route',icon('map')+'距離・経路と到着検知へ','camp-map')}</div>`);
    if(move) focusBoard('.camp-panel');
  }
  function nextStop(s){
    if(s.theme<0) return -1;
    if(live?.ready || count(s.done)>=2) return 3;
    if(live){
      const fresh=stops.findIndex((_,i)=>!has(live.covered,i));
      if(fresh>=0) return fresh;
    }
    return stops.findIndex((_,i)=>!has(s.done,i));
  }
  function open(index,scroll=true,route=true){
    if(index===selected && pendingTheme===undefined && root.querySelector('.relay-host')){
      if(scroll) focusBoard('.camp-panel');
      return;
    }
    pendingTheme=undefined; selected=index; mode='talk'; relayAction=undefined;
    if(live && me(live).stage!==index) team.send('stage',{stage:index});
    if(route){previewStop=undefined;nav?.select(index===-1?3:index);}
    drawTrail(scroll);
  }
  function updateTrail(action,index,solved=false){
    const result=move(raw(),flags.relay,action,index,solved);
    save('relay',result.bits);
    save('trail',pack(result.trail));
    if(action==='talk'||action==='read') personalCards(result.trail);
    relayAction=undefined;
    const s=trail();
    chime(action==='return'?990:660);
    if(action==='start'){
      const first=preferredStop ?? nextStop(s);
      preferredStop=undefined;
      return open(first);
    }
    if(action==='solo'||action==='coop') {
      if(selected===3 && count(s.done)<2) selected=nextStop(s);
      if(selected>=0) nav?.select(selected);
      drawTrail();
      return;
    }
    drawTrail(true);
  }

  function milestone(task,i){
    const [label,url]=resources[i];
    const timing=task.date?smallDate(task.date)+(task.due&&!task.done?'　いま取り組めます':''):'日付の設定は任意';
    return `<section class="camp-panel follow" tabindex="-1" id="challenge-${i}">
      <div class="camp-topline"><b>${task.days}日後</b><span>${task.done?'達成済み':timing}</span></div>
      <h3>${task.title}</h3>
      <p>${task.detail}</p>
      <div class="camp-links">${link(url,label)}${i===2?link(hubs.voices,'洋野町の声'):''}</div>
      <details class="camp-sample"><summary>仲間を誘う文例</summary>
        <p>${resources[i][2]}<br>${url}</p>
        ${act('copy'+i,'文例をコピー','plain')}<small>コピーのみ。自動送信はしません。</small>
      </details>
      ${act('complete'+i,(task.done?check:'')+['仲間に記事を紹介した','仲間を誘った','次に関わる日を決めた'][i],task.done?'plain done':'plain',`aria-pressed="${task.done}"`)}
      </section>`;
  }
  function giveBack(){
    const s=trail();
    const example=themes[s.theme]?.idea || '次に来る仲間に渡せる、駅からの案内地図';
    return `<article class="camp-panel follow give-back">
      ${cardHead('卒業制作　／　もう一歩','町の人に試してもらおう')}
      <p>${s.theme>=0?'「'+themes[s.theme].name+'」で考えた案':'例えば、こんなアイデア'}を、まずは紙や画面1枚で形にしてみよう。</p>
      <div class="camp-voice"><small>試作品のヒント</small><strong>${example}</strong></div>
      <ol>
        <li>町の団体の発信を読み、参加できる催しや相談の機会を探す。</li>
        <li>相手が希望したら試作品を見せて「どこを直すと使いやすいですか？」と一つだけ聞く。</li>
        <li>お礼を伝え、希望があれば直したものを次に見てもらう日を相談する。</li>
      </ol>
      <p class="hint">写真や発言は許可なく使わず、公開や配布は関係者と相談してください。機会がなければ、まず同期に見てもらおう。</p>
      <div class="camp-links">${link(hubs.voices,'町の団体の発信')}${link(hubs.events,'催しの案内')}</div>
    </article>`;
  }
  function drawAfter(focus){
    const end=endFromCode(flags.campDate);
    const month=monthlyTask();
    displayedMonth=month.key;
    const tasks=schedule(end,flags.follow);
    const monthlyDone=flags.lastMonth>=month.key;
    const visits=flags.months;
    const milestoneCount=count(flags.follow);
    const status=milestoneCount===3?(visits>=3?'洋野の常連':'洋野の橋渡し役'):'合宿後の約束';
    root.querySelector('#camp-board').innerHTML=`
      <div class="camp-grid after">
        <aside class="camp-panel planner" tabindex="-1">
          ${cardHead('合宿のあと　／　日本時間','次に関わる日を決める')}
          <p>キャンプの終了日を選ぶと、7日・30日・90日後の日付が入ります。卒業生は今日を起点に始めても大丈夫です。</p>
          <form id="end-form">
            <label for="camp-date">終了日または再スタート日</label>
            <div class="camp-date"><input type="date" id="camp-date" min="2000-01-01" max="9998-12-31" value="${end||todayJST()}" required>
              <button type="submit" class="plain">日程を設定</button></div>
            <p role="alert" class="camp-error"></p>
          </form>
          ${end?`<ol class="camp-schedule">${tasks.map(t=>`<li><span>${t.days}日後</span>${smallDate(t.date)}</li>`).join('')}</ol>
            ${act('download','予定3件を保存（.ics）','primary')}
            <p class="hint">保存したファイルをカレンダーに取り込んでください。通知はカレンダー側で設定します。日程を変更しても取り込み済みの予定には反映されません。</p>`:''}
          <div class="camp-stats">
            <strong>${status}</strong>
            <p>約束 ${milestoneCount} / 3　・　活動した月 ${visits}か月</p>
            <progress max="3" value="${milestoneCount}" aria-label="合宿後に達成した約束"></progress>
            <p class="hint">3つの約束を果たすと「洋野の橋渡し役」、さらに3か月分の月替わり課題で「洋野の常連」に。連続でなくても大丈夫です。</p>
          </div>
          <div class="camp-links">${link(hubs.guide,'町の発信をフォローする方法')}${link('https://hirono-shiori.jp/','ひろのの栞のお便り')}</div>
        </aside>
        <div class="camp-follow">
          <article class="camp-panel month" id="month" tabindex="-1">
            ${cardHead((month.key%100)+'月のクエスト　／　毎月更新',month.title)}
            <p>${month.task}</p>
            <div class="camp-links">${link(month.url,'今月の手がかり')}</div>
            ${act('monthly',(monthlyDone?check+'今月は達成済み':'今月の活動を終えた'),monthlyDone?'plain done':'primary',monthlyDone?'disabled':'')}
          </article>
          <p class="hint">日程は目安です。できたら印をつけよう。3つの約束の印は、もう一度押すと取り消せます。</p>
          ${tasks.map(milestone).join('')}
          <div class="camp-links">${btn('camp','町巡りに戻る')}${btn('town','洋野とつながる')}</div>
        </div>
        ${giveBack()}
      </div>`;
    if(draftDate!==undefined){
      root.querySelector('#camp-date').value=draftDate;
      dateEdited();
    }
    root.querySelector('#camp-privacy').innerHTML=privacy();
    if(focus) focusBoard(focus);
  }
  function refreshMonth(){
    if(current!=='aftercamp' || !root?.isConnected || displayedMonth===monthlyTask().key) return false;
    drawAfter();
    notice('月が替わりました。今月の課題を確認してください');
    return true;
  }
  window.addEventListener('focus',refreshMonth);
  document.addEventListener('visibilitychange',()=>{ if(!document.hidden) refreshMonth(); });
  function dateEdited(){
    const value=root.querySelector('#camp-date').value;
    const end=endFromCode(flags.campDate);
    const changed=end!==value;
    draftDate=changed?value:undefined;
    const button=root.querySelector('[data-camp="download"]');
    if(button) button.disabled=changed;
    root.querySelector('.camp-error').textContent=end && changed?'変更した日付は「日程を設定」で反映してください。':'';
  }
  function scheduleForm(e){
    if(e.target.id!=='end-form') return;
    e.preventDefault();
    try{
      const iso=root.querySelector('#camp-date').value;
      const code=dayCode(iso);
      save('campDate',code);
      draftDate=undefined;
      drawAfter('.planner');
      notice('3回の日程を設定しました');
    } catch { root.querySelector('.camp-error').textContent='有効な日付を選んでください。'; }
  }
  function download(){
    const end=endFromCode(flags.campDate);
    if(!end || end!==root.querySelector('#camp-date').value) return dateEdited();
    saveCalendar(createICS(end),'hirono-'+end);
  }
  function downloadTeam(state){
    const plan=state.proposals.find(p=>p.id===state.fixed.proposal);
    const letter=state.fixed.seasonal?seasonalLetter(plan.site,plan.date):letters[plan.site];
    const detail=(letter.mission?letter.mission+'\n':'')+(plan.remote?letter.remote:letter.action);
    saveCalendar(groupEvent(plan,stops[plan.site].name,detail),'hirono-team-'+plan.date);
  }
  function saveCalendar(data,name){
    const url=URL.createObjectURL(new Blob([data],{type:'text/calendar;charset=utf-8'}));
    const a=document.createElement('a');
    a.href=url; a.download=name+'.ics';
    root.append(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  async function copy(i){
    const [,url,txt]=resources[i];
    try {
      await navigator.clipboard.writeText(txt+'\n'+url);
      notice('文例をコピーしました');
    } catch { notice('文例を長押ししてコピーしてください'); }
  }
  function handle(e){
    const key=e.target.closest('[data-camp]')?.dataset.camp;
    if(!key) return;
    const i=Number(key.slice(-1));
    if(current==='aftercamp'){
      if(key==='download') return download();
      if(key.startsWith('copy')) return copy(i);
      if(key==='monthly'){
        if(refreshMonth() || flags.lastMonth>=displayedMonth) return;
        const {last,total}=completeMonth(flags.lastMonth,flags.months,displayedMonth);
        save('lastMonth',last); save('months',total);
        chime(880); drawAfter('#month');
        return notice('今月の活動に印をつけました');
      }
      if(key.startsWith('complete')){
        save('follow',flags.follow^(1<<i));
        chime(660); drawAfter('#challenge-'+i);
        notice(has(flags.follow,i)?'約束に印をつけました':'印を取り消しました');
      }
      return;
    }
    if(key.startsWith('post')) return office.reveal(i);
    if(key==='panel') return focusBoard('.team-panel');
    if(key==='groupReport' && live) return team.send('report');
    if(live && (key==='solo'||key==='coop'||key==='return'||key==='undo'||key==='restart'||key.startsWith('theme'))) return;
    if(key==='meet') return root.querySelector('.host-meet').close();
    if(key==='retryMap') return scene(false);
    if(key==='route') return focusBoard('.camp-nav');
    if(key==='task') return selected>=0 && trail().theme<0?open(-1):focusBoard('.camp-panel');
    if(key==='solo'||key==='coop'){
      if(coop()!==(key==='coop')) updateTrail(key);
      return;
    }
    if((key==='talk'||key==='read') && coop()){
      relayAction=key; drawTrail(true);return;
    }
    if(key.startsWith('theme')){
      if(!raw().done) return updateTrail('start',i);
      pendingTheme=i;
      return drawTrail(true);
    }
    if(key==='restart' && pendingTheme!==undefined) return updateTrail('start',pendingTheme);
    if(key.startsWith('leg')){
      const index=Number(key.slice(3));
      if(index>=0 && index<3 && trail().theme<0) preferredStop=index;
      return open(index);
    }
    if(key.startsWith('map')) return showMap(i,true);
    if(key==='next') return open(nextStop(trail()));
    if(key==='article'||key==='conversation'){
      mode=key==='article'?'read':'talk'; drawTrail(true); return;
    }
    if(['talk','read','undo','return'].includes(key)) updateTrail(key,selected);
  }
  return {
    camp(invitation){ preferredStop=undefined; relayAction=undefined; pendingTheme=undefined; selected=nextStop(trail()); mode='talk'; scene(false,invitation); },
    resumeCamp(){ scene(false); focusBoard('.camp-panel'); },
    aftercamp(invitation){ scene(true,invitation); }
  };
}
