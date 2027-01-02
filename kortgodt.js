'use strict';
/* =========================================================
   KORT & GODT – hvad er det, og hvor ligger det?
   Steder: kort/kortgodt.js (window.KG), kort: kort/kortgodt-kort.js (window.KG_MAPS).
   Tur: et foto vises. Spilleren siger stedets navn højt og sætter en cirkel på kortet.
   De andre afgør, om navnet var rigtigt. Rigtigt navn + stedet inden for cirklen = 1 point og quiz:
   spørgsmål a (1 point), b (2) og c (4). Efter hvert rigtigt svar: stop og behold – eller fortsæt.
   Forkert svar eller tiden løber ud: turens point ryger. "Ved det ikke": svaret vises, 0 point, quizzen fortsætter.
   Først til målet vinder – runden spilles færdig, og står flere lige, spilles der videre.
   ========================================================= */
const K_KG = 'kg_game', K_KGSET = 'kg_settings', K_KGSEEN = 'kg_seen';
const KG_VERS = {
  dk: { name: 'Danmark', r: { s: 8, m: 12, l: 18 } },
  eu: { name: 'Vesteuropa', r: { s: 50, m: 80, l: 120 } },
  uk: { name: 'London & Storbritannien', r: { s: 1, m: 1.5, l: 2.5 } },
};
const KG_SIZES = { s: 'Lille', m: 'Mellem', l: 'Stor' };
const KG_PTS = [1, 2, 4], KG_SECS = 60;
let KGG = null, kgUndo = [];

// stederne bygges én gang: { id, n, by, ll, cr, q:[[spm, rigtigt, forkert, forkert] ×3], v, x, y, kmu }
let KG_CACHE = null;
function kgPlaces() {
  if (KG_CACHE) return KG_CACHE;
  KG_CACHE = {};
  for (const v of Object.keys(KG_VERS)) for (const p of (window.KG || {})[v] || []) {
    const pos = ((window.KG_MAPS || {})[v] || { pos: {} }).pos[p[0]];
    if (!pos) continue;
    KG_CACHE[p[0]] = { id: p[0], n: p[1], by: p[2], ll: [p[3], p[4]], cr: p[5], q: p.slice(6, 9), v, x: pos[0], y: pos[1], kmu: pos[2] };
  }
  return KG_CACHE;
}
const kgPlace = id => kgPlaces()[id];
const kgImg = id => `billeder/kg/${id}.jpg`;
const kgHideId = id => 'kg_' + id;
const kgSave = () => store.set(K_KG, KGG);
const kgSnap = () => { kgUndo.push(JSON.stringify(KGG)); if (kgUndo.length > 60) kgUndo.shift(); };
const kgP = () => KGG.players[KGG.turn];
function kgShuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/* ---------- timeglas: kan slås til og fra når som helst ---------- */
let kgTimerOn = store.get(K_KGSET, {}).timer !== false, kgLeft = KG_SECS, kgInt = null, kgOnEnd = null;
function kgTimerStart(onEnd) {
  clearInterval(kgInt); kgLeft = KG_SECS; kgOnEnd = onEnd;
  kgInt = setInterval(() => {
    if (!kgTimerOn || !$('#modal').classList.contains('hidden')) return;   // pause, mens en dialog er åben
    kgLeft--; kgTimerShow();
    if (kgLeft <= 0) { const f = kgOnEnd; kgTimerStop(); if (f) f(); }
  }, 1000);
  kgTimerShow();
}
function kgTimerStop() { clearInterval(kgInt); kgInt = null; kgOnEnd = null; kgTimerShow(); }
function kgTimerShow() {
  const b = $('#kgTimer'); if (!b) return;
  b.classList.toggle('on', kgTimerOn); b.classList.toggle('low', kgTimerOn && !!kgInt && kgLeft <= 10);
  b.innerHTML = `⏳<span class="gl"> Timeglas</span> <b>${!kgTimerOn ? 'fra' : kgInt ? kgLeft + ' s' : 'til'}</b>`;
}
function kgTimerToggle() {
  kgTimerOn = !kgTimerOn;
  const st = store.get(K_KGSET, {}); st.timer = kgTimerOn; store.set(K_KGSET, st);
  if (kgTimerOn && kgInt) kgLeft = Math.max(kgLeft, 15);   // slås det til midt i en tur, er der mindst 15 sekunder
  kgTimerShow();
}
// start timeglasset for den fase, spillet står i (også efter fortryd og genoptagelse)
function kgTimerForPhase() {
  if (!KGG) return kgTimerStop();
  if (KGG.phase === 'place') kgTimerStart(() => { if (KGG.phase === 'place') KGG.guess ? kgConfirm() : kgReveal(false, true); });
  else if (KGG.phase === 'quiz') kgTimerStart(() => kgAnswer(-1));
  else kgTimerStop();
}

