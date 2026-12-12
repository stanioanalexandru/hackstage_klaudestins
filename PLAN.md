# PULSE · Plan pentru jurizarea de la 20:00

Versiunea 3 · 12 decembrie 2026 · echipa: Marian, David, Alex

**PULSE transformă filmările de la festival în reclame de 15 secunde.** Filmările vin din două surse: telefoanele publicului și camerele festivalului. Algoritmul găsește momentele cu cea mai multă energie, iar montajul le taie pe beat, cu piesa la calitate de studio. Publicul votează, iar clasamentul arată ce funcționează.

## Ce s-a schimbat față de versiunea 1

- **Meta Ads iese complet.** Aprobarea durează prea mult. Reacția publicului o măsurăm în feed-ul nostru.
- **Nu folosim alți senzori.** Ies `/sari` și `/live`. Singurul senzor e filmarea, de pe telefon sau de pe camerele festivalului: imaginea și sunetul ei. Nu cumpărăm și nu construim nimic.
- **Analiza emoției devine parte centrală** și are un om dedicat. Înainte, David avea și analiza, și montajul: 6,5 h de lucru în 6,5 h.
- **Task-urile valabile sunt cele din acest fișier.** `PULSE-taskuri.csv` e din versiunea 1 și nu se mai folosește.

## Cine ce face

| Om | Rol | Livrează | Foldere (doar el scrie aici) | Branch |
| --- | --- | --- | --- | --- |
| **Alex** | Aplicația și clasamentul | Feed cu vot, upload, clasament, pitch | `web/src/pages/feed/`, `web/src/pages/urca/`, `web/src/pages/clasament/`, `pitch/`, `README.md` | `alex/feed` |
| **David** | Montajul | Cele 3 reclame de 15 s și pagina din care se generează | `montaj/`, `web/src/pages/studio/` | `david/media` |
| **Marian** | Analiza emoției și platforma | Scheletul, baza de date, algoritmul care găsește momentele, moderarea | `analiza/`, `supabase/`, `web/src/pages/admin/`, restul din `web/` | `marian/platform` |

Marian ia analiza pentru că ea leagă celelalte două părți: dă scorul pentru clasamentul lui Alex și momentele pentru montajul lui David. Scheletul și baza de date tot acolo se leagă.

### Cum se combină

```text
 ALEX                MARIAN                    DAVID                  ALEX
 /urca        →      analiza/           →      montaj/         →      feed + clasament
 (telefoane)         + import camere
 clip + zonă         scor + momente            3 reclame de 15 s      voturi, scor final
                     + tipul emoției           cu sunet de studio
```

Nimeni nu apelează codul altcuiva. Cele trei părți comunică doar prin tabelele din Supabase (vezi Contractul de date). Până la 13:00, David și Alex lucrează pe date inventate care respectă contractul, deci nu așteaptă după nimeni.

## Algoritmul: cum citim emoția din filmare

Măsurăm **emoția mulțimii, nu a persoanelor**. Nu analizăm fețe și nu trimitem fețe în unelte AI (Art. 9.5). Totul rulează local, cu ffmpeg, OpenCV și librosa.

**Cele două surse trec prin același algoritm.** Clipurile de pe telefon vin prin `/urca`. Filmările lungi de pe camere le importă Marian dintr-un folder, tăiate automat în bucăți de maximum 30 s. Importăm fișiere, nu transmisie live. Dacă organizatorii nu ne dau filmări de pe camere, folosim clipuri de test și o spunem.

Pentru fiecare secundă din clip calculăm patru valori între 0 și 1:

| Semnal | Cum îl măsurăm | Pondere de pornire |
| --- | --- | --- |
| Mișcare | Diferența dintre cadre, după ce scădem mișcarea camerei | 0,35 |
| Sunet | Volumul și energia audio | 0,30 |
| Creștere bruscă | Cât urcă mișcarea și sunetul față de secundele dinainte | 0,20 |
| Calitatea imaginii | Claritate (varianța Laplacian) și lumină | 0,15 |

