# PULSE · Pitch Prejurizare 20:00 (3 min + 2 min Q&A)

Prezentare PowerPoint: [`pitch/PULSE_Pitch_Prejurizare.pptx`](./PULSE_Pitch_Prejurizare.pptx) (10 slide-uri, 16:9, kitul *Nibiru Glass* al aplicației, cu speaker notes pe fiecare slide). Copie PDF, de folosit pe alt laptop: [`pitch/PULSE_Pitch_Prejurizare.pdf`](./PULSE_Pitch_Prejurizare.pdf). Deck-ul se regenerează cu `pitch/deck_generator.js`.

> Fonturile Unbounded și Manrope trebuie instalate pe laptopul care rulează `.pptx`-ul; altfel folosiți PDF-ul.

---

## 1. Pentru formularul QR (20:00–22:00) — Categoria și ideea în două fraze

- **Categoria aleasă:** `Live & Festivals`
- **Ideea în două fraze (gata de copy-paste):**
  > **PULSE** transformă filmările fanilor (urcate cu codul de pe brățară) și ale camerelor de festival în 3 variante de reclamă verticală de 15 secunde, tăiate automat pe beat pe master-ul de studio, folosind analiza locală a energiei mulțimii (fără recunoaștere facială). Publicul votează filmările în feed, iar clipurile din top intră mai des în reclame; reclamele nu se votează, ci se testează după retenție: fiecare vizionare de peste 3 secunde contează, iar Thompson Sampling alege hook-ul câștigător înainte ca festivalul, casa de discuri sau sponsorul să cheltuie un euro pe paid ads.

---

## 2. Script cronometrat — 3 minute (10 slide-uri + Demo Live)

> **Roluri:** Alex vorbește și schimbă slide-urile. Marian operează `/admin` + analiza. David operează `/studio` + reclamele pre-randate (Plan B).

### Slide 1 · Cover (0:00 – 0:15)
> „Bună seara! Suntem **PULSE**, categoria **Live & Festivals**. Transformăm filmările făcute de fani și de camerele festivalului în reclame de 15 secunde, tăiate pe beat și testate de public înainte să cheltui 1 euro pe ads.”

### Slide 2 · Problema (0:15 – 0:35)
> „La un festival ca Beach, Please! sau NIBIRU, zeci de mii de oameni filmează non-stop cele mai tari drop-uri, dar aproape toate clipurile astea rămân în galeria telefonului. Între timp, festivalul plătește o agenție zile întregi să facă reclame din câteva camere și apoi cheltuie mii de euro pe Meta și TikTok ghicind care hook de 3 secunde oprește scroll-ul.”

### Slide 3 · Soluția (0:35 – 0:55)
> „Cu PULSE, telefonul din mâna fanului devine senzorul — zero hardware nou. Fanul scanează un QR cu codul de pe brățară și urcă un clip; sau echipa festivalului urcă direct un lot de pe camere în `/admin/ads`. Analiza scoate momentele de vârf, organizatorul aprobă cu un click, motorul taie 3 reclame pe beat în mai puțin de un minut. Publicul votează filmările în feed, iar clipurile din top intră mai des în reclame; reclamele le testăm după cât timp le privește lumea.”

### Slide 4 · Tehnologie & Privacy (0:55 – 1:15)
> „Important: **nu analizăm fețe și nu trimitem nicio imagine la vreo unealtă AI** (Art. 9.5). Măsurăm local energia mulțimii din mișcare, sunet, creștere bruscă și claritate. Avem poartă de calitate automată și un judecător AI care vede **doar cifre** — costă sub **0,001 dolari pe lot**.”

### Slide 5 · Hook-uri & Validare (1:15 – 1:35)
> „Generăm 3 variante cu începuturi diferite: **A — explozie**, **B — energie**, **C — atmosferă**. Sunetul pornește live din telefon și intră sincronizat sub 25 ms pe master-ul de studio. Reclamele nu se votează: le măsurăm după retenție. Fiecare vizionare de peste 3 secunde e un succes, iar **Thompson Sampling** ne spune matematic care variantă câștigă. Votul publicului rămâne pentru filmări: 60% festival, 40% acasă, iar clipurile din top primesc un bonus când montajul alege momentele. Fiecare variantă începe totuși cu alt clip, ca reclamele să nu iasă la fel. În plus, pentru label generăm **Harta Hook-ului**: exact ce secundă din piesă filmează fanii cel mai mult.”

