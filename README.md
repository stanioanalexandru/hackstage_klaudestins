

https://github.com/user-attachments/assets/6342935e-e125-464a-9c0c-2a059fcbe570



https://github.com/user-attachments/assets/c04f808b-6b64-4ef6-8520-9efd31c3580e



https://github.com/user-attachments/assets/cfc3642d-035a-4932-bd3e-f7aca6ef349a

# PULSE

**Reclame de festival făcute din filmările publicului.**

La un festival, zeci de mii de oameni filmează cele mai bune momente: drop-ul, mulțimea care sare, apusul de pe plajă. Aproape toate clipurile rămân în galeria telefonului. În același timp, festivalul plătește o agenție să facă reclame din câteva camere și apoi plătește campanii ghicind care început o să oprească scroll-ul.

PULSE adună filmările publicului și ale festivalului, găsește momentele cu cea mai multă energie și le montează automat în reclame verticale de 15 secunde, tăiate pe beat. Reclamele sunt testate pe oameni reali înainte ca festivalul să plătească pentru ele.
---

## Pe scurt

| Pentru cine | Ce primește |
| --- | --- |
| **Publicul** | Își urcă filmările, votează ce îi place și poate ajunge în reclama oficială a festivalului. |
| **Festivalul** | Câte reclame de 15 s vrea (1–9), gata de postat, făcute din propriul public, în mai puțin de un minut pentru fiecare trei. |
| **Marketingul** | Știe ce început ține oamenii atenți înainte să plătească pentru o campanie. |

## Cum funcționează

1. **Publicul urcă un clip.** De pe telefon, cu codul de pe brățară, alege zona festivalului și își dă acordul. Fără aplicație de instalat: totul merge din browser.
2. **PULSE analizează clipul.** Măsoară energia fiecărei secunde din mișcare și sunet, alege momentul cel mai puternic și îl etichetează: *explozie*, *energie* sau *atmosferă*. Clipurile neclare, întunecate, arse sau zguduite sunt lăsate deoparte automat, cu motivul scris.
3. **Echipa festivalului aprobă.** Nimic nu apare public fără aprobarea organizatorului.
4. **Feed-ul.** Clipurile aprobate apar unul sub altul, ca pe TikTok. Oricine poate vota. Un vot dat cu codul de festival cântărește mai mult decât unul dat de acasă, iar primele locuri aflate in clasamentul clipurilor primesc premii stabilite de producție (ex: backstage access, merch, etc).
5. **Studio: reclamele.** Echipa alege piesa (sau o lasă pe PULSE să aleagă), alege câte reclame vrea (de la 1 la 9), apasă „Generate” și le primește, fiecare cu alt început (A, B, C, apoi o nouă rundă). Dacă publicul a filmat artistul chiar pe piesa aleasă, un model de decizie stabilește câte reclame încep cu artistul cântând live. Filmările votate de public intră mai des în reclame.
6. **Testarea.** Reclamele nu se votează. Le măsurăm după cât timp le privește lumea: o vizionare de peste 3 secunde contează ca succes. Un algoritm de testare A/B (Thompson Sampling) arată ce variantă câștigă și cu ce probabilitate, de exemplu „Varianta B e cea mai bună cu 78%”.
7. **Ads maker (pentru echipă).** Festivalul urcă un lot întreg de filmări de pe camerele lui și primește reclamele fără alt pas. Fiecare variantă spune o mică poveste: drop-ul; scena și publicul; de la zi până la ultimul drop.

## Cum arată o reclamă

Fiecare reclamă are 15 secunde, e verticală (9:16), are sunet și urmează aceeași structură, pe muzică:

| Secunda | Ce se vede |
| --- | --- |
| **0 – 2,5** | Un cadru lung cu scena sau artistul. Peste el apare un cârlig scurt („SEE WHAT YOU MISSED”, „POV: YOU STAYED HOME”, „SOME FESTIVALS YOU WATCH. THIS ONE YOU LIVE.”), apoi numele festivalului. Textul se dizolvă, iar artistul mai rămâne puțin singur pe ecran. |
| **Drop-ul (~4 s)** | Pe drop pornesc tăieturile rapide, pe fiecare beat, cu un cuvânt mare pe ecran („LOUDER”, „HANDS UP”, „ALL NIGHT”). |
| **4 – 13** | Cele mai bune momente ale publicului, alese după cât de puternică e muzica în fiecare loc, cu tranziții pe beat. |
| **13 – 15** | Imaginea se blurează și se întunecă. Apare îndemnul: **BUY YOUR TICKET NOW**, cu numele festivalului. |

**Reclamele nu seamănă între ele.** Textele vin dintr-o bibliotecă scrisă de noi: 40 de cârlige, 16 cuvinte pentru drop și 18 îndemnuri. Le-am construit după tiparele care țin oamenii atenți în primele două secunde: curiozitate, FOMO, POV, contrast. Un model AI alege, pentru fiecare variantă, textul potrivit cu ce se vede în ea (noapte, apus, mulțime, scenă). Modelul nu scrie text nou, deci tot ce apare pe ecran e un text verificat de noi. Cele trei variante au mereu texte diferite, iar cârligele folosite recent nu se repetă la loturile următoare. Nu folosim cifre sau mesaje de tip „sold out” pe care nu le putem dovedi.

