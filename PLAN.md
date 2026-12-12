# PULSE · Plan verificat pentru jurizarea de la 20:00

Dec 12, 2026 · @marian

Planul actual nu ajunge la 20:00 așa cum e scris: e calibrat pe predarea de mâine la 10:00, iar fluxul cap-coadă apare abia la 22:00. Devine realizabil dacă scoatem Meta Ads și senzorii live din drumul spre 20:00 și construim întâi o buclă subțire care merge cap-coadă: upload cu cod, scor automat, clasament în admin, reclamă cu sunet de studio, feed cu vot. Estimare: 6,5 h de construcție pe om (11:30–18:00), apoi 1 h 15 min pentru plan B și pitch, care e și rezerva, și 35 min de repetiții. Fără tăieturi nu încape.

## Verificarea planului actual

Ce e solid rămâne: alinierea pe criteriile de jurizare, analiza regulamentului, contractele de date și planul B pe fiecare modul. Ce nu merge e ordinea: până la 20:00, planul vechi livrează module separate, fără feed, vot sau clasament.

| Punct din planul actual | Verdict | De ce | Decizie |
| --- | --- | --- | --- |
| Aliniere pe criterii (Impact 30%, Funcționalitate 25%, Originalitate 20%) | Merge | Fiecare funcție are un criteriu în spate | Păstrăm |
| Regulamentul (Art. 9.1, 9.5, 10.2, 5.5, 5.8) | Merge | Conformitatea e un răspuns gata pentru întrebări | Păstrăm, intră în pitch |
| Contracte de date între module | Merge | Fără ele, trei oameni se blochează unul pe altul | Păstrăm, adaptate la noul flux |
| Mod replay pe fiecare ecran | Merge | Demo-ul nu depinde de Wi-Fi | Păstrăm |
| Ordinea task-urilor | Nu merge | Feed 19:00–21:30, clasament 21:30–23:00, flux cap-coadă la 22:00: la 20:00 nu există produs | Construim întâi bucla subțire, apoi adâncim |
| Meta Ads prin API până la 15:00 | Nu merge | Review-ul Meta durează ore, contul nou poate fi blocat, muzica Global cere acord scris (Art. 9.1), 60 € nu dau date utile până la 20:00 | Scos din drumul spre 20:00; feed-ul din aplicație dă datele R; Meta doar manual din Ads Manager, după acord |
| Senzori live (/sari, /live) | Prea scump acum | \~5 h de lucru pentru un moment de demo care nu e în bucla principală | După 20:00, ca moment wow pentru finală |
| Raport de hook din curba de energie | Amânat | Depinde de energia live | Îl refacem după 20:00 din sincronizarea pe piesă (vezi Ideile noi) |
| Prea multe direcții (energie, clipuri, Meta, raport, branduri, etichete) | Risc | Demo-ul devine o listă de funcții | O singură poveste: publicul filmează, publicul alege, PULSE face reclama |
| Ideile noi (cod unic, voturi cântărite, zone, sunet HQ, montaj din mai multe unghiuri) | Lipsesc din plan | Sunt cele mai puternice pentru Impact | Intră în bucla de la 20:00, în varianta minimă |
| „Quicksort” pe cadre | Irelevant | Juriul nu notează algoritmul de sortare; valoarea e în funcția de scor | `sort()` după scor, prezentat ca model de clasament |

## Ce livrăm la 20:00 și ce după

La 20:00 arătăm o buclă completă, nu module separate: un clip urcat de pe telefon devine, în câteva minute, o reclamă de 15 s votată de public. Tot ce e P1 se construiește între 20:30 și 02:00, pentru turul de evaluare de noapte (Art. 5.6) și finala de mâine.

