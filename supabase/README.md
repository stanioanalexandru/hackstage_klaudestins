# supabase/

Schema bazei de date PULSE. Migrările sunt în `migrations/`, se rulează în ordinea numelui.

- Rulare: Supabase dashboard, SQL editor, lipești fișierul și apeși Run. Sau: `psql "$SUPABASE_DB_URL" -f supabase/migrations/<fișier>.sql`
- Migrările sunt idempotente; nu edita una deja rulată, adaugă un fișier nou.
- Listă coduri (în SQL editor, are acces; aplicația nu): `select code from codes order by code;`
- Cheia `service_role` stă doar în `.env`, niciodată în `web/`.
