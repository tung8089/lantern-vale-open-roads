// Lantern Vale — Open Roads: a complete open-world game in one canvas.
// Cross a living valley on foot or by car: follow the golden route on the
// map, visit five landmarks, recover their sun shards, and relight the
// great beacon at the heart of the vale.
const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const W = 1280, H = 720, WORLD = { w: 3800, h: 2600 };
const params = new URLSearchParams(location.search);
const seed = (+params.get('seed') || 20261224) >>> 0;
let rngState = seed;
const rnd = () => (rngState = (rngState * 1664525 + 1013904223) >>> 0) / 4294967296;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- world data: landmarks, roads, nature ----------
const LANDMARKS = [
  { id: 'village', name: 'Sun Village', x: 720, y: 1520, icon: '⌂' },
  { id: 'windmill', name: 'Windmill Hill', x: 1420, y: 640, icon: '✦' },
  { id: 'shrine', name: 'Pine Shrine', x: 2620, y: 560, icon: '⛩' },
  { id: 'dock', name: 'Lake Dock', x: 2920, y: 1680, icon: '⚓' },
  { id: 'lighthouse', name: 'East Lighthouse', x: 3420, y: 760, icon: '♜' },
  { id: 'beacon', name: 'Great Beacon', x: 1900, y: 1320, icon: '◆' },
];
const ROADS = [
  [[720,1520],[1150,1400],[1600,1340],[1900,1320],[2300,1320],[2920,1500],[2920,1680]],
  [[720,1520],[980,1120],[1420,640]],
  [[1420,640],[1900,900],[1900,1320]],
  [[1900,1320],[2250,950],[2620,560]],
  [[2620,560],[3050,620],[3420,760]],
  [[2920,1680],[3250,1250],[3420,760]],
  [[720,1520],[720,2050],[1500,2200],[2400,2150],[2920,1680]],
];
const HOUSES = [];
for (let i = 0; i < 9; i++) HOUSES.push({ x: 420 + (i % 3) * 185 + rnd() * 30, y: 1240 + Math.floor(i / 3) * 195 + rnd() * 24, c: ['#e4572e','#f2a541','#4f86c6','#c65d8f','#5da85f'][i % 5], s: 0.9 + rnd() * 0.35 });
const TREES = [], FLOWERS = [], ROCKS = [], GRASS = [];
for (let i = 0; i < 300; i++) { const x = 80 + rnd() * 3640, y = 80 + rnd() * 2440;
  if (Math.abs(x - 2100) < 130 || Math.hypot((x-3150)/520,(y-1850)/360) < 1) continue;
  if (LANDMARKS.some(l => Math.hypot(x-l.x, y-l.y) < 230)) continue;
  if (x>330&&x<1120&&y>1120&&y<1980&&rnd()<0.75) continue;
  TREES.push({ x, y, s: 0.5 + rnd() * 0.65, pine: y < 1050 || rnd() < 0.35 }); }
for (let i = 0; i < 900; i++) FLOWERS.push({ x: rnd()*WORLD.w, y: rnd()*WORLD.h, c: ['#fff','#ffd166','#ff8fab','#c77dff'][i%4] });
for (let i = 0; i < 120; i++) ROCKS.push({ x: rnd()*WORLD.w, y: rnd()*WORLD.h, s: 8+rnd()*22 });
for (let i = 0; i < 90; i++) GRASS.push({ x: rnd()*WORLD.w, y: rnd()*WORLD.h, r: 90+rnd()*220, c: i%2 ? 'rgba(255,255,190,.10)' : 'rgba(30,110,50,.12)' });
const NPCS = [
  { name:'Mira the baker', x:1040, y:1450, c:'#e4572e', line:'Mira: “The beacon went dark at dawn. Five sun shards, friend — the map shows the way!”', t:rnd()*9 },
  { name:'Old Tomas', x:600, y:1810, c:'#4f86c6', line:'Tomas: “Take my red car by the well. E to hop in — the east road crosses the bridge.”', t:rnd()*9 },
  { name:'Fisher Ana', x:2880, y:1620, c:'#2a9d8f', line:'Ana: “A shard glints at the end of my dock. Mind the lake, it is deeper than it looks.”', t:rnd()*9 },
  { name:'Keeper Wren', x:2580, y:620, c:'#7b5ea7', line:'Wren: “The shrine shard wakes for travellers who arrive on foot or by wheel alike.”', t:rnd()*9 },
];
const SHEEP = Array.from({length:14},(_,i)=>({x:900+rnd()*1800,y:1750+rnd()*550,t:rnd()*9,s:0.8+rnd()*0.4}));