| Prioritate | Ce | Cine | Ore | Gata când |
| --- | --- | --- | --- | --- |
| P0 | Schelet: repo, Supabase, Vercel, schema, coduri | Marian | 1,5 | URL live pe Vercel și tabelele create, la 13:00 |
| P0 | /urca: cod unic, zonă, handle, acord, upload | Marian | 2,5 | Un clip urcat de pe telefon, pe date mobile, apare în tabelul clips |
| P0 | Worker: proxy 9:16 H.264, thumbnail, scor E, cel mai bun moment de 3–5 s | David | 4 | Un clip nou ajunge „ready” în sub 60 s |
| P0 | /admin: clasament după scor, aprobă, ascunde, fixează, alege piesa, „Generează reclame” | Marian | 2,5 | Butonul creează un job, iar reclamele apar în listă |
| P0 | Montaj: 3 variante de 15 s cu hook diferit, sunet de studio, tăieturi pe beat | David | 2,5 | Trei MP4 9:16 cu piesa la calitate de studio |
| P0 | /feed: scroll vertical, vot, cod de festival opțional, timp de vizionare | Alex | 4 | Juriul votează de pe telefon, iar votul apare în admin |
| P0 | Scor live (V, E, R) și /rezultate | Alex | 2 | Clasamentul se schimbă după un vot |
| P0 | Plan B: set demo, reclame pre-randate, video cu tot fluxul | Toți | 1 | Demo-ul merge fără net |
| P0 | Pitch pentru 20:00: 5 slide-uri, script de 2–3 min, QR spre /feed | Alex | 1 | Două repetiții cronometrate |
| P1 | Recunoașterea piesei și offset-ul fiecărui clip în piesă; montaj sincronizat din mai multe unghiuri | David | 3 | Clipurile din public folosesc piesa cântată pe scenă, la calitate de studio |
| P1 | Harta hook-ului: câte clipuri filmează fiecare secundă a piesei | David, Alex | 2 | Raport pentru label cu momentul cel mai filmat |
| P1 | Bandit Thompson pe variantele de reclamă, P(cea mai bună) | Alex | 1,5 | /rezultate arată „varianta B e cea mai bună cu X%” |
| P1 | Upload rezistent: TUS reluabil, coadă offline, „urcă mai târziu” | Marian | 2 | Upload-ul continuă după o cădere de rețea |
| P1 | /sari și /live: energia publicului din telefoane | Marian | 3 | Juriul sare și scorul crește pe ecran |
| P1 | Turnstile pe votul de acasă, limite de rată | Marian | 1 | Un bot nu poate vota de 100 de ori |
| P1 | Variante cu brand de sponsor (end-card) | David | 1 | Aceeași reclamă cu logo de sponsor |
| P2 | Blur pe fețe, subtitrări cu versuri, Meta Ads reale (doar cu acord scris), side quests cu ghicitori, hartă de densitate | Cine e liber | — | Doar dacă P1 e gata |

Task-urile pe ore sunt în fișierul `PULSE-taskuri.csv` din repo, de importat în Google Sheets (vezi secțiunea următoare).

## Acum, 11:00–11:30

Primele 30 de minute deblochează restul zilei: răspunsul organizatorilor, footage-ul de test și accesul la Supabase.

- [ ] Toți, 10 min: citim planul și confirmăm tăieturile (fără Meta Ads și fără senzori live până la 20:00).
- [ ] Marian: importă `PULSE-taskuri.csv` în Google Sheets și îl partajează (pașii de mai jos).
- [ ] Marian: proiect Supabase și proiect Vercel legat de repo, cu invitații pentru David și Alex.
- [ ] Alex: întreabă organizatorii formatul jurizării de la 20:00: cât durează, cine vine, ce vor să vadă, cum se predă.
- [ ] Alex: cere footage Beach, Please! sau NIBIRU și acordul scris pentru piesa Global în reclame plătite (Art. 9.1), pe loc și pe email.
- [ ] Alex: secțiunea „Biblioteci, date și unelte AI folosite” în README (Art. 5.2), completată pe parcurs.
- [ ] David: minimum 15 clipuri de test din cel puțin 3 zone: de la organizatori, de pe Pexels sau filmate la hackathon doar cu acordul celor filmați (Art. 10.2).
- [ ] David: 2–3 piese de studio pentru demo, de pe canalul oficial (Art. 9.1), cu secunda la care începe refrenul.

Google Sheet-ul, în 2 minute:

1. drive.google.com → New → Google Sheets, apoi File → Import → Upload → `PULSE-taskuri.csv` → Replace spreadsheet.
2. Selectați coloana Status → Data → Data validation → Dropdown: De făcut, În lucru, Blocat, Gata.
3. Share → David și Alex, ca Editor.
4. Regula: cine începe un task pune „În lucru”; cine termină pune „Gata” și scrie în grup ce a urcat pe main. Blocat peste 30 de minute: „Blocat” și mesaj în grup.

## Echipa: cine ce deține

Fiecare deține o parte cap-coadă și un folder, ca să nu ne călcăm pe fișiere. Până la 13:00 nimeni nu așteaptă pe nimeni: David lucrează pe un folder local, Alex pe JSON mock, Marian pe schemă.

