'use strict';
/* =========================================================
   KRANSEN – quiz med 10 svar pr. kort, der går på tværs af temaerne.
   Kort ligger i kort/*.js som window.KRANS.push({...}).
   Kortformat:
     { set:'geografi', q:'Ligger byen i Jylland?', type:'yn'|'open', items:[{t:'Aarhus', a:true}, ...10] }
     – yn:   svaret er ja/nej; spilleren vælger Ja eller Nej, appen dømmer.
     – open: spilleren siger svaret højt; appen viser det rigtige svar, og bordet dømmer ✓/✗.
     – et item kan have shape:'DNK' (landesilhuet fra kort/lande-former.js) eller img:'billeder/x.jpg'.
   ========================================================= */
window.KRANS = window.KRANS || [];
const K_KR = 'kr_game', K_KRSEEN = 'kr_seen', K_KRSET = 'kr_settings';
let KR = null, krUndo = [];

const KR_SETS = () => {
  const base = [{ id: 'alm', name: 'Almen viden' }]
    .concat((window.THEMES || []).map(t => ({ id: t.id, name: t.name })))
    .concat([{ id: 'lande', name: 'Billeder: landes form' }, { id: 'billeder', name: 'Billeder: steder & ting' }, { id: 'malerier', name: 'Billeder: berømte malerier' }]);
  return base.map(s => ({ ...s, n: window.KRANS.filter(c => c.set === s.id).length })).filter(s => s.n > 0);
};
const krCardId = c => 'k' + hash(c.set + c.q + c.items.map(i => i.t || i.shape || i.img).join('|'));
const krSave = () => store.set(K_KR, KR);
const krSnap = () => { krUndo.push(JSON.stringify(KR)); if (krUndo.length > 80) krUndo.shift(); };

/* ---------- opsætning ---------- */
function krSetup() {
  const sets = KR_SETS();
  document.body.classList.remove('krflip');
  const st = Object.assign({ sets: sets.map(s => s.id), target: 30, flip: true, sides: [] }, store.get(K_KRSET, {}));
  const side = i => st.sides[i] || (i % 2 ? 'up' : 'down');
  st.sets = st.sets.filter(id => sets.some(s => s.id === id));
  if (!st.sets.length) st.sets = sets.map(s => s.id);
  const draw = () => {
    const total = window.KRANS.filter(c => st.sets.includes(c.set)).length;
    const pn = () => settings.names.map((n, i) => n.trim() || `Spiller ${i + 1}`);
    $('#krSetupBody').innerHTML = `
      <div class="card"><p class="intro">Hvert kort har ét spørgsmål og 10 svarmuligheder i en krans. På skift vælger I et svar – eller siger pas.
        Rigtigt = 1 point. Forkert = I mister kortets point og er ude af kortet. Siger I <b>pas</b>, beholder I kortets point.</p></div>
      <div class="card"><h2>Spillere / hold</h2><div id="krPl"></div></div>
      ${setupSets(sets, st)}
        <p class="hint">${total} kort valgt</p></div>
      <div class="card"><h2>Spil til</h2>
        <div class="seg krtarget" id="krTarget">${[15, 20, 30, 40, 50, 60].map(n => `<button data-n="${n}" class="${st.target === n ? 'on' : ''}">${n}</button>`).join('')}</div>
        <p class="hint">Point – standard er 30. 15–20 giver et kort spil, 50–60 et langt.</p></div>
      ${setupFlip(st)}
      <div class="row center"><button class="btn primary big" id="krGo" ${total ? '' : 'disabled'}>Start Quizisk Roulette</button>
        <button class="btn big" id="krRules0">Regler</button></div>`;
    renderPlayers($('#krPl'), draw);
    bindSetup($('#krSetupBody'), sets, st, draw);
    document.querySelectorAll('#krTarget button').forEach(b => b.onclick = () => { st.target = +b.dataset.n; draw(); });
    $('#krRules0').onclick = krRules;
    $('#krGo').onclick = async () => {
      const saved = store.get(K_KR, null);
      if (saved && saved.phase !== 'over' && !(await uiConfirm('Starte et nyt spil Quizisk Roulette? Det gemte spil overskrives.', 'Start nyt'))) return;
      store.set(K_KRSET, st); krStart(st);
    };
  };
  showScreen('#krSetup');
  draw();
}

