// Rotating puzzle tiles, with clockwise ports N E S W. Fictional, not a training procedure.
export const plan = [[3,1],[3,1],[3,2],[1,2],[3,1],[0,3],[0,1],[3,1],[3,1]];
export function trace(tiles){
  let pos=0, input=3;
  const lit=new Set();
  while(!lit.has(pos) && tiles[pos].includes(input)) {
    lit.add(pos);
    const output = tiles[pos].find(port=>port!==input);
    if(pos===8 && output===1) return {lit,solved:true};
    const col=pos%3;
    if((col===0 && output===3)||(col===2 && output===1)) break;
    pos += [-3,1,3,-1][output];
    if(pos<0 || pos>8) break;
    input=(output+2)%4;
  }
  return {lit,solved:false};
}
export const turn=ports=>ports.map(p=>(p+1)%4);
function tile(ports,flow){
  const ends=[[50,-1],[101,50],[50,101],[-1,50]];
  const [a,b]=ports;
  const path=`M${ends[a]} Q50 50 ${ends[b]}`;
  return `<svg viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="10" cy="10" r="3"/><circle cx="90" cy="90" r="3"/>
    <g fill="none"><path d="${path}" stroke="#001927" stroke-width="31"/>
    <path d="${path}" stroke="#b77c47" stroke-width="26"/>
    <path d="${path}" stroke="${flow?'#62eee5':'#263a46'}" stroke-width="15"/>
    <path d="${path}" stroke="${flow?'white':'#63828c'}" stroke-dasharray="4 11" stroke-width="4"/></g>
    ${ports.map(p=>`<g transform="rotate(${p*90} 50 50)"><path fill="#e1a766" d="M32 3h36v9H32z"/><path fill="#ffe0a0" d="M32 6h36v2H32z"/></g>`).join('')}
  </svg>`;
}
export function startHose(host, chime){
  const tiles=plan.map(ports=>ports.map(p=>(p+1)%4));
  for(let i=0;i<9;i++){
    const turns=Math.floor(Math.random()*4);
    for(let j=0;j<turns;j++)tiles[i]=turn(tiles[i]);
  }
  // Ensure a disconnected start and at least one curved section to solve.
  tiles[0]=[0,2]; tiles[2]=[0,1];
  let moves=0;
  host.innerHTML=`<div class="hose-label">入口・船上のポンプ</div>
     <div class="hoses">${tiles.map(()=>'<button type="button" class="hose"></button>').join('')}</div>
     <div class="hose-label end">→ 六号のヘルメット</div>
     <div role="status" class="hose-status"></div>`;
  const buttons=[...host.querySelectorAll('button')];
  function draw(){
    const {lit,solved}=trace(tiles);
    const names=['上','右','下','左'];
    buttons.forEach((button,i)=>{
      button.innerHTML=tile(tiles[i],lit.has(i));
      button.setAttribute('aria-label',`${Math.floor(i/3)+1}行${1+i%3}列　${tiles[i].map(n=>names[n]).join('と')} ${lit.has(i)?'通気中':''}　右に回す`);
      button.disabled=solved;
    });
    host.querySelector('.hose-status').textContent=solved ? `${moves}手で開通！「六号、空気が届いたよ」` : `${moves} 手　／　空気が通ったマス ${lit.size}`;
    if(moves) chime(solved?960:lit.size?520:250);
  }
  buttons.forEach((button,i)=>button.onclick=()=>{
    tiles[i]=turn(tiles[i]); moves++; draw();
  });
  draw();
}
