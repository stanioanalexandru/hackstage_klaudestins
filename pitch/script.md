# PULSE · scriptul pentru jurizare

> **Scriptul curent e în [`SCRIPT_PREJURIZARE_20.md`](./SCRIPT_PREJURIZARE_20.md), refăcut pe impact (oameni și organizatori). Fișierul ăsta e varianta veche.**

Vorbește Alex. Marian operează analiza și `/admin`. David operează `/studio` și planul B.
Slide-urile: deschide `pitch/index.html` în browser, săgețile ← → schimbă slide-ul, iar Cmd+P salvează PDF.

## Varianta lungă, 3 minute

**0:00–0:20 · Slide 1, problema**
> La festival, zeci de mii de oameni filmează. Cele mai bune momente (drop-ul, mulțimea care sare, apusul de pe plajă) rămân în galeria telefonului. Între timp, festivalul plătește o agenție să facă reclame din câteva camere și ghicește ce o să placă.

**0:20–1:20 · Slide 2, demo live**
> PULSE transformă filmarea în senzor. Scanați QR-ul: sunteți în aplicație.
- Juriul scanează QR-ul de pe slide-ul 5 (ține-l pregătit pe al doilea ecran sau tipărit).
- Un jurat urcă un clip din `/urca` cu un cod de pe brățară. **Ține pregătite 3 coduri tipărite.**
- Marian arată în `/admin` clipul analizat: scorul de energie, momentul ales și eticheta. Îl aprobă și clipul apare în feed.
> Algoritmul nu se uită la fețe. Măsoară energia mulțimii: mișcarea, sunetul, cât de brusc crește și cât de clară e imaginea. Totul local, nimic nu pleacă într-o unealtă AI.

**1:20–2:10 · Slide 4, reclama**
- David apasă „Generează reclame” în `/studio`.
> Din momentele cu cea mai multă energie, PULSE taie câte reclame de 15 secunde cere echipa, pe beat, cu piesa la calitate de studio. Fiecare începe altfel: A cu explozie, B cu energie, C cu atmosferă. Dacă publicul a filmat artistul pe piesă, un model de decizie alege câte încep cu el cântând live, apoi intră beat-ul.
- **Generarea durează 45–55 s** (măsurat azi): David apasă „Generează” încă de la primul slide, cu piesa „Main Stage Drop” (ElevenLabs) aleasă manual, nu „Automatic”. Dacă nu e gata la timp, pornește reclamele pre-randate și spunem asta: „ca să nu vă ținem, iată varianta randată acum o oră”.

**2:10–2:40 · Clasamentul, live**
- Deschide `/clasament` → Reclame.
> Reclamele nu se votează. Le testăm după cât timp le privește lumea: fiecare vizionare de peste 3 secunde e un succes, iar Thompson Sampling arată ce început câștigă. Votul rămâne pentru filmări, iar cel de la festival, cu codul de pe brățară, cântărește mai mult decât cel de acasă. Filmările din top intră mai des în reclame, dar fiecare variantă începe cu alt clip, ca reclamele să nu iasă la fel.
- Spune numărul real de votanți pe filmări (A5: ținta e minimum 20). Procentul Thompson pe reclame se vede doar logat cu contul echipei: bara Crew → clasamentul reclamelor (`/clasament?crew=1`).

**2:40–3:00 · Slide 5, business și final**
> Festivalul plătește pe ediție, label-ul pe campanie, sponsorul pe varianta cu logo. Prețurile sunt ipoteze pe care le validăm cu primii clienți.
> Nu noi alegem hook-ul. Îl alege publicul.

## Varianta scurtă, 60 de secunde (evaluarea de noapte, Art. 5.6)

> PULSE transformă filmările de la festival în reclame de 15 secunde. Publicul urcă clipuri cu codul de pe brățară *(arată `/urca`)*. Algoritmul găsește momentele cu cea mai multă energie din mișcare și sunet, fără să analizeze fețe *(arată un clip cu bara de energie în feed)*. Montajul face câte reclame cere echipa, pe beat, fiecare cu alt început (unele cu artistul cântând live, câte decide modelul), iar filmările votate de public intră mai des în ele *(arată o reclamă din feed)*. Reclamele nu se votează: clasamentul arată ce început ține publicul peste 3 secunde *(arată `/clasament`)*. Festivalul primește reclame din propriul public, testate înainte să plătească pentru ele.

## Ce verificăm înainte de 20:00

- [ ] URL-ul live se deschide pe 4G, pe iPhone și pe Android
- [ ] QR-ul de pe slide-ul 5 duce la URL-ul live (`pitch/qr.svg`)
- [ ] 3 coduri de festival tipărite pentru juriu
- [ ] Contul de login pentru `/admin` și `/studio` e deschis pe laptopurile lui Marian și David
- [ ] Reclamele pre-randate sunt pe laptopul lui David (D5)
- [ ] Video-ul de rezervă e pe 2 laptopuri (T4)
- [ ] Laptopurile au sleep oprit, iar hotspot-ul e pregătit
- [ ] Două repetiții cronometrate (T5)

## Întrebări probabile

- **„Cum știți ce simt oamenii?”** Nu știm și nu pretindem. Măsurăm energia: mișcare și sunet. Etichetele sunt reguli pe semnale, nu psihologie.
- **„Ce faceți cu fețele?”** Nu le analizăm și nu le trimitem nicăieri. Omul care urcă își dă acordul, iar nimic nu apare public fără aprobarea organizatorului.
- **„De ce web și nu aplicație?”** Ca să intrați acum, din QR, fără instalare. Aplicația nativă e pasul următor.
- **„Ce se întâmplă cu boții la vot?”** Votăm doar filmările: un vot pe dispozitiv pentru fiecare clip, iar votul cu cod de festival cântărește mai mult. Urmează limite pe cod și pe dispozitiv (Turnstile).