/* ---------- opsætning ---------- */
function kgSetup() {
  const st = Object.assign({ v: 'dk', size: 'm', target: 20, flip: true }, store.get(K_KGSET, {}));
  const draw = () => {
    const pn = () => settings.names.map((n, i) => n.trim() || `Spiller ${i + 1}`);
    const n = Object.values(kgPlaces()).filter(p => p.v === st.v).length, R = KG_VERS[st.v].r;
    const seg = (id, cur, opts) => `<div class="seg" id="${id}">${opts.map(([v, t]) => `<button data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${t}</button>`).join('')}</div>`;
    $('#kgSetupBody').innerHTML = `
      <div class="card"><p class="intro">Et foto af et kendt sted vises. Sig stedets navn højt, og sæt cirklen på kortet, hvor du tror, det ligger.
        De andre afgør, om navnet var rigtigt. Rigtigt navn og stedet inden for cirklen giver 1 point – og så kommer tre quizspørgsmål om stedet til 1, 2 og 4 point.
        Efter hvert rigtigt svar vælger du: stop og behold pointene, eller fortsæt og risikér dem.</p></div>
      <div class="card"><h2>Spillere / hold</h2><div id="kgPl"></div></div>
      <div class="card"><h2>Kort</h2>${seg('kgVSeg', st.v, [['dk', 'Danmark'], ['eu', 'Vesteuropa'], ['uk', 'London & UK']])}
        <p class="hint">${n} steder${st.v === 'eu' ? ' – fra Portugal til Polen og fra Sicilien til Norge' : st.v === 'uk' ? ' – flest i London, resten i det lille kort over Storbritannien' : ' – med ekstra mange i Odense'}.</p></div>
      <div class="card"><h2>Cirklens størrelse</h2>${seg('kgSSeg', st.size, Object.entries(KG_SIZES).map(([k, t]) => [k, `${t} · ${R[k]} km`]))}
        <p class="hint">Cirklens radius. Jo mindre cirkel, jo sværere er det at ramme.${st.v === 'uk' ? ` I det lille Storbritannien-kort er cirklen lige så stor på skærmen – det svarer til ca. ${Math.round(R[st.size] * KG_MAPS.uk.inset.kmu / KG_MAPS.uk.kmu)} km.` : ''}</p></div>
      <div class="card"><h2>Spil til</h2>${seg('kgTSeg', st.target, [[10, '10 point'], [20, '20 point'], [30, '30 point']])}
        <p class="hint">Runden spilles færdig, så alle får lige mange ture. Står flere lige, spilles der videre.</p></div>
      <div class="card"><h2>Timeglas</h2>${seg('kgClSeg', kgTimerOn ? 1 : 0, [[1, '1 minut pr. svar'], [0, 'Fra – spil i ro og mag']])}
        <p class="hint">Kan også slås til og fra undervejs med ⏳ øverst i spillet.</p></div>
      ${setupFlip(st)}
      <div class="row center"><button class="btn primary big" id="kgGo">Start Kort &amp; godt</button><button class="btn big" id="kgRules0">Regler</button></div>`;
    renderPlayers($('#kgPl'), draw);
    const bind = (id, f) => document.querySelectorAll(`#${id} button`).forEach(b => b.onclick = () => { f(b.dataset.v); draw(); });
    bind('kgVSeg', v => st.v = v); bind('kgSSeg', v => st.size = v); bind('kgTSeg', v => st.target = +v);
    bind('kgClSeg', v => { if ((v === '1') !== kgTimerOn) kgTimerToggle(); });
    document.querySelectorAll('#kgSetupBody [data-flip] button').forEach(b => b.onclick = () => { st.flip = b.dataset.f === '1'; draw(); });
    $('#kgRules0').onclick = kgRules;
    $('#kgGo').onclick = async () => {
      const saved = store.get(K_KG, null);
      if (saved && saved.phase !== 'end' && !(await uiConfirm('Starte et nyt spil Kort & godt? Det gemte spil overskrives.', 'Start nyt'))) return;
      store.set(K_KGSET, Object.assign(store.get(K_KGSET, {}), { v: st.v, size: st.size, target: st.target, flip: st.flip }));
      kgStart(st, pn());
    };
  };
  showScreen('#kgSetup');
  draw();
}

function kgDeck(v) {
  const hidden = store.get(K_HIDE, {}), seen = store.get(K_KGSEEN, {});
  const all = Object.values(kgPlaces()).filter(p => p.v === v && !hidden[kgHideId(p.id)]).map(p => p.id);
  // steder, I ikke har set før, kommer først (de trækkes fra enden af bunken)
  return kgShuffle(all.filter(id => seen[id])).concat(kgShuffle(all.filter(id => !seen[id])));
}
function kgStart(st, names) {
  KGG = {
    v: st.v, size: st.size, rkm: KG_VERS[st.v].r[st.size], target: st.target,
    players: names.map((name, i) => ({ name, color: PCOL[i], pts: 0, hits: 0, side: sideOf(i) })),
    flip: !!st.flip, flipX: false,
    turn: 0, starter: 0, round: 1, deck: kgDeck(st.v), card: null, phase: 'place', winners: [],
  };
  kgUndo = []; kgNext(); kgShow();
}

