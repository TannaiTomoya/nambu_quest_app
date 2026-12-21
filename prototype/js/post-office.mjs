import { postcardArt } from './postcard-art.mjs';
import { letters, shuffle, solved, swap, hintPair, siteOK, encodePlan, decodePlan, daysLeft } from './return-trip.mjs';
import { seasonalLetter, seasonalCalendar, seasonalInvite } from './season-mission.mjs';
import { stops, hubs, unpack } from './camp.mjs';
import { shiftDate, todayJST } from './camp-calendar.mjs';
import { count, has } from './guide.mjs';
import { icon } from './icons.mjs';

const artURL=[];
export function art(site){
  if(!artURL[site]) artURL[site]='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(postcardArt(site));
  return artURL[site];
}
const dateText=iso=>iso.split('-').map(Number).join('/');
const button=(key,label,cls='po-btn',attrs='')=>`<button type="button" class="${cls}" data-post="${key}" ${attrs}>${label}</button>`;
const viewNames=['左上','上の中央','右上','左下','下の中央','右下'];
const image=(site,alt='')=>`<img alt="${alt}" src="${art(site)}" draggable="false">`;
const stamp=again=>`<span class="po-seal" aria-hidden="true"><i>HIRONO</i>${again?'おかえり':'またね'}<i>IWATE</i></span>`;
function download(blob,name){
  const a=document.createElement('a');
  const url=URL.createObjectURL(blob);
  a.href=url;a.download=name;
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}

// Only original artwork and fixed copy. The rendered page, plans and shared team data are never captured.
async function saveArt(site,again){
  const img=new Image();
  img.src=art(site);
  await img.decode();
  const canvas=document.createElement('canvas');
  canvas.width=1440;canvas.height=960;
  const c=canvas.getContext('2d');
  c.fillStyle='#fff3da';c.fillRect(0,0,1440,960);
  c.drawImage(img,48,48,1344,630);
  c.fillStyle='#9b4b26';c.font='bold 25px Georgia, serif';
  c.fillText(`HIRONO    /    IWATE          0${site+1}     —     ${stops[site].name}`,60,735);
  c.fillStyle='#102f39';c.font='bold 64px "Hiragino Mincho ProN",serif';
  c.fillText(letters[site].title,56,818);
  c.font='36px "Hiragino Mincho ProN",serif';c.fillText(letters[site].caption,60,889);
  c.save();c.translate(1240,811);c.rotate(-.2);
  c.strokeStyle=c.fillStyle='#b83926';
  for(const r of [110,100]){c.beginPath();c.lineWidth=r===110?5:2;c.arc(0,0,r,0,Math.PI*2);c.stroke();}
  c.textAlign='center';c.font='bold 38px serif';c.fillText(again?'おかえり':'またね',0,13);
  c.font='bold 23px Georgia, serif';c.fillText('H I R O N O',0,-39);c.fillText('I W A T E',0,61);c.restore();
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob) throw new Error('image');
  download(blob,`hirono-0${site+1}.png`);
}

