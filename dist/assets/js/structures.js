/* Blueprint sheet on the careers page: every machine drawn in ink, layer by layer. Block shapes come from
 * block-models.js (vanilla models), textures from /assets/careers/textures/. TeaBlueprint.show(i) opens a machine. */
(() => {
'use strict';
const materials={POLISHED_DEEPSLATE:['拋光深板岩','#57616c'],BLAST_FURNACE:['高爐','#797e82'],CRAFTER:['合成器','#ad805b'],PISTON:['活塞','#b7a074'],WAXED_CHISELED_COPPER:['上蠟浮雕銅方塊','#bf7955'],WAXED_COPPER_BLOCK:['上蠟銅方塊','#cf9066'],WAXED_CUT_COPPER_STAIRS:['上蠟切製銅階梯','#d5a077'],POLISHED_DEEPSLATE_STAIRS:['拋光深板岩階梯','#75808b'],LODESTONE:['磁石','#99a6ae'],POLISHED_ANDESITE:['拋光安山岩','#adb1ac'],HOPPER:['漏斗','#56636a'],GRINDSTONE:['砂輪','#b5a990'],CAULDRON:['鍋釜','#596270'],POLISHED_ANDESITE_STAIRS:['拋光安山岩階梯','#c2c5be'],SMITHING_TABLE:['鍛造台','#765a4e'],STONE_PRESSURE_PLATE:['石製壓力板','#aaa99c'],BREWING_STAND:['釀造台','#b99f56']};
// The block at depth d (0 = front), height y, side s (-1, 0, 1) of a large machine, or null for air.
function material(t,d,y,s){if(t==='THERMAL_FOUNDRY'||t==='ASSEMBLY_ARRAY'){if(y===0)return'POLISHED_DEEPSLATE';if(y===1){if(d===0&&s===0)return t==='THERMAL_FOUNDRY'?'BLAST_FURNACE':'CRAFTER';if(t==='ASSEMBLY_ARRAY'&&d===0&&s!==0)return'PISTON';if(d===2&&s===0)return'WAXED_CHISELED_COPPER';return'WAXED_COPPER_BLOCK'}return((s!==0&&d<2)||(s===0&&(d===0||d===2)))?'WAXED_CUT_COPPER_STAIRS':'WAXED_COPPER_BLOCK'}const stone=t==='STONE_PRESS'||t==='ADVANCED_SOLIDIFIER';if(y===0){if(s!==0)return d===0?'POLISHED_DEEPSLATE_STAIRS':d===1?'POLISHED_DEEPSLATE':null;return d===0?'LODESTONE':d===1?(stone?'POLISHED_DEEPSLATE':'POLISHED_ANDESITE'):'POLISHED_DEEPSLATE'}if(y===1){if(s!==0)return d===0?'HOPPER':d===1?'POLISHED_ANDESITE':null;if(d===0)return t==='PROCESSING_TOWER'?'CRAFTER':t==='STONE_PRESS'?'GRINDSTONE':'CAULDRON';return'POLISHED_ANDESITE'}if(s!==0)return d===1?'POLISHED_ANDESITE_STAIRS':null;return d===0?(stone?'PISTON':'POLISHED_ANDESITE_STAIRS'):d===1?'POLISHED_ANDESITE':'POLISHED_ANDESITE_STAIRS'}
const structures=[['備料台','CULINARY_PREP',['SMITHING_TABLE','STONE_PRESSURE_PLATE'],'用基礎核心模塊右鍵上方的石製壓力板。'],['基礎煉藥台','BREW',['LODESTONE','BREWING_STAND'],'用核心模塊啟用上方釀造台。'],['研磨機','GRINDER',['HOPPER','GRINDSTONE'],'右鍵開啟研磨介面，中央放原料，再點開始研磨。'],...['THERMAL_FOUNDRY','ASSEMBLY_ARRAY','PROCESSING_TOWER','STONE_PRESS','ADVANCED_SOLIDIFIER'].map((t,i)=>[['大型熱能爐組','固定配方組裝陣列','多工處理塔','石材加壓機','高級固化機'][i],t,null,'搭完後，持基礎核心模塊右鍵「正面・中層・中央」的核心方塊。'])];
function stairState(b){if(!b.m.endsWith('_STAIRS'))return null;const facing=b.y===0?'south':b.x<0?'east':b.x>0?'west':b.z===0?'south':'north';const corner=b.m==='WAXED_CUT_COPPER_STAIRS'&&b.z===0&&b.x!==0;return {facing,shape:corner?(b.x<0?'outer_right':'outer_left'):'straight'}}
function blockModelKey(b){const t=stairState(b);if(t)return b.m+'|'+t.facing+'|'+t.shape;if(b.m==='PISTON')return 'PISTON|'+(b.y===2?'down':b.x<0?'east':'west');if(b.m==='HOPPER')return 'HOPPER|down';if(b.m==='CRAFTER')return 'CRAFTER|north_up';if(b.m==='GRINDSTONE')return 'GRINDSTONE|floor_north';if(b.m==='BLAST_FURNACE')return 'BLAST_FURNACE|north';return b.m}
function directionText(b){const t=stairState(b);if(t)return '下半階梯・高側朝'+({north:'正面',south:'背面',east:'右方',west:'左方'}[t.facing])+(t.shape!=='straight'?'・外轉角':'');switch(b.m){case 'PISTON':return '活塞木面朝'+(b.y===2?'下方':b.x<0?'右方（中心）':'左方（中心）')+'・未伸出';case 'HOPPER':return '大口朝上・細管朝下';case 'CRAFTER':return '輸出孔朝正面・九宮格朝上';case 'GRINDSTONE':return '地面式・支腳朝下・朝正面';case 'BLAST_FURNACE':return '爐口朝正面・頂面朝上';case 'STONE_PRESSURE_PLATE':return '水平放置・貼下方鍛造台頂面';case 'BREWING_STAND':return '直立放置・底座朝下';case 'CAULDRON':return '鍋口朝上';case 'SMITHING_TABLE':return '工具工作面朝上・無朝向屬性';default:return '無朝向屬性・依格位放置'}}
function rot(v,axis,degrees,origin=[8,8,8]){const a=degrees*Math.PI/180,c=Math.cos(a),s=Math.sin(a),q=v.map((n,i)=>n-origin[i]);const [i,j]=axis==='x'?[1,2]:axis==='y'?[2,0]:[0,1];const first=q[i];q[i]=first*c-q[j]*s;q[j]=first*s+q[j]*c;return q.map((n,i)=>n+origin[i])}

const host = document.querySelector('[data-builder]');
if (!host) return;
const LAYERS = ['第一層', '第二層', '第三層'], CJK = '一二三四五六七八九十';
const option = (attr, text) => `<button class="ink-link" type="button" ${attr} aria-pressed="false"><span class="ink-mark">${text}</span></button>`;
host.innerHTML = `<h2 class="scene-heading">設備圖紙</h2>
<div class="build-pick" role="group" aria-label="選擇設備">${structures.map((s, i) => option(`data-machine="${i}"`, s[0])).join('')}</div>
<div class="build">
<div class="build-sheet"><canvas tabindex="0" role="img" aria-label="可旋轉的設備圖，方向鍵可以轉動"></canvas>
<div class="build-views" role="group" aria-label="圖紙的看法"></div></div>
<div class="build-guide"><div class="plans"></div>
<p class="build-inspect" aria-live="polite"></p>
<ol class="parts" aria-label="需要的材料"></ol>
<h3>啟用</h3><p data-activate></p></div>
</div>
<p class="build-note">平面圖的上方是背面，下方是正面，左右以玩家站在正面為準。大型設備只檢查方塊種類與位置，空格要留空，階梯等方向是建議擺法。結構裡的漏斗是設備的一部分，不負責輸送。依 TeaProfessions 1.4.14 與 Minecraft 26.2 整理，配方與使用資格以遊戲內手冊為準。方塊材質與模型 © Mojang / Microsoft，本站為非官方伺服器指南。</p>`;
const $ = (s) => host.querySelector(s), canvas = $('canvas'), ctx = canvas.getContext('2d');
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduced';
let blocks = [], model, view = 'done', yaw = -.6, pitch = .5, turnTo = null, faces = [], selected = null, keys = [], raf = 0, last = 0, onScreen = false;

const levels = () => (model[2] ? 2 : 3);
const place = (b) => (model[2] ? '' : `${['前排', '中排', '後排'][b.z]}${b.x === 0 ? '中央' : b.x < 0 ? '左側' : '右側'}，`);
const facts = (b) => `${materials[b.m][0]}：${LAYERS[b.y]}${place(b) ? '' : '，'}${place(b)}${directionText(b)}${b.core ? '，核心模塊點這裡' : ''}`;

function show(i) {
  model = structures[i]; selected = null; blocks = [];
  if (model[2]) model[2].forEach((m, y) => blocks.push({ x: 0, y, z: 0, m, core: y === 1 }));
  else for (let y = 0; y < 3; y++) for (let z = 0; z < 3; z++) for (let x = -1; x <= 1; x++) {
    const m = material(model[1], z, y, x);
    if (m) blocks.push({ x, y, z, m, core: y === 1 && z === 0 && x === 0 });
  }
  keys = [...new Set(blocks.map((b) => b.m))];
  host.querySelectorAll('[data-machine]').forEach((b, n) => b.setAttribute('aria-pressed', n === i));
  $('.build-views').innerHTML = [...LAYERS.slice(0, levels()).map((t, n) => option(`data-view="${n}"`, t)), option('data-view="done"', '完成'), option('data-view="apart"', '拆開')].join('');
  $('[data-activate]').textContent = model[3];
  $('.parts').innerHTML = keys.map((m, n) => `<li><i style="--c:${materials[m][1]}" aria-hidden="true">${CJK[n]}</i>${materials[m][0]}<b>${blocks.filter((b) => b.m === m).length} 個</b></li>`).join('');
  $('.plans').classList.toggle('is-small', Boolean(model[2]));
  $('.plans').innerHTML = LAYERS.slice(0, levels()).map((t, y) => {
    const span = model[2] ? [0] : [-1, 0, 1], rows = model[2] ? [0] : [2, 1, 0];
    return `<div class="plan"><p>${t}</p><div class="plan-grid" style="--n:${span.length}">${rows.flatMap((z) => span.map((x) => {
      const b = blocks.find((v) => v.x === x && v.y === y && v.z === z);
      return b ? `<button type="button" class="${b.core ? 'is-core' : ''}" style="--c:${materials[b.m][1]}" data-block="${blocks.indexOf(b)}" aria-label="${facts(b)}">${CJK[keys.indexOf(b.m)]}</button>` : '<span></span>';
    })).join('')}</div></div>`;
  }).join('');
  blocks.forEach((b) => { b.lift = 1; b.a = 0; });
  look('done'); inspect(blocks.find((b) => b.core));
}
function look(v) {
  view = v;
  host.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === String(v)));
  wake();
}
function inspect(b) {
  selected = b;
  $('.build-inspect').textContent = facts(b);
  host.querySelectorAll('[data-block]').forEach((el) => el.classList.toggle('is-picked', Number(el.dataset.block) === blocks.indexOf(b)));
  wake();
}

