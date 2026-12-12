# Quiz app

Tre quizspil på dansk til 2–6 spillere eller hold, lavet til Android-tablets (virker også på telefon og computer):
**Stjernejagt** (quiz-brætspil), **Quizisk Roulette** (10 svar i en krans) og **Tidslinje** (læg begivenheder i rækkefølge).
Kilder og licenser for spørgsmål, fotos og malerier står i [KILDER-OG-LICENSER.md](KILDER-OG-LICENSER.md).
Forsiden viser de tre spil; hvert spil har sin egen side med spillere (fælles for alle spil), emner og indstillinger.

## Stjernejagt
Et quiz-brætspil på dansk til 2–6 spillere eller hold.
Alle spiller på den samme tablet og sender den rundt.

**Kategorierne og farverne er de seks klassiske**, så I kan bruge jeres egne fysiske spørgsmålskort:

| Farve | Kategori |
|---|---|
| 🔵 Blå | Geografi |
| 🩷 Pink | Underholdning |
| 🟡 Gul | Historie |
| 🟣 Lilla | Kunst & litteratur |
| 🟢 Grøn | Naturvidenskab |
| 🟠 Orange | Sport & fritid |

## Sådan spiller man
- Alle starter på kronefeltet ♛. Slå med terningen, og ryk med eller mod uret.
- Svar rigtigt, og du slår igen. Svar forkert, og turen går videre.
- Svar rigtigt på et **★ stjernefelt** for at få kategoriens stjerne. Husregel: når du vinder en stjerne, går turen videre.
- **↻** betyder "slå igen". På **♛** vælger du selv kategori.
- Har du alle seks stjerner, går du tilbage til ♛ og tager et **finalekort**: 6 spørgsmål i fast rækkefølge (blå, pink, gul, lilla, grøn, orange).
- Du skal have **x rigtige ud af 6** (standard 4, kan ændres i Menu mellem finalekort). Kortet stopper, når du har nok, eller når det ikke kan nås længere – så går turen videre, og du prøver igen næste tur.
- Klarer du finalen, spilles runden færdig. Klarer en anden også finalen i samme runde, er der omspil mellem jer.

