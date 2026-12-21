import { themes, stops } from './camp.mjs';
import { icon } from './icons.mjs';

// Only fixed copy and artwork are used in templates. Live text goes through textContent.
const button = (type, label, cls = '') =>
  `<button type="button" data-team="${type}" class="${cls}">${label}</button>`;
const clock = new Intl.DateTimeFormat('ja-JP', { hour:'2-digit', minute:'2-digit', timeZone:'Asia/Tokyo' });
const text = (element, value) => {
  const next = String(value ?? '');
  if (element.textContent !== next) element.textContent = next;
};
const title = label => `<div class="tp-title">${icon('people')}<strong>${label}</strong></div>`;
const badge = '<span class="tp-live"></span>';
const labels = [...stops.map(stop => stop.name), 'ヒロノット'];
const stamps = ['駅前','ウニーク','公園','拠点'].map(name => `<span>${name}</span>`);

function entry(invited) {
  const fields = `<form class="tp-form">
    <label>ニックネーム（1〜12文字）<input name="name" autocomplete="off" required placeholder="本名は使わないでください"></label>
    ${invited ? '' : `<label>チームのテーマ<select name="theme">
      ${themes.map((item,i) => `<option value="${i}">${item.name}</option>`).join('')}
    </select></label>`}
    <button type="submit" class="tp-primary" data-team="${invited ? 'apply' : 'create'}">${invited ? '参加を申請する' : 'チームを作って招待する'}</button>
  </form>
  <p class="tp-note">承認された仲間に、ニックネームと参加後の進み具合・印・発表状況が見えます。座標の共有は任意です。オフでも挑戦中の地点や現地印から訪問先が伝わります。共有データは解散時か、作成から12時間後に消えます。</p>`;
  if (invited) return `${title('チームへの招待')}<p>代表にニックネームと確認コードが届きます。申請後、画面のコードを代表に見せてください。</p>
    ${fields}${button('cancel','参加せずに戻る','tp-subtle')}`;
  return `<details class="tp-create"><summary>${title('QRでチームを作る')}${icon('next')}</summary>
    <p>代表がテーマを選んで仲間を招待。2人以上で課題に挑み、みんなで2地点以上の印を集めよう。</p>
    ${fields}</details>
    <p class="tp-note">招待を受けた人は、スマホのカメラで代表のQRを読み取ろう。</p>`;
}

function invitation() {
  return `<details class="tp-invite">
    <summary>招待QRを見せる<span class="tp-until"></span></summary>
    <div class="tp-qr">
      <div class="tp-image" role="status"></div>
      <div><p>参加する仲間のスマホでカメラを開き、QRを読み取ってもらおう。招待は10分間有効です。</p>
        ${button('rotate','QRを再発行','tp-outline')}
        <p class="tp-note">再発行すると、前のQRと承認待ちの申請が無効になります。</p></div>
    </div></details>
    <div class="tp-pending"><strong>参加申請</strong>
      <p class="tp-note">仲間の画面と確認コードが一致するか確かめてください。</p>
      <div class="tp-applicants"></div></div>`;
}

function team(leader) {
  return `<div class="tp-head">${title('<span class="tp-theme"></span>')}${badge}</div>
    ${leader ? invitation() : ''}
    <div class="tp-goals">
      <div class="tp-head"><strong class="tp-goal"></strong><span class="tp-score"></span></div>
      <div class="tp-covered">${stops.map(stop => `<span>${stop.name}</span>`).join('')}</div>
      <p class="tp-next" role="status"></p>
      <div class="tp-actions">${button('mission','ミッションへ ↓','tp-outline')}
        ${button('report','自分の発表を終えた','tp-primary')}${button('after','合宿後の約束へ','tp-primary')}</div>
    </div>
    <div class="tp-share">
      <div class="tp-head"><strong>位置共有 <span class="tp-sharing"></span></strong>
        ${button('share','位置を共有する','tp-outline')}</div>
      <p class="tp-note">オンにすると、この画面を表示中だけ最新のおおよその位置を送り、承認済みの仲間の地図に表示します。移動履歴は残りません。停止・画面移動・非表示・切断で共有を終了し、通信できない場合も最終更新から60秒以内に位置が消えます。</p>
      <p class="tp-unavailable tp-note" hidden>今は位置を共有できません。位置を使わずにミッションを進められます。</p>
    </div>
    <details class="tp-members" open><summary>仲間の進み具合<span class="tp-count"></span></summary>
      <div class="tp-list"></div>
    </details>
    <div class="tp-footer"><span class="tp-expiry"></span>
      ${leader ? button('close','チームを解散','tp-subtle') : button('leave','チームを退出','tp-subtle')}</div>`;
}

