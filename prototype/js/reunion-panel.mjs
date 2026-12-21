import { stops } from './camp.mjs';
import { todayJST, shiftDate } from './camp-calendar.mjs';
import { letters } from './return-trip.mjs';
import { postcardArt } from './postcard-art.mjs';
import { seasonalLetter } from './season-mission.mjs';
import { mountSuggestions, visitHint } from './visit-suggestions.mjs';
import { reminderStatus, subscribeDevice } from './reminder.mjs';
import { icon } from './icons.mjs';

const dateTime = new Intl.DateTimeFormat('ja-JP', {
  timeZone:'Asia/Tokyo', year:'numeric', month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit'
});
const art = [];
function landscape(site) {
  return art[site] ??= 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(postcardArt(site));
}
const setText = (node, value) => {
  const text = String(value ?? '');
  if (node.textContent !== text) node.textContent = text;
};
const btn = (action,label,style='',attrs='') =>
  `<button type="button" data-reunion="${action}" class="${style}" ${attrs}>${label}</button>`;
const submit = (action,label) => `<button type="submit" class="rn-gold" data-reunion="${action}">${label}</button>`;
const votes = {yes:'参加可', maybe:'未定', no:'欠席'};
const dateLabel = plan => `${plan.date.replaceAll('-','/')}　${plan.time}`;
const placeLabel = plan => `${stops[plan.site].name}・${plan.remote?'オンライン':'現地'}`;
const starts = plan => Date.parse(plan.date+'T'+plan.time+':00+09:00');
const roundLetter = (plan,state) => state.fixed.seasonal ? seasonalLetter(plan.site,plan.date) : letters[plan.site];
const yesCount = plan => Object.values(plan.votes).filter(v => v === 'yes').length;
const privacy = '同じブラウザで再開できます。位置共有はありません。班のデータは作成から180日後か解散時に消えます。';

function entry(invited,adding=false) {
  return `<p>${invited ? '代表に申請後、確認コードを照合してもらおう。' :
    '合宿の仲間を改めて招き、次に会う日を相談しよう。現地でもオンラインでも、2人から「おかえり」の札で遊べます。'}</p>
    <p class="rn-note">iPhoneでプッシュ通知を使う場合は、参加前に「ホーム画面に追加」して、そこから開いてください。招待された人はリンクをコピーして使えます。</p>
    ${invited?'':`<details class="rn-join"><summary>招待リンクを貼って参加</summary>
      <form class="rn-invite-form"><label>仲間から届いたリンク<input type="url" name="link" autocomplete="off" required></label>${submit('useInvite','招待を開く')}</form>
    </details>`}
    <form class="rn-name">
      <label>ニックネーム（1〜12文字）<input name="name" required autocomplete="off" placeholder="本名は使わないでください"></label>
      ${submit(invited?'apply':'create',invited?'参加を申請':'再会班を作る')}
      ${invited || adding ? btn('cancel','戻る','rn-link') : ''}
    </form>
    <p class="rn-note">承認された仲間に名前・日程の回答・ゲームの進み具合が見えます。町巡りの名簿や手帳は引き継ぎません。${privacy}</p>`;
}

function memberView(leader) {
  return `<div class="rn-row rn-identity"><strong><bdi></bdi>${leader?'（代表）':'（自分）'}</strong><span class="rn-status"></span></div>
    ${leader ? `<details class="rn-invite">
      <summary>仲間を招待する<span class="rn-until"></span></summary>
      <div class="rn-qr">
        <div class="rn-code-image" role="status"></div>
        <div><p>スマホのカメラで読み取るか、リンクを仲間だけに送ろう。招待は10分間有効です。</p>
          <div class="rn-row">${btn('copy','招待リンクをコピー')}${btn('rotate','再発行','rn-link')}</div>
          <input class="rn-copy-url" aria-label="招待リンク" readonly hidden>
          <p class="rn-copy-info rn-note" role="status"></p>
        </div>
      </div></details>
      <div class="rn-inbox" hidden><strong>参加申請</strong><p class="rn-note">相手の画面と確認コードを照合して承認してください。</p><div class="rn-applicants"></div></div>` : ''}
    <div class="rn-content"></div>
    <details class="rn-people"><summary>班の仲間<span class="rn-count"></span></summary>
      <div class="rn-roster"></div>
      <p class="rn-note">${privacy}</p>
    </details>
    <div class="rn-row rn-footer"><span class="rn-expiry"></span>
      ${leader ? btn('close','班を解散','rn-link') : btn('leave','班を退出','rn-link')}</div>`;
}

