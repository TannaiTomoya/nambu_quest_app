import * as THREE from 'three';

const TAU = Math.PI * 2;
const { abs, sin, cos, min, max, floor } = Math;
const clamp = (v, lo, hi) => min(hi, max(lo, v));
const rand = n => (sin(n * 44.129 + 12.614) * 8323.123 % 1 + 1) % 1;
const missions = [
  { title: '海底の観察', task: '磯の生き物を観察しよう', sites: ['ホタテ', 'ヒトデ', 'ウニ'], positions: [3, 8, 2], duration: 35, band: .25, period: 2.7 },
  { title: '港の点検', task: '港を支える設備を点検しよう', sites: ['係留環', '支柱', '鎖', '護岸'], positions: [4, 10, 2, 8], duration: 40, band: .2, period: 2.35 },
  { title: '沈船の調査', task: '海底に眠る船の痕跡を調べよう', sites: ['錨', '船体', 'マスト', '舵輪', '船尾'], positions: [5, 12, 6, -1, 7], duration: 45, band: .155, period: 2.1 },
];

// Positions are game units. The camera and timing rules are shared by both renderers.
export function mountDive(host, { level = 1, sound = () => false, onFinish, onExit }) {
  const { title, task, sites, positions, duration, band, period } = missions[level - 1];
  const total = sites.length;
  const root = document.createElement('div');
  root.className = 'nq-dive';
  root.innerHTML = `
    <canvas class="nd-water" aria-hidden="true"></canvas>
    <canvas class="nd-model" aria-hidden="true"></canvas>
    <canvas class="nd-fx" aria-hidden="true"></canvas>
    <div class="nd-hud">
      <div><small>MISSION 0${level}</small><strong>${title}</strong></div>
      <div class="nd-spots"><small>調査地点</small><strong>0 / ${total}</strong></div>
      <div><small>スコア</small><strong class="nd-score">0</strong></div>
      <button type="button" class="nd-pause" aria-label="一時停止"><svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor"><rect x="3" y="2" width="4" height="14" rx="1"/><rect x="11" y="2" width="4" height="14" rx="1"/></svg></button>
    </div>
    <div class="nd-clock"><span>残り <b>${duration}</b> 秒</span><div><i></i></div></div>
    <div class="nd-controls">
      <div class="nd-timing" hidden><span><i></i></span><b></b></div>
      <div class="nd-guide" role="status"></div>
      <div class="nd-actions">
        <button type="button" aria-label="左へ歩く" class="nd-left">◀</button>
        <button type="button" aria-label="右へ歩く" class="nd-right">▶</button>
        <button type="button" class="nd-action" disabled>調査</button>
      </div>
    </div>
    <div class="nd-brief">
      <div class="nd-panel">
        <small>MISSION 0${level}　/　${duration} 秒・全${total}地点</small>
        <h2>${title}</h2>
        <p>${task}。</p>
        <ol>
          <li>◀ ▶ を長押しして光の柱まで歩く</li>
          <li>針が金色の帯に入ったら「調査」</li>
        </ol>
        <div class="nd-keys">キーボードは ← → で移動、スペースで調査</div>
        <button type="button" class="nd-go">調査を始める</button>
        <button type="button" class="nd-quit">潜水をやめる</button>
      </div>
    </div>`;
  host.append(root);
  const get = s => root.querySelector('.nd-' + s);
  const water = get('water').getContext('2d');
  const fx = get('fx').getContext('2d');
  const start = get('go'), scan = get('action'), pause = get('pause');
  const clock = get('clock b'), bar = get('clock i');
  const guide = get('guide'), timing = get('timing'), needle = get('timing b');
  const scoreText = get('score'), spots = get('spots strong');
  const abort = new AbortController();
  const listen = (node, event, fn) => node.addEventListener(event, fn, { signal: abort.signal });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let mode = 'brief', found = 0, combo = 0, best = 0, score = 0;
  let ready = false, sweep = 0, center = .5, lock = 0, arrived = 0, message = '', until = 0;
  let width, height, unit, floorY, ratio;
  let now = 0, remaining = duration, last = performance.now(), raf, soundContext;
  let x = 0, face = 1, step = 0, stride = 0, moving = 0, lastDirection = 1;
  let model;
  try { model = createDiver(get('model')); } catch { get('model').hidden = true; }
  listen(get('model'), 'webglcontextlost', event => {
    event.preventDefault();
    model?.dispose();
    model = null;
    get('model').hidden = true;
  });

  function layout() {
    width = max(1, root.clientWidth);
    height = max(1, root.clientHeight);
    unit = min(height * .152, width * .26);
    ratio = min(1.65, devicePixelRatio || 1, 1920 / max(width, height));
    floorY = height * (height < 500 ? .655 : .68);
    for (const ctx of [water, fx]) {
      ctx.canvas.width = Math.round(width * ratio);
      ctx.canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    model?.resize(width, height, ratio);
  }
  const resize = new ResizeObserver(layout);
  resize.observe(root);
  layout();

  function tone(hz, duration = .12, delay = 0) {
    if (!sound() || !soundContext) return;
    const o = soundContext.createOscillator(), gain = soundContext.createGain();
    const at = soundContext.currentTime + delay;
    o.frequency.value = hz;
    gain.gain.setValueAtTime(.001, at);
    gain.gain.exponentialRampToValueAtTime(.075, at + .015);
    gain.gain.exponentialRampToValueAtTime(.001, at + duration);
    o.connect(gain).connect(soundContext.destination);
    o.start(at);
    o.stop(at + duration);
  }

  const held = new Set();
  function changeMode(next) {
    held.clear();
    mode = next;
    root.dataset.mode = next;
    const playing = next === 'play';
    get('brief').hidden = playing || next === 'finish';
    get('controls').hidden = pause.hidden = !playing;
    if (playing) {
      pause.focus({ preventScroll: true });
      last = performance.now();
      try {
        if (sound() && !soundContext) soundContext = new AudioContext();
        soundContext?.resume().catch(() => {});
      } catch { /* sound is optional */ }
      tone(392);
      tone(523, .2, .11);
    } else if (next === 'pause') {
      get('panel h2').textContent = '一時停止';
      start.textContent = '調査を再開';
      start.focus({ preventScroll: true });
    }
  }
  const pauseGame = () => { if (mode === 'play') changeMode('pause'); };
  const finish = () => {
    score += floor(remaining) * 10;
    scoreText.textContent = score;
    changeMode('finish');
    showMessage(found === total ? '全地点の調査完了！' : '時間です。船に戻ろう', 1.15);
    tone(659, .28, .34);
  };
  function showMessage(label, seconds) {
    message = label;
    until = now + seconds;
  }
  function inspect() {
    if (mode !== 'play' || !ready || now < lock) return;
    const error = abs(sweep - center);
    if (error > band) {
      combo = 0;
      lock = now + .32;
      tone(131, .24);
      showMessage('もう一度！　金色を狙おう', .55);
      return;
    }
    const perfect = error < band * .35;
    combo++;
    best = max(best, combo);
    const gain = (perfect ? 150 : 100) + (combo - 1) * 25;
    score += gain;
    scoreText.textContent = score;
    spots.textContent = ++found + ' / ' + total;
    ready = false;
    scan.disabled = timing.hidden = true;
    scan.classList.remove('on-target');
    held.clear();
    tone(523);
    tone(659, .22, .08);
    tone(perfect ? 1047 : 784, .3, .19);
    if (found === total) return finish();
    showMessage((perfect ? 'ぴったり！' : '調査成功！') + '  +' + gain + (combo > 1 ? '　' + combo + ' 連続' : ''), 1);
  }
  listen(start, 'click', () => changeMode('play'));
  listen(get('quit'), 'click', () => { cleanup(); onExit(); });
  listen(pause, 'click', pauseGame);
  listen(document, 'visibilitychange', () => { if (document.hidden) pauseGame(); });
  listen(window, 'blur', pauseGame);
  listen(root, 'keydown', e => {
    if (e.key !== 'Tab') return;
    const first = mode === 'play' ? pause : start;
    const last = mode === 'play' ? (ready ? scan : get('right')) : get('quit');
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  listen(scan, 'click', inspect);
  for (const direction of [-1, 1]) {
    const button = get(direction < 0 ? 'left' : 'right');
    listen(button,'keydown', e => {
      if (e.key === 'Enter' && !ready) {
        held.add(direction);
        e.preventDefault();
      }
    });
    listen(button,'keyup', e => { if(e.key === 'Enter') held.delete(direction); });
    listen(button, 'pointerdown', e => {
      if (e.button || ready) return;
      button.setPointerCapture(e.pointerId);
      held.add(direction);
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      listen(button, event, () => held.delete(direction));
    }
    listen(button, 'contextmenu', e => e.preventDefault());
  }
  const keys = { ArrowLeft: -1, ArrowRight: 1, KeyA: -1, KeyD: 1 };
  listen(window, 'keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || mode !== 'play') return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      if (!e.repeat) pauseGame();
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) inspect();
    } else if (keys[e.code]) {
      e.preventDefault();
      if (!ready) held.add(keys[e.code]);
    }
  });
  listen(window, 'keyup', e => held.delete(keys[e.code]));
  changeMode('brief');
  start.focus({ preventScroll: true });

  function update(dt) {
    remaining = max(0, remaining - dt);
    const seconds = Math.ceil(remaining);
    if (+clock.textContent !== seconds) {
      clock.textContent = seconds;
      if (seconds <= 5) tone(246);
    }
    bar.style.transform = 'scaleX(' + remaining / duration + ')';
    if (!remaining) return finish();
    const target = positions[found];
    const direction = Number(held.has(1)) - Number(held.has(-1));
    moving = ready ? 0 : direction;
    if (moving) {
      lastDirection = moving;
      const sign = Math.sign(target - x);
      x = clamp(x + moving * dt * 2.3, -4, 16);
      if (abs(target - x) < .86 || Math.sign(target - x) !== sign) {
        x = target - sign * .86;
        ready = true;
        moving = 0;
        held.clear();
        center = [ .5, .65, .35, .54, .72 ][found];
        get('timing i').style.left = (center - band) * 100 + '%';
        get('timing i').style.width = band * 200 + '%';
        arrived = lock = now + .16;
        tone(440, .25);
      }
    }
    if (ready) {
      const phase = max(0, now - arrived) / period;
      sweep = 1 - abs(2 * (phase % 1) - 1);
      needle.style.left = sweep * 100 + '%';
    }
    scan.disabled = !ready;
    timing.hidden = !ready;
    scan.classList.toggle('on-target', ready && abs(sweep - center) <= band);
    const hint = ready ? '金色の帯で「調査」を押そう' :
      target > x ? '右へ歩く　▶ 長押し' : '◀ 長押し　左へ歩く';
    if (guide.textContent !== hint) guide.textContent = hint;
  }

  function frame(time) {
    const dt = clamp((time - last) / 1000, 0, .1);
    last = time;
    if (mode === 'pause') {
      raf = requestAnimationFrame(frame);
      return;
    }
    now += dt;
    if (mode === 'play') update(dt);
    if (mode === 'finish' && now >= until) {
      cleanup();
      onFinish({ score, found, total, combo: best, cleared: found === total });
      return;
    }
    const intro = mode === 'brief';
    const shortSide = height <= 500 && width > 480;
    const wide = shortSide || (width > 780 && width / height >= 1.07);
    const anchor = intro && wide ? (shortSide ? .215 : .26) : .5;
    const panelTop = intro && !wide ? get('panel').getBoundingClientRect().top : height;
    const foot = intro && !wide ? min(floorY, panelTop * .84) : floorY;
    const scale = intro ? (wide ? unit * 1.35 : max(unit * .5, min(unit * 1.2, foot / 2.7))) : unit;
    const cameraX = x + (.5 - anchor) * width / scale;
    const px = width * anchor;
    stride += (abs(moving) - stride) * min(1, dt * 10);
    face += (lastDirection - face) * min(1, dt * 8);
    step += stride * dt * 7.8;
    const t = reduced ? 0 : now;
    sea(water, width, height, foot, scale, cameraX, t, level);
    serviceLine(water, px, foot, scale, face, t);
    if (model) model.render(px, foot, scale, face, step, stride, t, ready);
    else paintedDiver(water, px, foot, scale, face, step, stride, t);
    fx.clearRect(0, 0, width, height);
    bubbles(fx, px, foot, scale, t);
    if (mode === 'play') marker(fx, width, foot, unit, positions[found] - x, sites[found], ready, t, level, found);
    if (now < until) label(fx, width / 2, height * .29, message, true);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  function cleanup() {
    if (mode === 'disposed') return;
    mode = 'disposed';
    cancelAnimationFrame(raf);
    abort.abort();
    resize.disconnect();
    soundContext?.close().catch(() => {});
    model?.dispose();
    root.remove();
  }
  return cleanup;
}

// The rig is articulated at the waist, shoulders, hips, knees and ankles.
// Orthographic projection keeps the diver's foot position aligned with the survey markers.
function createDiver(canvas) {
  const context = canvas.getContext('webgl2', { antialias:true, alpha:true, powerPreference:'low-power' });
  if (!context) { canvas.hidden = true; return null; }
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha:true, antialias:true });
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 40);
  camera.position.set(0, 0, 10);
  const group = (parent, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x,y,z);
    parent.add(g);
    return g;
  };
  const mannequin = group(scene);
  const torso = group(mannequin);
  const sphere = new THREE.SphereGeometry(1, 24, 18);
  const tube = new THREE.CylinderGeometry(1,1,1,24);
  const box = new THREE.BoxGeometry(1,1,1);
  function mesh(parent, geometry, material, x,y,z, sx=1, sy=1, sz=1) {
    const obj = new THREE.Mesh(geometry, material);
    obj.scale.set(sx,sy,sz);
    obj.position.set(x,y,z);
    parent.add(obj);
    return obj;
  }
  const oval = (p,m,...args) => mesh(p, sphere,m,...args);
  const cylinder = (p,m,x,y,z,r,h,d=r) => mesh(p,tube,m,x,y,z,r,h,d);
  const ring = (p,m,x,y,z,r,d) => mesh(p, new THREE.TorusGeometry(r,d,8,32),m,x,y,z);
  const paint = (color, shine = 18, specular = 0x383536) =>
    new THREE.MeshPhongMaterial({ color, shininess:shine, specular });
  const rubber = paint(0x162633);
  const canvasSuit = paint(0xe37939, 8, 0x202424);
  const leather = paint(0x784124);
  const bronze = paint(0xd1723b, 36, 0xa07d49);
  const copper = paint(0x9d451e, 28, 0x805635);
  const brass = paint(0xffbe52, 42, 0xffe2ba);
  const glass = paint(0x063c49, 80, 0x3e605b);
  const glow = new THREE.MeshBasicMaterial({ color:0xbbfff4 });
  const steel = paint(0x394955, 33, 0x7e9ba3);

  // Canvas suit, lead weights and breastplate
  oval(torso,canvasSuit,0,1.04,0,.32,.463,.246);
  cylinder(torso,leather,0,.89,0,.325,.097,.252);
  mesh(torso,box,brass,0,.89,.252,.124,.079,.035);
  for (const side of [-1,1]) {
    const strap = mesh(torso,box,leather,side*.173,1.135,.194,.07,.48,.048);
    strap.rotation.z = side*.105;
    mesh(torso,box,brass,side*.173,1.01,.222,.088,.052,.022);
    mesh(torso,box,steel,side*.29,.86,0,.095,.164,.21);
  }
  mesh(torso,box,steel,0,1.158,.216,.38,.22,.103);
  mesh(torso,box,rubber,0,1.158,.27,.29,.145,.012);
  for (let i=-1; i<=1; i++) mesh(torso,box,brass,i*.075,1.158,.28,.035,.091,.014);
  oval(torso,bronze,0,1.405,0,.442,.132,.337);
  cylinder(torso,copper,0,1.448,0,.339,.129);
  cylinder(torso,brass,0,1.468,0,.363,.051);

  // Spun copper helmet with bolted front viewport, twin side guards and crown.
  const head = group(torso,0,1.785,0);
  oval(head,bronze,0,0,0,.411,.406,.406);
  ring(head,brass,0,.019,0,.403,.014).rotation.x = Math.PI/2;
  ring(head,copper,0,0,.296,.248,.066);
  oval(head,glass,0,0,.327,.248,.248,.098);
  ring(head,brass,0,0,.369,.24,.028);
  ring(head,copper,0,0,.38,.214,.012);
  oval(head,glow,-.077,.084,.414,.071,.018,.008).rotation.z = .5;
  oval(head,glow,-.15,.04,.404,.017,.017,.006);
  for (let i=0; i<10; i++) {
    const a = TAU*i/10;
    oval(head, brass,.28*cos(a),.28*sin(a),.344,.021,.021,.021);
  }
  cylinder(head,copper,0,.389,0,.123,.064);
  cylinder(head,brass,0,.43,0,.106,.032);
  for (const side of [-1,1]) {
    const port = group(head,side*.357,.004,0);
    port.rotation.y = side*Math.PI/2;
    oval(port,glass,0,0,.025,.159,.159,.036);
    ring(port,copper,0,0,.019,.16,.042);
    ring(port,brass,0,0,.063,.146,.013);
    for (let k=-1; k<=1; k++) cylinder(port,brass,k*.068,0,.065,.01,.26);
    cylinder(port,brass,0,0,.068,.01,.28).rotation.z = Math.PI/2;
  }

  // Hose fitting. Its trailing service line is painted behind the rig.
  cylinder(head,brass,0,.153,-.374,.078,.142).rotation.x = -1.1;
  const joints = [-1,1].map(side => {
    const shoulder = group(torso,side*.324,1.285,0);
    oval(shoulder,canvasSuit,0,-.133,0,.122,.223,.132);
    cylinder(shoulder,leather,0,-.215,0,.118,.046);
    const elbow = group(shoulder,0,-.282,0);
    elbow.rotation.x = -.46;
    oval(elbow,canvasSuit,0,-.093,0,.108,.193,.105);
    cylinder(elbow,rubber,0,-.224,0,.095,.096);
    cylinder(elbow,brass,0,-.212,0,.1,.026);
    oval(elbow,leather,0,-.325,0,.095,.119,.092);
    oval(elbow,leather,-side*.082,-.285,.036,.046,.066,.042);
    const hip = group(mannequin,side*.164,.80,0);
    oval(hip,canvasSuit,0,-.15,0,.141,.254,.154);
    const knee = group(hip,0,-.327,0);
    oval(knee,leather,0,0,.063,.128,.115,.095);
    oval(knee,canvasSuit,0,-.13,0,.132,.192,.134);
    const ankle = group(knee,0,-.322,0);
    cylinder(ankle,leather,0,.055,0,.132,.208);
    cylinder(ankle,brass,0,.128,0,.14,.04);
    oval(ankle,leather,0,-.028,.058,.145,.115,.218);
    oval(ankle,steel,0,-.049,.168,.143,.091,.121);
    mesh(ankle,box,rubber,0,-.116,.065,.292,.066,.406);
    mesh(ankle,box,brass,0,-.09,.066,.294,.021,.407);
    return {side,shoulder,hip,knee,ankle};
  });

  scene.add(new THREE.HemisphereLight(0xc5f2ff,0x376073,1.45));
  const lamp = (color,power,x,y,z) => {
    const light = new THREE.DirectionalLight(color,power);
    light.position.set(x,y,z);
    scene.add(light);
  };
  lamp(0xffe0ad,2.45,-4,6,3);
  lamp(0x47f5ff,3,1,2,-3);
  lamp(0xff9f75,.9,3,.5,1);
  let width, height;
  return {
    resize(w,h,pixelRatio) {
      width = w; height = h;
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width, height, false);
    },
    render(px,foot,scale,face,step,stride,t,ready) {
      camera.left = -px/scale;
      camera.right = (width-px)/scale;
      camera.top = foot/scale;
      camera.bottom = (foot-height)/scale;
      camera.updateProjectionMatrix();
      mannequin.rotation.y = face*(.54+stride*.5);
      mannequin.position.y = -stride*.053*abs(sin(step));
      torso.position.y = .012*sin(t*2);
      torso.rotation.x = stride*.067;
      torso.rotation.z = .024*stride*cos(step);
      head.rotation.y = .19*face + .085*sin(t*1.3);
      head.rotation.x += ((ready ? .42 : .035)+.05*cos(t*2)-head.rotation.x)*.13;
      for (const {side,shoulder,hip,knee,ankle} of joints) {
        const beat = sin(step)*side*stride;
        hip.rotation.x = beat*.51;
        knee.rotation.x = .79*max(0,-side*cos(step))*stride;
        ankle.rotation.x = -hip.rotation.x - knee.rotation.x*.64;
        shoulder.rotation.x = -beat*.57 - .04;
        shoulder.rotation.z = side*(.228 + .05*sin(t*2));
      }
      renderer.render(scene,camera);
    },
    dispose() {
      const assets = new Set();
      scene.traverse(o => { if (o.isMesh) { assets.add(o.geometry); assets.add(o.material); } });
      for (const asset of assets) asset.dispose();
      renderer.dispose();
      if (!context.isContextLost()) renderer.forceContextLoss();
    },
  };
}

