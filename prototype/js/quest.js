import { takeInvite } from './team-client.mjs';
import { campScreens } from './camp-ui.mjs';
import { startHose } from './hose.mjs';
import { icon } from './icons.mjs';
import { missions, spots, lessons, paths, count, has, titleFor, weeklyLetter } from './guide.mjs';

const $ = selector => document.querySelector(selector);
const home = $('#home'), view = $('#view'), dive = $('#dive-host');
const soundButton = $('#sound'), movie = $('#movie');
let sound = false, page = 'home', cleanup, attempt = 0, level = 0, result;
let context, noticeTimer;
// Browser-only gameplay flags, optional camp planning date and month counter. No personal identifiers.
let memoryOnly = false;
function readFlag(key, cap) {
  try {
    const n = Number(localStorage.getItem('nambu.v2.' + key));
    if (Number.isInteger(n) && n >= 0 && n <= cap) return n;
  } catch { memoryOnly = true; }
  return 0;
}
const flags = {
  sheets:readFlag('sheets',7), cards:readFlag('cards',7), reunited:readFlag('reunited',7), reunion:readFlag('reunion',999812316),
  relay:readFlag('relay',31), trail:readFlag('trail',511), follow:readFlag('follow',7), campDate:readFlag('campDate',99981231),
  months:readFlag('months',99999), lastMonth:readFlag('lastMonth',999912),
  visits:readFlag('visits',15), wins:readFlag('wins',7), answers:readFlag('answers',(1<<lessons.length)-1),
  actions:readFlag('actions',15), best:readFlag('best',9999)
};
function save(key, value) {
  flags[key] = value;
  try { localStorage.setItem('nambu.v2.'+key,String(value)); } catch { memoryOnly=true; }
}
const earn = (key,i) => save(key, flags[key] | (1 << i));
const rank = () => titleFor(flags.wins,flags.answers,flags.actions);
const analyticsReady = loadGameConfig().then(data=>{
  ANALYTICS.init({config_version:data.config_version, game_version:'2.6.0', features:data.features});
  return true;
}).catch(()=>false);

function notice(message) {
  clearTimeout(noticeTimer);
  $('#toast').textContent = message;
  noticeTimer = setTimeout(()=>$('#toast').textContent='',2600);
}
function chime(frequency = 440) {
  if (!sound) return;
  try {
    context ||= new AudioContext();
    const g = context.createGain(), osc = context.createOscillator(), t=context.currentTime;
    g.gain.setValueAtTime(.04,t);
    g.gain.exponentialRampToValueAtTime(.0001,t+.32);
    osc.frequency.value=frequency;
    osc.connect(g).connect(context.destination); osc.start(t); osc.stop(t+.33);
  } catch { /* silent play */ }
}
for(const el of document.querySelectorAll('[data-icon]')) el.innerHTML=icon(el.dataset.icon);
soundButton.innerHTML = icon('mute');
soundButton.onclick = () => {
  sound = !sound;
  soundButton.innerHTML=icon(sound?'sound':'mute');
  soundButton.setAttribute('aria-pressed',String(sound));
  soundButton.setAttribute('aria-label',sound?'音を消す':'音をつける');
  chime(660);
  notice(sound?'効果音をオンにしました':'効果音をオフにしました');
};
const ext = 'target="_blank" rel="noopener noreferrer"';
const link = (url,label,style='source') => `<a href="${url}" ${ext} class="${style}">${label} ${icon('out')}</a>`;
const btn = (to,text,cls='plain') => `<button type="button" class="${cls}" data-to="${to}">${text}</button>`;
const row = (to,mark,title,sub)=>btn(to,`${icon(mark)}<span><strong>${title}</strong><small class="hint">${sub}</small></span>${icon('next')}`,'row');
const info = (text)=>`<p class="lede">${text}</p>`;