| Om | Rol | Deține | Branch | Primul livrabil | Moment în demo |
| --- | --- | --- | --- | --- | --- |
| Marian | Platforma și integrarea | `supabase/`, `web/src/lib/`, router-ul, /urca, /admin, merge-urile pe main | `marian/platform` | URL live și schema rulată, la 13:00 | Clasamentul din admin și butonul „Generează reclame” |
| David | Media: clipuri, sunet, montaj | `worker/` (Python, ffmpeg, librosa), biblioteca de piese | `david/media` | 15 clipuri procesate și JSON-ul cu scoruri, la 13:00 | Reclama de 15 s cu sunet de studio |
| Alex | Publicul: feed, vot, scor, pitch | /feed, /rezultate, view-ul `clip_scores`, slide-urile | `alex/feed` | /feed pe telefon cu date mock, la 13:00 | Vorbește în pitch; juriul votează în feed-ul lui |

Numele sunt o propunere: dacă skill-urile se potrivesc altfel, schimbați oamenii între ei, dar păstrați rolurile și granițele de foldere. Fiecare lucrează cu Claude Code pe partea lui; dați-i ca context acest plan și secțiunea Contractul de date.

## Program până la 20:00

| Ora | Marian | David | Alex |
| --- | --- | --- | --- |
| 11:00–11:30 | Kickoff (toți) | Kickoff (toți) | Kickoff (toți) |
| 11:30–13:00 | Schelet + DB | Scor local | /feed pe mock |
| **13:00** | **Sync 1: schelet și schemă pe main** | | |
| 13:10–15:30 | /urca + cod unic | Worker live | /feed + vot |
| **15:30** | **Test cap-coadă** | | |
| 15:30–18:00 | /admin + clasament (15:45–18:00) | Montaj v1 (15:30–16:30), Montaj final (16:30–18:00) | Scor + /rezultate (15:45–17:30) |
| **18:00** | **Freeze: merge final pe main** | | |
| 18:00–19:15 | Set demo | Pre-randare | Pitch |
| 19:15–19:50 | Repetiții (toți) | Repetiții (toți) | Repetiții (toți) |
| **20:00** | **Jurizare** | | |

Toți trei ajung în același timp la porți: 13:00 schema pe main, 15:30 testul cap-coadă, 18:00 înghețarea. Task-urile pe ore, cu status, sunt în Google Sheet.

## Ideile noi din brainstorm

Ideile noi intră toate în buclă, dar în varianta cea mai mică ce se poate arăta la 20:00. Partea grea (recunoașterea automată a piesei, montajul sincronizat) vine după 20:00, pe o bază care deja merge.

| Ideea | Cum o facem | Când |
| --- | --- | --- |
| Cod unic ca cheie de acces pentru upload | Fiecare brățară sau bilet are un cod de 8 caractere. /urca cere codul, iar `register_clip` îl validează pe server. Codul leagă clipul de autor (credit, premiu) și dă votului greutate de festival | P0 |
| Admin ranking: cele mai bune clipuri, mutarea hook-urilor și a conținutului | /admin sortează după Scor, cu detaliere V, E, R. Adminul aprobă, ascunde (moderare), fixează și alege ce clip deschide reclama. Montajul pune cel mai bun moment în primele 3 s, apoi restul; fiecare variantă are alt hook, iar feed-ul arată care ține oamenii | P0 |
| Vot de la festival și de acasă | Cu cod = vot de festival; fără cod = vot de acasă, oricine are linkul. V = 0,6 × V festival + 0,4 × V acasă, fiecare grup normalizat la maximul lui, ca un val de voturi de acasă să nu copleșească festivalul. Argument pentru juriu: festivalul validează momentul, publicul de acasă e exact audiența reclamei | P0; ponderea e o constantă pe care o reglăm |
| Filmat pe durata întregului festival, nu doar la concert | /urca cere zona (Main Stage, Cafenea, Distracție, Plajă, Camping). Montajul ia maximum 2 clipuri pe zonă, deci reclama arată experiența, nu doar scena | P0, un câmp în /urca |
| Modelul care alege cele mai bune cadre | Scor pe fiecare secundă: mișcarea (diferența dintre cadre), volumul publicului, claritatea (varianța Laplacian), penalizare pentru cadre întunecate. Fereastra de 3–5 s cu scorul cel mai mare e momentul clipului. Sortăm cu `sort()`. Exemplele de reclame de referință merg în slide-uri | P0 |
| Sunet de calitate peste montaj | La 20:00: adminul alege piesa din bibliotecă, iar montajul pune piesa de studio de la refren, cu sunetul publicului la 20% pentru atmosferă. După 20:00: recunoaștere automată prin corelația chroma între clip și piesele din biblioteca locală (librosa), care dă și piesa, și secunda din piesă; fără API extern, merge și offline. AudD sau ACRCloud doar ca rezervă, după ce verificăm tier-ul gratuit | P0 manual, P1 automat |
| Clipul de pe scenă dă melodia pentru cadrele următoare | Din clipul de pe scenă aflăm piesa și secunda. Cadrele următoare (public, cafenea, plajă) primesc aceeași piesă, continuă, la calitate de studio, iar video-ul schimbă unghiul pe beat: un montaj multi-cameră sincronizat pe piesă | P1 |
| Harta hook-ului (idee nouă) | Cu secunda din piesă a fiecărui clip, numărăm câte clipuri filmează fiecare secundă: oamenii ridică telefonul la hook. Raport pentru label, fără niciun senzor | P1 |
| Side quests cu ghicitori | Doar în pitch: un quest ca „filmează apusul de pe plajă” aduce exact cadrele care lipsesc din montaj | Pitch, fără cod |