function oval(ctx,color,x,y,rx,ry,angle=0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x,y,rx,ry,angle,0,TAU);
  ctx.fill();
}
function stroke(ctx,color,width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}
function poly(ctx,color,...points) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i=0;i<points.length;i+=2) ctx.lineTo(points[i],points[i+1]);
  ctx.closePath();
  ctx.fill();
}

// Watercolour layers moving at different speeds give the eye a sense of distance.
function sea(ctx,w,h,floorY,u,x,t,level) {
  const top = ['#3bc4bf','#43b2b6','#417ba9'][level-1];
  const seaColor = ['#0b7280','#0e6276','#104868'][level-1];
  const bg = ctx.createLinearGradient(0,0,0,floorY);
  bg.addColorStop(0,top);
  bg.addColorStop(.51,seaColor);
  bg.addColorStop(1,'#043249');
  ctx.fillStyle = bg;
  ctx.fillRect(0,0,w,h);

  const sunX = w*.42 + u*.2*sin(t*.12);
  const sky = ctx.createRadialGradient(sunX,0,0,sunX,0,floorY);
  sky.addColorStop(0,'#f6ffcded');
  sky.addColorStop(.35,'#a7ffe845');
  sky.addColorStop(1,'#91ecff00');
  ctx.fillStyle = sky;
  ctx.fillRect(0,0,w,floorY);

  for (let i=0; i<32; ++i) {
    const base = (rand(i)-.5)*w*1.1+u*.1*sin(i*20+t*.3);
    const start = base+sunX;
    const end = start + base*.46 - u*1.1;
    const shaft = ctx.createLinearGradient(0,0,0,floorY);
    shaft.addColorStop(0,i%2 ? '#fffcd732' : '#d6fff61f');
    shaft.addColorStop(1,'#adfbff00');
    const wide = u*(.03+.35*rand(i+100));
    poly(ctx,shaft,start,0,start+wide,0,end+wide*2.4,floorY,end,floorY);
  }
  for (let i=0; i<100; ++i) {
    const y = rand(i*11)*.12;
    oval(ctx,'#d9fff946',rand(i*13)*w+u*.1*sin(t+i),y*floorY,u*rand(i*24)*.7,1+rand(i)*2,.052*sin(i+t*.6));
  }

  // Distinct distant skylines for each assignment.
  const half = w/u*.5;
  for (const k of [.22,.42]) {
    ctx.beginPath();
    ctx.moveTo(0,floorY);
    for (let i=-1; i<=floor(w/(.13*u))+2; i++) {
      const step = i+floor(x*k/.13);
      const high = .58+.37*sin(step*.29)+.44*sin(.11*step)+rand(step)*.19;
      ctx.lineTo((step*.13-x*k)*u,floorY-u*(high+.58-k));
    }
    ctx.lineTo(w,floorY);
    ctx.fillStyle = k<.3 ? '#103f5b44' : '#07334b6b';
    ctx.fill();
  }
  if (level === 2) {
    for (let i=-6;i<8;++i) {
      ctx.save();
      ctx.translate(w*.5+(i*2.43-x*.47)*u,floorY);
      ctx.scale(u,u);
      ctx.fillStyle = '#072f4173';
      ctx.fillRect(-.19,-9,.38,10);
      ctx.fillRect(-.24,-1.95,.48,.11);
      ctx.fillRect(-.24,-1.75,.48,.11);
      poly(ctx,'#07324a86',.18,-2,2.4,-4.2,2.4,-3.9,.18,-1.7);
      ctx.restore();
    }
  }
  if (level === 3) {
    ctx.save();
    ctx.translate(w*.5+(2.65-x*.4)*u,floorY-u*.42);
    ctx.scale(u,u); ctx.rotate(-.17);
    const hull = '#042138b5';
    poly(ctx,hull,-4.3,-1.7,-2.1,-1,-1.85,-1.15,.1,-.82,.3,-1.02,3,-1,3.8,-1.24,3,.53,-3,.5);
    ctx.fillStyle=hull;
    ctx.fillRect(-1.33,-1.62,1.98,.6);
    ctx.fillRect(-.88,-2.2,.38,.66);
    ctx.fillRect(1.32,-3.43,.08,2.6);
    ctx.fillRect(.79,-2.77,1.31,.067);
    ctx.beginPath(); ctx.moveTo(-3.3,-1.4); ctx.quadraticCurveTo(.3,-1.6,1.35,-3.3);
    ctx.lineTo(3.53,-1.16); stroke(ctx,hull,.024);
    for(let i=0;i<10;i++) oval(ctx,'#17607991',i*.56-2.74,-.62,.092,.092);
    ctx.restore();
  }

  // Schools of fish.
  for (let i=0; i<25; ++i) {
    const dir = i<15 ? 1 : -1;
    const n = (rand(i)*.5 + t*.034 - x*.03*dir + 20.1)%1;
    const sx = (dir===1 ? n : 1-n)*(w+u*2)-u;
    const sy = floorY*(.28+rand(i+28)*.25+(dir<0?.13:0)) + u*.038*sin(t*1.9+i);
    const scale = (.075+.13*rand(i+19))*u;
    const tint = dir<0?'#052533ad':'#054354ae';
    ctx.save(); ctx.translate(sx,sy); ctx.scale(scale*dir,scale);
    ctx.rotate(.12*cos(t+i));
    oval(ctx,tint,0,0,1,.29);
    const tail = -1.32+.172*cos(t*5+i);
    poly(ctx,tint,-.82,0,tail,-.37,tail+.1,0,tail,.37);
    poly(ctx,tint,-.34,-.2,-.5,-.51,.25,-.2);
    oval(ctx,'#9bded975',.53,-.079,.052,.052);
    ctx.restore();
  }

  const sand = ctx.createLinearGradient(0,floorY-u*.42,0,h);
  sand.addColorStop(0,'#135060');
  sand.addColorStop(.21,'#427677');
  sand.addColorStop(.55,'#0b3a4d');
  sand.addColorStop(1,'#031829');
  ctx.fillStyle = sand;
  ctx.fillRect(0,floorY-u*.37,w,h);
  // Pebbles and broken ripples across the seabed.
  for (let i=floor(x-half)-1; i<x+half+1; i++) {
    for (let k=0; k<22; k++) {
      const a = i*22+k;
      const xx = (i-x+rand(a))*u+w/2;
      const yy = (rand(a+173)*1.6-.35)*u+floorY;
      oval(ctx,k%2 ? '#00152b61' : '#b9e6bf4a',xx,yy,rand(a*6)*u*(k%3?.1:.39),rand(a+2)*u*.019,-.07*cos(k));
    }
  }

  // Kelp forests and basalt shelves in staggered layers.
  for (const k of [.67,.92,1.12]) {
    const offset = x*k;
    ctx.save();
    ctx.translate(w/2, floorY+u*(k>1?.98:k<.7?-.325:-.19));
    ctx.scale(u,u);
    for (let j=floor((offset-half)*1.25)-2; j<(offset+half)*1.25+2; ++j) {
      const a = j*3+k*145;
      const tx = j*.8-offset;
      const size = .065+.47*rand(a);
      const shade = k>1?'#03192a':k<.7?'#06364b':'#082a3b';
      if (rand(a+15)>.55) {
        for (let f=-2; f<=2; ++f) {
          const tilt = f*.16+sin(t*1.31+a+f*.25)*.1;
          const high = min(1.61,size*3.3)*(.35+rand(a+f))*(k>1?.63:1);
          const green = k>1?'#041e29':k<.7?'#054454':f%2?'#0a4146':'#196153';
          ctx.beginPath();
          ctx.moveTo(tx,0);
          ctx.bezierCurveTo(tx+tilt-.23,-high*.39,tx+tilt+.07,-high*.69,tx+tilt*1.27,-high);
          ctx.bezierCurveTo(tx+tilt+.21,-high*.64,tx+tilt-.14,-high*.41,tx+.065,0);
          ctx.fillStyle=green;ctx.fill();
          if(k===.92) stroke(ctx,'#4a996e8d',.009);
        }
      }
      poly(ctx,shade,tx-.65,.04,tx-.39,-size*.66,tx+.03,-size,tx+.34,-size*.52,tx+.52,.04);
      poly(ctx,k>1?'#052639':'#245b60',tx-.39,-size*.66,tx+.03,-size,tx+.34,-size*.52,tx+.1,-size*.75);
      if (k===.92 && rand(a+23)>.54) {
        ctx.beginPath();
        for(let p=0;p<6;p++) {
          const high=.09+rand(p+a)*.33;
          ctx.moveTo(tx,-size*.61);
          ctx.lineTo(tx+.045*(p-2.5),-size*.6-high);
          ctx.lineTo(tx+.08*(p-2.5),-size*.6-high-.07);
        }
        stroke(ctx,'#da8962',.029);
      }
    }
    ctx.restore();
  }
  const vignette = ctx.createRadialGradient(w/2,h*.48,u*.8,w/2,h*.48,max(w,h)*.68);
  vignette.addColorStop(0,'#00243400');
  vignette.addColorStop(1,'#01162acc');
  ctx.fillStyle = vignette;ctx.fillRect(0,0,w,h);
  for (let i=0;i<85;i++) {
    const drift = rand(i)*w+t*(4+rand(i)*6)-x*u*.5;
    oval(ctx,'#e4fff781',(drift%w+w)%w,(rand(i+90)*h-t*6+h*25)%h,rand(i)*1.54,rand(i)*1.8);
  }
}

