# PULSE · instrucțiuni pentru agenți

PULSE transformă filmările de la festival (telefoanele publicului și camerele festivalului) în reclame de 15 s. Trei oameni lucrează simultan pe acest repo, fiecare cu agentul lui. Planul, task-urile și contractul de date sunt în `PLAN.md`. Ignoră `PULSE-taskuri.csv`, e versiunea veche.

## 1. Află pentru cine lucrezi

Uită-te la `git branch --show-current` și `git config user.name`. Dacă nu e clar cine e omul, întreabă-l înainte să modifici ceva.

| Om | Branch | Scrie doar în |
| --- | --- | --- |
| Alex (`stanioanalexandru`) | `alex/feed` | `web/src/pages/feed/`, `web/src/pages/urca/`, `web/src/pages/clasament/`, `pitch/`, `README.md`, `status/alex.md` |
| David (`David Nedelcu`) | `david/media` | `montaj/`, `web/src/pages/studio/`, `status/david.md` |
| Marian (`Marian`) | `marian/platform` | `analiza/`, `supabase/`, `web/src/pages/admin/`, restul din `web/`, `.gitignore`, `.env.example`, `status/marian.md` |

`PLAN.md` și `CLAUDE.md` se modifică doar când omul tău o cere și ceilalți doi știu.

Nu modifica fișierele altcuiva, nici pentru un fix mic. Scrie cererea în fișierul tău de status, la „Am nevoie de la”, și spune-i omului tău să anunțe în grup.

## 2. La începutul sesiunii și înainte de fiecare task

Cu toate schimbările tale salvate în commit:

```bash
git fetch origin
git switch <branch-ul tău>     # dacă nu există nicăieri: git switch -c <branch> origin/main
git merge origin/main
```

Apoi vezi ce fac ceilalți. Starea cea mai nouă e pe branch-urile lor:

```bash
git show origin/marian/platform:status/marian.md
git show origin/david/media:status/david.md
git show origin/alex/feed:status/alex.md
```

Dacă fișierul sau branch-ul nu există încă, mergi mai departe. Dacă cineva are nevoie de ceva de la tine, spune-i omului tău înainte să începi. Verifică în `PLAN.md` că task-urile de care depinzi sunt gata; dacă nu sunt, lucrează pe date inventate care respectă contractul.

## 3. După fiecare schimbare care merge: push pe branch-ul tău

Nu cere confirmare pentru commit și push pe branch-ul propriu.

```bash
git add <fișierele tale, pe nume>
git commit -m "feat(montaj): taie clipurile pe beat"
git push -u origin HEAD
```

- Nu folosi `git add .` sau `git add -A`: adaugă ușor clipuri sau secrete.
- Commit-uri mici, o singură idee fiecare, cu ID-ul task-ului când îl închei: `feat(montaj): D1 montaj simplu de 15 s`.
- Nu lucra și nu face commit direct pe `main`.

## 4. Când termini un task: verifici și urci pe main

„Terminat” înseamnă că e îndeplinită coloana „Gata când” din `PLAN.md`. Pentru un task terminat și verificat, nu cere confirmare pentru main.

1. Actualizează `status/<nume>.md` și fă commit.
2. Adu main în branch: `git fetch origin && git merge origin/main`.
3. Verifică **după** merge:
   - ai atins `web/`: `npm run build` în `web/` trece, iar pagina ta se deschide fără erori în consolă;
   - ai atins `analiza/` sau `montaj/`: rulează pe un clip real și verifică rezultatul cu `ffprobe` (durată, 9:16, H.264, are sunet);
   - `git diff --stat origin/main...HEAD` arată doar fișierele tale.
4. Urcă:

```bash
git push origin HEAD          # branch-ul tău
git push origin HEAD:main     # main
```

5. Dacă push-ul pe main e respins, altcineva a urcat între timp: reia de la pasul 2. **Niciodată `--force`**, pe niciun branch.
6. Dă-i omului tău un mesaj scurt de pus în grup: ce e pe main și ce pot folosi ceilalți acum.

Dacă o verificare pică, nu urca pe main. Dacă ai stricat main, repară imediat sau anulează commit-ul tău cu `git revert`. Main se publică automat și e versiunea pe care o vede juriul.

**După 18:00, până după jurizare, pe main intră doar bug fix-uri aprobate de omul tău.**

## 5. Conflicte

- În fișierele tale: rezolvă-le păstrând ambele intenții, apoi repetă verificarea.
- În fișierele altcuiva: ia versiunea de pe main cu `git checkout --theirs <fișier>` în timpul merge-ului.
- În `package-lock.json`: rezolvă întâi `package.json`, ia lock-ul de pe main, apoi rulează `npm install`.
- Dacă nu ești sigur ce variantă e corectă: `git merge --abort` și întreabă.

Nu folosi `git rebase`, `git reset --hard` sau `git clean` ca să scapi de un conflict.

## 6. Lucrurile comune

- **Rute:** Marian creează de la început toate rutele: `/` (feed), `/urca`, `/clasament`, `/studio`, `/admin`. Fiecare pagină e `web/src/pages/<nume>/index.tsx`. Nu e nevoie să atingi router-ul.
- **Dependențe web:** ai voie să modifici `package.json` și lock-ul doar ca să adaugi un pachet de care ai nevoie. Fă-o într-un commit separat și urcă-l repede pe main.
- **Dependențe Python:** `analiza/` și `montaj/` au fiecare propriul `requirements.txt` și propriul `.venv`.
- **Baza de date:** orice schimbare e un fișier nou, `supabase/migrations/<AAAALLZZ_HHMM>_<nume>_<ce_face>.sql`. Aici pot adăuga fișiere toți trei; nu edita o migrare deja rulată. Dacă schimbă un câmp din contract, ceilalți doi trebuie să fie de acord înainte, iar `PLAN.md` se actualizează în același commit. Cere-i omului tău acordul înainte de orice SQL care șterge date sau coloane.
- **Contractul:** numele de câmpuri și valorile fixe se scriu exact ca în `PLAN.md`.

## 7. Fișierul de status

`status/<nume>.md` îl scrie doar proprietarul. Creează-l dacă lipsește și actualizează-l când începi, termini sau te blochezi. Maximum 20 de rânduri:

```markdown
# David · 13:10
- În lucru: D2, montaj complet
- Gata, pe main: D1
- Blocat: nimic
- Am nevoie de la: Marian, `moments` reale pentru 3 clipuri
- De știut: `montaj/` cere ffmpeg instalat
```

Google Sheet-ul îl actualizează oamenii. Când se schimbă starea unui task, spune-i omului tău ce status să pună.

## 8. Reguli care nu se negociază

- Secretele stau doar în `.env`, niciodată în git. `service_role` nu apare niciodată în `web/`.
- Clipurile, piesele și reclamele nu intră în git; se țin în `media-local/` sau în Supabase.
- Nu analizăm fețe și nu trimitem fețe în unelte AI (Art. 9.5). Măsurăm energia mulțimii, din mișcare și sunet.
- Datele de test au `is_test = true` și nu sunt prezentate ca reale.
- Nu construi Meta Ads, `/sari`, `/live` sau alți senzori: sunt scoase din plan.
- Întâi varianta cea mai simplă care îndeplinește „Gata când”, apoi îmbunătățiri. P1 începe doar după ce P0-ul tău e gata.
- Spune clar ce ai verificat și ce nu.