function planning() {
  return `<section class="rn-step">
    <h4>次はいつ、どこで会う？</h4>
    <p class="rn-note">日本時間で相談しよう。提案した人も出欠を選び、「参加可」が2人以上になったら代表が確定できます。</p>
    <details class="rn-planner">
      <summary>催しや旬から選ぶ・候補日を提案する</summary>
      <div class="rn-suggestions"></div>
      <form class="rn-suggest">
        <label>地点<select name="site">${stops.map((stop,i) => `<option value="${i}">${stop.name}</option>`).join('')}</select></label>
        <label>会い方<select name="remote"><option value="town">現地</option><option value="online">オンライン</option></select></label>
        <label>日付<input type="date" name="date" required></label>
        <label>開始（日本時間）<input type="time" name="time" required></label>
        ${submit('suggest','この候補を出す')}
      </form>
      <p class="rn-preview rn-note" aria-live="polite"></p>
    </details>
    <div class="rn-plans"></div>
  </section>`;
}

function proposal(plan, state) {
  return `<div class="rn-row"><strong class="rn-when"></strong><span class="rn-place"></span></div>
    <p class="rn-topic"></p>
    <p class="rn-by rn-note"></p>
    <div class="rn-votes" role="group" aria-label="自分の出欠">
      ${Object.entries(votes).map(([value,label]) => btn('vote',label,'',`data-vote="${value}"`)).join('')}
      ${btn('vote','取消','rn-link','data-vote="cancel"')}
    </div>
    <details class="rn-voters"><summary>みんなの回答<span class="rn-total"></span></summary><div></div></details>
    <div class="rn-row">
      ${state.leader ? btn('finalize','この日時で確定','rn-gold') : ''}
      ${plan.author === state.me ? btn('retract','提案を撤回','rn-link') : ''}
    </div>`;
}

function game(plan, state) {
  const letter = roundLetter(plan,state);
  return `<section class="rn-step rn-fixed">
    <div class="rn-ticket">
      <img src="${landscape(plan.site)}" alt="">
      <div><small>再会の約束　／　日本時間</small>
        <strong class="rn-when"></strong><span class="rn-place"></span>
        ${btn('calendar','通知付き予定を保存（.ics）','rn-link')}
      </div>
    </div>
    <p class="rn-note">カレンダーに保存すると開始24時間前・2時間前のうち、これからの通知を設定します。取り込み後の通知や変更はカレンダーで確認してください。</p>
    ${state.fixed.players.includes(state.me)?`<div class="rn-remind">
      <strong>この端末にプッシュ通知</strong>
      <p class="rn-note" role="status"></p>
      ${btn('notify','通知を設定')}
      <p class="rn-push-error" role="alert"></p>
    </div>`:''}
    <p class="rn-topic"></p>
    ${letter.season?`<h4 class="rn-season">${letter.season}のおかえりミッション<br>${letter.mission}</h4>`:''}
    <p class="rn-activity">${plan.remote ? letter.remote : letter.action}</p>
    <div class="rn-row rn-game-head"><h4>おかえりの札</h4><span class="rn-score"></span></div>
    <p class="rn-prompt">${letter.prompt}</p>
    <div class="rn-choices" role="group" aria-label="自分の札を一枚選ぶ"></div>
    <p class="rn-guide" role="status"></p>
    <div class="rn-players"></div>
    <p class="rn-encore" hidden>${letter.encore}</p>
    <div class="rn-present"></div>
    <div class="rn-finish" hidden>${icon('seal')}<div><strong>おかえり！　全員で達成</strong><p></p></div></div>
    ${state.leader ? btn('reopen','日程の確定を解除','rn-link') : ''}
  </section>`;
}