function serviceLine(ctx,x,y,u,face,t) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(u,u);
  oval(ctx,'#00192677',0,0,.78,.11);
  oval(ctx,'#011a23a8',0,0,.49,.055);
  ctx.beginPath();
  ctx.moveTo(-face*.22,-1.9);
  ctx.bezierCurveTo(-1.95*face,-2.29,-.16*face+.15*sin(t),-2.96,-1.4*face,-4.75);
  ctx.lineTo(-1.48*face,-12);
  stroke(ctx,'#082530',.093);
  stroke(ctx,'#a46230',.048);
  stroke(ctx,'#edb464',.015);
  ctx.restore();
}

function bubbles(ctx,x,y,u,t) {
  ctx.save(); ctx.translate(x,y); ctx.scale(u,u);
  for(let i=0;i<14;i++) {
    const f=(rand(i)*3+t*.34)%1;
    const bx=.24+f*.3+.18*sin(i+f*9);
    const by=-2.07-f*4;
    const r=.017+rand(i+3)*.041;
    oval(ctx,'#b2fcff1f',bx,by,r,r);
    stroke(ctx,'#b2fcff82',.007);
    oval(ctx,'#faffffbc',bx-.28*r,by-.54*r,r*.29,r*.15,-.27);
  }
  ctx.restore();
}

