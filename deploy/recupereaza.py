"""La pornirea containerului: job-urile de montaj rămase `running` de la un container oprit (Railway oprește
containerul vechi la fiecare deploy) se pun înapoi în coadă. Doar cele create acum mai mult de 10 minute:
un montaj durează sub un minut, deci un job mai vechi nu mai are pe nimeni care să lucreze la el."""
import os
from datetime import datetime, timedelta, timezone

from supabase import create_client

VECHI_MIN = 10

sb = create_client(os.environ["SUPABASE_URL"], os.environ.get("SUPABASE_SECRET_KEY") or os.environ["SUPABASE_SERVICE_ROLE_KEY"])
prag = (datetime.now(timezone.utc) - timedelta(minutes=VECHI_MIN)).isoformat()
reluate = (sb.table("jobs").update({"status": "queued", "error": None})
           .eq("status", "running").lt("created_at", prag).execute().data)
print(f"[recuperare] {len(reluate)} job-uri rămase running, puse înapoi în coadă", flush=True)