## Contractul de date

Șapte tabele, două funcții și un view leagă cele trei părți. Marian le pune în `supabase/schema.sql` până la 13:00; cine schimbă un câmp anunță ceilalți doi înainte.

| Tabel sau funcție | Scrie | Citește | Câmpuri |
| --- | --- | --- | --- |
| `codes` | Marian (seed) | doar cele două funcții | code (8 caractere), created\_at |
| `clips` | /urca, worker, /admin | feed, admin, worker | id, code, handle, zone, consent, raw\_path, proxy\_url, thumb\_url, duration\_s, e\_score, best\_start\_s, best\_end\_s, song\_id, song\_offset\_s (P1), status (uploaded, processing, ready, failed), approved, hidden, pinned, created\_at |
| `songs` | David | worker, admin | id, title, artist, file\_name, chorus\_s, bpm |
| `jobs` | /admin | worker | id, song\_id, song\_offset\_s, hook\_clip\_id (opțional), status (queued, running, done, failed), created\_at |
| `ads` | worker | feed, admin, rezultate | id, job\_id, variant (A, B, C), hook\_clip\_id, clip\_ids, file\_url, thumb\_url, created\_at |
| `votes` | `cast_vote` | `clip_scores` | item\_id, item\_type (clip sau ad), device\_id, is\_festival, created\_at; unic pe (item\_id, device\_id) |
| `feed_views` | /feed | `clip_scores` | item\_id, item\_type, device\_id, watch\_ms, hooked (≥ 3 s), created\_at |
| `register_clip(code, raw_path, zone, handle, consent)` | /urca | — | Validează codul pe server și inserează clipul cu status uploaded |
| `cast_vote(item_id, item_type, device_id, code)` | /feed | — | Cod valid = vot de festival; un vot pe dispozitiv pentru fiecare clip |
| `clip_scores` (view) | Alex | admin, rezultate | V, E, R și Scor pentru fiecare clip |

Stocare: bucket-ul `uploads` e privat și ține originalele; `media` e public și ține proxy-urile, thumbnail-urile și reclamele. Feed-ul redă doar fișiere din `media`, convertite de worker în H.264, pentru că iPhone-urile trimit HEVC, pe care multe browsere nu îl redau. Planul gratuit Supabase limitează fișierele la 50 MB (verificați în Storage settings), deci /urca cere clipuri de maximum 30 s. Worker-ul citește la fiecare 3 s clipurile cu status uploaded și job-urile queued.

Scorul unui clip:

```latex
\text{Scor} = 0.4\,V + 0.3\,E + 0.3\,R
```

```latex
V = 0.6\,\frac{v_{festival}}{\max v_{festival}} + 0.4\,\frac{v_{acasă}}{\max v_{acasă}} \qquad R = \frac{\text{vizări} \geq 3\,\text{s} + 1}{\text{afișări în feed} + 2}
```

E este `e_score` (0–1) calculat de worker. R e netezit cu +1 și +2, ca un clip cu o singură vizionare să nu apară cu 100%. Clipurile fixate de admin stau primele, indiferent de scor.

## Git și sincronizare

Pe main stă doar cod care merge: Vercel publică automat fiecare push pe main, deci main e mereu versiunea pe care o vede juriul. Fiecare lucrează pe branch-ul lui și face merge cel puțin la fiecare punct de sincronizare.