function label(ctx,x,y,text,highlight=false) {
  ctx.save();
  ctx.font = highlight ? 'bold 17px system-ui, sans-serif' : 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width+28;
  ctx.beginPath();
  ctx.roundRect(x-w/2,y-16,w,32,16);
  ctx.fillStyle = highlight ? '#ffdf92' : '#002331ed';
  ctx.fill();
  stroke(ctx,'#ffdf928a',1);
  ctx.fillStyle = highlight ? '#043344' : '#ffe497';
  ctx.fillText(text,x,y+1);
  ctx.restore();
}

function marker(ctx,w,y,u,delta,name,ready,t,level,index) {
  const x = w*.5+delta*u;
  const sx = clamp(x,54,w-54);
  const off = sx!==x;
  const title = off ? (delta<0?'◀ ':'')+name+(delta>0?' ▶':'') : name;
  label(ctx,sx,y-u*1.39,title);
  if (off) return;
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(u,u);
  const light=ctx.createLinearGradient(0,0,0,-1.21);
  light.addColorStop(0,'#ffe485be');
  light.addColorStop(1,'#fffae500');
  poly(ctx,light,-.19,0,.19,0,.117,-1.21,-.117,-1.21);
  const r=.33+.034*sin(3.8*t);
  oval(ctx,'#ffdc6d77',0,0,r,.078);
  stroke(ctx,'#ffe48c',.017);
  oval(ctx,'#fff4b359',0,-.03,r*.84,.057);
  stroke(ctx,'#fffbde',.012);
  const glow = ready ? '#ffefcc' : '#ffd371';
  const bounce = -.74+.043*sin(2.8*t);
  poly(ctx,glow,-.09,bounce,0,bounce+.11,.09,bounce,0,bounce+.042);
  for(let i=0;i<7;++i) {
    const f=(rand(i)+t*.65)%1;
    oval(ctx,'#fffad2',rand(i+7)*.48-.24,-f,.012,.019);
  }
  ctx.translate(0,-.187);
  ctx.lineCap='round';
  if(level===1 && index===0) {
    for (let i=-3;i<=3;i++) {
      oval(ctx,i%2?'#f5b3a5':'#ffdbb4',sin(i*.41)*.125,-cos(i*.41)*.115,.062,.153,i*.41);
      stroke(ctx,'#a46150',.01);
    }
  } else if (level===1 && index===1) {
    ctx.beginPath();
    for(let i=0;i<10;i++) {
      const r=i%2?.084:.24;
      ctx.lineTo(r*sin(i*TAU/10),-r*cos(i*TAU/10));
    }
    ctx.closePath();
    ctx.fillStyle='#ff754d';
    ctx.fill();
    stroke(ctx,'#ffcf92',.02);
  } else if (level===1) {
    oval(ctx,'#332148',0,.05,.175,.119);
    ctx.beginPath();
    for (let i=0;i<23;i++) {
      ctx.moveTo(0,.059);ctx.lineTo(.243*cos(i*.16),-.21*sin(i*.16));
    }
    stroke(ctx,'#201631',.016);
  } else {
    oval(ctx,'#254448',0,0,.212,.212);
    stroke(ctx,'#ffe5a0',.026);
    ctx.beginPath();
    ctx.arc(0,-.109,.041,0,TAU);
    ctx.moveTo(0,-.069);ctx.lineTo(0,.132);
    ctx.moveTo(-.066,-.034);ctx.lineTo(.066,-.034);
    ctx.moveTo(-.13,.018); ctx.quadraticCurveTo(0,.239,.13,.018);
    stroke(ctx,'#ffc957',.035);
  }
  ctx.restore();
}