Ponderile sunt un punct de pornire; Marian le reglează pe clipurile de test. Valorile se normalizează la praguri fixe, aceleași pentru toate clipurile. Altfel, scorurile a două clipuri nu se pot compara în clasament.

Fereastra de 3–5 s cu scorul cel mai mare e momentul clipului. Fiecare moment primește o etichetă:

| Etichetă | Când o dăm | Unde o folosește montajul |
| --- | --- | --- |
| `explozie` | Sunetul și mișcarea cresc brusc împreună (de exemplu, la drop) | Hook sau final |
| `energie` | Mișcare și sunet mari, constante | Mijlocul reclamei |
| `atmosfera` | Mișcare mică, imagine bună (plajă, cafenea, apus) | Respirație între vârfuri |

Etichetele sunt reguli pe semnale, nu o măsurătoare psihologică. În fața juriului spunem „energia publicului”, nu „știm ce simt oamenii”.

**Cum ajunge emoția în reclamă:** fiecare variantă începe cu altă etichetă: A cu `explozie`, B cu `energie`, C cu `atmosfera`. Votul arată ce tip de început preferă publicul.

## Ce livrăm

| Prioritate | Ce | Cine |
| --- | --- | --- |
| P0, până la 20:00 | Schelet, bază de date, deploy | Marian |
| P0 | Analiza: clip H.264, thumbnail, scor, momente, etichete | Marian |
| P0 | Import din camere: filmarea lungă, tăiată în clipuri de maximum 30 s | Marian |
| P0 | Moderare: aprobă, ascunde, fixează | Marian |
| P0 | Montaj: 3 variante de 15 s, tăiate pe beat, cu piesa de studio | David |
| P0 | `/studio`: alegi piesa, apeși „Generează reclame”, vezi rezultatul | David |
| P0 | Feed cu vot, upload cu cod, clasament | Alex |
| P0 | Pitch, set demo, reclame pre-randate, video de rezervă | Toți |
| P1, după 20:00 | Montaj sincronizat pe piesă din mai multe unghiuri, harta hook-ului, variantă cu sponsor | David |
| P1 | Analiza v2: mâini ridicate, sărituri, public care cântă; limite anti-bot | Marian |
| P1 | Upload care continuă după căderea rețelei, probabilitatea ca o variantă să fie cea mai bună | Alex |
| P2 | Blur pe fețe, subtitrări cu versuri, side quests | Cine e liber |

## Task-urile fiecăruia

Toate tabelele au aceleași coloane, ca să le putem pune direct în Google Sheet. Acolo se adaugă Status (De făcut, În lucru, Blocat, Gata) și Note; toate pornesc cu „De făcut”.

### Toată echipa

| ID | Cine | Start | Sfârșit | Prioritate | Task | Gata când | Depinde de |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T0 | Toți | 11:15 | 11:30 | P0 | Citim planul și `CLAUDE.md`, confirmăm rolurile | Toți trei au zis da | - |
| T1 | Toți | 13:00 | 13:10 | P0 | Sync 1: scheletul și schema sunt pe main; fiecare aduce main în branch-ul lui | Fiecare rulează aplicația local | M2, D1, A1 |
| T2 | Toți | 15:30 | 15:45 | P0 | Sync 2, cap-coadă: telefon → upload → analiză → aprobare → feed → vot. Separat: montajul rulează local pe momentele reale | Un clip real trece prin tot fluxul | M3, D2, A3 |
| T3 | Toți | 17:45 | 18:00 | P0 | Sync 3: merge final; de la 18:00 intră doar bug fix-uri | Main e publicat și testat | M5, D4, A4 |
| T4 | Marian + David | 18:45 | 19:15 | P0 | Video de rezervă de 2 min cu tot fluxul; test pe iPhone și Android, pe date mobile | Video salvat pe 2 laptopuri | M6, D5 |
| T5 | Toți | 19:15 | 19:50 | P0 | Două repetiții cronometrate | Ne încadrăm în timpul cerut | T4, A6 |
| T6 | Toți | 20:00 | - | P0 | Jurizarea | - | T5 |
| T7 | Toți | 02:00 | - | P0 | Demo de 60 s pentru evaluarea de noapte (Art. 5.6) | Îl putem arăta oricând | - |
| T8 | Toți | 09:30 | - | P0 | Predarea finală (Art. 5.5): repo, prototip, prezentare, README | Predat | - |

