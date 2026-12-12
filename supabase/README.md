# supabase/

Schema bazei de date PULSE. Migrările sunt în `migrations/`, se rulează în ordinea numelui.

- Rulare: Supabase dashboard, SQL editor, lipești fișierul și apeși Run. Sau: `psql "$SUPABASE_DB_URL" -f supabase/migrations/<fișier>.sql`
- `db.<ref>.supabase.co` e doar IPv6 (nu merge din WSL): folosește pooler-ul, host `aws-1-eu-west-1.pooler.supabase.com`, port 5432, user `postgres.<ref>`.
- Rulat pe proiect: `20261212_1215_marian_schema_initiala.sql`, `20261212_1330_marian_limite_vot.sql`.
- Migrările sunt idempotente; nu edita una deja rulată, adaugă un fișier nou.
- Listă coduri (în SQL editor, are acces; aplicația nu): `select code from codes order by code;`
- Cheia `SUPABASE_SECRET_KEY` (fostă `service_role`) stă doar în `.env`, niciodată în `web/`.