// ---------- game state ----------
const state = {};
function reset() {
  Object.assign(state, {
    mode:'play', time:0, started:performance.now(), won:false, grade:'', mapOpen:false,
    player:{x:860,y:1640,vx:0,vy:0,face:1,walk:0,inCar:false},
    car:{x:990,y:1670,angle:-0.15,speed:0},
    shards: LANDMARKS.slice(0,5).map(l=>({x:l.x+(l.id==='village'?210:60),y:l.y+(l.id==='village'?30:-70),place:l.name,got:false,bob:rnd()*6})),
    toast:'', toastUntil:0, particles:[], waypoint:null, muted:false, visited:new Set(['Sun Village']),
  });
}
reset();
const keys = {};
let audio = null;
function beep(f, d=0.12, type='sine', g=0.05) {
  if (state.muted) return;
  try { audio = audio || new (window.AudioContext||window.webkitAudioContext)();
    const o=audio.createOscillator(), gn=audio.createGain(); o.type=type; o.frequency.value=f;
    gn.gain.setValueAtTime(g,audio.currentTime); gn.gain.exponentialRampToValueAtTime(0.001,audio.currentTime+d);
    o.connect(gn).connect(audio.destination); o.start(); o.stop(audio.currentTime+d); } catch(e) {}
}
function toast(msg, secs=4.5){ state.toast=msg; state.toastUntil=state.time+secs; }
function burst(x,y,c,n=26){ for(let i=0;i<n;i++){const a=rnd()*6.28,s=40+rnd()*160;
  state.particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-60,life:0.9,c,r:2+rnd()*4});} }
const gotCount = () => state.shards.filter(s=>s.got).length;
function objective(){
  const next = state.shards.find(s=>!s.got);
  if (next) return { x:next.x, y:next.y, label:`Recover the sun shard at ${next.place}` };
  const b = LANDMARKS[5]; return { x:b.x, y:b.y, label:'Carry all 5 shards to the Great Beacon!' };
}
function blocked(x,y){
  if (x<50||y<50||x>WORLD.w-50||y>WORLD.h-50) return true;
  if (x>2020&&x<2180&&!(y>1235&&y<1405)) return true;                    // river, bridge gap
  if (Math.hypot((x-3150)/500,(y-1850)/340)<1) return true;              // lake
  for (const h of HOUSES) if (Math.abs(x-h.x)<62*h.s&&Math.abs(y-h.y)<48*h.s) return true;
  return false;
}
function tryMove(o,nx,ny){ const stuck=blocked(o.x,o.y); if(stuck||!blocked(nx,o.y))o.x=nx; if(stuck||!blocked(o.x,ny))o.y=ny; }

// ---------- input ----------
addEventListener('keydown',e=>{
  keys[e.key.toLowerCase()]=true;
  if (e.key.toLowerCase()==='m') state.mapOpen=!state.mapOpen;
  if (e.key.toLowerCase()==='r') { reset(); toast('A new morning in Lantern Vale.'); }
  if (e.key.toLowerCase()==='e') interact();
  if (['arrowup','arrowdown','arrowleft','arrowright',' '].includes(e.key.toLowerCase())) e.preventDefault();
});
addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
cv.addEventListener('pointerdown',e=>{
  const r=cv.getBoundingClientRect(), cam=camera();
  const x=cam.x+(e.clientX-r.left)/r.width*W, y=cam.y+(e.clientY-r.top)/r.height*H;
  if (!state.player.inCar) { state.waypoint={x,y}; toast('Route marked — walking there. WASD to take over.',2.5); }
});
function interact(){
  const p=state.player;
  if (p.inCar){ p.inCar=false; p.x=state.car.x+46; p.y=state.car.y+20; toast('On foot again. The vale smells of pine and bread.'); beep(330); return; }
  if (dist(p,state.car)<95){ p.inCar=true; state.waypoint=null; toast('Driving! WASD / arrows to steer, E to hop out.'); beep(520,.15,'triangle'); return; }
  const npc=NPCS.find(n=>dist(p,n)<95);
  if (npc){ toast(npc.line,6); beep(660,.1,'triangle'); return; }
  toast('Nothing to use here — follow the golden route.',2.5);
}