### Marian · analiza și platforma

| ID | Cine | Start | Sfârșit | Prioritate | Task | Gata când | Depinde de |
| --- | --- | --- | --- | --- | --- | --- | --- |
| K1 | Marian | 11:00 | 11:30 | P0 | Proiect Supabase și proiect Vercel legat de repo; invitații pentru David și Alex | Toți trei au acces | - |
| M1 | Marian | 11:30 | 12:15 | P0 | Schelet `web/` (Vite, React, TypeScript) cu **toate rutele și câte o pagină goală în fiecare folder**, client Supabase, componentă de login, `.gitignore`, `.env.example`; deploy | URL live, scheletul pe main | K1 |
| M2 | Marian | 12:15 | 13:00 | P0 | Schema: tabele, bucket-uri, `register_clip`, `cast_vote`, 50 de coduri | SQL rulat, coduri în tabel, pe main | M1 |
| M3 | Marian | 13:10 | 15:30 | P0 | `analiza/`: ia clipurile `uploaded`, face H.264 9:16 și thumbnail, calculează scorul și momentele, pune `ready` | Upload → `ready` în sub 60 s | T1, K3 |
| M4 | Marian | 15:45 | 16:30 | P0 | Import din camere: script care taie o filmare lungă în clipuri de maximum 30 s, cu `source = camera`. Apoi reglăm ponderile și etichetele pe clipurile de test | O filmare de 2 min intră în flux, iar primele 5 momente alese arată bine și pentru ochiul nostru | T2 |
| M5 | Marian | 16:30 | 17:45 | P0 | `/admin` cu login: aprobă, ascunde, fixează; arată scorul și eticheta | Un clip aprobat apare în feed | T2 |
| M6 | Marian | 18:00 | 18:45 | P0 | Set demo, marcat ca date de test | Demo-ul merge fără upload live | T3 |
| M7 | Marian | 20:30 | 23:00 | P1 | Analiza v2: mâini ridicate, sărituri, public care cântă | Etichete noi în momente | T6 |
| M8 | Marian | 23:00 | 00:30 | P1 | Turnstile pe votul de acasă, limite pe cod și dispozitiv | Un bot nu poate vota de 100 de ori | T6 |

### David · montajul

| ID | Cine | Start | Sfârșit | Prioritate | Task | Gata când | Depinde de |
| --- | --- | --- | --- | --- | --- | --- | --- |
| K2 | David | 11:00 | 11:15 | P0 | Instalează ffmpeg (`brew install ffmpeg`): lipsește de pe laptopul lui | `ffmpeg -version` merge | - |
| K3 | David | 11:15 | 11:30 | P0 | Minimum 15 clipuri de test din 3 zone (organizatori, Pexels sau filmate cu acord) și 2–3 piese cu secunda refrenului | Clipurile și piesele sunt la David și la Marian | - |
| D1 | David | 11:30 | 13:00 | P0 | Montaj simplu, local: 5 momente × 3 s din `momente.json` scris de mână + piesa de la refren | Un MP4 9:16 de 15 s care sună bine | K2, K3 |
| D2 | David | 13:10 | 15:30 | P0 | Montaj complet: 3 variante după etichetă, tăieturi pe beat, maximum 2 clipuri pe zonă, piesă 100% + public 20%, final „filmat de @handle” | Trei MP4 diferite, tăiate pe beat | D1 |
| D3 | David | 15:45 | 16:45 | P0 | Legat de Supabase: citește `jobs`, folosește doar clipuri aprobate, urcă reclamele în `ads` | Un job creat produce 3 rânduri în `ads` | T2 |
| D4 | David | 16:45 | 17:45 | P0 | `/studio` cu login: alegi piesa, „Generează reclame”, starea job-ului, player pentru variante | Butonul produce 3 reclame vizibile în pagină | D3 |
| D5 | David | 18:00 | 18:45 | P0 | Pre-randează reclamele finale local și măsoară timpul de generare | 3 MP4 pe laptop, timpul notat | T3 |
| D6 | David | 20:30 | 23:30 | P1 | Recunoaște piesa și secunda din piesă pentru fiecare clip; montaj sincronizat din mai multe unghiuri | Unghiul se schimbă, piesa curge continuu | T6 |
| D7 | David | 23:30 | 01:30 | P1 | Harta hook-ului în `/studio`: câte clipuri filmează fiecare secundă a piesei | Grafic pentru label | D6 |
| D8 | David | 01:30 | 02:00 | P1 | Variantă cu logo de sponsor la final | Aceeași reclamă cu logo | D3 |

