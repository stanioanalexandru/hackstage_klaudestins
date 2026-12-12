// PULSE · pitch prejurizare. Kit Nibiru Glass (web/src/pages/feed/theme.css).
const pptxgen = require("pptxgenjs");
const sharp = require("sharp");
const React = require("react");
const RDS = require("react-dom/server");
const lu = require("react-icons/lu");
const { applyTheme } = require(process.env.SKILL + "/scripts/apply_theme.js");

const OUT = process.argv[2] || "PULSE_Pitch_Prejurizare.pptx";

const HEX = {
  night: "0E0A16", night2: "171025", card: "1D1530", line: "352B4A",
  paper: "F7F1F4", muted: "BDB3C7", magenta: "FF2E7E", violet: "A78BFF", sea: "5EE6D0", faint: "7D7290",
};

const THEME = {
  name: "PULSE Nibiru Glass",
  headFontFace: "Unbounded ExtraBold",
  bodyFontFace: "Manrope",
  colors: {
    dk1: HEX.night, lt1: HEX.paper, dk2: HEX.night2, lt2: HEX.muted,
    accent1: HEX.magenta, accent2: HEX.violet, accent3: HEX.sea,
    accent4: HEX.card, accent5: HEX.line, accent6: HEX.faint,
    hlink: HEX.magenta, folHlink: HEX.violet,
  },
};

const W = 13.333, H = 7.5, M = 0.7;

