# PULSE

**PULSE transformă filmările de la festival în reclame de 15 secunde.** Publicul filmează cu telefonul, festivalul are camerele lui. PULSE găsește momentele cu cea mai multă energie, le taie pe beat cu piesa la calitate de studio și face trei variante de reclamă. Publicul votează, iar clasamentul arată ce funcționează.

Echipa: Marian (analiza și platforma), David (montajul), Alex (aplicația și clasamentul).

## Cum merge

```text
 telefon / camere  →  /urca        →  analiza/            →  /admin      →  feed + vot  →  /clasament
                      cod brățară      energie, momente,      aprobă,                       scor = voturi +
                      zonă, acord      etichetă                fixează                       energie + atenție
                                            ↓
                                       montaj/  →  3 reclame de 15 s (A, B, C), pornite din /studio
```

1. **`/urca`**: omul de la festival intră cu codul de pe brățară, alege zona, își trece handle-ul, bifează acordul și urcă un clip de maximum 45 s și 50 MB.
2. **`analiza/`** face clipul H.264 9:16, scoate thumbnail-ul și calculează energia pe fiecare secundă din mișcare, sunet, creștere bruscă și calitatea imaginii. Alege momentul cel mai puternic și îi dă o etichetă: `explozie`, `energie` sau `atmosfera`.
3. **`/admin`**: organizatorul aprobă, ascunde sau fixează clipurile. Nimic nu apare public fără aprobare.
4. **Feed-ul (`/`)**: clipurile și reclamele una sub alta, ca pe TikTok. Votul cu cod de festival contează ca vot de festival, fără cod ca vot de acasă.
5. **`/studio`**: alegi piesa, apeși „Generează reclame” și primești trei variante. A începe cu `explozie`, B cu `energie`, C cu `atmosfera`.
6. **`/clasament`**: scorul se actualizează singur după fiecare vot.
7. **`/admin/ads`** (ads maker pentru echipă): urci un lot de filmări ale festivalului și primești reclamele fără alt pas. O poartă de calitate lasă deoparte ce e negru, neclar, ars sau zguduit și spune de ce. Fiecare variantă spune o poveste pe teme (drop-ul; scena și publicul; din zori până la drop), din cadre recunoscute local și blurate; un judecător AI care vede doar cifre ajută când temele lipsesc. Reclamele intră în feed doar după „Approve”. Fiecare reclamă e verificată la final (15 s, 9:16, se aude, fără ecran negru); ce pică nu se publică.

### Scorul

```text
Scor clip    = 0.4 V + 0.3 E + 0.3 R
Scor reclamă = 0.6 V + 0.4 R

V = 0.6 · voturi festival / maxim  +  0.4 · voturi acasă / maxim
E = energia din analiză (0..1)
R = (vizionări de cel puțin 3 s + 1) / (afișări + 2)
```

Se calculează în view-urile `clip_scores` și `ad_scores` din Supabase.

## Confidențialitate

- **Nu analizăm fețe și nu trimitem fețe în unelte AI** (Art. 9.5). Măsurăm energia mulțimii, din mișcare și sunet, local: ffmpeg și OpenCV în analiză, librosa pentru beat în montaj.
- La upload, omul își dă acordul. Originalele stau într-un bucket privat, iar public apar doar clipurile convertite și aprobate.
- Reclamele generate automat sunt marcate în feed (Art. 9.2). Footage-ul organizatorilor se șterge după eveniment (Art. 9.3).
- Datele de test sunt marcate `is_test = true` și apar în aplicație cu eticheta „date de test”.

## Structura repo-ului

| Folder | Ce e | Cine |
| --- | --- | --- |
| `web/` | Aplicația (Vite, React, TypeScript): feed, `/urca`, `/clasament`, `/studio`, `/admin` | Alex, David, Marian |
| `analiza/` | Energia și momentele din fiecare clip (Python) | Marian |
| `montaj/` | Reclamele de 15 s tăiate pe beat (Python, ffmpeg) | David |
| `supabase/` | Schema bazei de date, funcțiile și view-urile de scor | Marian, Alex |
| `pitch/` | Prezentarea pentru juriu | Alex |

## Rulare locală

```bash
cp .env.example .env        # completezi cheile Supabase
cd web && npm install && npm run dev
```

Analiza și montajul au instrucțiunile lor în [`analiza/README.md`](analiza/README.md) și [`montaj/README.md`](montaj/README.md). Ambele cer `ffmpeg`.

## Biblioteci, date și unelte AI (Art. 5.2)

**Biblioteci**
- Web: React 19, React Router 7, Vite 8, TypeScript, `@supabase/supabase-js`
- Analiza: OpenCV (`opencv-python-headless`), NumPy, ffmpeg, `supabase`, `python-dotenv`
- Montaj: librosa (beat și tempo), NumPy, soundfile, Pillow, ffmpeg, `supabase`, `python-dotenv`
- Infrastructură: Supabase (Postgres, Storage, Auth), Vercel

**Date**
- Clipurile din feed-ul demo, cât baza e goală: videoclipuri publice de test, [MDN CC0](https://developer.mozilla.org/) și [samplelib.com](https://samplelib.com/). Sunt marcate „date de test”.
- Clipurile și piesele de test din `montaj/date_test.py` sunt generate sintetic.
- Clipurile reale vin de la publicul hackathonului, cu acord, și de la organizatori.

**Unelte AI**
- Codul a fost scris cu ajutorul Claude Code (Anthropic), folosit ca asistent de programare de toți trei membrii echipei.
- Produsul în sine nu trimite imagini sau sunet către modele AI: analiza și montajul rulează local, cu reguli pe semnale.
- Ce se vede în cadru (scenă, mulțime, artificii, parc, zi), pentru poveștile din reclame: `analiza/teme.py` (MobileCLIP2-S0, open_clip) și `montaj/scena.py` (clasificatoarele din macOS). Ambele rulează pe laptop, nu trimit nimic pe internet și primesc doar cadre micșorate la 64 px lățime și blurate, în care nicio față nu se mai poate recunoaște. Nu detectează, nu recunosc și nu păstrează persoane (Art. 9.5).
- Alegerea cadrelor în montaj (`montaj/decizie.py`, `liquid/d1.3-ultra` prin OpenRouter): doar cifre și etichete pe moment, fără imagini, sunet sau handle-uri.
- Muzica de festival din demo (`montaj/muzica.py`) e generată cu ElevenLabs Music (`music_v1`), instrumentală, din prompturi text: nu pleacă nicio filmare sau dată personală. Piesele sunt marcate „generată cu AI” în bibliotecă.
- Filmările de cameră din `/admin/ads` au oameni care nu și-au dat acordul. Nu le blurăm automat, pentru că ar însemna să detectăm fețe. Fiecare reclamă dintr-un lot intră în feed doar după ce cineva din echipă o verifică și apasă „Approve”.
- În `/admin/ads`, judecătorul (`montaj/judecator.py`) trimite către `liquid/d1.3-ultra` (API-ul de decizii OpenRouter) doar numere și etichete pe moment: zona, secundele, sunetul, mișcarea mulțimii, creșterea bruscă și calitatea imaginii, între 0 și 1. Nu trimite imagini, sunet, fețe, handle-uri sau nume. Modelul notează momentele și alege începuturile; dacă nu răspunde, decid regulile. Reclamele astfel alese sunt marcate pe cadrul de final: „montaj automat, ales cu AI” (Art. 9.2). Cost: sub 0,001 $ pe lot.