function krStart(st) {
  const names = settings.names.map((n, i) => n.trim() || `Spiller ${i + 1}`);
  KR = {
    players: names.map((name, i) => ({ name, color: PCOL[i], score: 0, round: 0, status: 'in', side: sideOf(i) })),
    flip: !!st.flip, flipX: false, free: {}, revealAll: false,
    sets: st.sets, target: st.target, starter: 0, turn: 0, card: null, res: {}, phase: 'play', winner: null, n: 0,
  };
  krUndo = []; krNextCard(true); krShow();
}

function krPickCard() {
  const pool = window.KRANS.filter(c => KR.sets.includes(c.set));
  const hidden = store.get(K_HIDE, {});
  const ok = pool.filter(c => !hidden[krCardId(c)]);
  const seen = store.get(K_KRSEEN, {});
  let fresh = ok.filter(c => !seen[krCardId(c)]);
  if (!fresh.length) { ok.forEach(c => delete seen[krCardId(c)]); store.set(K_KRSEEN, seen); fresh = ok; }
  const c = fresh[Math.floor(Math.random() * fresh.length)];
  if (!c) return null;
  seen[krCardId(c)] = 1; store.set(K_KRSEEN, seen);
  // bland svarene, så de ikke altid står samme sted
  const order = c.items.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return { id: krCardId(c), set: c.set, q: c.q, type: c.type, kind: krKind(c), items: order.map(i => c.items[i]) };
}

function krNextCard(first) {
  if (!first) KR.starter = (KR.starter + 1) % KR.players.length;
  KR.players.forEach(p => { p.round = 0; p.status = 'in'; });
  KR.card = krPickCard(); KR.res = {}; KR.free = {}; KR.revealAll = false; KR.turn = KR.starter; KR.phase = 'play'; KR.n++;
  krSave();
}

/* ---------- spillogik ---------- */
const krActive = () => KR.players.filter(p => p.status === 'in');
function krAdvance() {
  const done = Object.keys(KR.res).length >= KR.card.items.length;
  if (done) KR.players.forEach(p => { if (p.status === 'in') { p.score += p.round; p.round = 0; p.status = 'pass'; } });
  if (!krActive().length) return krEndCard();
  for (let k = 1; k <= KR.players.length; k++) {
    const i = (KR.turn + k) % KR.players.length;
    if (KR.players[i].status === 'in') { KR.turn = i; break; }
  }
}
function krEndCard() {
  KR.phase = 'cardend'; KR.revealAll = true;           // vis automatisk de svar, ingen valgte
  const top = Math.max(...KR.players.map(p => p.score));
  if (top >= KR.target) {
    const leaders = KR.players.filter(p => p.score === top);
    if (leaders.length === 1) { KR.phase = 'over'; KR.winner = KR.players.indexOf(leaders[0]); }
  }
}
function krJudge(i, correct, said) {
  krSnap();
  const p = KR.players[KR.turn];
  KR.res[i] = { ok: correct, by: KR.turn, said };
  if (correct) p.round += 1; else { p.round = 0; p.status = 'out'; }
  krAdvance(); krSave(); closeModal(); krRender();
  if (KR.phase !== 'play') krShowEnd();
}
function krPass() {
  if (KR.phase === 'cardend') { krSnap(); closeModal(); krNextCard(); krRender(); return; }
  if (KR.phase === 'over') { krShowEnd(); return; }
  if (KR.phase !== 'play') return;
  krSnap();
  const p = KR.players[KR.turn];
  p.score += p.round; p.round = 0; p.status = 'pass';
  krAdvance(); krSave(); krRender();
  if (KR.phase !== 'play') krShowEnd();
}