// Keep existing controls attached when a new snapshot arrives while someone is typing or tabbing.
function syncRows(list, people, make, render) {
  const old = new Map(Array.from(list.children, row => [row.dataset.peer, row]));
  for (const person of people) {
    let row = old.get(person.id);
    if (!row) {
      row = document.createElement('div');
      row.className = 'tp-row';
      row.dataset.peer = person.id;
      row.innerHTML = make(person);
      for (const btn of row.querySelectorAll('[data-team]')) btn.dataset.member = person.id;
      list.append(row);
    }
    old.delete(person.id);
    text(row.querySelector('bdi'), person.name);
    render(row, person);
  }
  for (const row of old.values()) row.remove();
}

function paintStamps(list, mask, label) {
  [...list.children].forEach((item,i) => {
    const collected = Boolean(mask & (1 << i));
    item.classList.toggle('tp-earned', collected);
    item.setAttribute('aria-label', `${labels[i]}の${label}、${collected ? '獲得済み' : '未獲得'}`);
  });
}

function showMembers(list, state, online) {
  syncRows(list, state.members, person => `
    <div class="tp-head">
      <strong><bdi></bdi>${person.id === state.me ? '（自分）' : ''}</strong>
      <span class="tp-presence"></span>
      ${state.leader && person.id !== state.me ? button('kick','除外','tp-subtle') : ''}
    </div>
    <div class="tp-record">
      <span class="tp-stage"></span>
      <div class="tp-marks">課題${stamps.slice(0,3).join('')}</div>
      <div class="tp-marks">現地印${stamps.join('')}</div>
    </div>`, (row, person) => {
      text(row.querySelector('.tp-presence'), !online ? '接続確認中' :
        !person.online ? 'オフライン' : person.location ? '位置共有中' : 'オンライン');
      const stage = person.stage === 3 ? '振り返り' : labels[person.stage] || '出発準備';
      text(row.querySelector('.tp-stage'), person.reported ? '✓ 発表済み' : stage);
      const [tasks, visits] = row.querySelectorAll('.tp-marks');
      paintStamps(tasks, person.done, '課題の印');
      paintStamps(visits, person.visits, '現地印');
    });
}