### Slide 6 · DEMO LIVE (1:35 – 2:15)
> „Hai să vă arătăm că merge live acum, nu e mockup.”
- **Marian** arată în `/admin` un clip analizat (scor energie, moment ales, etichetă) și îl aprobă.
- **David** apasă „Generează reclame” în `/studio` **încă de la slide-ul 1**: un job durează 45–55 s (măsurat azi), așa că reclamele sunt gata când ajungem la demo. Dacă nu sunt gata, pornește imediat varianta pre-randată și spuneți transparent: *„ca să nu vă ținem, iată varianta randată de același motor”*. Alegeți manual piesa **„Main Stage Drop”** (generată cu ElevenLabs, declarată în reclamă), nu „Automatic”: acela alege „Te Boté”, fără drepturi de difuzare. Textul de pe ecran cade pe beat, merită lăsat să se vadă.
- **Alex** arată feed-ul 9:16 și `/clasament`: topul filmărilor cu voturile reale (topul intră mai des în reclame). Apoi, **logat cu contul echipei**, deschide din bara Crew clasamentul reclamelor (`/clasament?crew=1`): procentul Thompson Sampling pe fiecare variantă, din retenție. Publicul nu vede clasamentul reclamelor.

### Slide 7 & 8 · Business & Unit Economics (2:15 – 2:45)
> „De ce are sens ca business? Avem **3 clienți direcți pe aceeași infrastructură**:
> 1. **Festivalurile** (licență pe ediție, ipoteză 5–15k €) — primesc reclame din propriul public chiar în seara show-ului.
> 2. **Casele de discuri** (1,5–4k € / campanie) — reclame UGC sincronizate pe master + Harta Hook-ului.
> 3. **Sponsorii** (2–5k € / pachet) — logo pe varianta #1 deja validată, cu verificare brand-safety.
>
> Costul nostru de generare e sub 1 cent, marja brută trece de 90%, și înlocuim 3–7 zile de agenție cu mai puțin de un minut. Plus efectul de flywheel: când fanul vede în aplicație *«Ești în reclama B»*, o distribuie organic.”

### Slide 9 & 10 · Ce facem până mâine la 10:00 + Final (2:45 – 3:00)
> „Până mâine la 10:00 continuăm exact acest produs: integrăm complet moderarea brand-safety în pipeline, calibrăm pragurile pe footage real, adăugăm upload resumable pentru rețele aglomerate de festival și deploy public pe Vercel. După hackathon, țintim primul pilot gratuit cu Global Records sau NIBIRU ca să validăm ROAS-ul în Meta și TikTok Ads.
> **Nu noi alegem hook-ul. Îl alege publicul.** Mulțumim — așteptăm întrebările!”

---

## 3. Cheat-Sheet pentru cele 2 minute de Q&A

| Întrebare probabilă (din partea juriului) | Răspuns scurt (15–20 secunde) |
| :--- | :--- |
| **„De ce ar încărca fanii clipuri la voi și nu doar pe TikTok?”** | Două motive: 1) Gamification + statut — fanul vede live „Ești în reclama oficială B” și apare pe ecranele festivalului (`/clasament?ecran=1`) cu `@handle`. 2) Festivalul poate lega upload-ul/votul din codul de brățară de recompense (upgrade VIP, merch, drink voucher). |
| **„Cum rezolvați drepturile de autor pe muzică și GDPR / fețe?”** | La upload, fanul bifează acordul expres. Nu facem recunoaștere facială și nu trimitem imagini la AI extern (Art. 9.5). Muzica folosită în reclame e master-ul oficial al festivalului/label-ului (licențiat direct de client); în demo folosim piese generate cu ElevenLabs, declarate pe cadrul de final (Art. 9.2), iar filtrul `scena.py` scoate clipurile în care cântă alt artist. Nimic nu iese public fără aprobarea umană din `/admin`. |
| **„Ce vă diferențiază de CapCut / OpusClip / un editor video?”** | CapCut editează 1 clip manual și nu știe ce convertește. PULSE face **3 lucruri într-un singur sistem**: agregă sute de unghiuri UGC + camere, sincronizează audio live-to-studio sub 25 ms și **validează hook-ul pe public real** cu retenție 3s + Thompson Sampling înainte de media spend. |
| **„Ce faceți cu rețeaua 4G care pică la festival?”** | Clipurile sunt limitate la max 45s / 50MB și în seara asta adăugăm upload resumable (TUS) — dacă pică semnalul, reia automat de unde a rămas când prinzi rețea sau Wi-Fi la cazare. Iar modul `/admin/ads` merge oricum direct cu camerele festivalului. |
| **„Cum faceți bani concret din luna 1?”** | Pornim cu un pilot pe un showcase/concert (Global Records / NIBIRU) unde comparăm CPA-ul unei reclame PULSE cu una clasică. Cu studiul de caz în mână, vindem licența de sezon pe festivaluri (5–15k €) + pachete de sponsorizare branded ads. |
| **„Cum funcționează AI-ul și cât vă costă la scară?”** | Analiza de energie, beat-sync-ul și moderarea rulează local / pe un singur server ieftin (OpenCV, librosa, MobileCLIP2). Modelul LLM (`liquid/d1.3-ultra`) primește doar un JSON cu cifre și costă sub **\$0.001 pe lot**, deci la 1.000 de loturi plătim sub \$1. |