**Câte reclame încep live: un model de decizie.** Dacă cineva din public a filmat artistul chiar pe piesa aleasă, reclama poate începe cu vocea lui din telefon, iar piesa de studio intră exact pe beat, din secunda la care ajunsese cântarea. Nu toate reclamele încep așa. Modelul (`montaj/decizie_live.py`, local, ~1 ms) decide câte:

- **ce se poate:** fiecare început live are nevoie de alt clip filmat pe piesă, deci nu sunt mai multe decât clipurile diferite;
- **ce a mers:** din feed știm câte vizionări au ținut peste 3 secunde la reclamele care au început live și la cele care au început cu scena. Thompson Sampling dă probabilitatea ca începutul live să țină mai bine;
- **decizia:** proporția urmează acea probabilitate, dar măcar o reclamă începe live. Fără date, la început, jumătate pornesc live. Motivul se vede în Studio și în Ads maker, lângă reclame.

### Exemplu

**De ce unele cadre din exemplu sunt neclare sau au logo TikTok.** Pentru demo am folosit clipuri publice de pe TikTok, de la festivalul NIBIRU. TikTok le comprimă puternic și le pune watermark, iar de aici vin locuri blurate in imagini și sigla din colț. În folosirea reală, publicul urcă filmarea direct din telefon, la calitatea originală, deci reclamele vor fi clare și fără watermark.

## Confidențialitate și siguranță

- **Nu analizăm fețe** și nu trimitem fețe în unelte AI (Art. 9.5). Măsurăm energia mulțimii, din mișcare și sunet, pe calculatorul nostru.
- Ca să știm ce se vede într-un cadru (scenă, mulțime, artificii, apus), imaginea e micșorată și blurată înainte de clasificare, până nicio față nu se mai poate recunoaște. Clasificarea rulează local, fără internet.
- **Acord la upload.** Originalele stau într-un spațiu privat, iar public apar doar clipurile aprobate.
- **Reclamele făcute automat sunt marcate** ca atare, la fel și muzica generată cu AI (Art. 9.2). Nicio reclamă din lotul festivalului nu intră în feed până nu o verifică cineva din echipă.
- Filmările organizatorilor se șterg după eveniment (Art. 9.3). Datele de test sunt marcate „date de test” și nu sunt prezentate ca reale.

## Model de business

- **Festivalul** plătește pe ediție, pentru reclamele din propriul public.
- **Casa de discuri** plătește pe campanie, pentru reclame pe piesa unui artist.
- **Sponsorul** plătește pentru varianta cu logo-ul lui la final.

Prețurile sunt ipoteze pe care le validăm cu primii clienți. Primul pas: un pilot gratuit cu un festival, în care comparăm costul pe bilet vândut al unei reclame PULSE cu cel al unei reclame clasice.

## Ce urmează

- Moderarea automată a conținutului (nuditate, violență, arme), testată deja local, intră în aplicație.
- Urcare care reia singură după o pierdere de semnal, pentru rețelele aglomerate de la festival.
- Publicarea directă în Meta și TikTok Ads, cu bugetul mutat automat pe varianta câștigătoare.

---

## Pentru dezvoltatori

| Folder | Ce conține |
| --- | --- |
| `web/` | Aplicația web: feed, upload (`/urca`), clasament, Studio, panoul echipei (`/admin`) |
| `analiza/` | Analiza clipurilor: energia pe secundă, momentele, poarta de calitate |
| `montaj/` | Montajul reclamelor: beat, alegerea cadrelor, textele, randarea |
| `supabase/` | Baza de date: tabelele, funcțiile și scorurile |
| `pitch/` | Prezentarea pentru juriu |


Analiza și montajul au propriile instrucțiuni în [`analiza/README.md`](analiza/README.md) și [`montaj/README.md`](montaj/README.md). Ambele cer `ffmpeg`.

### Scorurile

- **Clipuri:** 40% voturi, 30% energia din analiză, 30% atenție. Votul de festival contează 60%, cel de acasă 40%.
- **Reclame:** doar atenția (vizionări de peste 3 s din câte afișări). Thompson Sampling alege ce variantă e arătată mai des.

## Biblioteci, date și unelte AI (Art. 5.2)

**Biblioteci:** React, React Router, Vite, TypeScript și Supabase pentru aplicație. OpenCV, NumPy și ffmpeg pentru analiză. librosa, NumPy, Pillow și ffmpeg pentru montaj. Fonturile Unbounded și Manrope (licență OFL).

**Date:**
- Clipurile din demo sunt TikTok-uri publice de la NIBIRU, folosite local, doar pentru test. Alte clipuri de test sunt publice (MDN CC0, samplelib.com) sau generate sintetic. Toate sunt marcate „date de test”.
- Clipurile reale vin de la publicul hackathonului, cu acord, și de la organizatori.

**Unelte AI:**
- **Ce se vede în cadru** (scenă, mulțime, artificii, zi): MobileCLIP2 și clasificatoarele din macOS, ambele local, pe imagini micșorate și blurate. Nu detectează și nu recunosc persoane.
- **`liquid/d1.3-ultra`** (prin OpenRouter): alege cadrele, notează momentele dintr-un lot și alege textele de pe ecran din biblioteca noastră. Primește doar cifre, etichete și textele bibliotecii, niciodată imagini, sunet, fețe sau nume. Dacă nu răspunde, decid regulile.
- **ElevenLabs Music:** piesele de festival din demo sunt generate din prompturi text, instrumental, și sunt marcate „generată cu AI”.