// ---------- update ----------
function camera(){
  const p=state.player.inCar?state.car:state.player;
  return { x:clamp(p.x-W/2,0,WORLD.w-W), y:clamp(p.y-H/2,0,WORLD.h-H) };
}
function update(dt){
  if (state.won) return;
  state.time+=dt;
  const p=state.player, car=state.car;
  let dx=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0);
  let dy=(keys.s||keys.arrowdown?1:0)-(keys.w||keys.arrowup?1:0);
  if (dx||dy) state.waypoint=null;
  if (p.inCar){
    const throttle=dy!==0?-dy:(keys.w?1:0), steer=dx;
    // W/up drives forward along the car heading; S/down reverses.
    const fwd=(keys.w||keys.arrowup?1:0)-(keys.s||keys.arrowdown?1:0);
    car.speed=lerp(car.speed,fwd*560,1-Math.pow(0.02,dt));
    if (Math.abs(car.speed)>8) car.angle+=steer*1.9*dt*Math.sign(car.speed);
    const nx=car.x+Math.cos(car.angle)*car.speed*dt, ny=car.y+Math.sin(car.angle)*car.speed*dt;
    const ox=car.x,oy=car.y; tryMove(car,nx,ny);
    if (Math.abs(car.x-ox)+Math.abs(car.y-oy)<Math.abs(car.speed)*dt*0.25) car.speed*=0.4;
    p.x=car.x; p.y=car.y;
    if (Math.abs(car.speed)>240 && rnd()<0.5) state.particles.push({x:car.x-Math.cos(car.angle)*40,y:car.y-Math.sin(car.angle)*40+12,vx:-car.speed*0.15,vy:-20,life:.5,c:'rgba(240,230,200,.8)',r:5});
  } else {
    if (!dx&&!dy&&state.waypoint){ const d=dist(p,state.waypoint);
      if (d<26) state.waypoint=null; else { dx=(state.waypoint.x-p.x)/d; dy=(state.waypoint.y-p.y)/d; } }
    const sp=(keys.shift?430:265), m=Math.hypot(dx,dy)||1;
    if (dx||dy){ tryMove(p,p.x+dx/m*sp*dt,p.y+dy/m*sp*dt); p.face=dx<0?-1:dx>0?1:p.face; p.walk+=dt*11; }
  }
  for (const n of NPCS){ n.t+=dt; n.x+=Math.sin(n.t*0.6)*14*dt; n.y+=Math.cos(n.t*0.45)*10*dt; }
  for (const s of SHEEP){ s.t+=dt; s.x+=Math.sin(s.t*0.35)*22*dt; s.y+=Math.cos(s.t*0.28)*14*dt; }
  for (const l of LANDMARKS) if (dist(p,l)<260&&!state.visited.has(l.name)){
    state.visited.add(l.name); toast(`✦ Discovered ${l.name}  (${state.visited.size}/6 landmarks)`,4); beep(784,.18,'triangle'); }
  for (const s of state.shards) if (!s.got&&dist(p,s)<72){
    s.got=true; burst(s.x,s.y,'#ffd166',34); beep(880,.2,'triangle',.07); setTimeout(()=>beep(1318,.25,'triangle',.06),110);
    toast(gotCount()===5?'☀ All 5 sun shards recovered! To the Great Beacon — centre of the map!':
      `☀ Sun shard recovered at ${s.place}!  ${gotCount()} / 5`,5); }
  const b=LANDMARKS[5];
  if (gotCount()===5&&dist(p,b)<120) win();
  state.particles=state.particles.filter(q=>(q.life-=dt)>0);
  for (const q of state.particles){ q.x+=q.vx*dt; q.y+=q.vy*dt; q.vy+=130*dt; }
}
function win(){
  state.won=true; const t=state.time;
  state.grade=t<240?'S':t<360?'A':t<540?'B':'C';
  burst(LANDMARKS[5].x,LANDMARKS[5].y-120,'#ffd166',90); burst(LANDMARKS[5].x,LANDMARKS[5].y-120,'#ff8fab',60);
  [523,659,784,1046].forEach((f,i)=>setTimeout(()=>beep(f,.35,'triangle',.07),i*140));
}

// ---------- drawing helpers ----------
function rr(x,y,w,h,r){ ctx.beginPath(); ctx.roundRect(x,y,w,h,r); }
function panel(x,y,w,h,fill='rgba(20,42,30,.82)'){ rr(x,y,w,h,16); ctx.fillStyle=fill; ctx.fill();
  ctx.strokeStyle='rgba(255,225,160,.65)'; ctx.lineWidth=2; ctx.stroke(); }
function text(s,x,y,size=20,c='#fff',align='left',bold=true){ ctx.font=`${bold?'700 ':''}${size}px system-ui,sans-serif`;
  ctx.textAlign=align; ctx.fillStyle=c; ctx.fillText(s,x,y); }
function shadowText(s,x,y,size,c,align='center'){ ctx.font=`800 ${size}px system-ui,sans-serif`; ctx.textAlign=align;
  ctx.fillStyle='rgba(20,40,25,.75)'; ctx.fillText(s,x+2,y+3); ctx.fillStyle=c; ctx.fillText(s,x,y); }

