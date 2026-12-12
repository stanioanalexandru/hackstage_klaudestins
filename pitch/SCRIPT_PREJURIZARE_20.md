# PULSE · Pitch Prejurizare 20:00 (3 min + 2 min Q&A)

Prezentare PowerPoint: [`pitch/PULSE_Pitch_Prejurizare.pptx`](./PULSE_Pitch_Prejurizare.pptx) (10 slide-uri, 16:9, kitul *Nibiru Glass* al aplicației, cu speaker notes pe fiecare slide). Copie PDF, de folosit pe alt laptop: [`pitch/PULSE_Pitch_Prejurizare.pdf`](./PULSE_Pitch_Prejurizare.pdf). Deck-ul se regenerează cu `pitch/deck_generator.js`.

> Fonturile Unbounded și Manrope trebuie instalate pe laptopul care rulează `.pptx`-ul; altfel folosiți PDF-ul.

**Firul pitch-ului: impactul.** Oamenii (fanii) ajung în reclama festivalului. Organizatorii primesc conținut, reels de 15 s și reclame deja testate de public, în aceeași seară.

---

## 1. Pentru formularul QR (20:00–22:00) — Categoria și ideea în două fraze

- **Categoria aleasă:** `Live & Festivals`
- **Ideea în două fraze (gata de copy-paste):**
  > **PULSE** transformă filmările oamenilor de la festival (urcate din QR cu codul de pe brățară) în reels verticale de 15 secunde, tăiate automat pe beat: fanii votează, urcă în top, apar pe ecranul mare și ajung în reclama oficială. Organizatorii primesc conținut deja triat, aprobă cu un click și obțin în sub un minut 3 reels, iar feed-ul arată, după cât timp le privesc oamenii, care dintre ele merită să devină reclamă plătită.

---

## 2. Script cronometrat — 3 minute (10 slide-uri + demo live)

> **Roluri:** Alex vorbește și schimbă slide-urile, apoi arată partea fanului. Marian arată partea echipei (`/admin`). David arată reels-urile (`/studio`) și ține reclamele pre-randate (plan B).
>
> **Înainte de slide-ul 1:** Alex e logat cu contul echipei într-un tab (pentru clasamentul reclamelor) și are `/urca` deschis în altul. David are `/studio` deschis, cu piesa **„Main Stage Drop”** aleasă (nu „Automatic”: acela alege „Te Boté”, fără drepturi de difuzare).

### Slide 1 · Cover (0:00 – 0:15)
> „Bună seara! Suntem **PULSE**, categoria **Live & Festivals**. La festival, oamenii filmează tot. Cu PULSE, filmările lor ajung în reclama festivalului, iar organizatorii primesc în aceeași seară reels și reclame de 15 secunde, testate de public.”
- **David apasă acum „Generează”** în `/studio`: un job durează 45–55 s (măsurat azi), așa că reels-urile sunt gata la demo.

### Slide 2 · Problema, din ambele părți (0:15 – 0:35)
> „La un festival ca Beach, Please! sau NIBIRU, zeci de mii de oameni filmează drop-urile, mulțimea, apusul. Clipurile rămân în galerie și nu le aduc nimic. În același timp, festivalul are nevoie de conținut zilnic: plătește o agenție zile întregi pentru reels din câteva camere și apoi plătește reclame pe ghicite.”

### Slide 3 · Ce câștigă oamenii (0:35 – 0:55)
> „Pentru oameni: scanezi QR-ul, pui codul de pe brățară și urci clipul, fără cont și fără aplicație de instalat. Votezi filmările celorlalți, iar votul de la festival cântărește mai mult. Topul ajunge pe ecranul mare, cu @handle-ul tău, și intră mai des în reels. Și vezi în aplicație tot drumul clipului, până la «Ești în reclama B». Premiile pentru top le stabilim cu festivalul.”

### Slide 4 · Ce câștigă organizatorii (0:55 – 1:15)
> „Pentru organizatori: primesc un flux de conținut deja triat. Fiecare clip vine cu scorul de energie, momentul ales și eticheta, iar clipurile negre, neclare sau zguduite sunt respinse automat. Echipa aprobă cu un click și nimic nu apare public fără ea. Din clipurile aprobate sau din camerele festivalului ies 3 reels de 15 secunde, pe beat, în sub un minut. Iar feed-ul le spune ce variantă ține oamenii: aceea devine reclama plătită.”

### Slide 5 · Cum merge (1:15 – 1:30)
> „Cum merge: clipul se urcă, analiza măsoară local energia mulțimii din mișcare și sunet, echipa aprobă, motorul montează 3 reels pe beat, iar feed-ul le testează. **Nu analizăm fețe și nu trimitem nicio imagine la vreo unealtă AI** (Art. 9.5): judecătorul AI vede doar cifre și costă sub o zecime de cent pe lot.”

### Slide 6 · Din reels, reclamă (1:30 – 1:45)
> „Fiecare reel începe altfel: **A** cu explozie, **B** cu energie, **C** cu atmosferă. Reels-urile nu se votează: intră în feed și contează cât timp le privesc oamenii. Fiecare vizionare de peste 3 secunde e un succes, iar **Thompson Sampling** ne spune care variantă câștigă. Aceea devine reclama plătită, deja validată de public.”
- Procentele de pe slide sunt un exemplu; în demo arătați cifrele reale.