function switchTo(name) {
  // QR credentials have already been removed from the URL. Progress never goes in links.
  const deepLink = name==='camp'||name==='aftercamp' ? '#'+name : '';
  if(deepLink!==location.hash && (deepLink || ['#camp','#aftercamp'].includes(location.hash))) {
    history.replaceState(null,'',location.pathname+location.search+deepLink);
  }
  clearTimeout(noticeTimer);
  $('#toast').textContent='';
  if(cleanup) { cleanup(); cleanup = null; }
  page = name;
  attempt++;
  home.hidden=name!=='home';
  view.hidden=name==='home' || name==='dive';
  dive.hidden=name!=='dive';
  $('.top').hidden=name==='dive';
  document.body.classList.toggle('inside',name!=='home');
  view.replaceChildren();
  window.scrollTo(0,0);
}
function renderPage(name,subtitle,title,html,back='home',label='タイトルへ') {
  switchTo(name);
  view.innerHTML=`<div class="qhead">${btn(back,icon('back')+label,'back')}
    <small class="eyebrow">${subtitle}</small><h2 tabindex="-1">${title}</h2></div>${html}`;
  view.querySelector('h2').focus({preventScroll:true});
}
function showMissions() {
  renderPage('missions','DIVE MISSIONS','調査海域を選ぶ',
    info('気になる海から挑戦しよう。全地点を調べると、潜水手帳に調査印が残ります。')+
    `<div class="grid3">${missions.map(([title,task,difficulty],i)=>btn('play'+i,
      `<span class="scene"><span class="chapter">MISSION 0${i+1}</span></span>
      <span class="mtext"><span class="chapter">${difficulty}　 /　 ${35+i*5} 秒</span>
      <strong>${title}</strong><span class="hint">${task}</span>
      <span class="meta">${has(flags.wins,i)?'調査済み・再挑戦':(3+i)+'地点を調べる'}${icon('next')}</span></span>`,'mission')).join('')}</div>
    <div class="flow-links">${btn('hose',icon('anchor')+'船上の送気パズル')}${btn('log',icon('seal')+'潜水手帳')}${btn('help',icon('help')+'遊び方')}</div>`);
  import('../dist/dive.js').catch(()=>{});
}
function loadError(target) {
  renderPage('error','CONNECTION','海図を開けませんでした',info('通信状況を確認して、もう一度お試しください。')+
    `<div class="flow-links">${btn(target,'もう一度開く','primary')}${btn('book','海の図鑑へ')}</div>`);
}
async function play(i) {
  // The original analytics contract assigns one play per page load. Reload on replay.
  if(result) {
    try {
      sessionStorage.setItem('nambu.resume',String(i)+(sound?'s':''));
      location.reload();
      return;
    } catch { /* blocked storage must not prevent replay */ }
  }
  level=i;
  renderPage('loading','DIVING','海底へ移動中…','', 'missions','海域選択へ');
  const requested=attempt;
  try {
    const { mountDive } = await import('../dist/dive.js');
    if(requested!==attempt) return;
    switchTo('dive');
    cleanup=mountDive(dive,{
      level:i+1, sound:()=>sound,
      onExit:()=>{ cleanup=null; showMissions(); },
      onFinish:out=>{
        cleanup=null;
        result=out;
        if(out.cleared) earn('wins',level);
        if(out.score>flags.best) save('best',out.score);
        analyticsReady.then(ok=>{ if(ok) ANALYTICS.gameCompleted(); });
        showResult();
      }
    });
    analyticsReady.then(ok=>{ if(ok) ANALYTICS.gameStarted(); });
  } catch(error) {
    console.error(error);
    dive.replaceChildren();
    loadError('missions');
  }
}
function showResult(){
  if(!result) return showMissions();
  const {score,combo,total,found,cleared}=result;
  const destination=['coupon','taiken','sparta'][level];
  const word=['観光ポータルの特典情報','潜水体験講座の案内（令和8年度）','スパルタキャンプ会場・ヒロノットの施設案内'][level];
  renderPage('result','DIVE REPORT',cleared?'全地点の調査完了！':'おかえり、六号',
    `<div class="stack"><section class="result"><div class="gold">${missions[level][0]} ・ ${cleared?missions[level][3]:'調査途中'}</div>
    <div class="score">${score} <small>pt</small></div>
    <p class="prose">調査　${found} / ${total} 地点　　 最大 ${combo} 連続成功<br>${cleared?'潜水手帳に調査印がつきました。':'針と金色の帯が重なる瞬間を狙ってみよう。'}</p>
    <div class="flow-links">${btn('play'+level,'もう一度潜る',cleared?'plain':'primary')}
    ${btn('quiz'+(level+3),'海の謎に挑む '+icon('next'),cleared?'primary':'plain')}</div>
    <div class="flow-links">${btn('missions','ほかの海域へ')}${btn('movie',icon('play')+'帰還映像')}</div></section>
    ${row('town','people','洋野とつながる','海の仕事にふれたら、町の人の話を読んでみよう。')}
    ${row('map','map','種市を歩く','現地でも、家からでも楽しめる4つのクイズ。')}
    <div id="reward" class="fine"></div></div>`);
  const node=$('#reward');
  analyticsReady.then(ok=>{
    if(!node.isConnected) return;
    if(ok) {
      const a=document.createElement('a');
      a.href=ANALYTICS.ticketHref(destination);
      a.dataset.destinationId=destination;
      a.rel='noopener noreferrer'; a.target='_blank'; a.textContent=word+' ↗';
      node.append(a,level===2?'　会場の案内です。次回の募集情報は町のお知らせをご確認ください。':'　開催時期・期限は各サイトでご確認ください。ゲームでの特典発行はありません。');
      if(level===2) node.insertAdjacentHTML('beforeend','<div class="flow-links">'+btn('hironot','ヒロノットを地図で見る')+link('https://portal.town.hirono.iwate.jp/info/','町のお知らせ')+'</div>');
    }
  });
}
async function showMap(initial=0,fromCamp=false){
  renderPage('map','FIELD MAP','種市まち歩き','<div id="field"><p class="lede">地図を準備中…</p></div>'+ (fromCamp?
    '<div class="flow-links">'+btn('resumeCamp','クエストに戻る','primary')+'</div>':
    '<div class="flow-links">'+btn('camp','ヒロノット発 まち巡りクエスト')+'</div>'),
    fromCamp?'resumeCamp':'home',fromCamp?'クエストへ':'タイトルへ');
  const requested=attempt;
  try{
    const { mountField }=await import('../dist/field.js');
    if(requested!==attempt) return;
    cleanup=mountField($('#field'),{
      initial, stamps:flags.visits, onStamp:i=>{ earn('visits',i); chime(880); notice(spots[i]+'の現地スタンプを獲得'); },
      onQuiz:i=>quiz(i===3?8:i,fromCamp?'camp':'map')
    });
  }catch(error){ console.error(error); loadError('map'); }
}
function book(){
  const list = items=> items.map(i=>row('quiz'+i,has(flags.answers,i)?'check':'book',lessons[i].title,
    lessons[i].tag+(has(flags.answers,i)?'　正解済み':''))).join('');
  renderPage('book','DISCOVERY','海の図鑑',
   info(`正解 ${count(flags.answers)} / ${lessons.length}　｜　答えた後に解説と出典を読めます。`)+
    `<div class="stack"><h3 class="chapter">海の仕事と歴史</h3>${list([5,4,7,3,6])}
    <h3 class="chapter chapter-list">まち歩き</h3>${list([0,1,2,8])}
    <p class="fine">六号と各海域は創作です。歴史の記述は${link('https://www.town.hirono.iwate.jp/doc/2013051500045/','洋野町')}と種市高校の資料を参照しました。</p></div>`);
}
function quiz(i,from='book'){
  const q=lessons[i];
  const returnTo=from==='camp'?'resumeCamp':from==='map' && i===8?'hironot':from;
  renderPage('quiz','FIELD QUIZ',q.tag,`<div class="stack"><section class="quiz"><span class="chapter">QUESTION 0${i+1} / 09</span>
    <h3>${q.question}</h3>
    <div class="choices">${q.choices.map((choice,n)=>`<button><b>${'ABC'[n]}</b>${choice}</button>`).join('')}</div>
    <div class="feedback" role="status"></div>
    <div class="flow-links" hidden></div></section></div>`,returnTo,({map:'地図に戻る',camp:'クエストへ',result:'結果に戻る',book:'図鑑に戻る',town:'便りに戻る'})[from]);
  const choices=[...view.querySelectorAll('.choices button')];
  choices.forEach((el,n)=>el.onclick=()=>{
    const correct=n===q.correct;
    if(correct) earn('answers',i);
    chime(correct?880:220);
    for (const c of choices) c.disabled=true;
    if(!correct) el.classList.add('wrong');
    choices[q.correct].classList.add('right');
    $('.feedback').innerHTML=`<strong>${correct?'正解！':'正解は「'+q.choices[q.correct]+'」です。'}</strong>
        <p class="prose">${q.fact}</p>${link(q.url,q.source)}`;
    const nav=$('.flow-links');
    const next=lessons.findIndex((_,n)=>!has(flags.answers,n));
    nav.hidden=false;
    nav.innerHTML=(!correct?btn('again','もう一度','primary'):next>=0?btn('quiz'+next,'次の謎へ','primary'):btn('log','全問正解！ 手帳へ','primary'))+
      btn(from==='book' || from==='town' || from==='result'?'book':returnTo,from==='camp'?'クエストへ':from==='map'?'地図へ':'海の図鑑へ')+btn('town',from==='town'?'便りに戻る':'洋野とつながる');
    if(!correct) nav.querySelector('button').onclick=()=>quiz(i,from);
    nav.scrollIntoView({block:'nearest'});
  });
}
function logbook(){
  const stamps=(list,bits,mark)=>`<div class="seal-line">${list.map((name,i)=>
    `<span class="stamp ${has(bits,i)?'earned':''}" aria-label="${name} ${has(bits,i)?'獲得済み':'未獲得'}">${icon(has(bits,i)?mark:'star')}${name}</span>`).join('')}</div>`;
  renderPage('log','LOGBOOK','潜水手帳',`<div class="stack">
    <section class="result"><div class="chapter">あなたの称号</div><h3>${rank()}</h3>
    <p class="prose">最高得点 ${flags.best} pt　／　図鑑 ${count(flags.answers)} 問正解</p>
    <p class="hint">全海域クリア、クイズ全問正解、地域の活動を1つ達成すると「洋野の語り部」に。</p>
    <div class="flow-links">${btn('share','成績をコピー '+icon('out'))}${btn('missions','冒険をはじめる','primary')}</div>
    <p id="share-fallback" class="fine" hidden></p></section>
    <section class="sheet"><h3>調査印　${count(flags.wins)} / 3</h3>${stamps(missions.map(m=>m[0]),flags.wins,'anchor')}</section>
    <section class="sheet"><h3>現地スタンプ　${count(flags.visits)} / 4</h3>
    <p class="hint">現地での測位は任意です。称号はどこからでも獲得できます。</p>
    ${stamps(spots,flags.visits,'map')}<div class="flow-links">${btn('map','まち歩きへ')}</div></section>
    ${row('camp','map','洋野まち巡りクエスト',(flags.relay&8?flags.relay&16:flags.trail&256)?(flags.relay&8?'チームで町巡りを達成！':'ヒロノットで振り返りを達成！'):'ヒロノットから、町の人に会いに。')}
    <section class="sheet"><h3>またね絵はがき　${count(flags.cards)} / 3</h3>
    ${stamps(['駅前','食卓','海辺'],flags.cards,'seal')}
    <p class="hint">おかえりの消印　${count(flags.reunited&flags.cards)} / 3　・　月替わりの活動　${flags.months}か月</p>
    <div class="flow-links">${btn('aftercamp',flags.reunion?'再会の候補を見る':'絵はがきと合宿後の約束　'+count(flags.follow)+' / 3')}</div></section>
    ${row('town','people','洋野とつながる　'+count(flags.actions)+' / 4','町の人の話を読み、次の一歩を選ぼう。')}
    ${row('book','book','海の図鑑　'+count(flags.answers)+' / 9','正解した謎にはチェックがつきます。')}
    <p class="fine">${memoryOnly?'この環境ではページを閉じると進捗が消える場合があります。':'進捗はこのブラウザにだけ残ります。共用端末では次に使う人にも見えます。'} 協会や自治体の証明書ではありません。</p></div>`);
}
async function share(){
  const text=`南部もぐり｜${rank()}になりました。海底調査 ${count(flags.wins)}/3、図鑑 ${count(flags.answers)}/9、最高 ${flags.best} 点。岩手県洋野町の海を歩こう！ https://nambu-moguri.com/`;
  try{ await navigator.clipboard.writeText(text); notice('成績をコピーしました'); }
  catch{ const fallback=$('#share-fallback'); if(fallback){ fallback.hidden=false; fallback.textContent=text; } }
}
function town(){
  const [subject,body,cta,href]=weeklyLetter();
  renderPage('town','COMMUNITY','洋野とつながる',
    info('離れていても、できることから。気になる活動を選び、終えたら手帳に印をつけよう。')+
    `<div class="stack">
      ${row('camp','map','洋野まち巡りクエスト','ヒロノットを出発して、町の人と出会おう。')}
      ${row('aftercamp','people','合宿のあと','7日・30日・90日後の約束と、月替わりの課題。')}
      <article class="sheet letter">
        <div class="letter-name"><span class="portrait" aria-hidden="true"></span><div><strong>六号からの便り</strong><p class="hint">毎週月曜に更新 ・ 全4通</p></div></div>
        <h3>${subject}</h3><p class="prose">${body}</p>
        <div class="flow-links">${link(href,cta,'action-link')}${btn('letterQuiz','今週のクイズ','primary')}</div>
      </article>
      <section class="sheet">
      <p class="eyebrow">宿戸　／　交流拠点</p>
      <h3>スパルタキャンプの会場、ヒロノット</h3>
      <p class="prose">かつての宿戸中学校が、働く人や旅人の集まる場所になりました。洋野町にぎわい創造交流施設「ヒロノット」はJR宿戸駅から徒歩約3分。公式サイトで見られる校舎の名残を探してみよう。</p>
      <div class="flow-links">${btn('hironot',icon('map')+'地図で見る')}${link('https://hirono-nigiwai.com/','ヒロノット公式','action-link')}</div>
      <p class="fine">会場の紹介です。次回の開催・募集は${link('https://portal.town.hirono.iwate.jp/info/','町のお知らせ')}でご確認ください。</p>
      ${link('https://hirono-shiori.jp/yomimono/にぎわいが生まれる場所に/','施設の立ち上げに携わった人の話を読む')}</section>
      <p class="chapter chapter-list">手帳に残す4つの活動</p>${paths.map(([tag,title,task,label,url,done],i)=>`<section class="sheet">
      <p class="eyebrow">0${i+1}　${tag}</p><h3>${title}</h3>
      <p class="prose">${task}</p><div class="flow-links">${link(url,label,'action-link')}
      <button class="plain" data-achieve="${i}"></button></div></section>`).join('')}
    <section class="sheet">
      <h3>町からのお便りを受け取る</h3>
      <p class="prose">洋野町の関係人口づくりの取り組み「ひろのの栞」では、町の人や暮らしを紹介しています。メールマガジンの登録は、リンク先のページ下部から。</p>
      ${link('https://hirono-shiori.jp/','ひろのの栞を開く')}　${link('https://www.town.hirono.iwate.jp/doc/2023113000031/','町の取り組みを読む')}</section>
    <section class="sheet"><h3>岩手町の仕事と食も訪ねる</h3>
      <p class="prose">洋野町から、岩手県の内陸へ。建機の傷を見つける職人の目と、畑から人をつなぐブルーベリーの物語に出会えます。</p>
      ${link('https://tannai-kenki-iwate.co.jp/tour','丹内建機サービスの3D工場見学')}　${link('https://blueberry-diploma.vercel.app/','ブルベリディプロマ')}</section>
    <p class="hint">印は手帳の自己チェックです。もう一度押すと取り消せます。登録や申し込みは外部サイトで行ってください。</p>
    ${btn('log','潜水手帳を開く','primary')}</div>`);
  for(const button of view.querySelectorAll('[data-achieve]')){
    const i=Number(button.dataset.achieve);
    function update(){
      const done=has(flags.actions,i);
      button.setAttribute('aria-pressed',String(done));
      button.classList.toggle('done',done);
      button.innerHTML=(done?icon('check'):'')+paths[i][5];
    }
    button.onclick=()=>{
      save('actions',flags.actions ^ (1<<i));
      update(); chime(660);
      notice(has(flags.actions,i)?'手帳に印をつけました':'印を取り消しました');
    };
    update();
  }
}
function hose(){
  renderPage('hose','DECK PUZZLE','船上の送気パズル',
    info('船上の仲間になって、左上の入口から右下の出口までホースをつなごう。')+
    `<div class="stack"><section class="sheet"><p class="prose">マスを押すと右に90度回転。水色に光るのは、ポンプから空気が届いたところです。</p>
      <div id="hose-board"></div>
      <div class="flow-links">${btn('hose','出題し直す')}${btn('missions','海域を選ぶ','primary')}</div>
      <p class="fine">これは創作パズルです。実際の潜水設備の取り扱いを示すものではありません。</p></section>
      ${row('quiz4','book','送気の仕組み','船の上と海底。ふたりの役割をクイズで確かめよう。')}</div>`,'missions','海域選択へ');
  startHose($('#hose-board'),chime);
}
function help(){
  renderPage('help','HOW TO PLAY','遊び方',`<div class="stack"><section class="sheet faq">
    <h3>潜水士「六号」の海底調査</h3>
    <p>海底を歩く六号と、船で空気を送る仲間。海域を選んで調査に挑むか、船上の送気パズルでふたりをつなぐホースを組みましょう。</p>
    <p><b class="gold">01　歩く</b>　左右のボタンを長押し。光の柱に着くと自動で止まります。PCでは矢印キーも使えます。</p>
    <p><b class="gold">02　調べる</b>　針が金色に重なったら「調査」かスペースキー。中央に近いほど高得点です。連続成功と残り時間でボーナス。</p>
    <p><b class="gold">03　集める</b>　時間内に全地点を調べると調査印を獲得。図鑑の謎を解き、地域の活動を一つ選んでみましょう。</p>
    <div class="flow-links">${btn('missions','海域を選ぶ','primary')}<a class="plain" href="classic.html">初代タイムアタック</a></div>
    <details><summary>このゲームと史実について</summary>
      <p>「六号」は創作の潜水士。イラストはAI生成で、調査内容や時間、装備はゲーム用の表現です。潜水の手順や実在の沈船の位置を示すものではありません。</p>
      <p>歴史や設備は図鑑の各回答にある出典を確認してください。関係機関による監修や公式認定は受けていません。</p>
      ${link('https://tannai.works/mv/kono-omosa-wo','六号の物語を描いたMV「この重さを」')}　<a class="source" href="about/">制作の背景</a></details>
    <details><summary>またね絵はがきと再会の約束</summary>
      <p>まち巡りで話題を選び、仲間と一言ずつ交換しよう。相手の都合が悪い時は町の資料を使えます。各地点の課題を終えると6枚の絵合わせに挑戦できます。「合宿のあと」から町の物語の謎を解いて始めても大丈夫。</p>
      <p>絵はがきが完成したら再会の候補日を決め、次は何が変わったか話してみよう。個人の候補日はこのブラウザに保存します。町巡り班と再会班には自分で選んだ絵はがきと消印だけを見せられます。共用の端末では「候補を消す」を使ってください。画像には創作の風景と決まった言葉だけが入ります。</p>
      <p>「合宿のあと」で再会班を作り、10分間有効のQRかリンクで仲間を招待。確認コードを照合して代表が承認します。町の催しや旬の食材を選ぶと集合の候補が入ります。「この候補を出す」で仲間に共有できます。参加可が2人以上の案を代表が確定したら予定を保存。参加者が全員札を選ぶと一斉に公開され、全員が発表すると達成です。</p>
      <p>再会日と行き先で春夏秋冬のお題が決まります。現地でもオンラインでも、みんなの札から一つの答えを作ろう。</p>
      <p>確定時に参加可だった人は、今回の通知を自分の端末でオンにできます。開始24時間前と2時間前のうち、これからの分をお知らせします。iPhoneは参加前にホーム画面に追加して開いてください。通知先と鍵は配信のためだけに使い、停止・確定解除・退出・除外・解散・期限・最後の配信で消します。配信済みの通知と端末のカレンダーは自動で取り消せません。</p>
      <p>町巡り班の位置や名簿は引き継ぎません。再会班の中でニックネーム・日程・回答・進捗を共有します。退出・除外で本人分を、解散か作成180日後に全員分を削除します。再開には同じブラウザのCookieと保存データが必要です。共有端末の利用は避けてください。</p>
      <div class="flow-links">${btn('aftercamp','再会班と絵はがき帳へ','plain')}</div></details>
    <details><summary>ヒロノット発の協力プレイ</summary>
      <p>各自のスマホで遊ぶときは「QRでチームを作る」を開きます。仲間はスマホのカメラでQRを読み、確認コードを代表に見せて承認を受けます。全員が1問以上、班で2地点以上の暗号を解き、全員が発表するとクリアです。位置の共有は任意です。</p>
      <p>通信せずに遊ぶときは「チームで協力」を選び、同じテーマとスポットで話を聞くか資料を読みます。聞き手が3語を伝え、解き手が対応する数字を見つけましょう。1台なら交代で、2台ならそれぞれ答えを入力します。別のブラウザへの進捗の自動同期はありません。2か所以上で協力印を集め、拠点で発表すると達成です。</p>
      <p>4人の案内役は架空の人物です。地図の経路は地域の道路データから端末内で計算する目安です。通行可否や避難先は現地の案内を確認してください。</p>
      <div class="flow-links">${btn('camp','まち巡りへ','plain')}</div></details>
    <details><summary>まち歩きとデータの扱い</summary>
      <p>歩行中や運転中は遊ばないでください。まち歩きでは1回の測位、まち巡りでは1回の測位か到着の自動検知を選べます。自動検知は地図のあるクエスト画面を表示中だけ動作し、停止ボタンや画面移動・非表示で終了します。QRチームで本人が位置共有をオンにしたときだけ、丸めた最新位置をサーバー経由で承認済みの仲間に表示します。オフや非表示で共有は止まり、通信断でも最長60秒で位置が消えます。移動履歴は作りません。地図の表示には国土地理院から画像を読み込みます。</p>
      <p>端末だけで遊んだまち巡りの進捗、設定した合宿終了日や最後に月替わり課題を達成した月はこのブラウザだけに保存されます。氏名や会話の内容は入力不要です。予定ファイルは希望した方が端末で作成し、自分のカレンダーに取り込めます。</p>
      <p>QRチームでは参加後のニックネーム、挑戦中の地点、達成した課題・現地印と発表状況が共有されます。退出または除外で本人分、解散または作成12時間後に共有データが消えます。端末にチーム参加用の一時Cookieを使います。</p>
      <p>個人用手帳の成績・印はこのブラウザに保存します。既存の利用計測ではプレイごとのランダムな識別子で開始・完了・再プレイ・一部の外部リンクの利用を集計します。計測には手帳の印やクイズの答えを送りません。</p>
      <p>「成績をコピー」でコピーするのは称号、得点、クリア数、正解数とゲームのURLです。</p></details>
  </section>${row('map','map','まち歩き','現地の安全情報と4地点のクイズ')}${row('book','book','海の図鑑','9問のクイズと出典')}</div>`);
}
const routes={
  ...campScreens({flags, save, setCleanup:fn=>{cleanup=fn;}, renderPage, btn, link, showMap, chime, notice, memoryOnly:()=>memoryOnly}),
  home:()=>{switchTo('home');$('.launch').focus({preventScroll:true});},
  hironot:()=>showMap(3),
  letterQuiz:()=>quiz(weeklyLetter()[4],'town'),
  missions:showMissions, help, hose, map:showMap, log:logbook, town, book, result:showResult, share,
  movie:()=>{
    const video=$('#movie video');
    movie.showModal();
    video.muted=!sound; video.currentTime=0;
    video.play().catch(()=>{});
  }
};
movie.onclose=()=>$('#movie video').pause();
document.addEventListener('click',event=>{
  const to=event.target.closest('[data-to]')?.dataset.to;
  if(!to) return;
  chime();
  if(/^play[0-2]$/.test(to)) play(Number(to.slice(-1)));
  else if(/^quiz[0-8]$/.test(to)) quiz(Number(to.slice(-1)),page==='result'?'result':'book');
  else routes[to]?.();
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape' && !document.querySelector('dialog[open]') && page!=='dive' && page!=='home') routes.home();
});
function openAnchor(){
  const invitation=takeInvite();
  if(invitation?.reunion) routes.aftercamp(invitation);
  else if(invitation) routes.camp(invitation);
  else if(location.hash==='#camp') routes.camp();
  else if(location.hash==='#aftercamp') routes.aftercamp();
  else if(page==='camp'||page==='aftercamp') routes.home();
}
window.addEventListener('hashchange',openAnchor);
openAnchor();
try{
  const resume=sessionStorage.getItem('nambu.resume');
  sessionStorage.removeItem('nambu.resume');
  if(page==='home' && resume!==null && /^[012]s?$/.test(resume)){
    if(resume.endsWith('s')){
      sound=true; soundButton.innerHTML=icon('sound');
      soundButton.setAttribute('aria-pressed','true');
      soundButton.setAttribute('aria-label','音を消す');
    }
    play(Number(resume[0]));
  }
}catch{ /* optional */ }