/* ---------- visning ---------- */
const krLeft = () => KR.card.items.filter((_, i) => !KR.res[i] && !KR.free[i]).length * (KR.revealAll ? 0 : 1);
// vend skærmen (kransen + dialoger) mod den spiller, der har tur
function krOrient() {
  const p = KR.players[KR.turn];
  const up = (!!KR.flip && !!p && p.side === 'up') !== !!KR.flipX;
  document.body.classList.toggle('krflip', up);
  setFlipBtn($('#krFlipBtn'), !!KR.flip);
  krOpp();
}
// modspillerens felt i rouletten: spørgsmålet, det valgte felt (svaret først, når det er vist) og de svar, der er vist
let KR_OPP = null;
function krOpp() {
  const on = !!KR && !!KR.flip && !$('#kransen').classList.contains('hidden') && oppAcross(KR.players, KR.turn);
  if (!on) return oppView(false);
  const c = KR.card, yn = c.type === 'yn', p = KR.players[KR.turn];
  const lbl = it => it.img ? `<img class="oppimg" src="${esc(it.img)}" alt="">` : it.shape && window.SHAPES && SHAPES[it.shape]
    ? `<svg class="oppimg" viewBox="0 0 ${SHAPES[it.shape].w} ${SHAPES[it.shape].h}"><path d="${SHAPES[it.shape].d}"/></svg>` : esc(it.t);
  const ans = it => yn ? (it.a ? '✓ Sandt' : '✗ Falsk') : esc(String(it.a));
  const end = KR.phase !== 'play';
  const chips = c.items.map((it, i) => { const r = KR.res[i], shown = r || (end && (KR.revealAll || KR.free[i]));
    return shown && !(KR_OPP && KR_OPP.i === i) ? `<span class="oppchip ${r ? (r.ok ? 'ok' : 'bad') : ''}">${lbl(it)} <b>${ans(it)}</b></span>` : ''; }).join('');
  let now = '';
  if (KR_OPP && !end) { const it = c.items[KR_OPP.i], note = krNote(c, it);
    now = `<div class="oppa"><b>${esc(p.name)} valgte</b>${lbl(it)}${KR_OPP.show ? ` → ${ans(it)}${note ? `<small> – ${esc(note)}</small>` : ''}` : ''}</div>`; }
  oppView(true, `${oppHead(end ? 'Kortet er slut – alle svar' : `<b>${esc(p.name)}</b>s tur`)}<div class="oppq">${esc(c.q.replace(/\s\(\d\)$/, ''))}</div>${now}${chips ? `<div class="oppchips">${chips}</div>` : ''}`);
}
// gratis gæt efter kortet: vis ét svar ad gangen uden point
function krFreeAsk(i) {
  const c = KR.card, it = c.items[i];
  const face = krFace(c, it, false), faceA = krFace(c, it, true);
  openModal(`<div class="qbody"><div class="mtext"><b>Gratis gæt</b> · ${esc(c.q)}</div>${face}
    <div class="mtext">${c.type === 'yn' ? 'Sandt eller falsk? Gæt højt' : 'Sig svaret højt'} – og tryk så "Vis svar". Det tæller ikke i pointene.</div>
    <div class="row center"><button class="btn primary big" id="krFRev">Vis svar</button><button class="btn big" id="krFNo">Fortryd</button></div></div>`);
  $('#krFNo').onclick = closeModal;
  $('#krFRev').onclick = () => {
    KR.free[i] = 1; krSave();
    const yn = c.type === 'yn';
    openModal(`<div class="qbody"><div class="mtext"><b>Gratis gæt</b> · ${esc(c.q)}</div>${faceA}
      <div class="qans ${yn ? (it.a ? 'good' : 'wrong') : ''}"><b>Svar</b>${yn ? (it.a ? '✓ Sandt' : '✗ Falsk') : esc(String(it.a))}${krNote(c, it) ? `<small> – ${esc(krNote(c, it))}</small>` : ''}</div>
      <div class="row center"><button class="btn primary big" id="krFOk">OK</button></div></div>`);
    $('#krFOk').onclick = () => { closeModal(); krRender(); if (!krLeft()) krShowEnd(); };
  };
}
// når kortet er slut: tryk på et svar for at se det stort med detaljer
function krLook(i) {
  const c = KR.card, it = c.items[i], r = KR.res[i], yn = c.type === 'yn';
  if (!r && !KR.free[i] && !KR.revealAll) return krFreeAsk(i);
  const note = krNote(c, it);
  openModal(`<div class="qbody"><div class="mtext">${esc(c.q)}</div>${krFace(c, it, true)}
    <div class="qans ${yn ? (it.a ? 'good' : 'wrong') : ''}"><b>Svar</b>${yn ? (it.a ? '✓ Sandt' : '✗ Falsk') : esc(String(it.a))}${note ? `<small> – ${esc(note)}</small>` : ''}</div>
    ${r ? `<div class="mtext">Valgt af ${esc(KR.players[r.by].name)} – ${r.ok ? 'rigtigt' : 'forkert'}</div>` : ''}
    <div class="row center"><button class="btn primary big" onclick="closeModal()">OK</button></div></div>`);
}
function krItemFace(it, big) {
  if (it.shape && window.SHAPES && SHAPES[it.shape]) {
    const s = SHAPES[it.shape];
    return `<svg class="shape" viewBox="0 0 ${s.w} ${s.h}"><path d="${s.d}"/></svg>`;
  }
  if (it.img) return `<img class="kimg" src="${esc(it.img)}" alt="">`;
  return `<span class="kt">${esc(it.t)}</span>`;
}
// billede + kreditering; ved malerier vises krediteringen (maler og år) først sammen med svaret
const krFace = (c, it, answered) => `<div class="kbig">${krItemFace(it, true)}</div>${it.credit && (answered || c.set !== 'malerier')
  ? `<div class="kcredit">${c.set === 'malerier' ? '' : 'Foto: '}${esc(it.credit)}</div>` : ''}`;