// Keep untouched forms, rows, focus and open details in place across live snapshots.
function rows(list, items, build, refresh) {
  const previous = new Map([...list.children].map(row => [row.dataset.key,row]));
  for (const item of items) {
    let row = previous.get(item.id);
    if (!row) {
      row = document.createElement('div');
      row.dataset.key = item.id;
      row.innerHTML = build(item);
      list.append(row);
    }
    previous.delete(item.id);
    refresh(row,item);
  }
  for (const stale of previous.values()) stale.remove();
}

function showPeople(list, people, state, pending) {
  rows(list, people, person => `<bdi></bdi>${pending ?
    '<strong class="rn-code"></strong>'+btn('approve','承認','rn-gold')+btn('reject','拒否','rn-link') :
    '<span class="rn-attendance"></span>' + (person.id === state.me ? '<span>自分</span>' : state.leader ? btn('kick','除外','rn-link') : '')}`,
  (row,person) => {
    setText(row.querySelector('bdi'), person.name);
    if (pending) setText(row.querySelector('.rn-code'), person.code);
    else {
      const plan = state.fixed && state.proposals.find(item => item.id === state.fixed.proposal);
      setText(row.querySelector('.rn-attendance'),plan ? votes[plan.votes[person.id]] || '未回答' : '');
    }
    for (const control of row.querySelectorAll('button')) control.dataset.member = person.id;
  });
}

function showProposals(list, state, now) {
  rows(list, state.proposals, plan => proposal(plan,state), (row,plan) => {
    const author = state.members.find(m => m.id === plan.author);
    const vote = plan.votes[state.me];
    const yes = yesCount(plan);
    row.dataset.proposal = plan.id;
    setText(row.querySelector('.rn-when'),dateLabel(plan));
    setText(row.querySelector('.rn-place'),placeLabel(plan));
    const letter=seasonalLetter(plan.site,plan.date);
    setText(row.querySelector('.rn-topic'),[letter.season+'の札「'+letter.mission+'」',visitHint(plan)].filter(Boolean).join('　／　'));
    setText(row.querySelector('.rn-by'),(author ? author.name+' さんの提案' : '班の提案')+'　／　自分は'+(votes[vote] || '未回答'));
    for (const control of row.querySelectorAll('[data-vote]')) {
      if (control.dataset.vote === 'cancel') control.disabled = !vote;
      else control.setAttribute('aria-pressed', String(vote === control.dataset.vote));
    }
    setText(row.querySelector('.rn-total'), `参加可 ${yes}人 ・ 回答 ${Object.keys(plan.votes).length}/${state.members.length}`);
    rows(row.querySelector('.rn-voters div'), state.members, () => '<bdi></bdi><span></span>', (line,person) => {
      setText(line.querySelector('bdi'),person.name);
      setText(line.querySelector('span'),votes[plan.votes[person.id]] || '未回答');
    });
    const confirm = row.querySelector('[data-reunion=finalize]');
    if (confirm) {
      const past = starts(plan) <= now;
      confirm.disabled = past || yes < 2;
      setText(confirm,past ? '開始時刻を過ぎました' : 'この日時で確定');
    }
  });
}