### Slide 7 · DEMO LIVE, din ambele părți (1:45 – 2:25)
> „Hai să vă arătăm, din ambele părți.”
- **Alex (fanul):** `/urca` cu un cod de brățară, drumul clipului, votul în feed, topul pe `/clasament` (și ecranul mare, `/clasament?ecran=1`).
- **Marian (echipa):** în `/admin`, un clip analizat (scor energie, moment ales, etichetă); îl aprobă cu un click.
- **David (reels):** reels-urile pornite la slide-ul 1. Textul de pe ecran cade pe beat, merită lăsat să se vadă. Dacă nu sunt gata, pornește varianta pre-randată și spuneți transparent: *„ca să nu vă ținem, iată varianta randată de același motor”*.
- **Alex, din contul echipei:** bara Crew → clasamentul reclamelor (`/clasament?crew=1`): procentul Thompson pe fiecare variantă. Publicul nu vede acest clasament.

### Slide 8 · Impact și business (2:25 – 2:45)
> „Oamenii folosesc aplicația gratuit. Plătesc cei care primesc reclamele: **festivalul**, pe ediție, cu reels din propriul public chiar în seara show-ului; **casa de discuri**, pe campanie, cu reels pe master și Harta Hook-ului; **sponsorul**, cu logo pe reel-ul deja validat. Generarea costă sub un cent, durează sub un minut în loc de zile de agenție, iar fanul care se vede în reclamă o distribuie singur. Prețurile sunt ipoteze, le validăm cu primii clienți.”

### Slide 9 · Urmează (2:45 – 2:55)
> „Până mâine la 10:00: legăm moderarea de conținut în pipeline, calibrăm pragurile pe filmări reale, facem upload-ul să reia după căderea 4G și deploy public. Apoi un pilot gratuit la un concert, cu premii pentru top legate de brățară, ca să măsurăm reach-ul și retenția.”

### Slide 10 · Final (2:55 – 3:00)
> „**Oamenii apar în reclama festivalului. Festivalul primește reels testate de public**, în aceeași seară. Mulțumim, așteptăm întrebările!”

---

## 3. Cheat-Sheet pentru cele 2 minute de Q&A

| Întrebare probabilă (din partea juriului) | Răspuns scurt (15–20 secunde) |
| :--- | :--- |
| **„De ce ar încărca fanii clipuri la voi și nu doar pe TikTok?”** | Pentru că aici clipul lor ajunge undeva: în top, pe ecranul mare al festivalului cu `@handle`, și în reclama oficială, iar în aplicație văd tot drumul lui. Festivalul poate lega topul de premii prin codul de pe brățară (upgrade VIP, merch); premiile nu sunt încă în aplicație, le stabilim cu organizatorii. |
| **„Ce primește concret organizatorul în seara asta?”** | Un flux de clipuri deja notate și filtrate, aprobare cu un click, 3 reels de 15 s 9:16 pe beat în sub un minut, din clipurile publicului sau din camerele lui (`/admin/ads`), și clasamentul care arată ce reel ține oamenii peste 3 s. |
| **„Cum rezolvați drepturile de autor pe muzică și GDPR / fețe?”** | La upload, fanul bifează acordul expres. Nu facem recunoaștere facială și nu trimitem imagini la AI extern (Art. 9.5). Muzica folosită în reclame e master-ul oficial al festivalului/label-ului (licențiat direct de client); în demo folosim piese generate cu ElevenLabs, declarate pe cadrul de final (Art. 9.2), iar filtrul `scena.py` scoate clipurile în care cântă alt artist. Nimic nu iese public fără aprobarea echipei. |
| **„Ce vă diferențiază de CapCut / OpusClip / un editor video?”** | CapCut editează un clip, manual, și nu știe ce merge. PULSE adună sute de unghiuri de la public și de pe camere, le dă oamenilor un motiv să le urce (top, ecran mare, reclama oficială) și **validează reel-ul pe public real**, cu retenție de 3 s și Thompson Sampling, înainte de media spend. |
| **„Ce faceți cu rețeaua 4G care pică la festival?”** | Clipurile sunt limitate la 45 s / 50 MB, iar upload-ul care reia după căderea semnalului e pe lista de până mâine. Modul `/admin/ads` merge oricum direct cu camerele festivalului. |
| **„Cum faceți bani concret din luna 1?”** | Pilot gratuit pe un concert sau showcase, unde măsurăm reach-ul și retenția reels-urilor PULSE față de cele clasice. Cu studiul de caz, vindem licența pe ediție festivalurilor (5–15k €, ipoteză) și pachete pentru sponsori și case de discuri. |
| **„Cum funcționează AI-ul și cât vă costă la scară?”** | Analiza de energie și montajul pe beat rulează local (OpenCV, librosa, ffmpeg). Modelul (`liquid/d1.3-ultra`) primește doar un JSON cu cifre și costă sub **\$0.001 pe lot**, deci la 1.000 de loturi plătim sub \$1. |