function drawWorld(cam){
  const g=ctx.createLinearGradient(0,0,0,H); g.addColorStop(0,'#9ede7e'); g.addColorStop(1,'#6fbf5e');
  ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
  ctx.save(); ctx.translate(-cam.x,-cam.y);
  for (const q of GRASS){ ctx.fillStyle=q.c; ctx.beginPath(); ctx.ellipse(q.x,q.y,q.r,q.r*0.55,0,0,7); ctx.fill(); }
  // lake + river
  ctx.fillStyle='#4fb3d9'; ctx.beginPath(); ctx.ellipse(3150,1850,500,340,0,0,7); ctx.fill();
  ctx.fillStyle='#79cdea'; ctx.beginPath(); ctx.ellipse(3080,1780,360,220,-0.3,0,7); ctx.fill();
  ctx.fillStyle='#4fb3d9'; ctx.fillRect(2020,0,160,WORLD.h);
  ctx.strokeStyle='rgba(255,255,255,.5)'; ctx.lineWidth=3;
  for(let y=60;y<WORLD.h;y+=130){ ctx.beginPath(); ctx.moveTo(2050,y); ctx.quadraticCurveTo(2100,y+26,2150,y); ctx.stroke(); }
  // roads
  for (const road of ROADS){ ctx.lineJoin='round'; ctx.lineCap='round';
    ctx.strokeStyle='#c9a86a'; ctx.lineWidth=54; path(road); ctx.stroke();
    ctx.strokeStyle='#e6cf9a'; ctx.lineWidth=42; path(road); ctx.stroke();
    ctx.strokeStyle='rgba(150,115,60,.55)'; ctx.lineWidth=3; ctx.setLineDash([18,22]); path(road); ctx.stroke(); ctx.setLineDash([]); }
  // bridge
  ctx.fillStyle='#a9743f'; ctx.fillRect(1995,1240,210,160);
  ctx.fillStyle='#c68b4e'; for(let x=2005;x<2195;x+=24) ctx.fillRect(x,1246,16,148);
  ctx.fillStyle='#8a5a30'; ctx.fillRect(1995,1232,210,14); ctx.fillRect(1995,1394,210,14);
  // golden route to objective
  const o=objective(), p=state.player;
  ctx.strokeStyle='rgba(255,190,40,.95)'; ctx.lineWidth=6; ctx.setLineDash([4,20]); ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(p.x,p.y); ctx.lineTo(o.x,o.y); ctx.stroke(); ctx.setLineDash([]);
  const pulse=1+Math.sin(state.time*4)*0.18;
  ctx.strokeStyle='#ffbe28'; ctx.lineWidth=5; ctx.beginPath(); ctx.arc(o.x,o.y,44*pulse,0,7); ctx.stroke();
  shadowText('▼',o.x,o.y-58-Math.sin(state.time*4)*7,34,'#ffcf3f');
  for (const f of FLOWERS){ ctx.fillStyle=f.c; ctx.beginPath(); ctx.arc(f.x,f.y,3.2,0,7); ctx.fill(); }
  for (const r of ROCKS){ ctx.fillStyle='#9aa3a0'; ctx.beginPath(); ctx.ellipse(r.x,r.y,r.s,r.s*0.65,0,0,7); ctx.fill();
    ctx.fillStyle='#bcc4c0'; ctx.beginPath(); ctx.ellipse(r.x-r.s*0.25,r.y-r.s*0.25,r.s*0.55,r.s*0.35,0,0,7); ctx.fill(); }
  // dock
  ctx.fillStyle='#a9743f'; ctx.fillRect(2840,1648,190,34);
  ctx.fillStyle='#8a5a30'; for(let x=2850;x<3020;x+=26) ctx.fillRect(x,1648,7,34);
  drawLandmarks(); 
  const sorted=[...TREES].sort((a,b)=>a.y-b.y);
  for (const t of sorted) if (t.x>cam.x-90&&t.x<cam.x+W+90&&t.y>cam.y-140&&t.y<cam.y+H+90) drawTree(t);
  for (const s of SHEEP) drawSheep(s);
  for (const n of NPCS) drawPerson(n.x,n.y,n.c,1,state.time*3+n.t,n.name);
  drawCar();
  if (!p.inCar) drawPerson(p.x,p.y,'#e63946',p.face,p.walk,'You');
  for (const s of state.shards) if(!s.got) drawShard(s);
  for (const q of state.particles){ ctx.globalAlpha=clamp(q.life,0,1); ctx.fillStyle=q.c;
    ctx.beginPath(); ctx.arc(q.x,q.y,q.r,0,7); ctx.fill(); ctx.globalAlpha=1; }
  // world edge mountains
  ctx.fillStyle='#7d8fa3';
  for(let x=0;x<WORLD.w;x+=170){ mountain(x,54); mountain(x,WORLD.h-20); }
  for(let y=120;y<WORLD.h;y+=170){ mountain(46,y); mountain(WORLD.w-46,y); }
  ctx.restore();
}
function path(pts){ ctx.beginPath(); ctx.moveTo(pts[0][0],pts[0][1]);
  for(let i=1;i<pts.length;i++) ctx.lineTo(pts[i][0],pts[i][1]); }
function mountain(x,y){ ctx.beginPath(); ctx.moveTo(x-85,y+40); ctx.lineTo(x,y-78); ctx.lineTo(x+85,y+40); ctx.closePath();
  ctx.fillStyle='#7d8fa3'; ctx.fill(); ctx.fillStyle='#fff';
  ctx.beginPath(); ctx.moveTo(x-24,y-38); ctx.lineTo(x,y-78); ctx.lineTo(x+24,y-38); ctx.lineTo(x+8,y-28); ctx.lineTo(x-8,y-34); ctx.closePath(); ctx.fill(); }