export function postOffice(host,{flags,save,link,chime,after,memoryOnly,onMap,onContinue,onChanged,onShare}){
  const plan=()=>decodePlan(flags.reunion);
  const earned=()=>flags.sheets|unpack(flags.trail).done|flags.cards;
  const available=letters.findIndex((_,i)=>has(earned(),i)&&!has(flags.cards,i));
  let site=plan()?.site ?? (available>=0?available:Math.max(0,letters.findIndex((_,i)=>has(flags.cards,i))));
  let opened=after, playing=false, editing=false, comparing=false;
  let order,picked=-1,moves=0,clue=[],flash='',picks=[];
  const note=msg=>{const el=host.querySelector('.po-message');if(el) el.textContent=msg;};
  const seal=i=>has(flags.reunited,i) && has(flags.cards,i);
  function reveal(next=site){
    if(!siteOK(next)) return;
    site=next;opened=true;editing=false;comparing=false;playing=false;flash='';picks=[];
    draw(true);
  }
  function start(){
    if(!has(earned(),site)) return;
    order=shuffle();picked=-1;moves=0;clue=[];playing=true;flash='';
    draw(true);
  }
  function quiz(){
    const info=letters[site], stop=stops[site];
    return `<div class="po-riddle">
      <small>絵はがきの手がかり</small>
      <h4>${info.question}</h4>
      <p>${stop.reading}</p>
      <p>${link(stop.href,stop.source)}</p>
      <div class="po-actions">${info.choices.map((v,i)=>button('guess'+i,v)).join('')}</div>
      <p class="hint">記事で謎を解くか、まち巡りでこの地点の課題をクリアすると、パズルが届きます。</p>
    </div>`;
  }
  function puzzle(){
    return `<div class="po-board">
      <div class="po-paper"><div class="po-tiles" role="group" aria-label="絵のかけら、上段と下段に3枚ずつ">
        ${order.map((v,i)=>button('tile'+i,
          `<span style="left:-${v%3*100}%;top:-${Math.floor(v/3)*100}%">${image(site)}</span>${v===i?'<b>✓</b>':''}`,
          'po-tile'+(clue.includes(i)?' suggested':''),
          `aria-pressed="${i===picked}" aria-label="${viewNames[i]}の枠。${viewNames[v]}の絵${v===i?'、正しい位置':''}"`)).join('')}
      </div></div>
      <div class="po-game-info"><span role="status">${moves} 手　・　正しい位置 ${order.filter((v,i)=>v===i).length} / 6</span>
      ${button('hint','ヒント','po-quiet')}</div>
    </div>`;
  }
  function picture(){
    const complete=has(flags.cards,site), info=letters[site];
    return `<div class="po-paper ${complete?'complete':'preview'}">
      <div class="po-print">${image(site,info.scene+'を描いた創作の絵はがき')}${complete?stamp(seal(site)):''}</div>
      <div class="po-caption"><small>HIRONO　／　0${site+1}　${stops[site].name}</small>
        <strong>${info.title}</strong><p>${info.caption}</p></div>
    </div>`;
  }
  function preview(info,remote){
    return `<div class="po-season" data-season="${info.season}">
      <span>${info.season}</span><div><small>おかえりミッション</small><b>${info.mission}</b></div>
    </div><p class="po-plan-copy">${remote?info.remote:info.action}</p>`;
  }
  function planner(){
    const prior=plan(), equal=prior?.site===site;
    const date=equal&&prior.date>=todayJST()?prior.date:shiftDate(todayJST(),30);
    const info=seasonalLetter(site,date);
    return `<div class="po-form">
      <small>個人の候補　／　${stops[site].name}</small>
      <h4>${info.reason}</h4>
      <label>どこで話す？<select name="reunion-place">
        <option value="town">洋野町で会う</option>
        <option value="online" ${equal&&prior.remote?'selected':''}>離れた場所から一緒に読む</option>
      </select></label>
      <label>候補日（日本時間）<input type="date" name="reunion-date" required min="${todayJST()}" max="9998-12-31" value="${date}"></label>
      <div class="po-preview" aria-live="polite" aria-atomic="true">${preview(info,equal&&prior.remote)}</div>
      <p class="hint">このブラウザに1件だけ保存。${prior?dateText(prior.date)+'の候補を置き換えます。':''}予約や連絡は行いません。</p>
      <div class="po-actions">${button('save','この日を候補にする','po-btn bright')}${button('cancel','戻る','po-quiet')}</div>
    </div>`;
  }
  function encore(info){
    const [first,second]=picks;
    const buttons=info.tokens.map((s,i)=>button('pick'+i,s)).join('');
    const same=first===second;
    return `<div class="po-encore"><small>おかえりミッション　／　${Math.min(picks.length+1,3)}・3</small>
      <h4>${info.prompt}</h4>
      ${picks.length===0?`<p>前に来たときや記事を読んだときを思い出して、一枚選ぼう。相棒にはまだ内緒！</p>`:
        picks.length===1?`<p>一枚目を隠したよ。相棒に交代して、今の気持ちで一枚選んでね。ひとりなら今の自分で。</p>`:
        `<div class="po-pair"><span>${info.tokens[first]}</span><span>${info.tokens[second]}</span></div>
          <p><strong>${same?'同じ一枚！ 選んだ理由も同じかな？':'違う一枚！ 相手の視点をひとつ借りよう。'}</strong></p>
          <p>${info.encore}</p>`}
      <p class="hint">${picks.length<2?'仲間や交流を希望する人と遊ぼう。ひとりでも遊べます。選んだ言葉は保存しません。':'一言ずつ交換しよう。ひとりなら自分の言葉で。達成は自己申告で、候補日は消えます。'}</p>
      <div class="po-actions">${picks.length<2?buttons:button('finish','前と今を比べて話した','po-btn bright')}${button('cancel','あとで','po-quiet')}</div></div>`;
  }
  function reunion(saved){
    const info=seasonalLetter(site,saved.date),left=daysLeft(saved.date);
    const when=left>0?'あと'+left+'日':left===0?'今日が約束の日':'日程を再確認しよう';
    return `<div class="po-trip">
      <small>${saved.remote?'オンライン':'洋野町で会う'}　／　${when}</small>
      <h4>${dateText(saved.date)}　${stops[site].name}</h4>
      ${preview(info,saved.remote)}
      <div class="po-links">${link(stops[site].href,'町の物語')}${link(hubs.events,'町の催し')}${!saved.remote?button('map','地図で見る','po-quiet'):''}</div>
      <details><summary>誘い文とカレンダー</summary><p class="po-letter">${seasonalInvite(saved)}</p>
        <div class="po-actions">${button('copy','誘い文をコピー')}${button('calendar','予定を保存（.ics）')}</div>
        <p class="hint">文を直して自分で送ろう。予約・自動送信はありません。変更や削除は取り込み済みの予定に反映されません。</p>
      </details>
      ${comparing?encore(info):
        `<div class="po-actions">${button('compare','おかえりミッションを開く','po-btn bright')}</div>
        <div class="po-actions">${button('edit','候補を変更','po-quiet')}${button('forget','候補を消す','po-quiet')}</div>`}
    </div>`;
  }
  function instructions(){
    if(playing) return `<small>絵はがきパズル　／　${stops[site].name}</small><h4>ふたつ選んで、入れ替えよう</h4>
      <p>海や空の線をつなごう。正しい位置には ✓ がつくよ。ふたりなら、指示する人と動かす人を一手ずつ交代！</p>
      <div class="po-actions">${button('sample','完成図を見る')}${button('cancel','戻る','po-quiet')}</div>`;
    if(editing) return planner();
    if(plan()?.site===site) return reunion(plan());
    if(!has(earned(),site)) return quiz();
    if(!has(flags.cards,site)) return `<small>${stops[site].name}から届いた絵はがき</small>
      <h4>6つのかけらで景色を復元しよう</h4><p>完成したら、絵はがきに「${has(flags.reunited,site)?'おかえり':'またね'}」の消印がつきます。次に一緒にやってみたいことを選ぼう。</p>
      <div class="po-actions">${button('play','パズルを始める','po-btn bright')}</div>`;
    return `<small>${seal(site)?'おかえりの消印を獲得':'またねの消印を獲得'}　／　${stops[site].name}</small>
      <h4>${letters[site].reason}</h4>
      <p>${letters[site].visit}</p>
      <div class="po-actions">${button('team','班に絵はがきを見せる','po-btn bright')}${button('edit','個人の候補日を決める')}</div>
      <p class="hint">候補日の季節でお題が変わります。オンラインでも「前と今」を話すと、おかえりの消印がつきます。</p>`;
  }
  function draw(scroll=false){
    const completed=count(flags.cards),again=count(flags.reunited&flags.cards);
    const saved=plan();
    const status=again===3?'三つの景色の語り部':completed===3?'洋野の絵はがき作家':`絵はがき ${completed} / 3`;
    const group=letters.map((v,i)=>button('show'+i,`${image(i)}<span>${v.stamp}　${seal(i)?'再会':has(flags.cards,i)?'完成':has(earned(),i)?'挑戦':'謎'}</span>`,'po-tab',`aria-pressed="${i===site}" aria-label="${stops[i].name}の絵はがき"`)).join('');
    host.innerHTML=`<div class="po-shell ${opened?'is-open':''}">
      ${button('toggle',`<span class="po-mini">${image(saved?.site??site)}</span><span class="po-title">またね絵はがき<small>${saved?dateText(saved.date)+'　'+stops[saved.site].name+'の約束':status+' ・ おかえり '+again+'/3'}</small></span>
        <span class="po-go">${opened?'閉じる':'開く'} ${icon('next')}</span>`,'po-head',`aria-expanded="${opened}"`)}
      ${opened?`<div class="po-body">
        <div class="po-tabs" role="group" aria-label="3枚の絵はがき">${group}</div>
        ${saved&&saved.site!==site?button('show'+saved.site,'予定を表示　'+dateText(saved.date)+' '+stops[saved.site].name,'po-quiet'):''}
        <div class="po-grid"><div>${playing?puzzle():picture()}
        ${playing?`<div class="po-sample" hidden>${image(site,letters[site].scene+'の完成図')}</div>`:
          has(flags.cards,site)?`<div class="po-actions">${button('png','絵はがきを保存（PNG）')}${button('play','もう一度遊ぶ','po-quiet')}</div>`:''}
        </div><div class="po-text" tabindex="-1">${flash?`<p class="po-win" role="status">${flash}</p>`:''}${instructions()}
          <p class="po-message" role="status"></p>
        </div></div>
        <div class="po-foot"><span>${status}　・　おかえり ${again} / 3<br>絵は創作です。${memoryOnly()?'保存できない環境です。画面を閉じると記録が消えます。':'手帳はこのブラウザに残り、共用者にも見えます。'}</span>${button('continue',after?'合宿後の予定へ ↓':'ミッションに戻る ↓','po-quiet')}</div>
      </div>`:''}
    </div>`;
    if(scroll) {host.focus({preventScroll:true});host.scrollIntoView({block:'start'});}
  }
  function pick(i){
    clue=[];note('');
    if(picked<0) picked=i;
    else{
      if(i!==picked){order=swap(order,picked,i);moves++;chime(440);}
      picked=-1;
      if(solved(order)){
        save('cards',flags.cards|(1<<site));onChanged();playing=false;chime(988);
        flash=`完成！ ${moves}手で、${stops[site].name}の景色がつながった。`;
        draw(true);return;
      }
    }
    paintTiles(i);
  }
  function paintTiles(i){
    const game=host.querySelector('.po-board');
    game.outerHTML=puzzle();
    host.querySelector(`[data-post="tile${i}"]`).focus({preventScroll:true});
  }
  function confirmDate(){
    const date=host.querySelector('[name=reunion-date]').value;
    const remote=host.querySelector('[name=reunion-place]').value==='online';
    if(!date || date<todayJST() || date>'9998-12-31') return note('今日以降の有効な日付を選んでください。');
    let code;
    try{code=encodePlan(site,date,remote);}catch{return note('日付を確認してください。');}
    save('reunion',code);editing=false;flash='候補日を設定しました。仲間に相談しよう。';
    draw(true);chime(740);
  }
  host.addEventListener('change',e=>{
    if(e.target.name==='reunion-place' || e.target.name==='reunion-date'){
      const date=host.querySelector('[name=reunion-date]');
      const remote=host.querySelector('[name=reunion-place]').value==='online';
      host.querySelector('.po-preview').innerHTML=date.validity.valid?
        preview(seasonalLetter(site,date.value),remote):'<p class="hint">今日以降の候補日を選ぶと、その季節のお題が届きます。</p>';
    }
  });
  host.addEventListener('click',async e=>{
    const target=e.target.closest('[data-post]');
    if(!target || !host.contains(target)) return;
    const key=target.dataset.post, i=Number(key.slice(-1));
    flash='';
    if(key.startsWith('show')) return reveal(i);
    if(key==='toggle'){opened=!opened;draw(opened);return;}
    if(key==='continue') return onContinue();
    if(key.startsWith('guess')){
      if(i!==letters[site].answer){target.disabled=true;return note('もう一度、町の物語に隠れた手がかりを探そう。');}
      save('sheets',flags.sheets|(1<<site));flash='正解！ 絵はがきが届いたよ。';draw(true);chime(740);return;
    }
    if(key==='play') return start();
    if(key==='cancel') return reveal();
    if(playing){
      if(key.startsWith('tile')) return pick(i);
      if(key==='sample'){
        const sample=host.querySelector('.po-sample');
        sample.hidden=!sample.hidden;target.textContent=sample.hidden?'完成図を見る':'完成図を隠す';
      }
      if(key==='hint'){
        clue=hintPair(order);picked=-1;paintTiles(clue[0]);
        note(`${viewNames[clue[0]]}と${viewNames[clue[1]]}を入れ替えよう。`);
      }
      return;
    }
    if(!has(flags.cards,site) && plan()?.site!==site) return;
    if(key==='team') return onShare(site);
    if(key==='png'){
      try{await saveArt(site,seal(site));}catch{note('保存できませんでした。絵を長押ししてみてください。');}
      return;
    }
    if(key==='edit'){
      editing=true;draw();
      host.querySelector('.po-form').scrollIntoView({block:'nearest'});return;
    }
    if(key==='save') return confirmDate();
    const saved=plan();
    if(!saved || saved.site!==site) return;
    if(key==='forget' && window.confirm('この端末の候補日を消しますか？　取り込み済みの予定と印は残ります。')){
      save('reunion',0);reveal();
    }
    if(key==='copy'){
      try{await navigator.clipboard.writeText(seasonalInvite(saved));note('コピーしました。ご自身で文を確認してから送ってください。');}
      catch{note('誘い文を選択してコピーしてください。');}
    }
    if(key==='calendar') download(new Blob([seasonalCalendar(saved)],{type:'text/calendar;charset=utf-8'}),'hirono-reunion-'+saved.date+'.ics');
    if(key==='map') return onMap(site);
    if(key==='compare' || (comparing && key.startsWith('pick') && siteOK(i) && picks.length<2)){
      if(key==='compare') picks=[];else picks.push(i);
      comparing=true;chime(picks.length===2?760:520);
      draw();
      const panel=host.querySelector('.po-encore');
      panel.tabIndex=-1;panel.focus({preventScroll:true});panel.scrollIntoView({block:'nearest'});
    }
    if(key==='finish' && comparing && picks.length===2){
      save('reunited',flags.reunited|(1<<site));save('reunion',0);picks=[];onChanged();
      flash=`おかえり！「${seasonalLetter(site,saved.date).mission}」達成。別の季節には新しいお題が届くよ。`;comparing=false;
      draw(true);chime(1047);
    }
  });
  draw();
  return {reveal,receive(i){
    if(!siteOK(i) || has(flags.reunited,i)) return;
    save('reunited',flags.reunited|(1<<i));
    save('sheets',flags.sheets|(1<<i));
    if(!playing && !editing && !comparing) draw();
    chime(1047);
  },unlock(i){
    if(!siteOK(i) || has(flags.sheets,i)) return;
    save('sheets',flags.sheets|(1<<i));
    if(!opened && !playing && !editing && !comparing && !plan()){site=i;draw();}
    else if(site===i && !playing && !editing && !comparing) draw();
  }};
}