// ekstra oplysning i svaret: kortets egen note, ellers hvad billedet/piktogrammet viser (land, sted, maleri – maler, år)
let KR_PIC = null;
function krNote(c, it) {
  if (it.note) return it.note;
  const ans = String(it.a).toLowerCase(), parts = [];
  if (it.shape && window.SHAPES && SHAPES[it.shape]) parts.push(SHAPES[it.shape].n);
  if (it.img) {
    if (!KR_PIC) {
      KR_PIC = {};
      window.KRANS.forEach(k => k.type === 'open' && k.items.forEach(x => {
        if (!x.img) return;
        const e = KR_PIC[x.img] = KR_PIC[x.img] || {};
        if (/^Hvad hedder|^Hvad er genstanden|^Hvem er/.test(k.q)) e.name = e.name || x.a;
        else if (/^Hvem malede/.test(k.q)) e.by = x.a;
        const y = /^(.+?) \(((?:ca\. )?\d{3,4}(?:[–-]\d{2,4})?)\)/.exec(x.credit || ''); if (y) { e.year = y[2]; if (k.set === 'malerier') e.by = e.by || y[1]; }
      }));
    }
    const e = KR_PIC[it.img] || {}, name = e.name || (window.KR_NAVN || {})[it.img];
    if (name) parts.push(name);
    if (c.set === 'malerier') { if (e.by) parts.push(e.by); if (e.year) parts.push(e.year); }
  }
  return parts.filter(p => p.toLowerCase() !== ans && !ans.includes(p.toLowerCase())).join(', ');
}
const krAnsText = (card, it) => card.type === 'yn' ? (it.a ? '✓' : '✗') : String(it.a);
// Kategori som i reglerne: Sandt/falsk, Nummer, Rækkefølge, Århundrede/årti, Farve eller Diverse
const krKind = c => c.kind || (c.type === 'yn' ? 'Sandt/falsk'
  : c.items.every(it => /^[\d.,\s–-]+$/.test(String(it.a))) ? 'Nummer' : 'Diverse');