function drawTree(t){
  ctx.fillStyle='rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(t.x,t.y+6,30*t.s,10*t.s,0,0,7); ctx.fill();
  ctx.fillStyle='#7a4a26'; ctx.fillRect(t.x-5*t.s,t.y-26*t.s,10*t.s,30*t.s);
  if (t.pine){ for(let i=0;i<3;i++){ ctx.fillStyle=['#1f6b3a','#27824a','#2f9e57'][i];
    ctx.beginPath(); ctx.moveTo(t.x-(42-i*10)*t.s,t.y-(18+i*30)*t.s);
    ctx.lineTo(t.x,t.y-(78+i*30)*t.s); ctx.lineTo(t.x+(42-i*10)*t.s,t.y-(18+i*30)*t.s); ctx.closePath(); ctx.fill(); } }
  else { for(const [dx,dy,r,c] of [[0,-62,40,'#2f9e57'],[-28,-42,30,'#37b24d'],[28,-42,30,'#37b24d'],[0,-88,28,'#51cf66']]){
    ctx.fillStyle=c; ctx.beginPath(); ctx.arc(t.x+dx*t.s,t.y+dy*t.s,r*t.s,0,7); ctx.fill(); }
    ctx.fillStyle='#e63946'; for(let i=0;i<5;i++){ ctx.beginPath();
      ctx.arc(t.x+Math.sin(i*2.4+t.x)*30*t.s,t.y-58*t.s+Math.cos(i*3.1)*24*t.s,4*t.s,0,7); ctx.fill(); } }
}
function drawHouse(h){
  ctx.fillStyle='rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(h.x,h.y+52*h.s,72*h.s,16*h.s,0,0,7); ctx.fill();
  ctx.fillStyle='#fff3d6'; ctx.fillRect(h.x-56*h.s,h.y-28*h.s,112*h.s,80*h.s);
  ctx.fillStyle=h.c; ctx.beginPath(); ctx.moveTo(h.x-70*h.s,h.y-26*h.s); ctx.lineTo(h.x,h.y-92*h.s);
  ctx.lineTo(h.x+70*h.s,h.y-26*h.s); ctx.closePath(); ctx.fill();
  ctx.fillStyle='#7a4a26'; ctx.fillRect(h.x-14*h.s,h.y+8*h.s,28*h.s,44*h.s);
  ctx.fillStyle='#ffe08a'; ctx.fillRect(h.x-44*h.s,h.y-8*h.s,24*h.s,24*h.s); ctx.fillRect(h.x+20*h.s,h.y-8*h.s,24*h.s,24*h.s);
  ctx.strokeStyle='#7a4a26'; ctx.lineWidth=3; ctx.strokeRect(h.x-44*h.s,h.y-8*h.s,24*h.s,24*h.s); ctx.strokeRect(h.x+20*h.s,h.y-8*h.s,24*h.s,24*h.s);
}
function drawLandmarks(){
  for (const h of HOUSES) drawHouse(h);
  // village well + sign
  ctx.fillStyle='#9aa3a0'; ctx.beginPath(); ctx.arc(810,1450,34,0,7); ctx.fill();
  ctx.fillStyle='#2b6cb0'; ctx.beginPath(); ctx.arc(810,1450,24,0,7); ctx.fill();
  sign(720,1385,'SUN VILLAGE');
  // windmill
  const wm=LANDMARKS[1];
  ctx.fillStyle='#f4e3c1'; ctx.beginPath(); ctx.moveTo(wm.x-52,wm.y+90); ctx.lineTo(wm.x-30,wm.y-110);
  ctx.lineTo(wm.x+30,wm.y-110); ctx.lineTo(wm.x+52,wm.y+90); ctx.closePath(); ctx.fill();
  ctx.fillStyle='#c0392b'; ctx.beginPath(); ctx.moveTo(wm.x-44,wm.y-108); ctx.lineTo(wm.x,wm.y-168); ctx.lineTo(wm.x+44,wm.y-108); ctx.closePath(); ctx.fill();
  ctx.save(); ctx.translate(wm.x,wm.y-96); ctx.rotate(state.time*0.7);
  for(let i=0;i<4;i++){ ctx.rotate(Math.PI/2); ctx.fillStyle='#fff8e6'; ctx.fillRect(6,-13,118,26);
    ctx.strokeStyle='#a9743f'; ctx.lineWidth=3; ctx.strokeRect(6,-13,118,26); }
  ctx.restore(); ctx.fillStyle='#7a4a26'; ctx.beginPath(); ctx.arc(wm.x,wm.y-96,13,0,7); ctx.fill();
  sign(wm.x,wm.y+140,'WINDMILL HILL');
  // shrine
  const sh=LANDMARKS[2];
  ctx.fillStyle='#c0392b'; ctx.fillRect(sh.x-86,sh.y-118,18,150); ctx.fillRect(sh.x+68,sh.y-118,18,150);
  ctx.fillRect(sh.x-112,sh.y-142,224,24); ctx.fillRect(sh.x-88,sh.y-92,176,16);
  ctx.fillStyle='#fff3d6'; ctx.fillRect(sh.x-34,sh.y-30,68,62);
  ctx.fillStyle='#ffd166'; ctx.beginPath(); ctx.arc(sh.x,sh.y-2,15,0,7); ctx.fill();
  sign(sh.x,sh.y+82,'PINE SHRINE');
  sign(2920,1565,'LAKE DOCK');
  // lighthouse
  const lh=LANDMARKS[4];
  for(let i=0;i<5;i++){ ctx.fillStyle=i%2?'#fff':'#e63946';
    const wdt=64-i*7; ctx.fillRect(lh.x-wdt/2,lh.y+70-i*52,wdt,52); }
  ctx.fillStyle='#264653'; ctx.fillRect(lh.x-30,lh.y-218,60,34);
  ctx.fillStyle='#ffe66d'; ctx.beginPath(); ctx.arc(lh.x,lh.y-201,15,0,7); ctx.fill();
  ctx.save(); ctx.translate(lh.x,lh.y-201); ctx.rotate(Math.sin(state.time*0.6)*0.7-0.4);
  const beam=ctx.createLinearGradient(0,0,430,0); beam.addColorStop(0,'rgba(255,230,120,.55)'); beam.addColorStop(1,'rgba(255,230,120,0)');
  ctx.fillStyle=beam; ctx.beginPath(); ctx.moveTo(0,0); ctx.lineTo(430,-62); ctx.lineTo(430,62); ctx.closePath(); ctx.fill(); ctx.restore();
  sign(lh.x,lh.y+122,'EAST LIGHTHOUSE');
  // great beacon
  const b=LANDMARKS[5], lit=state.won;
  ctx.fillStyle='#8d99ae'; ctx.beginPath(); ctx.ellipse(b.x,b.y+86,150,36,0,0,7); ctx.fill();
  ctx.fillStyle='#edf2f4'; ctx.beginPath(); ctx.moveTo(b.x-58,b.y+86); ctx.lineTo(b.x-34,b.y-96);
  ctx.lineTo(b.x+34,b.y-96); ctx.lineTo(b.x+58,b.y+86); ctx.closePath(); ctx.fill();
  ctx.fillStyle='#4361ee'; ctx.fillRect(b.x-40,b.y-30,80,20); ctx.fillRect(b.x-48,b.y+30,96,20);
  const glow=ctx.createRadialGradient(b.x,b.y-140,4,b.x,b.y-140,lit?330:130);
  glow.addColorStop(0,lit?'rgba(255,220,90,.95)':'rgba(255,220,90,.35)'); glow.addColorStop(1,'rgba(255,220,90,0)');
  ctx.fillStyle=glow; ctx.beginPath(); ctx.arc(b.x,b.y-140,lit?330:130,0,7); ctx.fill();
  ctx.save(); ctx.translate(b.x,b.y-140+Math.sin(state.time*2)*6); ctx.rotate(Math.PI/4);
  ctx.fillStyle=lit?'#ffd60a':'#ffe9a8'; ctx.fillRect(-27,-27,54,54);
  ctx.strokeStyle='#f59f00'; ctx.lineWidth=4; ctx.strokeRect(-27,-27,54,54); ctx.restore();
  if (lit){ ctx.strokeStyle='rgba(255,214,10,.8)'; ctx.lineWidth=7;
    ctx.beginPath(); ctx.moveTo(b.x,b.y-140); ctx.lineTo(b.x,b.y-620); ctx.stroke(); }
  sign(b.x,b.y+142,'GREAT BEACON');
}
function sign(x,y,label){
  ctx.font='800 19px system-ui,sans-serif'; const w=ctx.measureText(label).width+28;
  ctx.fillStyle='#7a4a26'; ctx.fillRect(x-4,y,8,34);
  rr(x-w/2,y-30,w,34,9); ctx.fillStyle='#fff3d6'; ctx.fill(); ctx.strokeStyle='#7a4a26'; ctx.lineWidth=3; ctx.stroke();
  text(label,x,y-7,19,'#5b3a1a','center');
}
function drawShard(s){
  const y=s.y+Math.sin(state.time*3+s.bob)*9;
  const glow=ctx.createRadialGradient(s.x,y,2,s.x,y,64);
  glow.addColorStop(0,'rgba(255,214,10,.9)'); glow.addColorStop(1,'rgba(255,214,10,0)');
  ctx.fillStyle=glow; ctx.beginPath(); ctx.arc(s.x,y,64,0,7); ctx.fill();
  ctx.save(); ctx.translate(s.x,y); ctx.rotate(Math.PI/4+Math.sin(state.time*2+s.bob)*0.25);
  ctx.fillStyle='#ffd60a'; ctx.fillRect(-17,-17,34,34); ctx.strokeStyle='#fff'; ctx.lineWidth=3; ctx.strokeRect(-17,-17,34,34); ctx.restore();
  shadowText('☀',s.x,y-42,26,'#ffd60a');
}
function drawPerson(x,y,c,face,walk,name){
  const bob=Math.abs(Math.sin(walk))*4;
  ctx.fillStyle='rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(x,y+26,22,8,0,0,7); ctx.fill();
  ctx.strokeStyle='#33415c'; ctx.lineWidth=8; ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(x,y+8-bob); ctx.lineTo(x-11+Math.sin(walk)*9,y+27);
  ctx.moveTo(x,y+8-bob); ctx.lineTo(x+11-Math.sin(walk)*9,y+27); ctx.stroke();
  ctx.fillStyle=c; rr(x-16,y-24-bob,32,38,12); ctx.fill();
  ctx.fillStyle='#ffd166'; ctx.fillRect(x-16,y-24-bob,32,9);           // scarf
  ctx.fillStyle='#ffcf9f'; ctx.beginPath(); ctx.arc(x,y-40-bob,15,0,7); ctx.fill();
  ctx.fillStyle='#f2a541'; ctx.beginPath(); ctx.ellipse(x,y-50-bob,24,8,0,0,7); ctx.fill();
  ctx.fillRect(x-13,y-66-bob,26,17);
  ctx.fillStyle='#222'; ctx.beginPath(); ctx.arc(x+face*6,y-40-bob,2.6,0,7); ctx.fill();
  if (name) shadowText(name,x,y-82-bob,17,name==='You'?'#ffffff':'#fff3d6');
}
function drawSheep(s){
  ctx.fillStyle='rgba(0,0,0,.16)'; ctx.beginPath(); ctx.ellipse(s.x,s.y+14,30*s.s,9*s.s,0,0,7); ctx.fill();
  ctx.fillStyle='#fff'; for(const [dx,dy,r] of [[-16,0,17],[0,-8,21],[17,0,17],[0,4,19]]){
    ctx.beginPath(); ctx.arc(s.x+dx*s.s,s.y+dy*s.s,r*s.s,0,7); ctx.fill(); }
  ctx.fillStyle='#444'; ctx.beginPath(); ctx.ellipse(s.x+30*s.s,s.y-2*s.s,10*s.s,8*s.s,0,0,7); ctx.fill();
}
function drawCar(){
  const car=state.car;
  ctx.save(); ctx.translate(car.x,car.y); ctx.rotate(car.angle);
  ctx.fillStyle='rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(2,16,58,24,0,0,7); ctx.fill();
  ctx.fillStyle='#222'; for(const [dx,dy] of [[-34,-25],[34,-25],[-34,25],[34,25]]){
    rr(dx-13,dy-8,26,16,6); ctx.fill(); }
  ctx.fillStyle='#e63946'; rr(-56,-27,112,54,18); ctx.fill();
  ctx.fillStyle='#c1121f'; rr(-56,-27,112,14,8); ctx.fill();
  ctx.fillStyle='#a8dadc'; rr(-24,-21,48,42,11); ctx.fill();
  ctx.fillStyle='#457b9d'; rr(-4,-21,7,42,3); ctx.fill();
  ctx.fillStyle='#ffe66d'; ctx.beginPath(); ctx.arc(54,-16,6,0,7); ctx.arc(54,16,6,0,7); ctx.fill();
  ctx.fillStyle='#fff'; ctx.fillRect(-56,-5,7,10);
  ctx.restore();
  if (!state.player.inCar&&dist(state.player,car)<150) shadowText('🚗  Press E to drive',car.x,car.y-58,21,'#ffffff');
}