### Alex · aplicația și clasamentul

| ID | Cine | Start | Sfârșit | Prioritate | Task | Gata când | Depinde de |
| --- | --- | --- | --- | --- | --- | --- | --- |
| K4 | Alex | 11:00 | 11:30 | P0 | Întreabă organizatorii: formatul și durata jurizării; filmări de pe camerele festivalului; ce muzică putem folosi în demo (Art. 9.1). | Răspunsurile scrise în Note | - |
| A1 | Alex | 11:30 | 13:00 | P0 | Feed pe date inventate: scroll vertical, tap pentru sunet, vot, câmp „Ai cod de festival?”. Lucrează în folderul lui; îl leagă la rute după M1 | Merge pe telefon | - |
| A2 | Alex | 13:10 | 14:15 | P0 | Feed legat de Supabase: clipuri aprobate și reclame, vizionări, vot prin `cast_vote` | Votul apare în `votes` | T1 |
| A3 | Alex | 14:15 | 15:30 | P0 | `/urca`: cod, zonă, handle, acord, video de maximum 45 s și 50 MB | Un clip urcat de pe date mobile apare în `clips` | T1 |
| A4 | Alex | 15:45 | 17:15 | P0 | `/clasament`: locurile clipurilor și ale reclamelor, scorul pe componente, voturi festival și acasă | Clasamentul se schimbă după un vot | T2 |
| A5 | Alex | 17:15 | 17:45 | P0 | Trece pe la mese cu QR-ul | Minimum 20 de oameni reali au votat | A2 |
| A6 | Alex | 18:00 | 19:15 | P0 | Pitch: 5 slide-uri, script de 2–3 min, varianta de 60 s, QR; README cu biblioteci, date și unelte AI (Art. 5.2) | Slide-urile în repo | T3 |
| A7 | Alex | 20:30 | 22:30 | P1 | Upload care continuă după căderea rețelei (TUS) | Upload-ul reia de unde a rămas | T6 |
| A8 | Alex | 22:30 | 00:00 | P1 | Probabilitatea ca o variantă să fie cea mai bună (Thompson sampling) | „Varianta B e cea mai bună cu X%” | T6 |

## Contractul de date

Marian pune totul în `supabase/` până la 13:00. Cine vrea să schimbe un câmp îi anunță întâi pe ceilalți doi.