/* ---- drawing ---- */
const textures = {};
for (const t of new Set(Object.values(window.TEA_BLOCK_MODELS).flatMap((m) => m.elements.flatMap((e) => Object.values(e.faces).map((f) => f.texture))))) {
  const im = textures[t] = new Image();
  im.onload = wake; im.loading = 'eager';
}
const loadTextures = () => Object.entries(textures).forEach(([t, im]) => { im.src ||= `/assets/careers/textures/${t.replaceAll('/', '_')}.png`; });
const wanted = (b) => (view === 'done' || view === 'apart' ? 1 : b.y <= view ? 1 : 0);
function tick(now) {
  raf = 0;
  const dt = last ? Math.min(50, now - last) : 16, k = still() ? 1 : 1 - Math.exp(-dt / 150);
  let busy = false;
  last = now;
  blocks.forEach((b, i) => {      // a block comes down into place, one after another
    const a = wanted(b), apart = view === 'apart' ? 1 : 0, wait = a && !still() && i > 0 && blocks[i - 1].a < .12 && blocks[i - 1].y <= b.y && wanted(blocks[i - 1]);
    b.apart ??= 0;
    if (!wait) { b.a += (a - b.a) * k; b.lift += ((1 - a) - b.lift) * k; }
    b.apart += (apart - b.apart) * k;
    if (Math.abs(a - b.a) > .004 || Math.abs(apart - b.apart) > .004) busy = true; else { b.a = a; b.lift = 1 - a; b.apart = apart; }
  });
  if (turnTo !== null) { yaw += (turnTo - yaw) * k; if (Math.abs(turnTo - yaw) < .003) { yaw = turnTo; turnTo = null; } else busy = true; }
  draw();
  if (busy) raf = requestAnimationFrame(tick); else last = 0;
}
function wake() { if (onScreen && !raf) raf = requestAnimationFrame(tick); }
const outline = (p) => { ctx.beginPath(); p.forEach((v, i) => (i ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y))); ctx.closePath(); };
function draw() {
  const w = canvas.clientWidth, h = canvas.clientHeight, ratio = Math.min(2, devicePixelRatio || 1);
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.clearRect(0, 0, w, h); ctx.imageSmoothingEnabled = false; ctx.lineJoin = 'round';
  const css = getComputedStyle(document.body), ink = css.getPropertyValue('--tc-ink').trim(), paper = css.getPropertyValue('--tc-surface').trim(), accent = css.getPropertyValue('--tc-accent').trim();
  const offset = model[2] ? 0 : 1, apart = blocks[0].apart || 0, high = levels() * (1 + .65 * apart), unit = Math.min(w / (model[2] ? 3.2 : 5), (h - 70) / (high * .9 + (model[2] ? 1.1 : 2.3)));
  const proj = (x, y, z) => {
    const a = x * Math.cos(yaw) - z * Math.sin(yaw), d = x * Math.sin(yaw) + z * Math.cos(yaw);
    return { x: w / 2 + a * unit, y: (h - 40) / 2 + ((high - 1) / 2 * Math.cos(pitch) - y * Math.cos(pitch) - d * Math.sin(pitch)) * unit, depth: d * Math.cos(pitch) - y * Math.sin(pitch) };
  };
  faces = [];
  for (const b of blocks) {
    if (b.a < .02) continue;
    const bm = window.TEA_BLOCK_MODELS[blockModelKey(b)], by = b.y * (1 + .65 * b.apart) + b.lift * 1.1;
    for (const el of bm.elements) {
      const [x1, y1, z1] = el.from, [x2, y2, z2] = el.to;
      const quads = { north: [[x1, y2, z1], [x2, y2, z1], [x2, y1, z1], [x1, y1, z1]], south: [[x2, y2, z2], [x1, y2, z2], [x1, y1, z2], [x2, y1, z2]], west: [[x1, y2, z2], [x1, y2, z1], [x1, y1, z1], [x1, y1, z2]], east: [[x2, y2, z1], [x2, y2, z2], [x2, y1, z2], [x2, y1, z1]], up: [[x1, y2, z2], [x2, y2, z2], [x2, y2, z1], [x1, y2, z1]], down: [[x1, y1, z1], [x2, y1, z1], [x2, y1, z2], [x1, y1, z2]] };
      const defaults = { north: [16 - x2, 16 - y2, 16 - x1, 16 - y1], south: [x1, 16 - y2, x2, 16 - y1], west: [z1, 16 - y2, z2, 16 - y1], east: [16 - z2, 16 - y2, 16 - z1, 16 - y1], up: [x1, z1, x2, z2], down: [x1, 16 - z2, x2, 16 - z1] };
      for (const [side, f] of Object.entries(el.faces)) {
        const pts = quads[side].map((v) => {
          if (el.rotation) v = rot(v, el.rotation.axis, el.rotation.angle, el.rotation.origin);
          if (bm.x) v = rot(v, 'x', -bm.x);
          if (bm.y) v = rot(v, 'y', -bm.y);
          return proj(b.x + v[0] / 16 - .5, by + v[1] / 16 - .5, b.z - offset + v[2] / 16 - .5);
        });
        if ((pts[1].x - pts[0].x) * (pts[2].y - pts[0].y) - (pts[1].y - pts[0].y) * (pts[2].x - pts[0].x) <= .01) continue;   // facing away
        faces.push({ pts, b, side, texture: f.texture, uv: f.uv || defaults[side], rotation: f.rotation || 0, depth: pts.reduce((a, v) => a + v.depth, 0) / 4 });
      }
    }
  }
  faces.sort((a, b) => b.depth - a.depth);
  for (const f of faces) {
    const p = f.pts, image = textures[f.texture], under = typeof view === 'number' && f.b.y < view, a = f.b.a;
    outline(p); ctx.globalAlpha = a; ctx.fillStyle = paper; ctx.fill();
    ctx.save(); ctx.clip(); ctx.globalAlpha = a * (under ? .16 : .62);
    if (image.complete && image.naturalWidth) {
      const corners = [...p];
      for (let n = 0; n < f.rotation / 90; n++) corners.unshift(corners.pop());
      const [c, d, , e] = corners, uv = f.uv, px = image.naturalWidth / 16;
      ctx.save(); ctx.transform((d.x - c.x) / 16, (d.y - c.y) / 16, (e.x - c.x) / 16, (e.y - c.y) / 16, c.x, c.y);
      ctx.drawImage(image, uv[0] * px, uv[1] * px, (uv[2] - uv[0]) * px, (uv[3] - uv[1]) * px, 0, 0, 16, 16); ctx.restore();
    } else { ctx.fillStyle = materials[f.b.m][1]; ctx.fill(); }
    if (f.side === 'east' || f.side === 'west') {   // the side away from the light is hatched
      ctx.globalAlpha = a * (under ? .14 : .34); ctx.strokeStyle = ink; ctx.lineWidth = .8; ctx.beginPath();
      const step = Math.max(4, unit / 11), x0 = Math.min(...p.map((v) => v.x)), x1 = Math.max(...p.map((v) => v.x)), y0 = Math.min(...p.map((v) => v.y)), y1 = Math.max(...p.map((v) => v.y));
      for (let s = Math.floor((x0 + y0) / step) * step; s < x1 + y1; s += step) { ctx.moveTo(s - y0, y0); ctx.lineTo(s - y1, y1); }
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = a * (under ? .4 : .85); ctx.strokeStyle = f.b === selected ? accent : ink; ctx.lineWidth = f.b === selected ? 2 : 1.1; outline(p); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const front = proj(0, -.5, -offset - 1.05);
  ctx.fillStyle = ink; ctx.font = `400 ${Math.max(15, Math.min(20, unit * .3))}px ${css.getPropertyValue('--tc-display')}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('正面', front.x, front.y);
}

host.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.machine) show(Number(b.dataset.machine));
  else if (b.dataset.view) look(b.dataset.view.length > 1 ? b.dataset.view : Number(b.dataset.view));
  else if (b.dataset.block) { const pick = blocks[b.dataset.block]; if (!wanted(pick)) look(pick.y); inspect(pick); }
});
let drag = null, moved = false;
canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; moved = false; turnTo = null; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!moved && Math.abs(dx) + Math.abs(dy) < 5) return;
  moved = true; yaw += dx * .01;
  if (e.pointerType === 'mouse') pitch = Math.max(.12, Math.min(1.45, pitch + dy * .008));
  drag = { x: e.clientX, y: e.clientY }; wake();
});
canvas.addEventListener('pointercancel', () => { drag = null; });
canvas.addEventListener('pointerup', (e) => {
  drag = null;
  if (moved) return;
  const r = canvas.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
  const hit = [...faces].reverse().find((f) => { outline(f.pts); return ctx.isPointInPath((e.clientX - r.left) * d, (e.clientY - r.top) * d); });
  if (hit) inspect(hit.b);
});
canvas.addEventListener('keydown', (e) => {
  const turn = { ArrowLeft: -.4, ArrowRight: .4 }[e.key], tilt = { ArrowUp: .12, ArrowDown: -.12 }[e.key];
  if (!turn && !tilt) return;
  e.preventDefault();
  if (turn) turnTo = (turnTo ?? yaw) + turn; else pitch = Math.max(.12, Math.min(1.45, pitch + tilt));
  wake();
});
new ResizeObserver(wake).observe(canvas);
addEventListener('teacafe-theme', wake);
new IntersectionObserver((es) => { onScreen = es.at(-1).isIntersecting; if (onScreen) { loadTextures(); wake(); } }, { rootMargin: '200px' }).observe(canvas);
window.TeaBlueprint = { show };
show(3);
})();