// ---------- HUD, minimap, full map ----------
function drawMinimap(x,y,w,h,big=false){
  panel(x-6,y-6,w+12,h+12,'rgba(18,38,28,.88)');
  const sx=v=>x+v/WORLD.w*w, sy=v=>y+v/WORLD.h*h;
  ctx.fillStyle='#79c25f'; rr(x,y,w,h,10); ctx.fill(); ctx.save(); rr(x,y,w,h,10); ctx.clip();
  ctx.fillStyle='#4fb3d9'; ctx.fillRect(sx(2020),y,Math.max(4,160/WORLD.w*w),h);
  ctx.beginPath(); ctx.ellipse(sx(3150),sy(1850),500/WORLD.w*w,340/WORLD.h*h,0,0,7); ctx.fill();
  ctx.strokeStyle='#e6cf9a'; ctx.lineWidth=big?7:4; ctx.lineJoin='round';
  for(const road of ROADS){ ctx.beginPath(); road.forEach((pt,i)=>i?ctx.lineTo(sx(pt[0]),sy(pt[1])):ctx.moveTo(sx(pt[0]),sy(pt[1]))); ctx.stroke(); }
  const o=objective(), p=state.player;
  ctx.strokeStyle='#ffbe28'; ctx.lineWidth=big?5:3; ctx.setLineDash([2,big?13:8]); ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(sx(p.x),sy(p.y)); ctx.lineTo(sx(o.x),sy(o.y)); ctx.stroke(); ctx.setLineDash([]);
  for(const l of LANDMARKS){ ctx.fillStyle=l.id==='beacon'?'#ffd60a':'#fff';
    ctx.beginPath(); ctx.arc(sx(l.x),sy(l.y),big?9:5,0,7); ctx.fill();
    ctx.strokeStyle='#264653'; ctx.lineWidth=2; ctx.stroke();
    if (big) shadowText(`${l.icon} ${l.name}`,sx(l.x)+(l.x>3200?-16:16),sy(l.y)-14,20,'#ffffff',l.x>3200?'right':'left'); }
  for(const s of state.shards) if(!s.got) shadowText('☀',sx(s.x),sy(s.y)+6,big?26:16,'#ffd60a');
  ctx.fillStyle='#e63946'; ctx.beginPath(); ctx.arc(sx(p.x),sy(p.y),big?11:7,0,7); ctx.fill();
  ctx.strokeStyle='#fff'; ctx.lineWidth=3; ctx.stroke();
  shadowText('▲',sx(p.x),sy(p.y)-14,big?22:15,'#e63946');
  ctx.restore();
  if(!big) text('MAP · M',x+w/2,y+h+28,15,'#ffe9a8','center');
}
function fmtTime(t){ const m=Math.floor(t/60), s=Math.floor(t%60); return `${m}:${String(s).padStart(2,'0')}`; }
function drawHUD(){
  if (state.mapOpen){
    ctx.fillStyle='rgba(10,26,18,.86)'; ctx.fillRect(0,0,W,H);
    shadowText('🗺  MAP OF LANTERN VALE',W/2,64,38,'#ffd166');
    drawMinimap(150,92,980,540,true);
    shadowText('Golden dots = your route · ☀ = sun shard · red dot = you · M to close',W/2,682,21,'#ffffff');
    return; }
  panel(18,16,560,104);
  text('☀  LANTERN VALE — OPEN ROADS',38,50,25,'#ffd166');
  text(objective().label,38,82,20,'#ffffff');
  const o=objective(), d=Math.round(dist(state.player,o)/10);
  text(`Route ${d} m · ${state.player.inCar?'🚗 driving':'🚶 on foot'} · ${state.visited.size}/6 landmarks`,38,108,17,'#cdeac0', 'left', false);
  panel(18,132,345,54);
  text('Sun shards',38,167,19,'#ffe9a8');
  state.shards.forEach((s,i)=>{ ctx.save(); ctx.translate(172+i*36,158); ctx.rotate(Math.PI/4);
    ctx.fillStyle=s.got?'#ffd60a':'rgba(255,255,255,.25)'; ctx.fillRect(-10,-10,20,20);
    ctx.strokeStyle='#fff'; ctx.lineWidth=2; ctx.strokeRect(-10,-10,20,20); ctx.restore(); });
  panel(1052,16,210,54); text(`⏱ ${fmtTime(state.time)}`,1157,52,24,'#fff','center');
  drawMinimap(946,86,316,216);
  panel(18,H-58,760,42,'rgba(20,42,30,.72)');
  text('WASD / arrows move · Shift run · E talk / drive · M map · Click set route · R restart',36,H-30,17,'#eaffea','left',false);
  if (state.toast&&state.time<state.toastUntil){
    ctx.font='700 21px system-ui,sans-serif';
    const w=Math.min(1060,ctx.measureText(state.toast).width+48);
    panel((W-w)/2,H-122,w,50,'rgba(38,28,10,.88)');
    text(state.toast,W/2,H-89,21,'#ffe9a8','center'); }
  if (state.won){
    ctx.fillStyle='rgba(20,30,60,.45)'; ctx.fillRect(0,0,W,H);
    panel(340,150,600,400,'rgba(24,36,64,.94)');
    text('☀ THE BEACON BURNS AGAIN!',W/2,225,38,'#ffd166','center');
    text('Lantern Vale is lit from village to lighthouse.',W/2,268,21,'#fff','center',false);
    text(`Time  ${fmtTime(state.time)}      Landmarks  ${state.visited.size}/6`,W/2,325,24,'#cdeac0','center');
    ctx.save(); ctx.translate(W/2,415); ctx.rotate(Math.PI/4);
    ctx.fillStyle='#ffd60a'; ctx.fillRect(-42,-42,84,84); ctx.restore();
    text(state.grade,W/2,432,52,'#264653','center');
    text('Press R to roam the vale again',W/2,512,21,'#ffe9a8','center'); }
}