| Tabel sau funcție | Scrie | Citește | Câmpuri |
| --- | --- | --- | --- |
| `codes` | Marian | doar funcțiile de mai jos | code, created\_at |
| `clips` | `/urca`, analiza, `/admin` | toți | id, source, code (gol pentru camere), handle, zone, consent, raw\_path, proxy\_url, thumb\_url, duration\_s, e\_score, moments, song\_id și song\_offset\_s (P1, scrise de montaj), status, approved, hidden, pinned, is\_test, created\_at, quality (poarta de calitate, scrisă de analiza), batch\_id (lotul din `/admin/ads`) |
| `songs` | David | `/studio`, montaj | id, title, artist, file\_name, chorus\_s, bpm |
| `jobs` | `/studio`, montaj | montaj, `/studio` | id, song\_id, hook\_clip\_id (opțional), status, error, created\_at, batch\_id (opțional: job creat de analiza pentru un lot), plan (deciziile judecătorului AI pentru lot; la toate job-urile `live_decision` și `variants.*.opening`: `live` / `scena`), ads\_count (1–3, implicit 3) |
| `batches` | `/admin/ads`, analiza | `/admin/ads` | id, song\_id, zone, status, error, is\_test, created\_by, created\_at, ads\_count (1–3, implicit 3) |
| `ads` | montaj, `/admin/ads` (approved) | feed, clasament, `/studio` | id, job\_id, variant, hook\_emotion, clip\_ids, file\_url, thumb\_url, is\_test, created\_at, approved (true pentru joburile din `/studio`; reclamele unui lot intră în feed doar după „Approve” în `/admin/ads`; publicul vede doar `approved`) |
| `votes` | `cast_vote` | clasament | item\_id, item\_type, device\_id, is\_festival, created\_at; un vot pe dispozitiv pentru fiecare video |
| `feed_views` | feed | clasament | item\_id, item\_type, device\_id, watch\_ms, hooked (≥ 3 s), created\_at |
| `register_clip(code, raw_path, zone, handle, consent)` | - | `/urca` | Verifică codul și creează clipul |
| `cast_vote(item_id, item_type, device_id, code)` | - | feed | Cu cod valid = vot de festival; fără cod = vot de acasă |
| `clip_scores`, `ad_scores` (view-uri) | Alex | clasament, admin | V, E, R, scor; reclamele nu au E |

Valori fixe, scrise exact așa:

- `clips.status`: `uploaded`, `processing`, `ready`, `failed`
- `jobs.status`: `queued`, `running`, `done`, `failed`
- `clips.source`: `telefon`, `camera`
- `zone`: `main_stage`, `cafenea`, `distractie`, `plaja`, `camping`
- `item_type`: `clip`, `ad`
- `variant`: `A`, `B`, `C`
- `batches.status`: `uploading`, `analyzing`, `queued`, `failed`
- `clips.quality`: `{"ok": bool, "reasons": [{"code", "s", "of"}], "warnings": [...], "usable_s", "of_s"}`; coduri: `too_short`, `dark`, `overexposed`, `blurry`, `shaky`, `frozen`, `no_moment`, `split`, `no_sound` (doar avertisment). `sec` = semnalele pe secundă (motion, sound, rise, image, usable). `null` = analizat înainte de poartă, tratat ca bun

`clips.moments` e legătura dintre Marian și David: o listă JSON sortată după scor, cu timpii raportați la clipul convertit din `proxy_url`:

```json
[
  {"start_s": 4.0, "end_s": 7.5, "score": 0.87, "emotion": "explozie"},
  {"start_s": 12.0, "end_s": 15.0, "score": 0.64, "emotion": "energie"}
]
```

Fișierul local `momente.json`, cu care David începe la 11:30, e o listă de clipuri: `[{"file": "clip01.mp4", "zone": "plaja", "handle": "@ana", "moments": [...]}]`.

**Stocare:** `uploads` e privat și ține originalele. `media` e public și ține clipurile convertite, thumbnail-urile și reclamele. Feed-ul redă doar din `media`, pentru că iPhone-urile filmează HEVC, pe care multe browsere nu îl redau.

### Scorul din clasament

```latex
\text{Scor clip} = 0.4\,V + 0.3\,E + 0.3\,R \qquad \text{Scor reclamă} = 0.6\,V + 0.4\,R
```

```latex
V = 0.6\,\frac{v_{festival}}{\max v_{festival}} + 0.4\,\frac{v_{acasă}}{\max v_{acasă}} \qquad R = \frac{\text{vizionări} \geq 3\,\text{s} + 1}{\text{afișări} + 2}
```

V e votul, E e energia din analiză, R e cât de bine ține atenția. Dacă un grup nu are niciun vot, partea lui din V e 0. Clipurile fixate din `/admin` stau primele.

## Coordonare și git