function paintedDiver(ctx,x,y,u,face,step,stride,t) {
  ctx.save(); ctx.translate(x,y); ctx.scale(u,u);
  if(face<0) ctx.scale(-1,1);
  for (const side of [-1,1]) {
    const dx = side*(.148+sin(step)*stride*.24);
    const dy = side*cos(step)*stride;
    ctx.beginPath();ctx.moveTo(side*.135,-.82);ctx.lineTo(dx,-.18-min(0,dy)*-.097);
    stroke(ctx,'#c97639',.249);
    oval(ctx,'#693e2d',dx+.04,-.125-max(0,dy)*.097,.19,.125);
    oval(ctx,'#0a1b22',dx+.04,-.049-max(0,dy)*.097,.21,.052);
  }
  ctx.translate(0,sin(t*2)*.014);
  oval(ctx,'#ee9245',0,-1.05,.34,.412);
  ctx.fillStyle='#683c27';ctx.fillRect(-.32,-.946,.64,.106);
  ctx.fillStyle='#394c53';ctx.fillRect(-.149,-1.33,.353,.28);
  for(const side of [-1,1]) {
    const ax=side*(.417-.17*sin(step)*stride);
    ctx.beginPath();ctx.moveTo(side*.279,-1.295);ctx.lineTo(ax,-.753);
    stroke(ctx,'#df7531',.196);
    oval(ctx,'#502921',ax,-.717,.107,.126);
  }
  oval(ctx,'#c48241',0,-1.413,.438,.157);
  const metal=ctx.createRadialGradient(-.19,-2.05,0,0,-1.8,.475);
  metal.addColorStop(0,'#ffee9e'); metal.addColorStop(.42,'#da843c'); metal.addColorStop(1,'#702d1a');
  oval(ctx,metal,0,-1.79,.427,.427);stroke(ctx,'#f6c06b',.027);
  oval(ctx,'#122e40',-.348,-1.769,.087,.158);stroke(ctx,'#edac59',.037);
  oval(ctx,'#0c3642',.13,-1.78,.227,.249);stroke(ctx,'#ffc468',.065);
  oval(ctx,'#aefde6',.057,-1.885,.075,.022,-.53);
  for(let i=0;i<9;i++) oval(ctx,'#714827',.13+.226*sin(i*TAU/9),-1.78+.249*cos(i*TAU/9),.012,.012);
  ctx.restore();
}