// ---------- assets ----------
async function bg(kind) {
  const glows = {
    cover: `
      <radialGradient id="a" cx="78%" cy="18%" r="55%"><stop offset="0" stop-color="#FF2E7E" stop-opacity=".42"/><stop offset="1" stop-color="#FF2E7E" stop-opacity="0"/></radialGradient>
      <radialGradient id="b" cx="12%" cy="100%" r="60%"><stop offset="0" stop-color="#A78BFF" stop-opacity=".30"/><stop offset="1" stop-color="#A78BFF" stop-opacity="0"/></radialGradient>`,
    inner: `
      <radialGradient id="a" cx="100%" cy="0%" r="55%"><stop offset="0" stop-color="#FF2E7E" stop-opacity=".16"/><stop offset="1" stop-color="#FF2E7E" stop-opacity="0"/></radialGradient>
      <radialGradient id="b" cx="0%" cy="100%" r="55%"><stop offset="0" stop-color="#A78BFF" stop-opacity=".12"/><stop offset="1" stop-color="#A78BFF" stop-opacity="0"/></radialGradient>`,
  }[kind];
  // pulse rings: the deck's motif, top right on every slide
  const rings = [1, 2, 3, 4, 5].map((i) =>
    `<circle cx="${kind === "cover" ? 1500 : 1880}" cy="${kind === "cover" ? 210 : 40}" r="${i * (kind === "cover" ? 150 : 90)}" fill="none" stroke="#FF2E7E" stroke-opacity="${(kind === "cover" ? 0.22 : 0.12) - i * 0.02}" stroke-width="2"/>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"><defs>${glows}</defs>
    <rect width="1920" height="1080" fill="#0E0A16"/><rect width="1920" height="1080" fill="url(#a)"/><rect width="1920" height="1080" fill="url(#b)"/>${rings}</svg>`;
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  return "image/png;base64," + buf.toString("base64");
}

async function icon(name, color, px = 256) {
  const svg = RDS.renderToStaticMarkup(React.createElement(lu[name], { color: "#" + color, size: px, strokeWidth: 1.8 }));
  const buf = await sharp(Buffer.from(svg)).resize(px, px).png().toBuffer();
  return "image/png;base64," + buf.toString("base64");
}

(async () => {
  const pres = new pptxgen();
  pres.layout = "LAYOUT_WIDE";
  pres.title = "PULSE · Pitch prejurizare";
  pres.author = "Echipa PULSE";
  pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
  const C = pres.SchemeColor;
  const HEAD = "+mj-lt";

  const BG_COVER = await bg("cover");
  const BG_INNER = await bg("inner");

  // ---------- layouts ----------
  const footerLogo = (x, y) => ({ text: { text: "PULSE", options: { x, y, w: 1.4, h: 0.3, fontFace: HEAD, fontSize: 11, color: C.background1, margin: 0, charSpacing: 2 } } });
  const footerDot = (x, y) => ({ rect: { x, y, w: 0.07, h: 0.07, fill: { color: C.accent1 } } });

  pres.defineSlideMaster({
    title: "PULSE Cover",
    background: { data: BG_COVER },
    objects: [],
  });

  pres.defineSlideMaster({
    title: "PULSE Content",
    background: { data: BG_INNER },
    margin: [0.5, M, 0.5, M],
    objects: [
      { placeholder: { options: { name: "kicker", type: "body", x: M, y: 0.55, w: 9, h: 0.3, fontFace: "Manrope ExtraBold", fontSize: 12, color: C.accent1, charSpacing: 3, margin: 0, valign: "middle" }, text: "" } },
      { placeholder: { options: { name: "title", type: "title", x: M, y: 0.95, w: 11.6, h: 1.35, fontFace: HEAD, fontSize: 32, color: C.background1, margin: 0, align: "left", valign: "top", lineSpacingMultiple: 1.05 }, text: "" } },
      footerLogo(M, 6.93),
      { text: { text: "Live & Festivals · HACKSTAGE.AI", options: { x: 2.0, y: 6.93, w: 5, h: 0.3, fontFace: "Manrope", fontSize: 10, color: C.accent6, margin: 0 } } },
    ],
    slideNumber: { x: W - M - 0.6, y: 6.93, w: 0.6, h: 0.3, fontFace: "Manrope", fontSize: 10, color: C.accent6, align: "right" },
  });

  pres.defineSlideMaster({
    title: "PULSE Closing",
    background: { data: BG_COVER },
    objects: [],
  });

  const notes = {};
  const sec = (t) => pres.addSection({ title: t });
  const content = (section, kicker, title) => {
    const s = pres.addSlide({ masterName: "PULSE Content", sectionTitle: section });
    s.addText(kicker, { placeholder: "kicker" });
    s.addText(title, { placeholder: "title" });
    return s;
  };
  const card = (s, x, y, w, h, name, opts = {}) =>
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, {
      x, y, w, h, rectRadius: opts.r ?? 0.18, objectName: name,
      fill: { color: opts.fill ?? C.accent4, transparency: opts.t ?? 15 },
      line: { color: opts.line ?? C.accent5, width: opts.lw ?? 1 },
    });
  const iconDot = async (s, x, y, d, ico, color, name, fill) => {
    s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, objectName: name + " cerc", fill: { color: fill ?? C.accent1, transparency: fill ? 0 : 82 }, line: { color: fill ?? C.accent1, width: 1, transparency: fill ? 0 : 40 } });
    const p = d * 0.5;
    s.addImage({ data: await icon(ico, color), x: x + (d - p) / 2, y: y + (d - p) / 2, w: p, h: p, altText: name, objectName: name + " icon" });
  };
  const nb = (t) => t.replace(/(\d) (s|ms|px|€|zile|secunde)\b/g, "$1\u00A0$2").replace(/(\d) €/g, "$1\u00A0€");
  const tb = (s, text, o) => s.addText(typeof text === "string" ? nb(text) : text.map((r) => ({ ...r, text: nb(r.text) })), { isTextBox: true, margin: 0, fontFace: undefined, ...o });


  // Firul pitch-ului: impactul. Oamenii (fanii) ajung în reclama festivalului; organizatorii primesc conținut,
  // reels de 15 s și reclame deja testate de public.

  // =============== 1 · COVER ===============
  sec("Deschidere");
  {
    const s = pres.addSlide({ masterName: "PULSE Cover", sectionTitle: "Deschidere" });
    tb(s, "LIVE & FESTIVALS  ·  HACKSTAGE.AI", { x: M, y: 0.7, w: 7, h: 0.3, fontFace: "Manrope ExtraBold", fontSize: 12, color: C.accent1, charSpacing: 3, objectName: "Categoria" });
    const lx = M, ly = 1.55, fs = 88, lw = 4.141 * fs / 72;
    tb(s, "PULSE", { x: lx, y: ly, w: lw + 0.2, h: 1.35, fontFace: HEAD, fontSize: fs, color: C.background1, valign: "middle", objectName: "Logo" });
    s.addShape(pres.shapes.OVAL, { x: lx + lw + 0.1, y: ly + 0.86, w: 0.26, h: 0.26, fill: { color: C.accent1 }, line: { color: C.accent1 }, objectName: "Logo punct" });

    tb(s, [
      { text: "Oamenii filmează festivalul și ajung în reclama lui. ", options: { color: C.background1 } },
      { text: "Organizatorii primesc reels", options: { color: C.accent1, bold: true } },
      { text: " și reclame de 15 s, testate de public.", options: { color: C.background1 } },
    ], { x: M, y: 3.15, w: 6.6, h: 1.3, fontSize: 22, lineSpacingMultiple: 1.15, valign: "top", objectName: "Promisiune" });

    const stats = [["< 1 min", "3 reels 9:16, pe beat"], ["1 click", "aprobarea echipei"], ["0 fețe", "analizate sau trimise la AI"]];
    stats.forEach(([n, l], i) => {
      const x = M + i * 2.4;
      tb(s, n, { x, y: 4.85, w: 2.1, h: 0.55, fontFace: HEAD, fontSize: 24, color: C.background1, objectName: "Cifra " + (i + 1) });
      tb(s, l, { x, y: 5.42, w: 2.3, h: 0.6, fontSize: 12, color: C.background2, valign: "top", objectName: "Cifra eticheta " + (i + 1) });
    });
    tb(s, "Alex  ·  David  ·  Marian", { x: M, y: 6.75, w: 5, h: 0.3, fontSize: 12, color: C.accent6, objectName: "Echipa" });

    const v = [
      { k: "A", l: "explozie", c: C.accent1, hx: HEX.magenta, x: 7.55, y: 1.75, rot: -9 },
      { k: "C", l: "atmosferă", c: C.accent3, hx: HEX.sea, x: 10.35, y: 1.75, rot: 9 },
      { k: "B", l: "energie", c: C.accent2, hx: HEX.violet, x: 8.95, y: 1.25, rot: 0, front: true },
    ];
    for (const p of v) {
      const w = p.front ? 2.35 : 2.05, h = w * 16 / 9;
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: p.x, y: p.y, w, h, rectRadius: 0.22, rotate: p.rot, objectName: "Varianta " + p.k,
        fill: { color: C.text2 }, line: { color: p.c, width: p.front ? 2.5 : 1.5 },
        shadow: { type: "outer", color: p.hx, blur: p.front ? 28 : 14, offset: 0, angle: 90, opacity: p.front ? 0.55 : 0.3 } });
      if (p.rot === 0) {
        tb(s, p.k, { x: p.x + 0.25, y: p.y + 0.3, w: 1.2, h: 1.0, fontFace: HEAD, fontSize: 60, color: p.c, objectName: "Litera " + p.k });
        tb(s, "Reel", { x: p.x + 0.27, y: p.y + 1.45, w: 1.8, h: 0.3, fontSize: 12, color: C.background2, objectName: "Reel eticheta" });
        tb(s, p.l, { x: p.x + 0.27, y: p.y + 1.72, w: 1.9, h: 0.4, fontFace: HEAD, fontSize: 16, color: C.background1, objectName: "Reel nume" });
        s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: p.x + 0.27, y: p.y + h - 1.0, w: w - 0.54, h: 0.1, rectRadius: 0.05, fill: { color: C.accent5 }, line: { color: C.accent5 }, objectName: "Retentie fundal" });
        s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: p.x + 0.27, y: p.y + h - 1.0, w: (w - 0.54) * 0.78, h: 0.1, rectRadius: 0.05, fill: { color: p.c }, line: { color: p.c }, objectName: "Retentie" });
        tb(s, "privit peste 3 s", { x: p.x + 0.27, y: p.y + h - 0.75, w: 1.8, h: 0.3, fontSize: 11, color: C.background2, objectName: "Retentie eticheta" });
      } else {
        tb(s, p.k, { x: p.k === "C" ? p.x + 2.05 - 1.15 : p.x + 0.25, y: p.y + 0.3, w: 1.0, h: 0.9, align: p.k === "C" ? "right" : "left", fontFace: HEAD, fontSize: 48, color: p.c, rotate: p.rot, objectName: "Litera " + p.k });
      }
    }
    s.addNotes("TIMP: 0:00–0:15\n„Bună seara! Suntem PULSE, categoria Live & Festivals. La festival, oamenii filmează tot. Cu PULSE, filmările lor ajung în reclama festivalului, iar organizatorii primesc în aceeași seară reels și reclame de 15 secunde, testate de public.”\n(David apasă acum „Generează” în /studio, cu piesa „Main Stage Drop”, ca reels-urile să fie gata la demo.)");
  }

  // =============== 2 · PROBLEMA, DIN AMBELE PĂRȚI ===============
  sec("Impact");
  {
    const s = content("Impact", "01 · PROBLEMA", "Același festival, două pierderi");
    const sides = [
      ["LuUsers", "OAMENII", "Filmează tot, dar nimeni nu vede", [
        "Drop-ul, mulțimea, apusul: clipurile rămân în galerie.",
        "Conținutul lor nu le aduce nimic: nici vizibilitate, nici premii.",
      ]],
      ["LuTent", "ORGANIZATORII", "Vor conținut în fiecare zi", [
        "Reels din câteva camere, făcute de o agenție în 3–7 zile.",
        "Reclame plătite pe ghicite: ce început oprește scroll-ul?",
      ]],
    ];
    const cw = (W - 2 * M - 0.4) / 2, y = 2.6, ch = 3.75;
    for (const [i, [ico, k, t, pts]] of sides.entries()) {
      const x = M + i * (cw + 0.4);
      card(s, x, y, cw, ch, "Parte " + (i + 1));
      await iconDot(s, x + 0.4, y + 0.4, 0.8, ico, HEX.magenta, "Parte " + (i + 1));
      tb(s, k, { x: x + 1.45, y: y + 0.45, w: cw - 1.8, h: 0.3, fontFace: "Manrope ExtraBold", fontSize: 12, color: C.accent1, charSpacing: 3, objectName: "Parte eticheta " + (i + 1) });
      tb(s, t, { x: x + 1.45, y: y + 0.78, w: cw - 1.8, h: 0.45, fontSize: 18, bold: true, color: C.background1, objectName: "Parte titlu " + (i + 1) });
      pts.forEach((p, j) => {
        const py = y + 1.7 + j * 0.95;
        s.addShape(pres.shapes.OVAL, { x: x + 0.45, y: py + 0.1, w: 0.13, h: 0.13, fill: { color: C.accent1 }, line: { color: C.accent1 }, objectName: `Punct ${i + 1}.${j + 1}` });
        tb(s, p, { x: x + 0.8, y: py, w: cw - 1.2, h: 0.8, fontSize: 16, color: C.background2, valign: "top", lineSpacingMultiple: 1.1, objectName: `Pierdere ${i + 1}.${j + 1}` });
      });
    }
    s.addNotes("TIMP: 0:15–0:35\n„La un festival ca Beach, Please! sau NIBIRU, zeci de mii de oameni filmează drop-urile, mulțimea, apusul. Clipurile rămân în galerie și nu le aduc nimic. În același timp, festivalul are nevoie de conținut zilnic: plătește o agenție zile întregi pentru reels din câteva camere și apoi plătește reclame pe ghicite.”");
  }

  // =============== 3 · PENTRU OAMENI ===============
  {
    const s = content("Impact", "02 · CE CÂȘTIGĂ OAMENII", "Clipul tău ajunge în reclama festivalului");
    const items = [
      ["LuTicket", "Urcă din QR", "Codul de pe brățară și un clip de max. 45 s. Fără cont, fără instalare."],
      ["LuFlame", "Votează, urcă în top", "Votul de la festival cântărește mai mult. Topul intră mai des în reels."],
      ["LuMonitor", "Pe ecranul mare", "Clasamentul live, cu @handle, făcut pentru ecranele festivalului."],
      ["LuClapperboard", "În reclama oficială", "Vede drumul clipului: aprobat, locul în top, „Ești în reclama B”."],
    ];
    const gap = 0.3, cw = (W - 2 * M - 3 * gap) / 4, y = 2.6, ch = 3.4;
    for (const [i, [ico, t, d]] of items.entries()) {
      const x = M + i * (cw + gap);
      card(s, x, y, cw, ch, "Fan " + (i + 1));
      await iconDot(s, x + 0.35, y + 0.35, 0.75, ico, HEX.magenta, "Fan " + (i + 1));
      tb(s, t, { x: x + 0.35, y: y + 1.35, w: cw - 0.6, h: 0.75, fontSize: 17, bold: true, color: C.background1, valign: "top", objectName: "Fan titlu " + (i + 1) });
      tb(s, d, { x: x + 0.35, y: y + 2.15, w: cw - 0.6, h: 1.15, fontSize: 14, color: C.background2, valign: "top", lineSpacingMultiple: 1.1, objectName: "Fan text " + (i + 1) });
    }
    tb(s, "Premiile pentru top (upgrade VIP, merch) le stabilim cu festivalul: codul de pe brățară le face posibile.", { x: M, y: 6.25, w: W - 2 * M, h: 0.3, fontSize: 12, color: C.accent6, objectName: "Nota premii" });
    s.addNotes("TIMP: 0:35–0:55\n„Pentru oameni: scanezi QR-ul, pui codul de pe brățară și urci clipul, fără cont și fără aplicație de instalat. Votezi filmările celorlalți, iar votul de la festival cântărește mai mult. Topul ajunge pe ecranul mare, cu @handle-ul tău, și intră mai des în reels. Și vezi în aplicație tot drumul clipului, până la «Ești în reclama B». Premiile pentru top le stabilim cu festivalul.”");
  }

  // =============== 4 · PENTRU ORGANIZATORI ===============
  {
    const s = content("Impact", "03 · CE CÂȘTIGĂ ORGANIZATORII", "Conținut și reclame, în aceeași seară");
    const items = [
      ["LuInbox", "Conținut deja triat", "Clipuri notate: energie, momentul ales, eticheta. Cele proaste, respinse automat."],
      ["LuShieldCheck", "Control total", "Aprobă cu un click sau o tastă. Nimic nu apare public fără echipă."],
      ["LuScissors", "Reels în sub un minut", "3 variante de 15 s, 9:16, pe beat, din clipurile fanilor sau din camerele festivalului."],
      ["LuTrendingUp", "Reclama aleasă de public", "Feed-ul arată ce variantă ține oamenii peste 3 s. Ea merge în ads."],
    ];
    const gap = 0.3, cw = (W - 2 * M - 3 * gap) / 4, y = 2.6, ch = 3.4;
    for (const [i, [ico, t, d]] of items.entries()) {
      const x = M + i * (cw + gap);
      card(s, x, y, cw, ch, "Echipa " + (i + 1), i === 2 ? { line: C.accent1, lw: 2 } : {});
      await iconDot(s, x + 0.35, y + 0.35, 0.75, ico, i === 2 ? HEX.night : HEX.magenta, "Echipa " + (i + 1), i === 2 ? C.accent1 : undefined);
      tb(s, t, { x: x + 0.35, y: y + 1.35, w: cw - 0.6, h: 0.75, fontSize: 17, bold: true, color: C.background1, valign: "top", objectName: "Echipa titlu " + (i + 1) });
      tb(s, d, { x: x + 0.35, y: y + 2.15, w: cw - 0.6, h: 1.15, fontSize: 14, color: C.background2, valign: "top", lineSpacingMultiple: 1.1, objectName: "Echipa text " + (i + 1) });
    }
    tb(s, "Pentru label: Harta Hook-ului, secunda din piesă pe care o filmează cei mai mulți oameni.", { x: M, y: 6.25, w: W - 2 * M, h: 0.3, fontSize: 12, color: C.accent6, objectName: "Nota label" });
    s.addNotes("TIMP: 0:55–1:15\n„Pentru organizatori: primesc un flux de conținut deja triat. Fiecare clip vine cu scorul de energie, momentul ales și eticheta, iar clipurile negre, neclare sau zguduite sunt respinse automat. Echipa aprobă cu un click și nimic nu apare public fără ea. Din clipurile aprobate sau din camerele festivalului ies 3 reels de 15 secunde, pe beat, în sub un minut. Iar feed-ul le spune ce variantă ține oamenii: aceea devine reclama plătită.”");
  }

  // =============== 5 · CUM MERGE ===============
  sec("Produs");
  {
    const s = content("Produs", "04 · CUM MERGE", "Din telefon în reel, apoi în reclamă");
    const steps = [
      ["LuUpload", "Urcă", "Fanul din QR sau echipa, de pe camere"],
      ["LuActivity", "Analizează", "Energia mulțimii, local, pe fiecare secundă"],
      ["LuShieldCheck", "Aprobă", "Echipa decide, cu un click"],
      ["LuScissors", "Montează", "3 reels 9:16 pe beat, în sub un minut"],
      ["LuThumbsUp", "Testează", "Retenția din feed alege reclama"],
    ];
    const n = steps.length, colW = (W - 2 * M) / n, d = 1.0, cy = 2.55;
    s.addShape(pres.shapes.LINE, { x: M + colW / 2, y: cy + d / 2, w: colW * (n - 1), h: 0, line: { color: C.accent1, width: 1.5, transparency: 50, dashType: "dash" }, objectName: "Flux linie" });
    for (const [i, [ico, t, desc]] of steps.entries()) {
      const cx = M + colW * i + colW / 2;
      s.addShape(pres.shapes.OVAL, { x: cx - d / 2, y: cy, w: d, h: d, fill: { color: i === 3 ? C.accent1 : C.text2 }, line: { color: C.accent1, width: 1.5 }, objectName: "Pas cerc " + (i + 1) });
      s.addImage({ data: await icon(ico, i === 3 ? HEX.night : HEX.magenta), x: cx - 0.25, y: cy + 0.25, w: 0.5, h: 0.5, altText: t, objectName: "Pas icon " + (i + 1) });
      tb(s, t, { x: cx - colW / 2 + 0.1, y: cy + 1.2, w: colW - 0.2, h: 0.45, fontFace: HEAD, fontSize: 17, color: C.background1, align: "center", objectName: "Pas titlu " + (i + 1) });
      tb(s, desc, { x: cx - colW / 2 + 0.2, y: cy + 1.7, w: colW - 0.4, h: 0.75, fontSize: 13, color: C.background2, align: "center", valign: "top", objectName: "Pas text " + (i + 1) });
    }
    const g = [
      ["LuEyeOff", "Zero fețe analizate", "Scenele se clasifică local, pe cadre de 64 px blurate (Art. 9.5)."],
      ["LuCpu", "AI-ul vede doar cifre", "Scoruri și etichete, niciodată video. Sub $0,001 pe lot."],
      ["LuBadgeCheck", "Poartă de calitate", "La intrare și la final: 15 s, 9:16, cu sunet."],
    ];
    const gw = (W - 2 * M - 0.6) / 3, gy = 5.15;
    for (const [i, [ico, t, dd]] of g.entries()) {
      const x = M + i * (gw + 0.3);
      card(s, x, gy, gw, 1.35, "Garantie " + (i + 1), { r: 0.14 });
      await iconDot(s, x + 0.25, gy + 0.3, 0.6, ico, HEX.magenta, "Garantie " + (i + 1));
      tb(s, t, { x: x + 1.05, y: gy + 0.22, w: gw - 1.25, h: 0.35, fontSize: 15, bold: true, color: C.background1, objectName: "Garantie titlu " + (i + 1) });
      tb(s, dd, { x: x + 1.05, y: gy + 0.6, w: gw - 1.25, h: 0.65, fontSize: 12, color: C.background2, valign: "top", objectName: "Garantie text " + (i + 1) });
    }
    s.addNotes("TIMP: 1:15–1:30\n„Cum merge: clipul se urcă, analiza măsoară local energia mulțimii din mișcare și sunet, echipa aprobă, motorul montează 3 reels pe beat, iar feed-ul le testează. Nu analizăm fețe și nu trimitem nicio imagine la vreo unealtă AI: judecătorul AI vede doar cifre și costă sub o zecime de cent pe lot.”");
  }

  // =============== 6 · DIN REELS, RECLAMĂ ===============
  {
    const s = content("Produs", "05 · DIN REELS, RECLAMĂ", "Trei reels. Publicul alege reclama");
    const v = [
      ["A", "explozie", "Drop, artificii, lumini. Cel mai puternic vârf din prima secundă.", C.accent1, HEX.magenta, "15%"],
      ["B", "energie", "Mulțimea care sare. Ritm constant, cadru larg, FOMO autentic.", C.accent2, HEX.violet, "78%"],
      ["C", "atmosferă", "Plajă, apus, lumea de la festival. Construiește până la drop.", C.accent3, HEX.sea, "7%"],
    ];
    const cw = 2.2, gap = 0.3, y = 2.65, ch = 3.85;
    v.forEach(([k, l, d, c, hx, pct], i) => {
      const x = M + i * (cw + gap), win = k === "B";
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w: cw, h: ch, rectRadius: 0.2, objectName: "Reel " + k,
        fill: { color: C.accent4, transparency: 15 }, line: { color: c, width: win ? 2.5 : 1 },
        ...(win ? { shadow: { type: "outer", color: hx, blur: 20, offset: 0, angle: 90, opacity: 0.45 } } : {}) });
      tb(s, k, { x: x + 0.25, y: y + 0.2, w: 1, h: 0.85, fontFace: HEAD, fontSize: 44, color: c, objectName: "Reel litera " + k });
      tb(s, l, { x: x + 0.25, y: y + 1.1, w: cw - 0.4, h: 0.4, fontFace: HEAD, fontSize: 15, color: C.background1, objectName: "Reel nume " + k });
      tb(s, d, { x: x + 0.25, y: y + 1.55, w: cw - 0.45, h: 1.3, fontSize: 13, color: C.background2, valign: "top", objectName: "Reel text " + k });
      tb(s, pct, { x: x + 0.25, y: y + ch - 0.8, w: cw - 0.5, h: 0.4, fontFace: HEAD, fontSize: 18, color: win ? c : C.background2, objectName: "Reel sanse " + k });
      tb(s, "șanse să câștige", { x: x + 0.25, y: y + ch - 0.42, w: cw - 0.5, h: 0.25, fontSize: 10, color: C.accent6, objectName: "Reel sanse eticheta " + k });
    });
    tb(s, "Exemplu de clasament, cu șansele calculate prin Thompson Sampling", { x: M, y: y + ch + 0.08, w: 7.2, h: 0.28, fontSize: 10, italic: true, color: C.accent6, objectName: "Reel nota" });

    const rx = M + 3 * cw + 2 * gap + 0.5, rw = W - M - rx;
    card(s, rx, y, rw, 1.55, "Formula card", { fill: C.accent1, t: 88, line: C.accent1 });
    tb(s, "CUM DEVINE UN REEL RECLAMĂ", { x: rx + 0.3, y: y + 0.22, w: rw - 0.6, h: 0.3, fontFace: "Manrope ExtraBold", fontSize: 11, color: C.accent1, charSpacing: 2, objectName: "Formula eticheta" });
    tb(s, [
      { text: "Privit ", options: { color: C.background1 } }, { text: "≥ 3 s", options: { color: C.accent1, breakLine: true } },
      { text: "atenția reală, nu like-uri", options: { color: C.background2, fontFace: "Manrope", fontSize: 14 } },
    ], { x: rx + 0.3, y: y + 0.55, w: rw - 0.6, h: 0.85, fontFace: HEAD, fontSize: 19, lineSpacingMultiple: 1.1, objectName: "Formula" });
    const pts = [
      "Reels-urile intră în feed. Contează cât timp le privesc oamenii.",
      "Thompson Sampling: fiecare vizionare de peste 3 s e un succes.",
      "Câștigătoarea devine reclama plătită, deja validată de public.",
    ];
    pts.forEach((t, i) => {
      const py = y + 1.9 + i * 0.67;
      s.addShape(pres.shapes.OVAL, { x: rx + 0.02, y: py + 0.09, w: 0.13, h: 0.13, fill: { color: C.accent1 }, line: { color: C.accent1 }, objectName: "Punct " + (i + 1) });
      tb(s, t, { x: rx + 0.35, y: py, w: rw - 0.35, h: 0.6, fontSize: 14, color: C.background1, valign: "top", objectName: "Regula " + (i + 1) });
    });
    s.addNotes("TIMP: 1:30–1:45\n„Fiecare reel începe altfel: A cu explozie, B cu energie, C cu atmosferă. Reels-urile nu se votează: intră în feed și contează cât timp le privesc oamenii. Fiecare vizionare de peste 3 secunde e un succes, iar Thompson Sampling ne spune care variantă câștigă. Aceea devine reclama plătită, deja validată de public.”\n\nProcentele de pe slide sunt un exemplu; în demo arătăm cifrele reale din clasamentul reclamelor (contul echipei).");
  }

  // =============== 7 · DEMO ===============
  sec("Demo");
  {
    const s = content("Demo", "06 · PROTOTIP FUNCȚIONAL", "Demo live, din ambele părți");
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: W - M - 1.25, y: 0.5, w: 1.25, h: 0.42, rectRadius: 0.21, fill: { color: C.accent1 }, line: { color: C.accent1 }, objectName: "Live pastila" });
    s.addShape(pres.shapes.OVAL, { x: W - M - 1.05, y: 0.65, w: 0.12, h: 0.12, fill: { color: C.text1 }, line: { color: C.text1 }, objectName: "Live punct" });
    tb(s, "LIVE", { x: W - M - 0.85, y: 0.5, w: 0.7, h: 0.42, fontFace: "Manrope ExtraBold", fontSize: 13, color: C.text1, charSpacing: 2, valign: "middle", objectName: "Live text" });

    const st = [
      ["Alex", "Fanul", "/urca, drumul clipului, votul în feed și topul de pe ecranul mare.", "LuSmartphone"],
      ["Marian", "Echipa", "/admin: clipul analizat, scorul și momentul ales. Îl aprobă cu un click.", "LuShieldCheck"],
      ["David", "Reels", "/studio: 3 reels 9:16 pe beat. Apoi clasamentul reclamelor, din contul echipei.", "LuClapperboard"],
    ];
    const cw = 3.75, gap = (W - 2 * M - 3 * cw) / 2, y = 2.75, ch = 3.0;
    for (const [i, [who, page, d, ico]] of st.entries()) {
      const x = M + i * (cw + gap);
      card(s, x, y, cw, ch, "Demo pas " + (i + 1));
      tb(s, String(i + 1), { x: x + 0.35, y: y + 0.25, w: 0.8, h: 0.8, fontFace: HEAD, fontSize: 40, color: C.accent1, objectName: "Demo nr " + (i + 1) });
      s.addImage({ data: await icon(ico, HEX.muted), x: x + cw - 0.85, y: y + 0.35, w: 0.5, h: 0.5, altText: page, objectName: "Demo icon " + (i + 1) });
      tb(s, page, { x: x + 0.35, y: y + 1.15, w: cw - 0.7, h: 0.45, fontFace: HEAD, fontSize: 17, color: C.background1, objectName: "Demo pagina " + (i + 1) });
      tb(s, d, { x: x + 0.35, y: y + 1.65, w: cw - 0.7, h: 0.85, fontSize: 14, color: C.background2, valign: "top", objectName: "Demo text " + (i + 1) });
      tb(s, who.toUpperCase(), { x: x + 0.35, y: y + ch - 0.48, w: cw - 0.7, h: 0.28, fontFace: "Manrope ExtraBold", fontSize: 10, color: C.accent6, charSpacing: 2, objectName: "Demo cine " + (i + 1) });
    }
    tb(s, "React + TypeScript + Supabase  ·  Python: OpenCV, librosa, ffmpeg  ·  aplicația merge din browserul telefonului", { x: M, y: 6.1, w: W - 2 * M, h: 0.35, fontSize: 13, color: C.background2, objectName: "Stack" });
    s.addNotes("TIMP: 1:45–2:25 (DEMO LIVE)\n„Hai să vă arătăm, din ambele părți.”\n- Alex (fanul): /urca cu un cod de brățară, drumul clipului, votul în feed, topul pe /clasament (și ecranul mare, /clasament?ecran=1).\n- Marian (echipa): în /admin, un clip analizat (scor energie, moment ales, etichetă); îl aprobă cu un click.\n- David (reels): reels-urile pornite de la slide-ul 1 în /studio, cu piesa „Main Stage Drop” (ElevenLabs), nu „Automatic”. Un job durează 45–55 s. Dacă nu sunt gata, pornește varianta pre-randată: „ca să nu vă ținem, iată varianta randată de același motor”. Apoi, logat cu contul echipei, clasamentul reclamelor din bara Crew (/clasament?crew=1): procentul Thompson pe fiecare variantă.");
  }

  // =============== 8 · IMPACT ȘI BUSINESS ===============
  sec("Business");
  {
    const s = content("Business", "07 · IMPACT ȘI BUSINESS", "Oamenii folosesc gratuit. Plătesc cei care primesc reclamele");
    const segs = [
      ["LuTent", "Festivaluri", "5–15k €", "pe ediție", "Reels din propriul public chiar în seara show-ului, plus fani implicați."],
      ["LuDisc3", "Case de discuri", "1,5–4k €", "pe campanie", "Reels pe master-ul piesei și Harta Hook-ului."],
      ["LuBadgeCheck", "Sponsori", "2–5k €", "pe pachet", "Logo pe reel-ul deja validat de public."],
    ];
    const cw = 3.75, gap = (W - 2 * M - 3 * cw) / 2, y = 2.6, ch = 2.55;
    for (const [i, [ico, seg, price, unit, d]] of segs.entries()) {
      const x = M + i * (cw + gap);
      card(s, x, y, cw, ch, "Client " + (i + 1));
      await iconDot(s, x + 0.3, y + 0.3, 0.6, ico, HEX.magenta, "Client " + (i + 1));
      tb(s, seg, { x: x + 1.1, y: y + 0.3, w: cw - 1.3, h: 0.6, fontSize: 16, bold: true, color: C.background1, valign: "middle", objectName: "Client nume " + (i + 1) });
      tb(s, [{ text: price, options: { fontFace: HEAD, fontSize: 24, color: C.accent1 } }, { text: "  " + unit, options: { fontSize: 13, color: C.background2 } }],
        { x: x + 0.3, y: y + 1.05, w: cw - 0.6, h: 0.5, valign: "middle", objectName: "Client pret " + (i + 1) });
      tb(s, d, { x: x + 0.3, y: y + 1.65, w: cw - 0.6, h: 0.8, fontSize: 13, color: C.background1, valign: "top", objectName: "Client valoare " + (i + 1) });
    }
    const nums = [["< 1 min", "de la clipuri la 3 reels (agenție: 3–7 zile)"], ["< 1 cent", "costul de generare pe reel"], ["reach gratuit", "fanul care se vede în reclamă o distribuie"]];
    const nw = (W - 2 * M) / 3, ny = 5.4;
    nums.forEach(([n, l], i) => {
      const x = M + i * nw;
      tb(s, n, { x, y: ny, w: nw - 0.3, h: 0.5, fontFace: HEAD, fontSize: 22, color: C.background1, objectName: "Impact cifra " + (i + 1) });
      tb(s, l, { x, y: ny + 0.52, w: nw - 0.3, h: 0.35, fontSize: 12, color: C.background2, objectName: "Impact eticheta " + (i + 1) });
    });
    tb(s, "Prețurile și costurile de agenție sunt ipoteze de piață, de validat cu primii clienți pilot.", { x: M, y: 6.45, w: W - 2 * M, h: 0.28, fontSize: 10, color: C.accent6, objectName: "Nota preturi" });
    s.addNotes("TIMP: 2:25–2:45\n„Oamenii folosesc aplicația gratuit. Plătesc cei care primesc reclamele: festivalul, pe ediție, cu reels din propriul public chiar în seara show-ului; casa de discuri, pe campanie, cu reels pe master și Harta Hook-ului; sponsorul, cu logo pe reel-ul deja validat. Generarea costă sub un cent, durează sub un minut în loc de zile de agenție, iar fanul care se vede în reclamă o distribuie singur. Prețurile sunt ipoteze, le validăm cu primii clienți.”");
  }

  // =============== 9 · URMEAZĂ ===============
  sec("Final");
  {
    const s = content("Final", "08 · URMEAZĂ", "Până mâine la 10:00, apoi primul pilot");
    const ph = [
      ["Până mâine, 10:00", ["Brand-safety legat în pipeline", "Praguri calibrate pe footage real", "Upload care reia după căderea 4G", "Deploy public"]],
      ["Luna 1", ["Pilot gratuit la un concert sau showcase", "Premii pentru top, legate de brățară", "Măsurăm reach-ul și retenția de 3 s"]],
      ["Sezonul 2027", ["5–8 festivaluri din România și UE", "15+ campanii de label", "Apoi: meciuri, turnee, lansări de film"]],
    ];
    const cw = 3.75, gap = (W - 2 * M - 3 * cw) / 2, y = 3.05;
    s.addShape(pres.shapes.LINE, { x: M + 0.15, y: y + 0.15, w: W - 2 * M - 0.3, h: 0, line: { color: C.accent1, width: 1.5, transparency: 50 }, objectName: "Timeline" });
    ph.forEach(([t, items], i) => {
      const x = M + i * (cw + gap);
      s.addShape(pres.shapes.OVAL, { x, y, w: 0.3, h: 0.3, fill: { color: i === 0 ? C.accent1 : C.text2 }, line: { color: C.accent1, width: 2 }, objectName: "Etapa punct " + (i + 1) });
      tb(s, t, { x, y: y + 0.55, w: cw, h: 0.45, fontFace: HEAD, fontSize: 18, color: i === 0 ? C.accent1 : C.background1, objectName: "Etapa " + (i + 1) });
      tb(s, items.map((it, j) => ({ text: it, options: { bullet: { indent: 14 }, breakLine: j < items.length - 1 } })),
        { x, y: y + 1.2, w: cw - 0.1, h: 2.4, fontSize: 16, color: C.background2, valign: "top", paraSpaceAfter: 10, objectName: "Etapa lista " + (i + 1) });
    });
    s.addNotes("TIMP: 2:45–2:55\n„Până mâine la 10:00: legăm moderarea de conținut în pipeline, calibrăm pragurile pe filmări reale, facem upload-ul să reia după căderea 4G și deploy public. Apoi un pilot gratuit la un concert, cu premii pentru top legate de brățară, ca să măsurăm reach-ul și retenția.”");
  }

  // =============== 10 · FINAL ===============
  {
    const s = pres.addSlide({ masterName: "PULSE Closing", sectionTitle: "Final" });
    tb(s, "MULȚUMIM", { x: M, y: 0.7, w: 5, h: 0.3, fontFace: "Manrope ExtraBold", fontSize: 12, color: C.accent1, charSpacing: 3, objectName: "Multumim" });
    tb(s, [
      { text: "Oamenii apar în reclamă.", options: { color: C.background1, breakLine: true } },
      { text: "Festivalul are reels testate.", options: { color: C.accent1 } },
    ], { x: M, y: 1.6, w: 11.9, h: 2.3, fontFace: HEAD, fontSize: 38, lineSpacingMultiple: 1.15, valign: "top", objectName: "Mesaj final" });
    const team = [
      ["Alex", "Aplicația: feed, /urca, clasament, Ads Maker, pitch"],
      ["David", "Motorul de montaj, sincronul audio, /studio"],
      ["Marian", "Analiza energiei, Supabase, /admin"],
    ];
    const cw = 3.75, gap = (W - 2 * M - 3 * cw) / 2, y = 4.75;
    team.forEach(([n, r], i) => {
      const x = M + i * (cw + gap);
      s.addShape(pres.shapes.LINE, { x, y, w: cw, h: 0, line: { color: C.accent5, width: 1 }, objectName: "Echipa linie " + (i + 1) });
      tb(s, n, { x, y: y + 0.25, w: cw, h: 0.5, fontFace: HEAD, fontSize: 22, color: C.background1, objectName: "Nume " + (i + 1) });
      tb(s, r, { x, y: y + 0.8, w: cw - 0.2, h: 0.6, fontSize: 13, color: C.background2, valign: "top", objectName: "Rol " + (i + 1) });
    });
    tb(s, "PULSE  ·  Live & Festivals  ·  HACKSTAGE.AI", { x: M, y: 6.85, w: 7, h: 0.3, fontSize: 11, color: C.accent6, objectName: "Subsol final" });
    s.addNotes("TIMP: 2:55–3:00\n„Oamenii apar în reclama festivalului. Festivalul primește reels testate de public, în aceeași seară. Mulțumim, așteptăm întrebările!”\nLasă slide-ul pe ecran în timpul celor 2 minute de Q&A. Răspunsurile pregătite sunt în pitch/SCRIPT_PREJURIZARE_20.md.");
  }

  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log("wrote", OUT);
})().catch((e) => { console.error(e); process.exit(1); });