/* ---------- turens gang ---------- */
function kgNext() {
  if (!KGG.deck.length) KGG.deck = kgDeck(KGG.v);
  KGG.card = KGG.deck.pop();
  const seen = store.get(K_KGSEEN, {}); seen[KGG.card] = 1;
  const left = Object.values(kgPlaces()).filter(p => p.v === KGG.v && !seen[p.id]).length;
  store.set(K_KGSEEN, left ? seen : Object.fromEntries(Object.entries(seen).filter(([id]) => (kgPlace(id) || {}).v !== KGG.v)));
  Object.assign(KGG, { phase: 'place', guess: null, km: null, hit: false, bank: 0, qi: 0, ans: null, help: false, result: '',
    ord: [0, 1, 2].map(() => kgShuffle([0, 1, 2])) });
  kgSave();
}
function kgConfirm() {
  if (KGG.phase !== 'place' || !KGG.guess) return;
  kgSnap();
  const c = kgPlace(KGG.card), M = KG_MAPS[KGG.v], g = KGG.guess;
  const inI = p => M.inset && p.x >= M.inset.clip[0][0] && p.x <= M.inset.clip[1][0] && p.y >= M.inset.clip[0][1] && p.y <= M.inset.clip[1][1];
  const d = Math.hypot(g.x - c.x, g.y - c.y);
  // cirklen tegnes med kortets målestok; afstanden i km regnes med målestokken ved stedet
  KGG.hit = inI(g) === inI(c) && d <= kgR();
  KGG.km = inI(g) === inI(c) ? d * c.kmu : null;
  kgReveal(true);
}
function kgReveal(placed, timeout) {
  kgTimerStop();
  if (!placed) { if (!timeout) kgSnap(); KGG.hit = false; KGG.km = null; }
  KGG.phase = 'name'; KGG.timeout = !!timeout;
  kgSave(); kgFocus(); kgRender();
}
function kgVerdict(ok) {
  kgSnap();
  if (ok && KGG.hit) { KGG.bank = 1; KGG.phase = 'quiz'; KGG.qi = 0; kgP().hits++; }
  else { KGG.phase = 'over'; KGG.bank = 0; KGG.result = ok ? 'Navnet var rigtigt, men stedet lå uden for cirklen.' : KGG.hit ? 'Placeringen ramte, men navnet var ikke rigtigt.' : 'Hverken navn eller placering ramte.'; }
  kgSave(); kgRender(); kgTimerForPhase();
}
function kgHelp() {
  kgSnap();
  KGG.help = true; KGG.bank = 0; KGG.guess = null; KGG.hit = false; KGG.km = null; KGG.phase = 'quiz'; KGG.qi = 0;
  kgSave(); kgFocus(); kgRender(); kgTimerForPhase();
}
function kgAnswer(i) {
  if (KGG.phase !== 'quiz') return;
  kgTimerStop(); kgSnap();
  const right = KGG.ord[KGG.qi].indexOf(0);
  KGG.ans = i;
  if (i === right) {
    KGG.bank += KG_PTS[KGG.qi];
    if (KGG.qi === 2) { KGG.phase = 'over'; KGG.result = 'Alle tre spørgsmål rigtige!'; }
    else KGG.phase = 'choice';
  } else {
    KGG.phase = 'over'; KGG.bank = 0;
    KGG.result = i < 0 ? 'Tiden løb ud – turens point ryger.' : 'Forkert svar – turens point ryger.';
  }
  KGG.answered = KGG.qi;
  kgSave(); kgRender();
}
function kgGoOn() { kgSnap(); KGG.qi++; KGG.ans = null; KGG.phase = 'quiz'; kgSave(); kgRender(); kgTimerForPhase(); }
function kgStop() { kgSnap(); KGG.phase = 'over'; KGG.result = `Du stoppede og beholder ${KGG.bank} point.`; KGG.stopped = true; kgSave(); kgRender(); }
function kgEndTurn() {
  kgSnap();
  kgP().pts += KGG.bank; KGG.stopped = false; KGG.answered = null;
  KGG.turn = (KGG.turn + 1) % KGG.players.length;
  if (KGG.turn === KGG.starter) {
    KGG.round++;
    const top = Math.max(...KGG.players.map(p => p.pts)), lead = KGG.players.filter(p => p.pts === top);
    if (top >= KGG.target && lead.length === 1) {
      KGG.phase = 'end'; KGG.winners = [KGG.players.indexOf(lead[0])];
      kgSave(); kgTimerStop(); kgRender(); return kgShowEnd();
    }
  }
  kgNext(); kgView(); kgRender(); kgTimerForPhase();
}

