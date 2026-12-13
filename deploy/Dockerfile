# PULSE · worker-ele de analiză și montaj, într-un singur container (Railway).
# Build din rădăcina repo-ului: docker build -f deploy/Dockerfile .
# Cheile vin din variabilele serviciului (SUPABASE_URL, SUPABASE_SECRET_KEY, OPENROUTER_API_KEY), nu din fișiere.
FROM python:3.12-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg curl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# torch doar pentru CPU: imagine mult mai mică decât varianta cu CUDA
COPY analiza/requirements.txt analiza/requirements.txt
COPY montaj/requirements.txt montaj/requirements.txt
RUN pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu \
 && pip install --no-cache-dir -r analiza/requirements.txt -r montaj/requirements.txt

# MobileCLIP2-S0 (temele pe secundă, aceeași scenă întreagă, fără fețe): descărcat la build, nu ține în git
RUN mkdir -p /models \
 && curl -fsSL -o /models/mobileclip2-s0.safetensors \
    https://huggingface.co/timm/MobileCLIP2-S0-OpenCLIP/resolve/main/open_clip_model.safetensors
ENV PULSE_CLIP_MODEL=/models/mobileclip2-s0.safetensors \
    PYTHONUNBUFFERED=1
RUN python -c "import open_clip; open_clip.get_tokenizer('MobileCLIP2-S0')" || echo "tokenizer: se descarcă la prima rulare"

COPY analiza analiza
COPY montaj montaj
COPY deploy/start.sh deploy/recupereaza.py deploy/

CMD ["bash", "deploy/start.sh"]