1. Alex dă acces de scriere lui Marian și lui David pe repo, acum.
2. Branch-uri: `marian/platform`, `david/media`, `alex/feed`; după 20:00, câte unul pe funcție (`david/song-sync`, `alex/bandit`).
3. Fiecare scrie doar în folderele lui (tabelul Echipa). Fișierele comune (router-ul, `supabase/`) le editează Marian; ceilalți îi cer pe chat.
4. Înainte de merge: `git pull --rebase origin main`, apoi `npm run build` (sau scriptul Python pe un clip). Dacă nu trece, nu intră pe main.
5. Merge prin pull request mic, făcut de autor, cu mesaj în grup: „am urcat X pe main”. Fără `push --force` pe main.
6. Schimbări de schemă: fișier nou `supabase/migrations/NNN_ce_face.sql`; nu editați unul deja rulat.
7. Secretele stau în `.env`, niciodată în git. Cheia `service_role` există doar pe laptopul lui David, pentru worker; frontend-ul folosește doar cheia `anon`.
8. Puncte de sincronizare: 13:00 (schelet și schemă pe main), 15:30 (test cap-coadă), 18:00 (merge final și înghețare pentru 20:00). După 18:00, pe main intră doar bug fix-uri.

## Rețea și securitate

La festival, problema e rețeaua mobilă saturată; la demo, e Wi-Fi-ul locației. Pentru 20:00 rezolvăm doar demo-ul și limitele de fișier; restul e P1 sau intră în pitch ca răspuns la întrebări.

| Problema | Soluția | Când |
| --- | --- | --- |
| Rețeaua mobilă de la festival e saturată | Upload reluabil prin TUS (Supabase îl suportă nativ, în bucăți de 6 MB): după o cădere continuă de unde a rămas | P1 |
| Upload-ul pică de tot | Coadă locală în IndexedDB: clipul așteaptă pe telefon și pleacă la evenimentul `online` sau la următoarea deschidere; „urcă de acasă” rămâne valabil 24 h | P1 |
| Fișiere mari de pe telefon | Limită de 30 s și 50 MB în /urca; tăierea pe telefon (ffmpeg.wasm) doar în pitch, e prea grea pentru azi | Limita P0, tăierea în pitch |
| Votul pe semnal slab | Votul e un rând mic; dacă pică, îl ținem local și îl retrimitem | P1 |
| Scara unui festival | Puncte de upload pe Wi-Fi în zonele partenere (cafenea, sponsor); clipurile mari urcă noaptea | Pitch |
| La jurizare, rețeaua locației e doar pentru laptopuri (Art. 5.8) | Pagina e publică pe Vercel și juriul intră de pe date mobile; hotspot de pe telefon pentru laptop; reclamele pre-randate și video-ul de rezervă stau local | P0 |
| Worker-ul de pe laptop pierde netul | Laptop fără sleep, cu hotspot de rezervă; reclamele pre-randate acoperă demo-ul | P0 |

Securitate, prioritate mică:

- P0: codurile au 8 caractere aleatoare, fără caractere ambigue (0 și O, 1 și l). Tabelul `codes` nu se poate citi cu cheia anon (RLS) și se verifică doar prin funcții `security definer`.
- P0: nimic nu devine public fără aprobarea din admin; originalele stau în bucket-ul privat.
- P0: /admin cere login Supabase Auth pentru voi trei; doar utilizatorii autentificați modifică `clips` și creează `jobs`.
- P0: doar fișiere `video/*` de maximum 50 MB, verificate și în politica bucket-ului, nu doar în pagină.
- P1: Turnstile pe votul de acasă și limită de upload-uri pe cod.
- Regulament: bifa de acord la upload, blur pe fețe în clipurile publice (P2), nicio față în unelte AI (Art. 9.5), conținutul generat cu AI marcat (Art. 9.2), footage-ul organizatorilor șters după eveniment (Art. 9.3).

## Cum luăm locul 1

Câștigăm dacă juriul vede, de pe telefoanele lui, cum un clip de fan devine o reclamă care sună ca un videoclip oficial. Cifrele și dashboard-urile doar susțin momentul ăsta.

Scriptul pentru 20:00, în 3 minute (tăiem la 60 s dacă organizatorii cer mai scurt). Un singur om vorbește, Alex; Marian operează admin-ul, David operează planul B.