/* ---------- kortet: zoom, panorering og cirklen ---------- */
let kgVB = null, kgPtrs = new Map(), kgGest = null;
const kgSvg = () => $('#kgMap');
const kgR = () => KGG.rkm / KG_MAPS[KGG.v].kmu;
function kgMapBuild() {
  const M = KG_MAPS[KGG.v], I = M.inset;
  $('#kgMapWrap').innerHTML = `<svg id="kgMap" viewBox="0 0 ${M.W} ${M.H}" preserveAspectRatio="xMidYMid meet" aria-label="Kort over ${KG_VERS[KGG.v].name}">
      <rect class="kgsea" x="-5000" y="-5000" width="${M.W + 10000}" height="${M.H + 10000}"/>
      <path class="kgland" d="${M.land}"/><path class="kghome" d="${M.home}"/>${M.london ? `<path class="kgcity" d="${M.london}"/>${M.layers}` : ''}
      ${I ? `<rect class="kginset" x="${I.clip[0][0]}" y="${I.clip[0][1]}" width="${I.clip[1][0] - I.clip[0][0]}" height="${I.clip[1][1] - I.clip[0][1]}" rx="8"/>${I.land ? `<path class="kgland" d="${I.land}"/>` : ''}<path class="kghome" d="${I.d}"/>${I.box ? `<rect class="kgibox" x="${I.box[0]}" y="${I.box[1]}" width="${I.box[2]}" height="${I.box[3]}"/>` : ''}` : ''}
      <g id="kgMarks"></g></svg>
    <div class="kgzoom"><button class="gb" id="kgZin" aria-label="Zoom ind">+</button><button class="gb" id="kgZout" aria-label="Zoom ud">−</button><button class="gb" id="kgZall" aria-label="Hele kortet">⤢</button></div>
    <div class="kghint" id="kgHint"></div>`;
  const svg = kgSvg();
  svg.addEventListener('pointerdown', kgDown); svg.addEventListener('pointermove', kgMove);
  svg.addEventListener('pointerup', kgUp); svg.addEventListener('pointercancel', kgUp);
  svg.addEventListener('wheel', e => { e.preventDefault(); kgZoomAt(kgPt(e.clientX, e.clientY), e.deltaY < 0 ? 1.25 : 0.8); }, { passive: false });
  const mid = () => ({ x: kgVB.x + kgVB.w / 2, y: kgVB.y + kgVB.h / 2 });
  $('#kgZin').onclick = () => kgZoomAt(mid(), 1.6);
  $('#kgZout').onclick = () => kgZoomAt(mid(), 1 / 1.6);
  $('#kgZall').onclick = kgView;
  kgView();
}
function kgView() { const M = KG_MAPS[KGG.v]; kgVB = { x: 0, y: 0, w: M.W, h: M.H }; kgSetVB(); }
function kgSetVB() { const s = kgSvg(); if (s) s.setAttribute('viewBox', `${kgVB.x} ${kgVB.y} ${kgVB.w} ${kgVB.h}`); kgMarks(); }
// skærmpunkt → kortets koordinater. Regnes selv ud fra kortets kasse, så det også passer, når skærmen er vendt 180°
function kgPt(cx, cy) {
  const svg = kgSvg(), r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
  if (document.body.classList.contains('kgflip')) { cx = r.left + r.right - cx; cy = r.top + r.bottom - cy; }
  const k = Math.min(r.width / vb.width, r.height / vb.height), ox = r.left + (r.width - vb.width * k) / 2, oy = r.top + (r.height - vb.height * k) / 2;
  return { x: vb.x + (cx - ox) / k, y: vb.y + (cy - oy) / k };
}
function kgZoomAt(c, f) {
  const M = KG_MAPS[KGG.v], w = Math.min(M.W * 1.2, Math.max(M.W / 16, kgVB.w / f)), k = w / kgVB.w;
  kgVB = { x: c.x - (c.x - kgVB.x) * k, y: c.y - (c.y - kgVB.y) * k, w, h: kgVB.h * k }; kgSetVB();
}
// zoom ind på stedet (og gættet), når svaret vises
function kgFocus() {
  const M = KG_MAPS[KGG.v], c = kgPlace(KGG.card), g = KGG.guess, pad = KGG.v === 'eu' ? 90 : 60;
  const xs = [c.x].concat(g ? [g.x] : []), ys = [c.y].concat(g ? [g.y] : []);
  const x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, y0 = Math.min(...ys) - pad, y1 = Math.max(...ys) + pad;
  const w = Math.min(M.W, Math.max(x1 - x0, (y1 - y0) * M.W / M.H, M.W / 4)), h = w * M.H / M.W;
  kgVB = { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2, w, h }; kgSetVB();
}
function kgDown(e) {
  kgSvg().setPointerCapture(e.pointerId); kgPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (kgPtrs.size === 2) { const [a, b] = [...kgPtrs.values()]; kgGest = { type: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y) }; return; }
  const p = kgPt(e.clientX, e.clientY), g = KGG.guess;
  const onCircle = KGG.phase === 'place' && g && Math.hypot(p.x - g.x, p.y - g.y) <= Math.max(kgR() * 1.15, kgVB.w / 40);
  kgGest = { type: onCircle ? 'drag' : 'maybe', sx: e.clientX, sy: e.clientY, moved: false, ox: g && p.x - g.x, oy: g && p.y - g.y };
}
function kgMove(e) {
  if (!kgPtrs.has(e.pointerId)) return;
  const prev = kgPtrs.get(e.pointerId); kgPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (!kgGest) return;
  if (kgGest.type === 'pinch' && kgPtrs.size === 2) {
    const [a, b] = [...kgPtrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
    kgZoomAt(kgPt((a.x + b.x) / 2, (a.y + b.y) / 2), d / kgGest.d); kgGest.d = d; return;
  }
  if (kgGest.type === 'drag') { const p = kgPt(e.clientX, e.clientY); KGG.guess = { x: p.x - kgGest.ox, y: p.y - kgGest.oy }; kgGest.moved = true; kgMarks(); return; }
  if (Math.hypot(e.clientX - kgGest.sx, e.clientY - kgGest.sy) > 8) kgGest.moved = true;
  if (kgGest.moved) { const a = kgPt(prev.x, prev.y), b = kgPt(e.clientX, e.clientY); kgVB.x -= b.x - a.x; kgVB.y -= b.y - a.y; kgSetVB(); }
}
function kgUp(e) {
  kgPtrs.delete(e.pointerId);
  if (kgGest && kgGest.type === 'maybe' && !kgGest.moved && KGG.phase === 'place') {
    const p = kgPt(e.clientX, e.clientY); KGG.guess = { x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }; kgSave(); kgMarks(); kgRender();
  } else if (kgGest && kgGest.type === 'drag') { kgSave(); kgRender(); }
  kgGest = kgPtrs.size ? { type: 'none' } : null;
}
function kgMarks() {
  const box = $('#kgMarks'); if (!box || !KGG) return;
  const g = KGG.guess, dot = Math.max(1.5, kgVB.w / 260);
  let h = '';
  if (g) h += `<circle class="kgguess" cx="${g.x}" cy="${g.y}" r="${kgR()}"/><circle class="kggdot" cx="${g.x}" cy="${g.y}" r="${dot}"/>`;
  if (KGG.phase !== 'place' && KGG.card) {
    const c = kgPlace(KGG.card);
    if (g) h += `<line class="kglink" x1="${g.x}" y1="${g.y}" x2="${c.x}" y2="${c.y}"/>`;
    h += `<circle class="kgtruth ${KGG.hit ? '' : 'miss'}" cx="${c.x}" cy="${c.y}" r="${dot * 2.2}"/>`;
  }
  box.innerHTML = h;
}

/* ---------- visning ---------- */
function kgShow() {
  showScreen('#kortgodt'); keepAwake();
  kgMapBuild(); if (KGG.phase !== 'place' && KGG.phase !== 'end') kgFocus();
  kgRender(); kgTimerForPhase();
  if (KGG.phase === 'end') kgShowEnd();
}
function kgPhoto(c) {
  return `<button class="kgphoto" id="kgPhoto" aria-label="Se billedet større"><img src="${kgImg(c.id)}" alt="Foto af et sted"><span class="kgcr">Foto: ${esc(c.cr)}</span><span class="tlz" aria-hidden="true">⤢</span></button>`;
}
function kgRender() {
  if (!KGG) return;
  const c = kgPlace(KGG.card), P = kgP(), ph = KGG.phase, V = KG_VERS[KGG.v];
  $('#kgBar').textContent = `${V.name} · runde ${KGG.round} · cirkel ${KGG.rkm} km · spil til ${KGG.target}`;
  const name = `<div class="kgname">${esc(c.n)}<small>${esc(c.by)}</small></div>`;
  let h = `<div class="kgwho"><span class="dot" style="background:${P.color}"></span><b>${esc(P.name)}</b> har tur</div>`;
  if (ph !== 'end') h += kgPhoto(c);
  if (ph === 'place') {
    $('#kgHint').textContent = KGG.guess ? 'Træk i cirklen for at flytte den. Knib eller brug + og − for at zoome.' : 'Sig stedets navn højt – og tryk på kortet, hvor du tror, det ligger.';
    h += `<p class="kgtxt">Hvad er det – og hvor ligger det? Sig navnet højt, og sæt cirklen (${KGG.rkm} km) på kortet.</p>
      <button class="btn primary big" id="kgPlace" ${KGG.guess ? '' : 'disabled'}>Placér her</button>
      <button class="btn" id="kgHelpBtn">Ved det ikke – vis svaret</button>`;
  } else if (ph === 'name') {
    $('#kgHint').textContent = 'Grøn prik: stedet ramte inden for cirklen. Rød prik: uden for.';
    const dist = KGG.timeout && !KGG.guess ? 'Tiden løb ud – ingen placering.' : KGG.km == null ? (KGG.guess ? 'Placeringen ramte ikke.' : 'Ingen placering.')
      : `${KGG.km < 1 ? 'Under 1' : Math.round(KGG.km)} km fra stedet – ${KGG.hit ? 'inden for cirklen' : 'uden for cirklen'}.`;
    h += name + `<p class="kgres ${KGG.hit ? 'ok' : 'bad'}">${dist}</p>
      <p class="kgtxt">I andre: sagde ${esc(P.name)} det rigtige navn?</p>
      <div class="row"><button class="btn ok big" id="kgYes" style="flex:1">Ja, rigtigt</button><button class="btn bad big" id="kgNo" style="flex:1">Nej</button></div>`;
  } else if (ph === 'quiz' || ph === 'choice' || (ph === 'over' && KGG.answered != null && KGG.ans != null)) {
    $('#kgHint').textContent = 'Stedet er markeret på kortet.';
    const qi = ph === 'quiz' ? KGG.qi : KGG.answered, q = c.q[qi], ord = KGG.ord[qi], right = ord.indexOf(0);
    const ladder = `<div class="kgladder">${['a', 'b', 'c'].map((t, i) => {
      const done = i < qi || (i === qi && (ph === 'choice' || (ph === 'over' && KGG.ans === right)));
      const lost = i === qi && ph === 'over' && KGG.ans !== right;
      return `<span class="${done ? 'done' : lost ? 'lost' : i === qi ? 'cur' : ''}">${t} · ${KG_PTS[i]} point</span>`;
    }).join('')}</div>`;
    const opts = ord.map((k, i) => {
      let cls = 'kgopt'; if (ph !== 'quiz') { if (i === right) cls += ' right'; else if (i === KGG.ans) cls += ' wrong'; }
      return `<button class="btn ${cls}" data-i="${i}" ${ph === 'quiz' ? '' : 'disabled'}><b>${'ABC'[i]}</b> ${esc(q[1 + k])}</button>`;
    }).join('');
    h += name + ladder + (KGG.help && qi === 0 && ph === 'quiz' ? '<p class="kgtxt">Ingen point for stedet – men quizzen fortsætter.</p>' : '')
      + `<div class="kgq">${esc(q[0])}</div><div class="kgopts">${opts}</div>
      <div class="kgbank">Turens point: <b>${KGG.bank}</b></div>`;
    if (ph === 'choice') h += `<div class="row"><button class="btn big" id="kgStopBtn" style="flex:1">Stop og behold ${KGG.bank}</button>
      <button class="btn primary big" id="kgOn" style="flex:1">Fortsæt · +${KG_PTS[KGG.qi + 1]}</button></div>`;
    if (ph === 'over') h += `<p class="kgres ${KGG.bank ? 'ok' : 'bad'}">${KGG.result}</p>`;
  } else if (ph === 'over') {
    h += name + `<p class="kgres bad">${KGG.result}</p><p class="kgtxt">0 point denne tur.</p>`;
  } else if (ph === 'end') {
    h += `<p class="kgtxt">Spillet er slut.</p><button class="btn primary big" id="kgSeeEnd">Se resultatet</button>`;
  }
  if (ph === 'over') h += `<button class="btn primary big" id="kgNextBtn">Næste spiller</button><button class="btn link" id="kgFlag">⚑ Markér stedet eller et spørgsmål</button>`;
  $('#kgTurn').innerHTML = h;
  const top = Math.max(1, KGG.target);
  $('#kgPlayers').innerHTML = KGG.players.map((pl, i) => `<div class="pcard ${i === KGG.turn && ph !== 'end' ? 'cur' : ''}">
      <span class="dot" style="background:${pl.color}"></span><span class="nm">${esc(pl.name)}</span><b class="kscore">${pl.pts}</b>
      <div class="pbar"><i style="width:${Math.min(100, pl.pts / top * 100)}%"></i></div></div>`).join('');
  const on = (id, f) => { const el = document.getElementById(id); if (el) el.onclick = f; };
  on('kgPhoto', kgZoomPhoto); on('kgPlace', kgConfirm); on('kgHelpBtn', kgHelp);
  on('kgYes', () => kgVerdict(true)); on('kgNo', () => kgVerdict(false));
  on('kgStopBtn', kgStop); on('kgOn', kgGoOn); on('kgNextBtn', kgEndTurn); on('kgFlag', kgFlag); on('kgSeeEnd', kgShowEnd);
  document.querySelectorAll('#kgTurn .kgopt').forEach(b => b.onclick = () => kgAnswer(+b.dataset.i));
  $('#kgUndoBtn').disabled = !kgUndo.length;
  kgMarks(); kgTimerShow(); kgOrient();
}
// vend skærmen mod den, der har tur – og giv spilleren overfor sit eget felt
function kgOrient() {
  const p = KGG && KGG.players[KGG.turn], live = !!KGG && !$('#kortgodt').classList.contains('hidden');
  document.body.classList.toggle('kgflip', live && (!!KGG.flip && !!p && p.side === 'up') !== !!KGG.flipX);
  setFlipBtn($('#kgFlipBtn'), !!(KGG && KGG.flip));
  kgOpp();
}
// modspillerens felt: fotoet og det, der sker – svaret på quizspørgsmålet først, når det er afgjort
function kgOpp() {
  const on = !!KGG && !!KGG.flip && KGG.phase !== 'end' && !$('#kortgodt').classList.contains('hidden') && oppAcross(KGG.players, KGG.turn);
  if (!on) return oppView(false);
  const c = kgPlace(KGG.card), P = kgP(), ph = KGG.phase;
  const pic = `<img class="oppph" src="${kgImg(c.id)}" alt="">`;
  let body = '';
  if (ph === 'place') body = `<div class="oppq">Hvad er det – og hvor ligger det?</div><div class="oppa"><small>${esc(P.name)} siger navnet og sætter cirklen på kortet.</small></div>`;
  else {
    body = `<div class="oppq">${esc(c.n)} <small>${esc(c.by)}</small></div>`;
    if (ph === 'name') body += `<div class="oppa ${KGG.hit ? 'good' : 'wrong'}"><b>${KGG.hit ? 'Inden for cirklen' : 'Uden for cirklen'}</b> Sagde ${esc(P.name)} det rigtige navn?</div>`;
    else if (ph === 'quiz' || ph === 'choice' || (ph === 'over' && KGG.answered != null && KGG.ans != null)) {
      const qi = ph === 'quiz' ? KGG.qi : KGG.answered, q = c.q[qi], ord = KGG.ord[qi], right = ord.indexOf(0);
      body += `<div class="oppa"><span>${esc(q[0])}</span></div><div class="oppchips">${ord.map((k, i) => `<span class="oppchip ${ph !== 'quiz' ? (i === right ? 'ok' : i === KGG.ans ? 'bad' : '') : ''}">${'ABC'[i]} · ${esc(q[1 + k])}</span>`).join('')}</div>`;
    } else if (ph === 'over') body += `<div class="oppa wrong"><b>Turen er slut</b> ${esc(KGG.result || '')}</div>`;
  }
  oppView(true, `<div class="oppkg">${pic}<div class="oppkgt">${oppHead(`<b>${esc(P.name)}</b> har tur · ${KGG.bank || 0} point i turen`, P.color)}${body}</div></div>`);
}
function kgZoomPhoto() {
  const c = kgPlace(KGG.card), known = KGG.phase !== 'place';
  openModal(`<div class="tlzoom"><div class="zpic"><img src="${kgImg(c.id)}" alt="${known ? esc(c.n) : 'Foto af et sted'}"></div>
    <div class="qbody">${known ? `<div class="qtext">${esc(c.n)}</div><div class="zmeta">${esc(c.by)}</div>` : '<div class="zmeta">Hvad er det – og hvor ligger det?</div>'}
      <div class="hint">Knib, dobbelttryk eller brug +/– for at zoome · Foto: ${esc(c.cr)} · Wikimedia Commons</div>
      <div class="row"><button class="btn primary" id="kgZClose" style="flex:1">Luk</button></div></div></div>`);
  $('#kgZClose').onclick = closeModal;
  kgPicZoom($('.tlzoom .zpic'));
}
/* Zoom i det store foto: knib, dobbelttryk, scrollhjul og +/–; træk for at flytte, når der er zoomet ind. */
function kgPicZoom(box) {
  const img = box && box.querySelector('img'); if (!img) return;
  box.classList.add('kgpz');
  box.insertAdjacentHTML('beforeend', '<div class="kgpzbtn"><button class="btn icon" data-z="1.6" aria-label="Zoom ind">+</button><button class="btn icon" data-z="0.625" aria-label="Zoom ud">–</button></div>');
  let z = 1, x = 0, y = 0, g = null, lastTap = 0;
  const P = new Map();
  const clamp = () => {
    z = Math.min(6, Math.max(1, z));
    const mx = (img.offsetWidth * (z - 1)) / 2, my = (img.offsetHeight * (z - 1)) / 2;
    x = Math.min(mx, Math.max(-mx, x)); y = Math.min(my, Math.max(-my, y));
    img.style.transform = `translate(${x}px,${y}px) scale(${z})`;
    box.classList.toggle('zoomed', z > 1.01);
  };
  const zoomAt = (f, cx, cy) => { // cx/cy: punkt i forhold til billedets midte
    const nz = Math.min(6, Math.max(1, z * f)), k = nz / z;
    x = cx - (cx - x) * k; y = cy - (cy - y) * k; z = nz; clamp();
  };
  const fl = () => document.body.classList.contains('kgflip') ? -1 : 1;
  const rel = e => { const r = box.getBoundingClientRect(); return [fl() * (e.clientX - r.left - r.width / 2), fl() * (e.clientY - r.top - r.height / 2)]; };
  box.querySelectorAll('[data-z]').forEach(b => b.onclick = ev => { ev.stopPropagation(); zoomAt(+b.dataset.z, 0, 0); });
  img.addEventListener('dragstart', e => e.preventDefault());
  box.addEventListener('wheel', e => { e.preventDefault(); const [cx, cy] = rel(e); zoomAt(e.deltaY < 0 ? 1.25 : 0.8, cx, cy); }, { passive: false });
  box.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    box.setPointerCapture(e.pointerId); P.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (P.size === 2) { const [a, b] = [...P.values()]; g = { t: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y) }; }
    else { g = { t: 'pan', x: e.clientX, y: e.clientY };
      const now = Date.now(); if (now - lastTap < 300) { const [cx, cy] = rel(e); if (z > 1.01) { z = 1; x = y = 0; clamp(); } else zoomAt(2.5, cx, cy); lastTap = 0; } else lastTap = now; }
  });
  box.addEventListener('pointermove', e => {
    if (!P.has(e.pointerId) || !g) return;
    P.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (g.t === 'pinch' && P.size === 2) {
      const [a, b] = [...P.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      const r = box.getBoundingClientRect(), cx = fl() * ((a.x + b.x) / 2 - r.left - r.width / 2), cy = fl() * ((a.y + b.y) / 2 - r.top - r.height / 2);
      if (g.d > 0) zoomAt(d / g.d, cx, cy); g.d = d;
    } else if (g.t === 'pan' && z > 1.01) { x += fl() * (e.clientX - g.x); y += fl() * (e.clientY - g.y); g.x = e.clientX; g.y = e.clientY; clamp(); }
  });
  const up = e => { P.delete(e.pointerId); if (P.size === 1) { const [a] = [...P.values()]; g = { t: 'pan', x: a.x, y: a.y }; } else if (!P.size) g = null; };
  box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
}
function kgShowEnd() {
  const W = (KGG.winners || []).map(i => KGG.players[i]);
  openModal(`<div class="win"><div class="big-star">◎</div><div class="mtitle">${W.length ? esc(W[0].name) + ' vinder Kort &amp; godt!' : 'Spillet er slut'}</div>
    <div class="mtext">${KGG.players.slice().sort((a, b) => b.pts - a.pts).map(p => `${esc(p.name)}: ${p.pts} point (${p.hits} ${p.hits === 1 ? 'sted' : 'steder'} ramt)`).join(' · ')}</div>
    <div class="mtext">${KGG.round - 1} runder · ${KG_VERS[KGG.v].name} · cirkel ${KGG.rkm} km</div>
    <div class="row center" style="margin-top:20px"><button class="btn primary big" id="kgNew">Nyt spil</button><button class="btn big" id="kgHome2">Forsiden</button><button class="btn big" id="kgSee">Se kortet</button></div></div>`);
  $('#kgNew').onclick = () => { closeModal(); kgSetup(); };
  $('#kgHome2').onclick = goHome;
  $('#kgSee').onclick = closeModal;
}
function kgFlag() {
  const c = kgPlace(KGG.card), qi = KGG.answered != null ? KGG.answered : 0, q = c.q[qi];
  flagForm({ id: kgHideId(c.id), theme: 'Kort & godt', cat: `${KG_VERS[c.v].name}: ${c.n}`, q: `${c.n} (${c.by}) – spørgsmål ${'abc'[qi]}: ${q[0]}`, a: q[1], noun: 'stedet' });
}
function kgRules() {
  openModal(`<div class="qbody rules"><div class="mtitle">Regler for Kort &amp; godt</div>
    <ul>
      <li>Et foto af et kendt sted vises. Spilleren, der har tur, siger stedets navn højt og sætter cirklen på kortet, hvor stedet ligger. Tryk for at sætte cirklen, træk for at flytte den, knib for at zoome.</li>
      <li>Svaret vises. De andre spillere afgør, om navnet var rigtigt – det behøver ikke være ordret, bare det rigtige sted.</li>
      <li><b>Rigtigt navn og stedet inden for cirklen:</b> 1 point – og så kommer quizzen med tre spørgsmål om stedet: a (1 point), b (2 point) og c (4 point). Spørgsmål a skal besvares.</li>
      <li>Efter hvert rigtigt svar vælger man: <b>stop</b> og behold turens point – eller <b>fortsæt</b> til næste spørgsmål. Et forkert svar koster alle turens point.</li>
      <li><b>Ved det ikke:</b> svaret vises med det samme. Man får ikke point for stedet, men quizzen fortsætter som normalt.</li>
      <li>Forkert navn eller uden for cirklen: 0 point, og turen går videre.</li>
      <li><b>Timeglas:</b> 1 minut til at placere cirklen og 1 minut pr. spørgsmål. Løber tiden ud under placeringen, tæller cirklen, hvor den står. Løber den ud under quizzen, tæller det som et forkert svar. Timeglasset kan slås til og fra når som helst med ⏳.</li>
      <li>Først til det valgte antal point vinder. Runden spilles færdig, så alle får lige mange ture. Står flere lige, spilles der videre.</li>
    </ul>
    <div class="row center"><button class="btn primary" onclick="closeModal()">OK</button></div></div>`);
}
function kgMenu() {
  openModal(`<div class="qbody"><div class="mtitle">Menu</div>
    <div class="row center"><button class="btn" id="kgM1">Fortsæt</button><button class="btn" id="kgM2">Regler</button>
      <button class="btn" id="kgM3">Spring stedet over</button><button class="btn" id="kgM5">⟲ Vend skærmen</button>${fsMenuBtn()}<button class="btn" id="kgM4">Forsiden</button></div>
    <p class="hint">"Spring stedet over" giver spilleren et nyt sted uden at miste turen – fx hvis billedet afslører svaret.</p></div>`);
  $('#kgM5').onclick = () => { KGG.flipX = !KGG.flipX; kgSave(); closeModal(); kgRender(); };
  $('#kgM1').onclick = closeModal; $('#kgM2').onclick = kgRules; $('#kgM4').onclick = () => { kgTimerStop(); goHome(); };
  $('#kgM3').onclick = () => { closeModal(); if (KGG.phase === 'end') return; kgSnap(); kgNext(); kgView(); kgRender(); kgTimerForPhase(); };
}
function kgResume() {
  const g = store.get(K_KG, null); if (!g || !kgPlace(g.card)) return;
  KGG = g; kgUndo = []; kgShow();
}
function kgInit() {
  $('#kgMenu').onclick = kgMenu;
  $('#kgRulesBtn').onclick = kgRules;
  $('#kgTimer').onclick = kgTimerToggle;
  $('#kgFlipBtn').onclick = () => { if (!KGG) return; KGG.flip = !KGG.flip; kgSave(); kgOrient(); };
  $('#kgUndoBtn').onclick = () => {
    if (!kgUndo.length) return;
    const prev = KGG; KGG = JSON.parse(kgUndo.pop()); kgSave(); closeModal();
    if (prev.card !== KGG.card || prev.phase === 'place' !== (KGG.phase === 'place')) { if (KGG.phase === 'place') kgView(); else kgFocus(); }
    kgRender(); kgTimerForPhase();
  };
  $('#kgGoBtn').onclick = kgSetup;
  $('#kgResume').onclick = kgResume;
}
kgInit();