function showRound(area, state) {
  const round = state.fixed;
  const plan = state.proposals.find(item => item.id === round.proposal);
  const letter = roundLetter(plan,state);
  const player = round.players.includes(state.me);
  const canPick = player && !round.revealed && !round.picked.includes(state.me);
  const canPresent = player && round.revealed && !round.reported.includes(state.me);
  const $ = selector => area.querySelector(selector);
  setText($('.rn-when'), dateLabel(plan));
  setText($('.rn-place'), placeLabel(plan));
  setText($('.rn-topic'), 'この日の話題　'+visitHint(plan));
  setText($('.rn-score'), round.revealed ? `発表 ${round.reported.length} / ${round.players.length}` :
    `選択 ${round.picked.length} / ${round.players.length}`);
  const choices = $('.rn-choices');
  if (canPick && !choices.childElementCount) {
    choices.innerHTML = letter.tokens.map((label,i) =>
      btn('pick',`<span aria-hidden="true">0${i+1}</span>${label}`,'',`data-pick="${i}"`)).join('');
  }
  if (!canPick) choices.replaceChildren();
  choices.hidden = !canPick;
  setText($('.rn-guide'), round.cleared ? 'みんなの札を並べて、もう一度眺めてみよう。' :
    !player ? '今回は見学です。参加者全員が選ぶと、札が一斉に開きます。' :
    canPick ? '集まったら、気になる札を1枚だけ選ぼう。一度選ぶと変更できません。' :
    !round.revealed ? '全員が選ぶまで、自分以外の札はひみつです。' :
    canPresent ? '札が開いたよ。選んだ理由を一言ずつ、仲間に話そう。' : '発表できたね。仲間の話に耳を傾けよう。');
  const players = state.members.filter(person => round.players.includes(person.id));
  rows($('.rn-players'), players, () => '<bdi></bdi><span></span><small></small>', (row, person) => {
    const self = person.id === state.me;
    const faceUp = round.picked.includes(person.id) && (self || round.revealed);
    row.classList.toggle('rn-open',faceUp);
    setText(row.querySelector('bdi'), person.name+(self?'（自分）':''));
    setText(row.querySelector('span'),faceUp ? letter.tokens[round.picks[person.id]] : round.picked.includes(person.id)?'札を伏せた':'選択中');
    setText(row.querySelector('small'),round.reported.includes(person.id) ? '✓ 発表済み' : '');
  });
  $('.rn-encore').hidden = !round.revealed;
  const present = $('.rn-present');
  if (canPresent && !present.childElementCount) present.innerHTML = btn('present','自分の発表を終えた','rn-gold');
  if (!canPresent) present.replaceChildren();
  $('.rn-finish').hidden = !round.cleared;
  if (round.cleared) setText($('.rn-finish p'), player ?
    '手帳に消印が届いたよ。絵はがきが未完成ならパズルを解こう。全員がこの画面を開いてから次の回へ。' : '仲間の発表がそろいました。');
  if (state.leader) setText($('[data-reunion=reopen]'),round.cleared?'次の回を始める':'日程の確定を解除');
}