Regulile complete, pe care le urmează și agenții, sunt în `CLAUDE.md`. Pe scurt:

1. Fiecare scrie doar în folderele lui și doar pe branch-ul lui.
2. Push pe branch după fiecare schimbare care merge.
3. Task terminat: aduci main în branch, verifici, apoi îl urci pe main. Fără `--force`.
4. Fiecare își ține starea în `status/<nume>.md`; agenții celorlalți o citesc înainte să înceapă un task.
5. Blocat peste 30 de minute: scrii în grup.

Main se publică automat pe Vercel, deci main e mereu versiunea pe care o vede juriul.

## Securitate

- Cheia `service_role` stă doar în `.env`, pe laptopurile lui Marian (analiza) și David (montajul). Frontend-ul folosește doar cheia `anon`.
- `codes` nu se poate citi din aplicație. Codurile au 8 caractere, fără 0/O și 1/l.
- Nimic nu apare public fără aprobare. `/admin` și `/studio` cer login.
- Upload: doar `video/*`, maximum 50 MB, verificat și în bucket.
- Regulament: bifă de acord la upload; conținutul generat cu AI e marcat (Art. 9.2); footage-ul organizatorilor se șterge după eveniment (Art. 9.3).

## Demo-ul de la 20:00

Alex vorbește, Marian operează analiza și `/admin`, David operează `/studio` și planul B.

1. **0:00–0:20 · Problema.** Zeci de mii de oameni filmează festivalul, iar cele mai bune momente rămân în galerie.
2. **0:20–1:20 · Filmarea devine senzor.** Juriul votează din QR. Un jurat urcă un clip. Algoritmul îi arată scorul, momentul ales și eticheta.
3. **1:20–2:10 · Reclama.** „Generează reclame” în `/studio`: trei variante, trei emoții de început. Dacă generarea durează, pornim imediat reclamele pre-randate și spunem asta.
4. **2:10–2:40 · Clasamentul.** Voturi reale din sală: ce început preferă publicul.
5. **2:40–3:00 · Business și final.** Festivalul plătește pe ediție, label-ul pe campanie, sponsorul pe varianta cu logo; prețurile sunt ipoteze. „Nu noi alegem hook-ul. Îl alege publicul.”

| Criteriu | Ce arătăm |
| --- | --- |
| Impact 30% | Minimum 20 de votanți reali și o reclamă gata de postat |
| Funcționalitate 25% | Fluxul merge de pe telefoanele juriului |
| Originalitate 20% | Filmarea e senzorul, fără echipamente noi; emoția decide montajul |
| Aplicabilitate 15% | Trei clienți: festival, label, sponsor |
| Prezentare 10% | Un singur vorbitor, două repetiții cronometrate |

## Riscuri și planul B

| Risc | Semnul | Planul B | Cine decide |
| --- | --- | --- | --- |
| Marian are prea mult (platformă și analiză) | Schema nu e pe main la 13:00 sau analiza nu dă momente la 15:30 | Analiza rămâne doar cu mișcare și sunet; aprobarea se face direct în Supabase, fără `/admin` | Marian |
| Montajul pe beat nu e gata | La 15:30 tăieturile sunt pe lângă | Folosim montajul simplu de la 13:00 | David |
| Lipsesc clipuri cu o etichetă | O variantă nu are cu ce începe | Varianta începe cu următorul moment ca scor | David |
| Nu primim footage de la organizatori | Nimic până la 11:30 | Pexels și filmări la hackathon, cu acord (Art. 10.2) | David |
| Prea puține voturi | Sub 20 la 17:45 | Alex continuă la mese până la 18:15; datele de test rămân marcate ca test | Alex |
| Un laptop sau Wi-Fi-ul cade | Clipurile rămân `uploaded` sau paginile nu se încarcă | Hotspot, laptopuri fără sleep, reclame pre-randate, video de rezervă | Toți |
| Un task depășește cu 1 h | Statusul e tot „În lucru” | Tăiem ce nu se vede în demo | Cine îl deține |