## Spørgsmål
- **Spørgsmål i appen:** Der følger ca. 2.400 spørgsmål med: ca. 200 skrevet på dansk (`questions.js`) og ca. 2.200 oversat og tilpasset fra [Open Trivia Database](https://opentdb.com) (`questions_opentdb.js`, licens [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)). Appen husker, hvilke der er brugt.
- **Fysiske kort:** Appen viser kun farve og kategori, og I læser op fra kortet.
- Du kan skifte mellem de to ved hvert eneste spørgsmål.
- **Importér egne spørgsmål** fra en CSV-fil (fx fra Excel/Google Sheets) med kolonnerne `kategori;spørgsmål;svar`.
  Kategori kan skrives som navn (`historie`), farve (`gul`) eller tal 1–6. Se `eksempel-spoergsmaal.csv`.

## Temaer
Ud over almen viden kan man på forsiden vælge et tema. Hvert tema har sine egne 3–6 kategorier i de kendte farver,
og hvert spørgsmål er mærket let, middel eller svær:
- **Cykelsport** (536) – med vægt på 2020–2026 og en historie-kategori
- **Besættelsen** (568) – Danmark 1940–45 og krigen i verden
- **Politik** (619) – halvt dansk, halvt international politik
- **Den kolde krig** (619) – supermagter, kriser, spioner, rumkapløb og Danmarks rolle
- **Odense** (574) – historie, H.C. Andersen og Carl Nielsen, bydele, kultur, sport og nutidens Odense
- **Dansk geografi** (798) – øer, byer og regioner, landskab og istid, søer og farvande, broer og rigsfællesskabet
- **Klassisk musik** (555) – begynderniveau: komponister, kendte værker, orkestret, en hel operakategori, ballet, begreber og dansk musik
- **IT & tech** (577) – internettet, computere, software, tech-giganter, sikkerhed og AI samt dansk IT
- **London & England** (504) – London, historie og kongehus, sport, musik/film/tv, litteratur og kultur samt hverdagsliv

Temaerne ligger i `themes/` og bygger på Wikipedia og Lex.dk. Fysiske kort kan kun bruges med almen viden.

## Markering af dårlige spørgsmål
Under hvert app-spørgsmål kan man trykke **⚑ Markér spørgsmålet** (forkert svar, uklart, forældet, for nemt, for svært).
Fejlmarkeringer skjuler spørgsmålet med det samme. Markeringerne gemmes på tabletten – også offline – og kan
under **Menu → Rapporter** sendes samlet som et GitHub-issue i dette repo, så spørgsmålene kan rettes for alle.

## Andet
- Spillet gemmes automatisk og kan fortsættes, hvis appen lukkes.
- **↶ Fortryd** hvis nogen trykkede forkert.
- Har du slået med en rigtig terning, så tryk på tallet i stedet for at slå i appen.

## Installér på tablet
1. Åbn spillets adresse i Chrome på tabletten (GitHub Pages: `https://<brugernavn>.github.io/<repo>/`).
2. Chrome-menuen ⋮ → **Føj til startskærm** / **Installér app**.
3. Spillet ligger nu som en app, kører i fuld skærm og virker uden internet.

## Teknik
Ren HTML/CSS/JavaScript uden byggetrin: `index.html`, `style.css`, `app.js`, `questions.js` (de indbyggede spørgsmål), `sw.js` (offline) og `manifest.webmanifest`.
Når du ændrer filer, så hæv `CACHE`-versionen i `sw.js`.

## Tidslinje – læg begivenhederne i rækkefølge
Tidslinjen starter med 4 begivenheder. Hver spiller får 3–6 begivenheder uden årstal og lægger på skift en af dem ind i tidslinjen:
før, efter eller mellem kortene. Rigtigt: kortet bliver liggende. Forkert: kortet smides væk, og man trækker et nyt. Den første,
der tømmer hånden, vinder runden (1 point; runden spilles færdig, så alle får lige mange ture). Efter hver runde tyndes tidslinjen
ud – hvert andet kort fjernes, til der kun er 4 tilbage – og alle får nye kort. Man vælger 1–5 runder; flest point vinder.
Kortene viser kun årstal, og samme årstal tæller altid som rigtigt.
Alle kort har samme størrelse, også billedkort. Tryk på et kort på tidslinjen for at se det stort med årstal og billedkreditering;
på hånden (samme slags kort, men uden årstal) vælger første tryk kortet, og et tryk mere (eller på ⤢) viser det stort.

Alle tre spil kan vende skærmen mod den spiller, der har tur (⬇ her / ⬆ overfor vælges i den fælles spillerliste),
og funktionen kan slås til og fra undervejs med knappen "⟲ Vend skærm" i spillets topbjælke.
Kortene ligger i `kort/tidslinje.js` (begivenheder fra appens egne årstalsspørgsmål, rouletten, Danmarkshistoriens kanon og Wikidata), spillet i `tidslinje.js`.

## Quizisk Roulette – et andet spil i samme app (koden hedder stadig `kransen`)
Hvert kort har ét spørgsmål og 10 svar placeret i en krans. Spillerne peger på skift på et svar:
rigtigt giver et point i runden, forkert koster rundens point, og man kan altid passe og gemme sine point.
Første til 30 point vinder (standard) – eller vælg 15, 20, 40, 50 eller 60 point.
Når et kort er slut, kan man gætte gratis på de resterende svar (tæller ikke). Sidder spillerne overfor hinanden,
kan skærmen automatisk vende sig mod den, der har tur (vælges ved opsætningen: ⬇ her / ⬆ overfor). Kortene ligger i `kort/`:
- `kort/alm.js` – almen viden
- `kort/temaer.js` + `kort/flere.js` + `kort/runde6.js` – kort til hvert tema
- `kort/almquiz.js` – kort samlet af grupper af spørgsmål fra den almene quiz (bl.a. Open Trivia DB, CC BY-SA 4.0) (cykelsport, besættelsen, politik, den kolde krig, Odense, geografi, klassisk musik, IT, London & England)
- `kort/lande.js` + `kort/lande-former.js` – landesilhuetter genereret fra [Natural Earth](https://www.naturalearthdata.com/) (public domain)
- `kort/billeder.js` – fotos af monumenter og genstande (Creative Commons, med kreditering)
- `kort/malerier.js` – 37 berømte malerier (public domain) fra Wikimedia Commons og Statens Museum for Kunst (CC0); maler og år vises først sammen med svaret

## Vedligehold
- `node tools/tjek.js` – kontrollerer alle data (temaer, roulettekort med 10 svar og 4–9 sande, tidslinjekort, billeder og
  kreditering, tidsmærkater) og genbygger `sw.js` (offline-cache med automatisk version) og `KILDER-OG-LICENSER.md`.
  Kør den efter hver ændring – så får tablets altid den nye version.
- `node tests/spil.js` – browsertest (Playwright) af alle tre spil på telefon- og tabletstørrelse.
- `node tools/dupcheck.js [tema]` – finder mulige dubletter i spørgsmålene.
- `tidsmaerker.js` – spørgsmål, hvis svar kan ændre sig (vises med "pr. 2026"). Gennemgå listen én gang om året.