function krShow() {
  showScreen('#kransen');
  keepAwake(); krRender();
  if (KR.phase !== 'play') krShowEnd();
}
function krRender() {
  KR_OPP = null;
  const c = KR.card;
  const setName = (KR_SETS().find(s => s.id === c.set) || { name: c.set }).name;
  const p = KR.players[KR.turn];
  const n = c.items.length;
  $('#krRing').innerHTML = c.items.map((it, i) => {
    const a = (-90 + i * 360 / n) * Math.PI / 180;
    const big = $('#krWrap').clientWidth < 560, rr = big ? 38.5 : 37.5;
    const x = 50 + rr * Math.cos(a), y = 50 + rr * Math.sin(a);
    const r = KR.res[i], end = KR.phase !== 'play';
    const shown = end && (KR.free[i] || KR.revealAll);
    const showAns = r || shown;
    const cls = r ? (r.ok ? 'ok' : 'bad') : end ? (shown ? 'rest' : 'free') : '';
    return `<button class="kitem ${cls}${big ? ' small' : ''} ${it.shape || it.img ? 'pic' : ''}" data-i="${i}" style="left:${x}%;top:${y}%" ${showAns && !end ? 'disabled' : ''}>
      ${krItemFace(it)}${showAns ? `<span class="ka">${esc(krAnsText(c, it))}</span>` : ''}</button>`;
  }).join('');
  $('#krCenter').innerHTML = `<div class="kset">${esc(setName)} · kort ${KR.n}</div><div class="kkind k-${(c.kind || krKind(c)).replace(/[^a-zA-Z]/g, '')}">${esc(c.kind || krKind(c))}</div>
    <div class="kq">${esc(c.q.replace(/\s\(\d\)$/, ''))}</div>
    ${KR.phase === 'play' ? `<div class="kwho"><span class="dot" style="background:${p.color}"></span>${esc(p.name)}s tur</div>
      <div class="khint">${c.type === 'yn' ? 'Vælg et svar, du mener er sandt – eller sig pas' : 'Vælg et felt og sig svaret højt – eller sig pas'}</div>`
    : krLeft() ? `<div class="kwho">Gratis gæt</div><div class="khint">Tryk på et svar for at gætte – det tæller ikke i pointene</div>
      <button class="btn kall" id="krAllAns">Vis alle svar</button>` : ''}`;
  $('#krPlayers').innerHTML = KR.players.map((pl, i) => `<div class="pcard ${i === KR.turn && KR.phase === 'play' ? 'cur' : ''} st-${pl.status}">
      <span class="dot" style="background:${pl.color}"></span><span class="nm">${esc(pl.name)}</span>
      <span class="kstat">${pl.status === 'out' ? 'Ude af runden' : pl.status === 'pass' ? 'Har passet' : ''}</span>
      <span class="kround">${pl.round ? '+' + pl.round : ''}</span>
      <b class="kscore">${pl.score}</b>
      <div class="pbar"><i style="width:${Math.min(100, Math.round(pl.score / KR.target * 100))}%"></i></div></div>`).join('');
  $('#krBar').textContent = `${setName} · kort ${KR.n} · spil til ${KR.target} point`;
  $('#krPass').disabled = false;
  $('#krPass').textContent = KR.phase === 'play' ? `Pas – ${p.name} gemmer ${p.round} point` : KR.phase === 'over' ? 'Se resultatet' : 'Næste kort →';
  document.querySelectorAll('.kitem').forEach(b => b.onclick = () => KR.phase === 'play' ? krAsk(+b.dataset.i) : krLook(+b.dataset.i));
  const all = document.getElementById('krAllAns'); if (all) all.onclick = () => { KR.revealAll = true; krSave(); krRender(); };
  krOrient();
  krFit();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(krFit);
}
// formindsk teksten i hver boble, til den passer uden at ord bliver klippet
function krFit() {
  const minF = 9;
  document.querySelectorAll('#krRing .kt').forEach(el => {
    el.classList.remove('brk');
    let f = parseFloat(getComputedStyle(el.parentNode).fontSize); el.style.fontSize = f + 'px';
    const over = () => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
    for (let k = 0; k < 30 && over() && f > minF; k++) { f *= 0.92; el.style.fontSize = f + 'px'; }
    if (over()) {                     // stadig for langt: del lange ord med bindestreg frem for at klippe dem
      el.classList.add('brk');
      for (let k = 0; k < 6 && over() && f > 7; k++) { f *= 0.94; el.style.fontSize = f + 'px'; }
    }
  });
}
window.addEventListener('resize', () => { if (KR && !$('#kransen').classList.contains('hidden')) krRender(); });