export function mountPanel(host, {action}) {
  const $ = selector => host.querySelector(selector);
  let model, view, who, leader, disposed = false, qrURL = '', expiry;

  function drawInvite() {
    const {state, url} = model;
    const valid = Number.isFinite(state.inviteUntil) && state.inviteUntil > Date.now()+(model.skew||0);
    const next = valid ? url || '' : '';
    text($('.tp-until'), valid ? clock.format(state.inviteUntil)+' まで（日本時間）' : '有効期限切れ');
    const requests = valid ? (state.pending || []) : [];
    $('.tp-pending').hidden = !requests.length;
    syncRows($('.tp-applicants'), requests, () =>
      `<bdi></bdi><strong class="tp-code"></strong>${button('approve','承認','tp-primary')}${button('reject','拒否','tp-subtle')}`,
      (row, person) => text(row.querySelector('.tp-code'), person.code));
    const image = $('.tp-image');
    if (next === qrURL && image.hasChildNodes()) return;
    clearTimeout(expiry);
    qrURL = next;
    if (valid) expiry = setTimeout(drawInvite, Math.max(0,state.inviteUntil - Date.now() - (model.skew||0)) + 10);
    if (!next) {
      image.textContent = valid ? 'QRを表示できません。' : '招待期限が切れました。';
      return;
    }
    image.textContent = 'QRを準備中…';
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-label','チームへの招待QR');
    import('../dist/qr.js').then(({drawQR}) => drawQR(canvas, next)).then(() => {
      if (qrURL === next && host.contains(image) && state.inviteUntil > Date.now()+(model.skew||0)) image.replaceChildren(canvas);
    }).catch(() => {
      if (qrURL === next && host.contains(image)) image.textContent = 'QRを読み込めません。通信を確認してください。';
    });
  }

  function active() {
    const {state, online, canShare, sharing} = model;
    const members = state.members;
    const self = members.find(person => person.id === state.me);
    const reports = members.filter(person => person.reported).length;
    const contributions = members.filter(person => person.done).length;
    text($('.tp-theme'), `${themes[state.theme].name}のチーム${leader ? '（代表）' : ''}`);
    if (leader) drawInvite();
    text($('.tp-goal'), state.cleared ? '全員でクリア！' : state.ready ? '発見を発表しよう' : 'みんなの協力印');
    text($('.tp-score'), `課題達成 ${contributions}人　発表 ${reports}人`);
    paintStamps($('.tp-covered'), state.covered, '協力印');
    text($('.tp-next'), state.cleared ? '合宿が終わってからも、町とのつながりを育てよう。' :
      !state.ready ? '2人以上で、全員が課題を1つ以上クリアしよう。チームで2地点以上を達成したら、発見を一人ずつ発表！' :
      self?.reported ? 'あなたの発表は完了。仲間の発見を聞こう。' : '町での発見を仲間に伝えたら、自分の発表を記録しよう。');
    $('[data-team=after]').hidden = !state.cleared;
    $('[data-team=mission]').hidden = state.cleared;
    $('[data-team=report]').hidden = !state.ready || !self || self.reported || state.cleared;
    const share = $('[data-team=share]');
    share.setAttribute('aria-pressed', String(sharing));
    text(share, sharing ? '共有を停止' : '位置を共有する');
    text($('.tp-sharing'), sharing ? 'オン' : 'オフ');
    share.disabled = !sharing && (!online || !canShare || model.busy);
    $('.tp-unavailable').hidden = sharing || (online && canShare);
    text($('.tp-count'), members.length+'人');
    showMembers($('.tp-list'), state, online);
    text($('.tp-expiry'), '日本時間 '+clock.format(state.expires)+' に自動解散');
  }

  function update(next) {
    if (disposed) return;
    model = next;
    const {mode, state, online, error, busy} = next;
    if (mode !== view || who !== state?.me || leader !== Boolean(state?.leader)) {
      clearTimeout(expiry);
      qrURL = '';
      view = mode;
      who = state?.me;
      leader = Boolean(state?.leader);
      let content;
      if (mode === 'idle' || mode === 'invite') content = entry(mode === 'invite');
      else if (mode === 'waiting') content = `<div class="tp-head">${title('代表の承認待ち')}${badge}</div>
        <p><bdi></bdi>さんの確認コードを代表に見せてください。</p>
        <div class="tp-head"><strong class="tp-code"></strong>${button('withdraw','申請を取り下げる','tp-outline')}</div>`;
      else if (mode === 'member') content = team(leader);
      else if (mode === 'ended') content = `${title('チームとの接続が終了しました')}${button('cancel','町巡りに戻る','tp-outline')}`;
      else content = '<p role="status">チームの状態を確認しています…</p>';
      host.innerHTML = `${content}<p class="tp-error" role="alert" hidden></p>${button('retry','もう一度接続','tp-outline')}`;
      if (mode === 'member' && leader) $('.tp-invite').open = state.members.length === 1;
    }
    if (mode === 'member') active();
    if (mode === 'waiting') {
      text($('bdi'), state.name);
      text($('.tp-code'), state.code);
    }
    if ($('.tp-live')) text($('.tp-live'), online ? '接続済み' : '通信が途切れました');
    text($('.tp-error'), error);
    $('.tp-error').hidden = !error;
    $('[data-team=retry]').hidden = !(mode === 'loading' && error || (mode === 'member' || mode === 'waiting') && !online);
    for (const btn of host.querySelectorAll('[data-team]:not([data-team=share])')) {
      btn.disabled = busy && !['mission','after'].includes(btn.dataset.team);
    }
  }

  function submit(event) {
    event.preventDefault();
    event.stopPropagation();
    if (disposed || model.busy || !['invite','idle'].includes(view)) return;
    const form = event.target;
    const field = form.elements.namedItem('name');
    const name = field.value.trim();
    if (!name || [...name].length > 12) {
      field.setCustomValidity('ニックネームを1〜12文字で入力してください。');
      field.reportValidity();
      field.oninput = () => field.setCustomValidity('');
      return;
    }
    if (view === 'idle') action('create', { name, theme:Number(form.elements.namedItem('theme').value) });
    else action('apply', {name});
  }

  function click(event) {
    const btn = event.target.closest('button[data-team]');
    if (disposed || !btn || btn.disabled || btn.type === 'submit' || !host.contains(btn)) return;
    const {team:type, member:id} = btn.dataset;
    const target = btn.closest('.tp-row')?.querySelector('bdi')?.textContent;
    const code = btn.closest('.tp-row')?.querySelector('.tp-code')?.textContent;
    const question = {
      approve:`相手の画面の確認コードは ${code} ですか？　${target} さんを承認すると、仲間の進捗と共有中の位置が見えるようになります。`,
      reject:`${target} さん（${code}）の参加申請を拒否しますか？`,
      kick:`${target} さんを除外し、この人のチーム内の共有データを消しますか？`,
      rotate:'前の招待QRと承認待ちの申請が無効になります。再発行しますか？',
      leave:'あなたのチーム内の共有データを削除して退出しますか？　この端末の手帳は残ります。',
      close:'全員の位置共有が止まり、チームの共有データがすべて消えます。解散しますか？　各自の手帳は残ります。'
    }[type];
    if (question && !window.confirm(question)) return;
    if (type === 'share') action(type, {enabled:!model.sharing});
    else if (id) action(type, {id});
    else action(type);
  }

  host.addEventListener('submit', submit);
  host.addEventListener('click', click);
  return {update, dispose() {
    disposed = true;
    clearTimeout(expiry);
    qrURL = '';
    model = null;
    host.removeEventListener('submit', submit);
    host.removeEventListener('click', click);
    host.replaceChildren();
  }};
}