1. 0:00–0:20 · Problema. Festivalurile plătesc agenții pentru reclame, în timp ce zeci de mii de oameni filmează cele mai bune momente, iar clipurile lor mor în galerie.
2. 0:20–1:30 · Bucla, live. Juriul scanează QR-ul și votează în /feed, ca public de acasă. Un jurat primește un card cu cod de festival și urcă un clip filmat acum. În sub 60 s, clipul apare în /admin cu scorul lui.
3. 1:30–2:15 · Reclama. Click pe „Generează reclame”: trei variante de 15 s, cu piesa la calitate de studio, tăiate pe beat, fiecare cu alt hook. Pornim varianta A pe ecranul mare.
4. 2:15–2:40 · Dovada. Cifre reale de azi, de la hackathon: câți oameni au votat, câte vizări, ce hook ține oamenii, festival față de acasă.
5. 2:40–3:00 · Ce urmează până mâine. Recunoașterea automată a piesei, montajul sincronizat din mai multe unghiuri, harta hook-ului pentru label. Fraza de final: „Nu noi alegem hook-ul. Îl alege publicul.”

Plan B pentru fiecare pas, cu un buton: setul demo încărcat, reclamele pre-randate, video-ul cu tot fluxul.

Ce ridică nota pe fiecare criteriu:

| Criteriu | Ce arătăm |
| --- | --- |
| Impact 30% | Date reale de la oameni reali din sală (minimum 20 de voturi înainte de 20:00) și o reclamă gata de postat |
| Funcționalitate 25% | Totul merge live pe telefoanele juriului; fiecare pas are replay |
| Originalitate 20% | Sursa e publicul: filmează, votează și decide hook-ul; sunetul de studio peste filmarea fanului |
| Aplicabilitate 15% | Slide de business: festivalul plătește licența pe ediție, label-ul plătește pe campanie, sponsorii pe variantele cu brand; prețurile marcate ca ipoteze |
| Prezentare 10% | Un singur vorbitor, două repetiții cronometrate înainte de 20:00 |

Drumul până la finală: 20:30–02:00 construim P1; la 02:00 avem demo-ul de 60 s pentru turul de evaluare de noapte (Art. 5.6); la 06:00 înghețăm funcțiile; 07:00–09:00 trei repetiții; la 09:30 predăm (Art. 5.5), nu la 09:59.

## Riscuri pentru 20:00 și planul B

Cel mai mare risc e timpul lui David: worker-ul și montajul au 6,5 h de lucru în 6,5 h. De aceea montajul simplu trebuie să existe la 16:30, înainte de varianta completă.

| Risc | Semnul | Plan B | Cine |
| --- | --- | --- | --- |
| Montajul complet nu e gata | La 17:15 nu are tăieturi pe beat | Montajul simplu de la 16:30 rămâne cel din demo | David |
| Nu avem footage de la organizatori | Nimic până la 11:30 | Pexels și filmări la hackathon, doar cu acord (Art. 10.2) | David |
| Scheletul sau schema întârzie | Nu e pe main la 13:00 | David și Alex continuă pe local și pe mock încă 30 min; Marian taie orice extra din /urca | Marian |
| Fișierele de pe telefon depășesc 50 MB | Upload refuzat | Mesaj clar „maximum 30 s”; pe scenă urcăm un clip pregătit | Marian |
| HEVC nu rulează în browser | Feed negru pe Android | Feed-ul redă doar proxy-urile H.264 ale worker-ului | David |
| Worker-ul cade sau laptopul intră în sleep | Clipurile rămân „uploaded” | Sleep oprit; reclame pre-randate; set demo cu un buton | David |
| Organizatorii nu răspund despre muzică | Nimic până la 12:00 | În demo, muzica e permisă pentru Eveniment (Art. 9.1); reclamele plătite rămân în pitch | Alex |
| Nu știm formatul jurizării | Fără răspuns la 12:00 | Pregătim varianta de 60 s și pe cea de 3 min | Alex |
| Prea puține voturi reale | Sub 20 la 18:00 | Alex trece pe la mese cu QR-ul; datele de test rămân marcate ca test | Alex |
| Wi-Fi-ul cade la jurizare | Paginile nu se încarcă | Hotspot de pe telefon; video de rezervă de 2 min | Toți |
| Un task depășește cu peste 1 h | Statusul din Sheet stă „În lucru” | Tăiem din P0 al celui blocat ce nu se vede în demo; după 17:00 nu mutăm oameni între roluri | Marian |