export function mountReunion(host, {action}) {
  const $ = selector => host.querySelector(selector);
  const now = () => Date.now() + (model.skew || 0);
  let model, view, me, leader, roundKey, timer, qr, reminderTimer, requesting=false, disposed = false;
  const warning = message => {
    const error = $('.rn-error');
    setText(error,message);
    error.hidden = !message;
  };

  function invite() {
    const {state, url} = model;
    const active = state.inviteUntil > now();
    const nextURL = active ? url || '' : '';
    const pending = active ? state.pending || [] : [];
    setText($('.rn-until'), active ? dateTime.format(state.inviteUntil)+' まで' : '期限切れ');
    $('.rn-inbox').hidden = !pending.length;
    showPeople($('.rn-applicants'),pending,state,true);
    $('[data-reunion=copy]').hidden = !nextURL;
    clearTimeout(timer);
    if (active) timer = setTimeout(invite, Math.max(0,state.inviteUntil - now())+10);
    if (qr === nextURL) return;
    qr = nextURL;
    const image = $('.rn-code-image');
    $('.rn-copy-url').value = '';
    $('.rn-copy-url').hidden = true;
    setText($('.rn-copy-info'),'');
    image.textContent = nextURL ? 'QRを準備中…' : '招待を再発行してください。';
    if (!nextURL) return;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-label','再会班の招待QR');
    import('../dist/qr.js').then(({drawQR}) => drawQR(canvas,nextURL)).then(() => {
      if (qr === nextURL && host.contains(image) && state.inviteUntil > now()) image.replaceChildren(canvas);
    }).catch(() => {
      if (qr === nextURL && host.contains(image)) image.textContent = 'QRを読み込めません。リンクで招待できます。';
    });
  }

  async function copyInvite() {
    const url = qr;
    const field = $('.rn-copy-url');
    if (!url || model.state.inviteUntil <= now()) return invite();
    try {
      await navigator.clipboard.writeText(url);
      if (qr === url && host.contains(field)) setText($('.rn-copy-info'),'招待リンクをコピーしました。');
    } catch {
      if (qr !== url || !host.contains(field)) return;
      field.value = url;
      field.hidden = false;
      field.select();
      setText($('.rn-copy-info'),'リンクを長押ししてコピーしてください。');
    }
  }

  function previewPlan(){
    const form=$('.rn-suggest');
    const {site,date,remote}=form.elements;
    let preview='';
    if(date.value && date.validity.valid){
      const letter=seasonalLetter(Number(site.value),date.value);
      preview=letter.season+'の札「'+letter.mission+'」　'+(remote.value==='town'?letter.action:letter.remote);
    }
    setText($('.rn-preview'),preview);
  }

  function refreshReminder(){
    clearTimeout(reminderTimer);
    const box=$('.rn-remind');
    if(!box || disposed) return;
    const {state,online}=model;
    const plan=state.proposals.find(p=>p.id===state.fixed.proposal);
    const status=reminderStatus(starts(plan),now(),state.fixed.reminder,state.pushKey);
    setText(box.querySelector('.rn-note'),status.note);
    const button=box.querySelector('button');
    button.hidden=!status.mode;
    button.disabled=!online || requesting;
    button.setAttribute('aria-disabled',String(button.disabled || !!model.busy));
    setText(button,requesting?'設定中…':status.title);
    if(starts(plan)>now()) reminderTimer=setTimeout(refreshReminder,30000);
  }

  async function notify(){
    const {state,online}=model;
    if(!online || requesting) return;
    const round=state.fixed.id;
    const field=$('.rn-push-error');
    setText(field,'');
    if(state.fixed.reminder) return send('reminder',{round,subscription:null});
    requesting=true;
    refreshReminder();
    try{
      const subscription=await subscribeDevice(state.pushKey);
      if(disposed || !host.contains(field) || model.state?.fixed?.id!==round) return;
      if(!subscription) setText(field,'通知はオフです。使うときは端末の設定で許可してください。');
      else if(!model.online || model.busy) setText(field,'通信が戻ったら、もう一度設定してください。');
      else await send('reminder',{round,subscription});
    }catch{
      if(!disposed && host.contains(field)) setText(field,'この端末で通知を準備できませんでした。通知付き予定も使えます。');
    }finally{
      requesting=false;
      if(!disposed) refreshReminder();
    }
  }

  function members() {
    const {state} = model;
    const {fixed, proposals} = state;
    if (leader) invite();
    setText($('.rn-identity bdi'),state.name);
    setText($('.rn-count'),state.members.length+'人');
    setText($('.rn-expiry'),dateTime.format(state.expires)+'（日本時間）まで');
    showPeople($('.rn-roster'),state.members,state,false);
    const content = $('.rn-content');
    const key = fixed?.id ?? null;
    if (key !== roundKey) {
      roundKey = key;
      if (fixed) {
        const plan = proposals.find(item => item.id === fixed.proposal);
        content.innerHTML = game(plan,state);
      } else {
        content.innerHTML = planning();
        $('.rn-planner').open = proposals.length === 0;
        const suggested = shiftDate(todayJST(now()),14);
        const proposed = Math.min(state.expires - 60000, starts({date:suggested,time:'18:00'}));
        $('[name=date]').value = todayJST(proposed);
        $('[name=time]').value = new Date(proposed + 9*3600000).toISOString().slice(11,16);
        const form=$('.rn-suggest');
        form.addEventListener('change',previewPlan);
        form.addEventListener('input',previewPlan);
        mountSuggestions($('.rn-suggestions'),form,now,state.expires).then(()=>{
          if(!disposed && host.contains(form)) showProposals($('.rn-plans'),model.state,now());
        });
        previewPlan();
      }
    }
    if (fixed) {
      showRound(content,state);
      refreshReminder();
      $('[data-reunion=calendar]').disabled = !model.online;
    }
    else {
      $('[name=date]').min = todayJST(now());
      $('[name=date]').max = todayJST(state.expires - 1);
      showProposals($('.rn-plans'),state,now());
    }
  }

  function update(next) {
    if (disposed) return;
    model = next;
    const {mode, state, error, busy, online} = next;
    if (view !== mode || me !== state?.me || leader !== Boolean(state?.leader)) {
      clearTimeout(timer);
      view = mode; me = state?.me; leader = Boolean(state?.leader);
      qr = undefined; roundKey = undefined;
      let body;
      if (mode === 'idle' || mode === 'invite' || mode === 'new') body = entry(mode === 'invite',mode === 'new');
      else if (mode === 'waiting') body = `<div class="rn-row"><strong>承認待ち</strong><span class="rn-status"></span></div>
        <p><bdi></bdi>さんの確認コードを代表に伝えてください。</p>
        <div class="rn-row"><strong class="rn-code"></strong>${btn('withdraw','申請を取り下げる')}</div>`;
      else if (mode === 'member') body = memberView(leader);
      else if (mode === 'ended') body = `<p>再会班との接続が終了しました。</p>${btn('cancel','合宿後の画面へ戻る')}`;
      else body = '<p role="status">再会班を確認中…</p>';
      host.innerHTML = `<details class="rn-shell" ${mode === 'idle'?'':'open'}>
        <summary><span class="rn-emblem">${icon('people')}</span><span>また会おう、再会班<small></small></span>${icon('next')}</summary>
        <div class="rn-inner">${body}
          ${mode==='member' || mode==='waiting'?`<div class="rn-row">
            ${btn('switch','別の再会班に切り替える','rn-link')}
            ${btn('another','追加で再会班を作る','rn-link')}</div>`:''}
          <p class="rn-error" role="alert" hidden></p>${btn('retry','もう一度接続')}</div>
      </details>`;
      if (mode === 'member' && leader) $('.rn-invite').open = state.members.length === 1;
    }
    const switcher=$('[data-reunion=switch]');
    if(switcher) switcher.hidden=!next.other;
    const summary = {
      new:'新しい班を作ります。元の班にも戻れます',
      idle:'催しと旬から、次に会う日を決めよう',invite:'再会班への招待が届きました',
      loading:'確認中…',waiting:'代表の承認待ち',ended:'接続終了'
    };
    if (mode === 'member') {
      members();
      const stage = state.fixed ? state.fixed.cleared ? 'おかえり達成' : 'おかえりの札' : '日程を相談中';
      setText($('.rn-shell > summary small'),state.members.length+'人　／　'+stage);
    } else setText($('.rn-shell > summary small'), summary[mode]);
    if (mode === 'waiting') {
      setText($('bdi'),state.name);
      setText($('.rn-code'),state.code);
    }
    if ($('.rn-status')) setText($('.rn-status'),online?'接続済み':'通信を確認してください');
    warning(error);
    $('[data-reunion=retry]').hidden = !(mode === 'loading' && error || (mode === 'waiting' || mode === 'member') && !online);
    for (const control of host.querySelectorAll('[data-reunion]')) {
      control.setAttribute('aria-disabled',String(control.disabled || Boolean(busy)));
    }
  }

  async function send(type,data = {}) {
    if (disposed || model.busy) return;
    const shell = $('.rn-shell');
    try { await action(type,data); }
    catch {
      if (host.contains(shell)) warning('操作を完了できませんでした。接続を確認してください。');
    }
  }

  function submitForm(event) {
    event.preventDefault();
    event.stopPropagation();
    const form = event.target;
    const fields = new FormData(form);
    if (form.matches('.rn-invite-form')) return send('useInvite',{url:fields.get('link').trim()});
    if (form.matches('.rn-name')) {
      const name = fields.get('name').trim().normalize('NFC');
      if (!name || [...name].length > 12 || /[\p{C}<>]/u.test(name)) {
        const field = form.elements.namedItem('name');
        field.setCustomValidity('ニックネームは山かっこや制御文字を使わず、1〜12文字で入力してください。');
        field.reportValidity();
        field.oninput = () => field.setCustomValidity('');
        return;
      }
      return send(view === 'invite'?'apply':'create',{name});
    }
    if (!form.matches('.rn-suggest') || model.state.fixed) return;
    const plan = {site:Number(fields.get('site')), date:fields.get('date'), time:fields.get('time'), remote:fields.get('remote') === 'online'};
    if (!Number.isFinite(starts(plan)) || starts(plan) <= now() || starts(plan) >= model.state.expires) {
      warning('日本時間で、これから再会班の期限までの日時を選んでください。');
      return;
    }
    return send('suggest',plan);
  }

  function click(event) {
    const control = event.target.closest('button[data-reunion]');
    if (!control || !host.contains(control) || control.disabled || control.type === 'submit' || model.busy) return;
    const {reunion:type, member, vote, pick} = control.dataset;
    const {state} = model;
    if (type === 'notify') return notify();
    if (type === 'copy') return copyInvite();
    const name = control.parentElement.querySelector('bdi')?.textContent;
    const code = control.parentElement.querySelector('.rn-code')?.textContent;
    const questions = {
      approve:`確認コードは ${code} ですか？　${name} さんの参加を承認しますか？`,
      reject:`${name} さん（${code}）の参加申請を拒否しますか？`,
      kick:`${name} さんを班から除外し、この人の共有データを削除しますか？`,
      rotate:'前の招待と承認待ちの申請は無効になります。招待を再発行しますか？',
      leave:'自分の共有データを削除して退出しますか？　手帳と取り込み済みの予定は残ります。',
      close:'再会班の共有データを全員分削除し、解散しますか？　各自の手帳と取り込み済みの予定は残ります。',
      reopen:state?.fixed?.cleared?'全員が達成画面で消印を受け取りましたか？　次の回を始めると、今の札と達成画面は消えます。':'今回の確定とゲームの進行をリセットし、日程の相談に戻りますか？　取り込み済みの予定は残ります。'
    };
    if (questions[type] && !window.confirm(questions[type])) return;
    if (member) return send(type,{id:member});
    if (type === 'close') return send(type,{confirm:true});
    const id = control.closest('[data-proposal]')?.dataset.proposal;
    if (type === 'vote') return send(type,{id,vote:vote === 'cancel'?null:vote});
    if (type === 'retract' || type === 'finalize') return send(type,{id});
    if (type === 'pick') return send(type,{round:state.fixed.id,pick:Number(pick)});
    if (type === 'present' || type === 'reopen') return send(type,{round:state.fixed.id});
    return send(type);
  }

  host.addEventListener('click',click);
  host.addEventListener('submit',submitForm);
  return {update, dispose(){
    disposed = true;
    clearTimeout(timer);
    clearTimeout(reminderTimer);
    qr = undefined; model = null;
    host.removeEventListener('click',click);
    host.removeEventListener('submit',submitForm);
    host.replaceChildren();
  }};
}