// ---------- screenshot stagings + main loop ----------
function stage(shot){
  if (shot==='cover'){ state.player.x=790; state.player.y=1760; state.car.x=930; state.car.y=1785;
    toast('Mira: “Five sun shards, friend — follow the golden route!”',99); }
  if (shot==='play'){ state.shards[0].got=true; state.shards[1].got=true; state.shards[2].got=true;
    state.visited=new Set(['Sun Village','Windmill Hill','Pine Shrine','Lake Dock']);
    state.player.inCar=true; state.car.x=2620; state.car.y=1460; state.car.angle=-0.25;
    state.player.x=state.car.x; state.player.y=state.car.y; state.time=132;
    toast('🚗 Driving the east road — next shard at Lake Dock!  3 / 5',99); }
  if (shot==='map'){ state.shards[0].got=true; state.shards[1].got=true; state.mapOpen=true;
    state.player.x=1900; state.player.y=1320; state.time=98; }
  if (shot==='end'){ state.shards.forEach(s=>s.got=true);
    state.visited=new Set(LANDMARKS.map(l=>l.name));
    state.player.x=1900; state.player.y=1470; state.time=214; state.won=true; state.grade='S'; }
}
if (params.get('shot')) stage(params.get('shot'));
else toast('☀ The beacon went dark! Recover 5 sun shards — follow the golden route.',6);
window.__game={state,reset,interact,objective,gotCount,stage,LANDMARKS};
let last=performance.now();
function frame(now){
  const dt=Math.min(0.05,(now-last)/1000); last=now;
  if (!params.get('shot')) update(dt); else state.time+=dt*0.0, updateParticlesOnly(dt);
  drawWorld(camera()); drawHUD();
  requestAnimationFrame(frame);
}
function updateParticlesOnly(dt){ state.particles=state.particles.filter(q=>(q.life-=dt)>0); }
requestAnimationFrame(frame);