function krAsk(i) {
  const c = KR.card, it = c.items[i], p = KR.players[KR.turn];
  KR_OPP = { i, show: false }; krOpp();   // svaret vises først, når det vises på skærmen
  const unpick = () => { KR_OPP = null; closeModal(); krOpp(); };
  const face = krFace(c, it, false), faceA = krFace(c, it, true);
  const flag = `<button class="btn link" id="krFlag">⚑ Markér kortet</button>`;
  if (c.type === 'yn') {
    openModal(`<div class="qbody"><div class="mtext"><b>${esc(p.name)}</b> · ${esc(c.q)}</div>${face}
      <div class="mtext">Vælger ${esc(p.name)} dette som et <b>sandt</b> svar?</div>
      <div class="qbtns"><button class="btn" id="krCancel2">Nej, fortryd</button><button class="btn ok" id="krYes">Ja, vælg det</button></div>
      <div class="row center">${flag}</div></div>`);
    $('#krCancel2').onclick = unpick;
    $('#krYes').onclick = () => {
      const correct = !!it.a;
      KR_OPP.show = true; krOpp();
      openModal(`<div class="qbody"><div class="mtext"><b>${esc(p.name)}</b> · ${esc(c.q)}</div>${faceA}
        <div class="qans ${correct ? 'good' : 'wrong'}"><b>Svar</b>${correct ? '✓ Sandt' : '✗ Falsk'}${krNote(c, it) ? ` – ${esc(krNote(c, it))}` : ''}</div>
        <div class="mtitle">${correct ? '✓ Rigtigt! +1 point' : `✗ Forkert – ${esc(p.name)} mister kortets point og er ude`}</div>
        <div class="row center"><button class="btn primary big" id="krOk">Videre</button></div></div>`);
      $('#krOk').onclick = () => krJudge(i, correct);
    };
  } else {
    openModal(`<div class="qbody"><div class="mtext"><b>${esc(p.name)}</b> · ${esc(c.q)}</div>${face}
      <div class="mtext">Sig svaret højt – og tryk så "Vis svar".</div>
      <div class="row center"><button class="btn primary big" id="krRev">Vis svar</button></div>
      <div class="row center"><button class="btn link" id="krCancel">Fortryd valget</button>${flag}</div></div>`);
    $('#krRev').onclick = () => {
      KR_OPP.show = true; krOpp();
      openModal(`<div class="qbody"><div class="mtext"><b>${esc(p.name)}</b> · ${esc(c.q)}</div>${faceA}
        <div class="qans"><b>Svar</b>${esc(String(it.a))}${krNote(c, it) ? `<small> – ${esc(krNote(c, it))}</small>` : ''}</div>
        <div class="qbtns"><button class="btn bad" id="krNo">✗ Forkert</button><button class="btn ok" id="krYes">✓ Rigtigt</button></div></div>`);
      $('#krYes').onclick = () => krJudge(i, true); $('#krNo').onclick = () => krJudge(i, false);
    };
  }
  const cancel = document.getElementById('krCancel'); if (cancel) cancel.onclick = unpick;
  const fl = document.getElementById('krFlag'); if (fl) fl.onclick = () => krFlag();
}

