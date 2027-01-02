// Browsertest af alle tre spil (Playwright).  Kør:  node tests/spil.js
// Starter sin egen lille webserver, åbner appen på telefon- og tabletstørrelse og spiller hvert spil igennem.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
let fails = 0;
const check = (ok, msg) => { console.log((ok ? '  ✓ ' : '  ✗ ') + msg); if (!ok) fails++; };

(async () => {
  await new Promise(r => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/index.html`;
  const browser = await chromium.launch();
  for (const [w, h, name] of [[412, 915, 'telefon'], [1280, 800, 'tablet']]) {
    console.log(`— ${name} (${w}×${h})`);
    const p = await browser.newPage({ viewport: { width: w, height: h } });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(url); await p.evaluate(() => localStorage.clear()); await p.reload();
    check(await p.isVisible('#home'), 'forsiden vises');

    // Stjernejagt: opsætning, start, slå, tilbage
    await p.click('#sjGo'); await p.click('#plist [data-add]');
    check(await p.evaluate(() => settings.names.length) === 3, 'spiller tilføjet i den fælles liste');
    await p.click('#startBtn'); await p.waitForTimeout(300);
    check(await p.isVisible('#game'), 'Stjernejagt starter');
    await p.evaluate(() => roll(3)); await p.waitForTimeout(200);
    check(await p.evaluate(() => S.phase === 'move'), 'Stjernejagt: slag giver valg af felt');
    // vend skærm: modspilleren overfor får spørgsmål og svar i sin ende af skærmen
    check(await p.evaluate(() => { S.flip = true; ask(0, 'normal'); if (S.q.source !== 'app') loadAppQuestion(); render(); showQuestion();
      const e = document.getElementById('opp'); const a0 = e.classList.contains('show') && e.textContent.includes(S.q.item.q) && !e.querySelector('.oppa');
      document.getElementById('revBtn').click(); const a = a0 && e.textContent.includes(S.q.item.a);
      S.flip = false; sjOrient(); const b = !e.classList.contains('show'); closeModal(); S.phase = 'roll'; render(); return a && b; }), 'Stjernejagt: modspillerens felt viser spørgsmålet, svaret først efter "Vis svar", kun med vend skærm');
    await p.evaluate(() => goHome());
    check(await p.isVisible('#sjResume'), 'forsiden viser "Fortsæt" for Stjernejagt');

    // Quizisk Roulette: spil et kort færdigt med pas
    await p.click('#krGoBtn'); await p.click('#krGo'); await p.waitForTimeout(300);
    check(await p.isVisible('#kransen'), 'rouletten starter');
    while (await p.evaluate(() => KR.phase === 'play')) { await p.click('#krPass'); await p.waitForTimeout(50); }
    await p.waitForTimeout(500);
    check(await p.evaluate(() => KR.players.every(x => x.score === 0)), 'rouletten: pas giver ingen point');
    check(await p.evaluate(() => !document.getElementById('krFree') && document.querySelectorAll('.kitem .ka').length === KR.card.items.length), 'rouletten: de resterende svar vises automatisk, når alle har passet');
    await p.click('#krLook');
    await p.click('.kitem >> nth=0'); check(await p.isVisible('#mbox .qans'), 'rouletten: et afsløret svar kan ses stort'); await p.evaluate(() => closeModal());
    check(await p.evaluate(() => { const c = KRANS.find(k => k.kind === 'Årti' && k.items[0].t), d = KRANS.find(k => k.type === 'yn' && k.items[0].shape);
      return /^\d{4}|ca\./.test(krNote(c, c.items[0])) && krNote(d, d.items[0]) === SHAPES[d.items[0].shape].n; }), 'rouletten: præcist årstal og landets navn vises i svaret');
    // tekst må ikke klippes i boblerne (alle kort)
    const clipped = await p.evaluate(() => {
      let bad = 0; const keep = KR.card;
      for (const c of window.KRANS.filter(c => c.items.every(i => i.t))) {
        KR.card = { ...c, id: 'x', kind: krKind(c), items: c.items }; KR.phase = 'play'; KR.res = {}; krRender();
        document.querySelectorAll('#krRing .kt').forEach(el => { if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) bad++; });
      }
      KR.card = keep; return bad;
    });
    check(clipped === 0, `rouletten: ingen klippet tekst i boblerne (${clipped})`);
    await p.evaluate(() => goHome());

    // Tidslinje: 2 runder, spiller 1 placerer rigtigt, spiller 2 forkert
    await p.click('#tlGoBtn'); await p.click('#tlRoundSeg button[data-n="2"]'); await p.click('#tlGo'); await p.waitForTimeout(300);
    check(await p.evaluate(() => TLG.line.length === 4), 'Tidslinje starter med 4 kort');
    await p.click('#tlHand .tlcard >> nth=0'); await p.click('#tlHand .tlcard >> nth=0');
    check(await p.evaluate(() => !!document.querySelector('#mbox .tlzoom') && TLG.sel === 0), 'Tidslinje: tryk på valgt kort viser det stort');
    await p.click('#tlZClose'); await p.click('#tlLine .tlcard >> nth=0');
    check(await p.evaluate(() => !!document.querySelector('#mbox .tlzoom .zyear')), 'Tidslinje: kort på tidslinjen kan ses stort med årstal');
    await p.click('#tlZClose');
    await p.evaluate(() => { const c = tlCards().find(x => x.img); tlZoom(c); });
    await p.waitForTimeout(200);
    const tzb = await p.locator('.tlzoom .zpic').boundingBox();
    await p.mouse.move(tzb.x + tzb.width / 2, tzb.y + tzb.height / 2); await p.mouse.wheel(0, -300); await p.waitForTimeout(100);
    check(await p.evaluate(() => /scale\((?!1\))/.test(document.querySelector('.tlzoom .zpic img').style.transform) && !!document.querySelector('.kgpzbtn')), 'Tidslinje: billedet kan zoomes');
    await p.click('#tlZClose'); await p.evaluate(() => { TLG.sel = null; tlRender(); });
    let turns = 0;
    while (await p.evaluate(() => TLG.phase === 'play') && turns < 60) {
      const r0 = await p.evaluate(() => TLG.round);
      if (await p.evaluate(() => TLG.sel === null)) await p.click('#tlHand .tlcard >> nth=0');
      const s = await p.evaluate(() => TLG.turn === 0 ? tlCorrectSlot(tlById(TLG.players[0].hand[TLG.sel])) : 0);
      await p.click(`.tlslot[data-s="${s}"]`); await p.click('#tlOk'); turns++;
      if (await p.evaluate(() => TLG.round) !== r0) { await p.waitForTimeout(1400); check(await p.evaluate(() => TLG.line.length === 4), 'Tidslinje: udtyndet til 4 kort efter runden'); await p.evaluate(() => closeModal()); }
    }
    check(await p.evaluate(() => TLG.phase === 'over' && TLG.winners[0] === 0), 'Tidslinje: rigtig vinder efter sidste runde');
    check(await p.evaluate(() => TLG.players[0].pts === 2 * (1 + 2 + 3 + 4)) && turns === 2 * 4 * await p.evaluate(() => TLG.players.length), 'Tidslinje: kort nr. k giver k point, og forkert giver intet nyt kort');
    check(await p.evaluate(() => TLG.line.map(tlById).every((c, i, a) => !i || tlCmp(a[i - 1], c) <= 0)), 'Tidslinje: tidslinjen er sorteret');
    check(await p.evaluate(() => new Set(TLG.line.concat(TLG.deck, TLG.discard, ...TLG.players.map(x => x.hand)).map(id => tlKeyText(tlById(id)))).size
      === TLG.line.concat(TLG.deck, TLG.discard, ...TLG.players.map(x => x.hand)).length), 'Tidslinje: ingen dubletter i spillet');
    await p.evaluate(() => closeModal());
    const f1 = await p.textContent('#tlFlipBtn'); await p.click('#tlFlipBtn');
    check(f1 !== await p.textContent('#tlFlipBtn'), 'vend skærm kan slås til/fra undervejs');
    await p.evaluate(() => { closeModal(); goHome(); });

    // Kort & godt: spil til 10 point. Spiller 1 rammer og svarer rigtigt, spiller 2 rammer ved siden af
    await p.click('#kgGoBtn'); await p.click('#kgTSeg button[data-v="10"]'); await p.click('#kgClSeg button[data-v="0"]');
    await p.click('#kgGo'); await p.waitForTimeout(300);
    check(await p.isVisible('#kortgodt') && await p.isVisible('#kgMap'), 'Kort & godt starter med kort og foto');
    check(await p.evaluate(() => document.querySelector('#kgPhoto img').naturalWidth > 0), 'Kort & godt: fotoet indlæses');
    // et tryk på kortet sætter cirklen
    const box = await p.locator('#kgMap').boundingBox();
    await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await p.waitForTimeout(100);
    check(await p.evaluate(() => !!KGG.guess && !!document.querySelector('.kgguess')), 'Kort & godt: tryk på kortet sætter cirklen');
    const ts0 = await p.textContent('#kgTimer'); await p.click('#kgTimer');
    check(ts0 !== await p.textContent('#kgTimer'), 'Kort & godt: timeglasset kan slås til/fra undervejs');
    await p.click('#kgTimer');
    await p.click('#kgPhoto'); await p.waitForTimeout(200);
    const zb = await p.locator('.tlzoom .zpic').boundingBox();
    await p.mouse.move(zb.x + zb.width / 2, zb.y + zb.height / 2); await p.mouse.wheel(0, -300); await p.waitForTimeout(100);
    check(await p.evaluate(() => /scale\((?!1\))/.test(document.querySelector('.tlzoom .zpic img').style.transform)), 'Kort & godt: det store foto kan zoomes');
    await p.click('.kgpzbtn [data-z="0.625"]'); await p.click('#kgZClose');
    let kgTurns = 0;
    while (await p.evaluate(() => KGG.phase !== 'end') && kgTurns < 40) {
      const me = await p.evaluate(() => KGG.turn);
      // spiller 1 lægger cirklen præcist på stedet, spiller 2 langt væk
      await p.evaluate(me => { const c = kgPlace(KGG.card); KGG.guess = me === 0 ? { x: c.x, y: c.y } : { x: c.x > 500 ? 30 : 970, y: 30 }; kgRender(); }, me);
      await p.click('#kgPlace'); await p.click(me === 0 ? '#kgYes' : '#kgNo');
      if (me === 0) {
        for (let q = 0; q < 3; q++) {
          await p.evaluate(() => kgAnswer(KGG.ord[KGG.qi].indexOf(0)));
          if (q < 2) await p.click('#kgOn');
        }
      }
      await p.click('#kgNextBtn'); kgTurns++;
    }
    check(await p.evaluate(() => KGG.phase === 'end' && KGG.winners[0] === 0 && KGG.players[0].pts === 16 && KGG.players[1].pts === 0), 'Kort & godt: rigtig vinder og point (1+1+2+4 pr. tur)');
    await p.evaluate(() => closeModal());
    await p.evaluate(() => goHome());
    check(await p.evaluate(() => !!document.querySelector('#artKg svg')), 'Kort & godt: illustration på forsiden');
    // London & Storbritannien: Themsen og det lille Storbritannien-kort; et sted i det lille kort rammes kun dér
    await p.click('#kgGoBtn'); await p.click('#kgVSeg button[data-v="uk"]'); await p.click('#kgGo');
    if (await p.isVisible('#dYes')) await p.click('#dYes');
    await p.waitForTimeout(300);
    check(await p.evaluate(() => KGG.v === 'uk' && !!document.querySelector('#kgMap .kgriver') && !!document.querySelector('#kgMap .kgibox')), 'Kort & godt London: kort med Themsen og Storbritannien-boks');
    check(await p.evaluate(() => { const u = Object.values(kgPlaces()).filter(x => x.v === 'uk'), I = KG_MAPS.uk.inset;
      const inI = x => x.x >= I.clip[0][0] && x.x <= I.clip[1][0] && x.y >= I.clip[0][1] && x.y <= I.clip[1][1];
      return u.filter(x => !inI(x)).length >= 20 && u.filter(inI).length >= 10; }), 'Kort & godt London: flest steder i London, resten i Storbritannien-kortet');
    check(await p.evaluate(() => { KGG.card = 'u_edinburgh'; const c = kgPlace('u_edinburgh'); KGG.phase = 'place'; KGG.guess = { x: c.x + 5, y: c.y }; kgConfirm();
      const a = KGG.hit && KGG.km > 5 && KGG.km < 30; KGG.phase = 'place'; KGG.guess = { x: 300, y: 260 }; kgConfirm(); return a && !KGG.hit && KGG.km === null; }), 'Kort & godt London: Storbritannien-kortet har sin egen målestok');
    // vend skærm i Kort & godt: skærmen vender mod spilleren overfor, tryk på kortet rammer stadig rigtigt, og modspillerens felt viser først svaret, når det er afgjort
    await p.evaluate(() => { KGG.flip = true; KGG.turn = 1; KGG.phase = 'place'; KGG.guess = null; kgRender(); });
    await p.waitForTimeout(600);   // vendingen er animeret
    check(await p.evaluate(() => {
      const flip = document.body.classList.contains('kgflip'), e = document.getElementById('opp'), opp = e.classList.contains('show');
      const r = kgSvg().getBoundingClientRect(), cx = r.left + r.width * .3, cy = r.top + r.height * .6; KGG.guess = kgPt(cx, cy); kgMarks();
      const g = document.querySelector('#kgMarks circle').getBoundingClientRect(), hit = Math.abs(g.left + g.width / 2 - cx) < 2 && Math.abs(g.top + g.height / 2 - cy) < 2;
      KGG.phase = 'quiz'; KGG.qi = 0; KGG.ord = [[0, 1, 2], [0, 1, 2], [0, 1, 2]]; kgRender();
      const q = kgPlace(KGG.card).q[0], before = e.textContent.includes(q[0]) && !e.querySelector('.oppchip.ok');
      kgAnswer(0); const after = !!e.querySelector('.oppchip.ok');
      KGG.flip = false; kgRender(); const off = !e.classList.contains('show') && !document.body.classList.contains('kgflip');
      return flip && opp && hit && before && after && off; }), 'Kort & godt: vend skærm, præcise tryk på det vendte kort og modspillerens felt i to faser');
    check(await p.evaluate(() => ['#game', '#kransen', '#tidslinje', '#kortgodt'].every(id => document.querySelector(id + ' .gbar .fsb')) && !!document.getElementById('kgFlipBtn')), 'alle fire spil har knapper til fuld skærm og vend skærm');
    await p.evaluate(() => { closeModal(); goHome(); });
    check(!errs.length, 'ingen JavaScript-fejl' + (errs.length ? ': ' + errs.join(' | ') : ''));
    await p.close();
  }
  await browser.close(); server.close();
  console.log(fails ? `${fails} test(s) fejlede` : 'Alle tests bestod');
  process.exit(fails ? 1 : 0);
})();
