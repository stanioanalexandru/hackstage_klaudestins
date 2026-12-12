# David · 12:13
- În lucru: nimic; D5 (pre-randare) la 18:00
- Gata, pe main: K2, D1, D2, D3, D4 (/studio: job → 3 reclame în ~25 s, testat cu contul echipei, fără browser)
- K3: doar date de TEST sintetice (`montaj/date_test.py`); lipsesc clipurile și piesele reale
- Blocat: nimic
- Am nevoie de la: Alex, răspunsul organizatorilor despre muzică (Art. 9.1)
- De știut: montajul cere ffmpeg și Python 3.13; 3 reclame se randează în ~4 s pe laptop
- De știut: în Supabase sunt 15 clipuri și 2 piese de TEST (is_test = true, aprobate); le șterg cu `worker.py --sterge-test`
- De știut: securitate: doar conturile din tabelul `staff` sunt echipă (migrarea `20261212_1310_david_securitate_echipa.sql`, deja rulată); un cont oarecare are aceleași drepturi ca un vizitator
- De știut: contul echipei pentru /studio și /admin e la David în `.env` (PULSE_ECHIPA_EMAIL / PULSE_ECHIPA_PAROLA); cont nou în echipă = rând în `staff`