function krFlag() {
  const c = KR.card;
  const setName = (KR_SETS().find(s => s.id === c.set) || { name: c.set }).name;
  flagForm({ id: c.id, theme: 'Quizisk Roulette', cat: setName, q: c.q, noun: 'kortet',
    a: c.items.map(it => `${it.t || it.shape || it.img}=${krAnsText(c, it)}`).join('; ') });
}
function krShowEnd() {
  krRender();
  if (KR.phase === 'over') {
    const w = KR.players[KR.winner];
    openModal(`<div class="win"><div class="big-star">◎</div><div class="mtitle">${esc(w.name)} vinder Quizisk Roulette!</div>
      <div class="mtext">${KR.players.slice().sort((a, b) => b.score - a.score).map(p => `${esc(p.name)}: ${p.score}`).join(' · ')}</div>
      <div class="row center" style="margin-top:20px"><button class="btn primary big" id="krNew">Nyt spil</button><button class="btn big" id="krHome">Forsiden</button>
        ${krLeft() ? `<button class="btn big" id="krFree">Gæt resten gratis</button>` : ''}</div></div>`);
    $('#krNew').onclick = () => { closeModal(); krSetup(); };
    const fr = document.getElementById('krFree'); if (fr) fr.onclick = closeModal;
    $('#krHome').onclick = krHome;
    return;
  }
  const lead = KR.players.slice().sort((a, b) => b.score - a.score);
  const left = krLeft();
  setTimeout(() => {
    openModal(`<div class="qbody"><div class="mtitle">Kortet er slut</div>
      <div class="mtext">Stillingen: ${lead.map(p => `<b>${esc(p.name)}</b> ${p.score}`).join(' · ')}</div>
      ${KR.card.items.some((_, i) => !KR.res[i]) ? '<div class="mtext">De svar, I ikke valgte, vises nu på kortet.</div>' : ''}
      ${left ? `<div class="mtext">Der er ${left} svar tilbage. I kan gætte på dem ét ad gangen – det tæller ikke i pointene.</div>` : ''}
      <div class="row center">${left ? `<button class="btn primary big" id="krFree">Gæt gratis</button>` : ''}
        ${left ? '' : `<button class="btn primary big" id="krLook">Se svarene</button>`}
        <button class="btn big" id="krNext">Næste kort</button></div></div>`);
    $('#krNext').onclick = () => { krSnap(); closeModal(); krNextCard(); krRender(); };
    const fr = document.getElementById('krFree'); if (fr) fr.onclick = closeModal;
    const lk = document.getElementById('krLook'); if (lk) lk.onclick = closeModal;
  }, 350);
}
function krHome() { goHome(); }
function krRules() {
  openModal(`<div class="qbody rules"><div class="mtitle">Regler for Quizisk Roulette</div>
    <ul>
      <li>Hvert kort har et spørgsmål og 10 svarmuligheder i en krans. Spillerne skiftes til at <b>svare</b> eller sige <b>pas</b>.</li>
      <li><b>Sandt/falsk-kort:</b> Kun nogle af de 10 er sande (mindst 4, og der er altid falske imellem). Man må kun vælge et svar, man mener er <b>sandt</b>. Man ved aldrig, hvor mange sande der er – tror man, der kun er falske tilbage, siger man pas.</li>
      <li><b>Nummer, rækkefølge, årti, farve og diverse:</b> Alle 10 felter har et svar. Man vælger et felt, siger svaret højt, og bordet dømmer, når svaret vises.</li>
      <li>Rigtigt svar: 1 point. Man kan fortsætte, næste gang det bliver ens tur.</li>
      <li>Forkert svar: man mister alle point fra dette kort og kan ikke svare mere på kortet. (Point fra tidligere kort beholder man.)</li>
      <li>Pas: man beholder kortets point, men kan ikke svare mere på kortet.</li>
      <li>Kortet slutter, når alle 10 svar er brugt, eller når alle har sagt pas eller er ude. Så lægges pointene sammen.</li>
      <li>Når kortet er slut, vises de svar, ingen valgte, automatisk på kortet. Tryk på et svar for at se det stort – fx med det præcise årstal eller landets navn. Tryk så på "Næste kort".</li>
      <li>Næste kort startes af spilleren efter den, der startede sidst. Standard er at spille til <b>30 point</b> – eller kortere (15–20) eller længere (40–60).</li>
    </ul>
    <div class="row center"><button class="btn primary" onclick="closeModal()">OK</button></div></div>`);
}
function krMenu() {
  openModal(`<div class="qbody"><div class="mtitle">Menu</div>
    <div class="row center">
      <button class="btn" id="krM1">Fortsæt</button><button class="btn" id="krM2">Regler</button>
      <button class="btn" id="krM3">Spring kortet over</button><button class="btn" id="krM5">⟲ Vend skærmen</button>${fsMenuBtn()}<button class="btn" id="krM4">Forsiden</button></div></div>`);
  $('#krM1').onclick = closeModal;
  $('#krM5').onclick = () => { KR.flipX = !KR.flipX; krSave(); closeModal(); krRender(); }; $('#krM2').onclick = krRules; $('#krM4').onclick = krHome;
  $('#krM3').onclick = () => { krSnap(); KR.players.forEach(p => { p.round = 0; }); closeModal(); krNextCard(); krRender(); };
}
function krInit() {
  $('#krPass').onclick = krPass;
  $('#krUndo').onclick = () => { if (!krUndo.length) return; KR = JSON.parse(krUndo.pop()); krSave(); closeModal(); krRender(); };
  $('#krMenu').onclick = krMenu;
  $('#krFlipBtn').onclick = () => { if (!KR) return; KR.flip = !KR.flip; krSave(); krOrient(); };
  $('#krRulesBtn').onclick = krRules;
}
krInit();
