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

  // =============== 1 · COVER ===============
  sec("Deschidere");
  {
    const s = pres.addSlide({ masterName: "PULSE Cover", sectionTitle: "Deschidere" });
    tb(s, "LIVE & FESTIVALS  ·  HACKSTAGE.AI", { x: M, y: 0.7, w: 7, h: 0.3, fontFace: "Manrope ExtraBold", fontSize: 12, color: C.accent1, charSpacing: 3, objectName: "Categoria" });
    // logo: PULSE + magenta dot (Unbounded ExtraBold, 4.141 em wide)
    const lx = M, ly = 1.55, fs = 88, lw = 4.141 * fs / 72;
    tb(s, "PULSE", { x: lx, y: ly, w: lw + 0.2, h: 1.35, fontFace: HEAD, fontSize: fs, color: C.background1, valign: "middle", objectName: "Logo" });
    s.addShape(pres.shapes.OVAL, { x: lx + lw + 0.1, y: ly + 0.86, w: 0.26, h: 0.26, fill: { color: C.accent1 }, line: { color: C.accent1 }, objectName: "Logo punct" });

    tb(s, [
      { text: "Filmările de la festival devin reclame de 15 secunde, ", options: { color: C.background1 } },
      { text: "testate de public", options: { color: C.accent1, bold: true } },
      { text: " înainte de primul euro dat pe ads.", options: { color: C.background1 } },
    ], { x: M, y: 3.15, w: 6.6, h: 1.3, fontSize: 22, lineSpacingMultiple: 1.15, valign: "top", objectName: "Promisiune" });

    const stats = [["< 1 min", "3 reclame 9:16, pe beat"], ["< $0,001", "costul AI pe lot"], ["0 fețe", "analizate sau trimise la AI"]];
    stats.forEach(([n, l], i) => {
      const x = M + i * 2.4;
      tb(s, n, { x, y: 4.85, w: 2.1, h: 0.55, fontFace: HEAD, fontSize: 24, color: C.background1, objectName: "Cifra " + (i + 1) });
      tb(s, l, { x, y: 5.42, w: 2.3, h: 0.6, fontSize: 12, color: C.background2, valign: "top", objectName: "Cifra eticheta " + (i + 1) });
    });
    tb(s, "Alex  ·  David  ·  Marian", { x: M, y: 6.75, w: 5, h: 0.3, fontSize: 12, color: C.accent6, objectName: "Echipa" });

    // three ad variants, fanned like phones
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
        tb(s, "Hook", { x: p.x + 0.27, y: p.y + 1.45, w: 1.8, h: 0.3, fontSize: 12, color: C.background2, objectName: "Hook eticheta" });
        tb(s, p.l, { x: p.x + 0.27, y: p.y + 1.72, w: 1.9, h: 0.4, fontFace: HEAD, fontSize: 16, color: C.background1, objectName: "Hook nume" });
        // retention bar
        s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: p.x + 0.27, y: p.y + h - 1.0, w: w - 0.54, h: 0.1, rectRadius: 0.05, fill: { color: C.accent5 }, line: { color: C.accent5 }, objectName: "Retentie fundal" });
        s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: p.x + 0.27, y: p.y + h - 1.0, w: (w - 0.54) * 0.78, h: 0.1, rectRadius: 0.05, fill: { color: p.c }, line: { color: p.c }, objectName: "Retentie" });
        tb(s, "retenție 3 s", { x: p.x + 0.27, y: p.y + h - 0.75, w: 1.8, h: 0.3, fontSize: 11, color: C.background2, objectName: "Retentie eticheta" });
      } else {
        tb(s, p.k, { x: p.k === "C" ? p.x + 2.05 - 1.15 : p.x + 0.25, y: p.y + 0.3, w: 1.0, h: 0.9, align: p.k === "C" ? "right" : "left", fontFace: HEAD, fontSize: 48, color: p.c, rotate: p.rot, objectName: "Litera " + p.k });
      }
    }
    notes[1] = "TIMP: 0:00–0:15\n„Bună seara! Suntem PULSE, categoria Live & Festivals. Transformăm filmările făcute de fani și de camerele festivalului în reclame de 15 secunde, tăiate pe beat și testate de public înainte să cheltui 1 euro pe ads.”";
    s.addNotes(notes[1]);
  }

  // =============== 2 · PROBLEMA ===============
  sec("Problema și soluția");
  {
    const s = content("Problema și soluția", "01 · PROBLEMA", "Mii de oameni filmează festivalul. Clipurile rămân în galerie");
    const items = [
      ["LuSmartphone", "În galerie", "Conținut autentic, nefolosit", "Fanii filmează exact drop-urile și emoția. Aproape nimic nu ajunge într-o campanie oficială."],
      ["LuHourglass", "3–7 zile", "Producție lentă și scumpă", "O agenție taie reel-uri din câteva camere. Până ies reclamele, hype-ul a trecut."],
      ["LuCircleDollarSign", "Pe ghicite", "Buget de ads nevalidat", "Se plătește promovare fără să știi ce hook de 3 secunde oprește scroll-ul."],
    ];
    const cw = 3.75, gap = (W - 2 * M - 3 * cw) / 2;
    for (const [i, [ico, big, lab, desc]] of items.entries()) {
      const x = M + i * (cw + gap), y = 2.75;
      card(s, x, y, cw, 3.65, "Problema " + (i + 1));
      await iconDot(s, x + 0.4, y + 0.4, 0.8, ico, HEX.magenta, "Problema " + (i + 1));
      tb(s, big, { x: x + 0.4, y: y + 1.45, w: cw - 0.8, h: 0.6, fontFace: HEAD, fontSize: 26, color: C.background1, objectName: "Problema titlu " + (i + 1) });
      tb(s, lab, { x: x + 0.4, y: y + 2.1, w: cw - 0.8, h: 0.35, fontSize: 15, bold: true, color: C.accent1, objectName: "Problema eticheta " + (i + 1) });
      tb(s, desc, { x: x + 0.4, y: y + 2.5, w: cw - 0.8, h: 0.95, fontSize: 14, color: C.background2, valign: "top", lineSpacingMultiple: 1.1, objectName: "Problema text " + (i + 1) });
    }
    s.addNotes("TIMP: 0:15–0:35\n„La un festival ca Beach, Please! sau NIBIRU, zeci de mii de oameni filmează non-stop cele mai tari drop-uri, dar aproape toate clipurile astea rămân în galeria telefonului. Între timp, festivalul plătește o agenție zile întregi să facă reclame din câteva camere și apoi cheltuie mii de euro pe Meta și TikTok ghicind care hook de 3 secunde oprește scroll-ul.”");
  }

  // =============== 3 · SOLUȚIA ===============
  {
    const s = content("Problema și soluția", "02 · SOLUȚIA", "De la clip la reclamă, în cinci pași");
    const steps = [
      ["LuUpload", "Urcă", "Fanul din QR sau echipa, de pe camere"],
      ["LuActivity", "Analizează", "Energia mulțimii, local, pe fiecare secundă"],
      ["LuShieldCheck", "Aprobă", "Organizatorul decide, cu un click"],
      ["LuScissors", "Montează", "3 variante 9:16 pe beat, în sub un minut"],
      ["LuThumbsUp", "Testează", "Retenția din feed alege reclama câștigătoare"],
    ];
    const n = steps.length, colW = (W - 2 * M) / n, d = 1.0, cy = 2.75;
    // connector line behind the circles
    s.addShape(pres.shapes.LINE, { x: M + colW / 2, y: cy + d / 2, w: colW * (n - 1), h: 0, line: { color: C.accent1, width: 1.5, transparency: 50, dashType: "dash" }, objectName: "Flux linie" });
    for (const [i, [ico, t, desc]] of steps.entries()) {
      const cx = M + colW * i + colW / 2;
      s.addShape(pres.shapes.OVAL, { x: cx - d / 2, y: cy, w: d, h: d, fill: { color: i === 3 ? C.accent1 : C.text2 }, line: { color: C.accent1, width: 1.5 }, objectName: "Pas cerc " + (i + 1) });
      s.addImage({ data: await icon(ico, i === 3 ? HEX.night : HEX.magenta), x: cx - 0.25, y: cy + 0.25, w: 0.5, h: 0.5, altText: t, objectName: "Pas icon " + (i + 1) });
      tb(s, String(i + 1).padStart(2, "0"), { x: cx - colW / 2 + 0.15, y: cy + 1.2, w: colW - 0.3, h: 0.3, fontSize: 11, bold: true, color: C.accent6, align: "center", charSpacing: 2, objectName: "Pas nr " + (i + 1) });
      tb(s, t, { x: cx - colW / 2 + 0.1, y: cy + 1.45, w: colW - 0.2, h: 0.45, fontFace: HEAD, fontSize: 17, color: C.background1, align: "center", objectName: "Pas titlu " + (i + 1) });
      tb(s, desc, { x: cx - colW / 2 + 0.2, y: cy + 1.95, w: colW - 0.4, h: 0.75, fontSize: 13, color: C.background2, align: "center", valign: "top", objectName: "Pas text " + (i + 1) });
    }
    const modes = [
      ["MOD FAN", "Codul de pe brățară, un clip de max. 45 s. Topul votat intră în reclame."],
      ["MOD ECHIPĂ", "Un lot de pe camerele festivalului în /admin/ads: 3 reclame, aprobate cu un click."],
    ];
    const mw = (W - 2 * M - 0.4) / 2;
    modes.forEach(([k, t], i) => {
      const x = M + i * (mw + 0.4), y = 5.55;
      card(s, x, y, mw, 0.95, "Mod " + (i + 1), { r: 0.14 });
      tb(s, k, { x: x + 0.3, y: y + 0.15, w: 2, h: 0.3, fontFace: "Manrope ExtraBold", fontSize: 11, color: C.accent1, charSpacing: 2, objectName: "Mod eticheta " + (i + 1) });
      tb(s, t, { x: x + 0.3, y: y + 0.43, w: mw - 0.6, h: 0.4, fontSize: 13, color: C.background1, objectName: "Mod text " + (i + 1) });
    });
    s.addNotes("TIMP: 0:35–0:55\n„Cu PULSE, telefonul din mâna fanului devine senzorul, zero hardware nou. Fanul scanează un QR cu codul de pe brățară și urcă un clip; sau echipa festivalului urcă direct un lot de pe camere în /admin/ads. Analiza scoate momentele de vârf, organizatorul aprobă cu un click, motorul taie 3 reclame pe beat în mai puțin de un minut. Publicul votează filmările în feed, iar clipurile din top intră mai des în reclame; reclamele le testăm după cât timp le privește lumea.”");
  }

  // =============== 4 · TEHNOLOGIE ===============
  sec("Tehnologie");
  {
    const s = content("Tehnologie", "03 · TEHNOLOGIE ȘI PRIVACY", "Măsurăm energia mulțimii, nu fețele oamenilor");
    const lw = 5.7, y = 2.65;
    card(s, M, y, lw, 3.85, "Scor energie card");
    tb(s, "Scorul de energie, pe fiecare secundă", { x: M + 0.35, y: y + 0.3, w: lw - 0.7, h: 0.35, fontSize: 15, bold: true, color: C.background1, objectName: "Grafic titlu" });
    s.addChart(pres.charts.BAR, [{ name: "Pondere", labels: ["Mișcare mulțime", "Energie audio", "Creștere bruscă", "Claritate imagine"], values: [35, 30, 20, 15] }], {
      x: M + 0.2, y: y + 0.75, w: lw - 0.4, h: 2.95, barDir: "bar", objectName: "Grafic ponderi",
      catAxisOrientation: "maxMin", valAxisHidden: true, valAxisMaxVal: 42, valAxisMinVal: 0,
      valGridLine: { style: "none" }, catGridLine: { style: "none" },
      catAxisLabelColor: HEX.paper, catAxisLabelFontFace: "+mn-lt", catAxisLabelFontSize: 13, catAxisLineShow: false,
      chartColors: [HEX.magenta], barGapWidthPct: 55,
      showValue: true, dataLabelPosition: "outEnd", dataLabelColor: HEX.paper, dataLabelFontFace: "+mn-lt", dataLabelFontSize: 13, dataLabelFontBold: true, dataLabelFormatCode: '0"%"',
      showLegend: false, showTitle: false,
    });
    const rows = [
      ["LuEyeOff", "Zero recunoaștere facială", "Scenele se clasifică local, pe cadre de 64 px blurate. Nicio față nu pleacă de pe laptop (Art. 9.5)."],
      ["LuCpu", "Judecătorul AI vede doar cifre", "Primește scoruri și etichete, niciodată video. Costă sub $0,001 pe lot."],
      ["LuBadgeCheck", "Poartă de calitate", "Respinge clipurile negre, neclare sau zguduite și verifică reclama finală: 15 s, 9:16, sunet."],
    ];
    const rx = M + lw + 0.5, rw = W - M - rx;
    for (const [i, [ico, t, d]] of rows.entries()) {
      const ry = y + 0.05 + i * 1.3;
      await iconDot(s, rx, ry, 0.75, ico, HEX.magenta, "Garantie " + (i + 1));
      tb(s, t, { x: rx + 1.0, y: ry, w: rw - 1.0, h: 0.38, fontSize: 16, bold: true, color: C.background1, objectName: "Garantie titlu " + (i + 1) });
      tb(s, d, { x: rx + 1.0, y: ry + 0.4, w: rw - 1.0, h: 0.75, fontSize: 14, color: C.background2, valign: "top", objectName: "Garantie text " + (i + 1) });
    }
    s.addNotes("TIMP: 0:55–1:15\n„Important: nu analizăm fețe și nu trimitem nicio imagine la vreo unealtă AI (Art. 9.5). Măsurăm local energia mulțimii din mișcare, sunet, creștere bruscă și claritate. Avem poartă de calitate automată și un judecător AI care vede doar cifre și costă sub 0,001 dolari pe lot.”");
  }

  // =============== 5 · HOOK-URI ===============
  {
    const s = content("Tehnologie", "04 · HOOK-URI ȘI VALIDARE", "Trei începuturi. Publicul alege câștigătorul");
    const v = [
      ["A", "explozie", "Drop, artificii, lumini. Cel mai puternic vârf din prima secundă.", C.accent1, HEX.magenta, "15%"],
      ["B", "energie", "Mulțimea care sare. Ritm constant, cadru larg, FOMO autentic.", C.accent2, HEX.violet, "78%"],
      ["C", "atmosferă", "Plajă, apus, lumea de la festival. Construiește până la drop.", C.accent3, HEX.sea, "7%"],
    ];
    const cw = 2.2, gap = 0.3, y = 2.65, ch = 3.85;
    v.forEach(([k, l, d, c, hx, pct], i) => {
      const x = M + i * (cw + gap), win = k === "B";
      s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w: cw, h: ch, rectRadius: 0.2, objectName: "Hook " + k,
        fill: { color: C.accent4, transparency: 15 }, line: { color: c, width: win ? 2.5 : 1 },
        ...(win ? { shadow: { type: "outer", color: hx, blur: 20, offset: 0, angle: 90, opacity: 0.45 } } : {}) });
      tb(s, k, { x: x + 0.25, y: y + 0.2, w: 1, h: 0.85, fontFace: HEAD, fontSize: 44, color: c, objectName: "Hook litera " + k });
      tb(s, l, { x: x + 0.25, y: y + 1.1, w: cw - 0.4, h: 0.4, fontFace: HEAD, fontSize: 15, color: C.background1, objectName: "Hook nume " + k });
      tb(s, d, { x: x + 0.25, y: y + 1.55, w: cw - 0.45, h: 1.3, fontSize: 13, color: C.background2, valign: "top", objectName: "Hook text " + k });
      tb(s, pct, { x: x + 0.25, y: y + ch - 0.8, w: cw - 0.5, h: 0.4, fontFace: HEAD, fontSize: 18, color: win ? c : C.background2, objectName: "Hook sanse " + k });
      tb(s, "șanse să câștige", { x: x + 0.25, y: y + ch - 0.42, w: cw - 0.5, h: 0.25, fontSize: 10, color: C.accent6, objectName: "Hook sanse eticheta " + k });
    });
    tb(s, "Exemplu de clasament, cu șansele calculate prin Thompson Sampling", { x: M, y: y + ch + 0.08, w: 7.2, h: 0.28, fontSize: 10, italic: true, color: C.accent6, objectName: "Hook nota" });

    const rx = M + 3 * cw + 2 * gap + 0.5, rw = W - M - rx;
    card(s, rx, y, rw, 1.55, "Formula card", { fill: C.accent1, t: 88, line: C.accent1 });
    tb(s, "CUM CÂȘTIGĂ O RECLAMĂ", { x: rx + 0.3, y: y + 0.22, w: rw - 0.6, h: 0.3, fontFace: "Manrope ExtraBold", fontSize: 11, color: C.accent1, charSpacing: 2, objectName: "Formula eticheta" });
    tb(s, [
      { text: "Retenție ", options: { color: C.background1 } }, { text: "≥ 3 s", options: { color: C.accent1, breakLine: true } },
      { text: "fără vot, doar atenție", options: { color: C.background2, fontFace: "Manrope", fontSize: 14 } },
    ], { x: rx + 0.3, y: y + 0.55, w: rw - 0.6, h: 0.85, fontFace: HEAD, fontSize: 19, lineSpacingMultiple: 1.1, objectName: "Formula" });
    const pts = [
      ["Reclamele nu se votează: contează cât timp le privește publicul în feed."],
      ["Thompson Sampling: fiecare vizionare de peste 3 s e un succes."],
      ["Votul e pentru filmări: clipurile din top intră mai des în reclame."],
    ];
    pts.forEach(([t], i) => {
      const py = y + 1.9 + i * 0.67;
      s.addShape(pres.shapes.OVAL, { x: rx + 0.02, y: py + 0.09, w: 0.13, h: 0.13, fill: { color: C.accent1 }, line: { color: C.accent1 }, objectName: "Punct " + (i + 1) });
      tb(s, t, { x: rx + 0.35, y: py, w: rw - 0.35, h: 0.6, fontSize: 14, color: C.background1, valign: "top", objectName: "Regula " + (i + 1) });
    });
    s.addNotes("TIMP: 1:15–1:35\n„Generăm 3 variante cu începuturi diferite: A explozie, B energie, C atmosferă. Sunetul pornește live din telefon și intră sincronizat sub 25 ms pe master-ul de studio. Reclamele nu se votează: le măsurăm după retenție. Fiecare vizionare de peste 3 secunde e un succes, iar Thompson Sampling ne spune matematic care variantă câștigă. Votul publicului rămâne pentru filmări: 60% festival, 40% acasă, iar clipurile din top primesc un bonus când montajul alege momentele. Fiecare variantă începe totuși cu alt clip, ca reclamele să nu iasă la fel. În plus, pentru label generăm Harta Hook-ului: exact ce secundă din piesă filmează fanii cel mai mult.”\n\nProcentele de pe slide sunt un exemplu; în demo arătăm cifrele reale din /clasament.");
  }

  // =============== 6 · DEMO ===============
  sec("Demo");
  {
    const s = content("Demo", "05 · PROTOTIP FUNCȚIONAL", "Demo live. Nu e mockup, rulează acum");
    // LIVE pill
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: W - M - 1.25, y: 0.5, w: 1.25, h: 0.42, rectRadius: 0.21, fill: { color: C.accent1 }, line: { color: C.accent1 }, objectName: "Live pastila" });
    s.addShape(pres.shapes.OVAL, { x: W - M - 1.05, y: 0.65, w: 0.12, h: 0.12, fill: { color: C.text1 }, line: { color: C.text1 }, objectName: "Live punct" });
    tb(s, "LIVE", { x: W - M - 0.85, y: 0.5, w: 0.7, h: 0.42, fontFace: "Manrope ExtraBold", fontSize: 13, color: C.text1, charSpacing: 2, valign: "middle", objectName: "Live text" });

    const st = [
      ["Marian", "/admin", "Clipul analizat: scorul de energie, momentul ales, eticheta. Îl aprobă.", "LuActivity"],
      ["David", "/studio", "Apasă „Generează” la început: 3 reclame 9:16, tăiate pe beat, în sub un minut.", "LuScissors"],
      ["Alex", "Feed + /clasament", "Feed-ul 9:16, topul filmărilor și, pentru echipă, șansele Thompson pe fiecare reclamă.", "LuTrophy"],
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
    tb(s, "React + TypeScript + Supabase  ·  Python: OpenCV, librosa, ffmpeg  ·  rulează pe telefon", { x: M, y: 6.1, w: W - 2 * M, h: 0.35, fontSize: 13, color: C.background2, objectName: "Stack" });
    s.addNotes("TIMP: 1:35–2:15 (DEMO LIVE)\n„Hai să vă arătăm că merge live acum, nu e mockup.”\n- Marian arată în /admin un clip analizat (scor energie, moment ales, etichetă) și îl aprobă.\n- David apasă „Generează reclame” în /studio încă de la slide-ul 1 (un job durează 45–55 s), cu piesa „Main Stage Drop” (ElevenLabs) aleasă manual, nu „Automatic”. Dacă nu e gata la demo, pornește imediat varianta pre-randată: „ca să nu vă ținem, iată varianta randată de același motor”.\n- Alex arată feed-ul 9:16 și /clasament (topul filmărilor), apoi, logat cu contul echipei, clasamentul reclamelor din bara Crew (/clasament?crew=1): procentul Thompson Sampling pe fiecare variantă, din retenție.");
  }

  // =============== 7 · BUSINESS ===============
  sec("Business");
  {
    const s = content("Business", "06 · MODEL DE BUSINESS", "Trei clienți plătitori, aceeași infrastructură");
    const segs = [
      ["LuTent", "Festivaluri", "5–15k €", "pe ediție, licență", "Reclame din propriul public, chiar în seara show-ului."],
      ["LuDisc3", "Case de discuri", "1,5–4k €", "pe campanie", "Reclame UGC pe master-ul piesei și Harta Hook-ului."],
      ["LuBadgeCheck", "Sponsori", "2–5k €", "pe pachet", "Logo pe varianta deja validată de public, cu brand-safety."],
    ];
    const cw = 3.75, gap = (W - 2 * M - 3 * cw) / 2, y = 2.65, ch = 3.55;
    for (const [i, [ico, seg, price, unit, d]] of segs.entries()) {
      const x = M + i * (cw + gap);
      card(s, x, y, cw, ch, "Client " + (i + 1));
      await iconDot(s, x + 0.35, y + 0.35, 0.7, ico, HEX.magenta, "Client " + (i + 1));
      tb(s, seg, { x: x + 1.25, y: y + 0.35, w: cw - 1.5, h: 0.7, fontSize: 17, bold: true, color: C.background1, valign: "middle", objectName: "Client nume " + (i + 1) });
      tb(s, price, { x: x + 0.35, y: y + 1.3, w: cw - 0.7, h: 0.65, fontFace: HEAD, fontSize: 30, color: C.accent1, objectName: "Client pret " + (i + 1) });
      tb(s, unit, { x: x + 0.35, y: y + 1.95, w: cw - 0.7, h: 0.3, fontSize: 13, color: C.background2, objectName: "Client unitate " + (i + 1) });
      tb(s, d, { x: x + 0.35, y: y + 2.45, w: cw - 0.7, h: 0.8, fontSize: 14, color: C.background1, valign: "top", objectName: "Client valoare " + (i + 1) });
    }
    tb(s, "Publicul folosește aplicația gratuit. Prețurile sunt ipoteze de piață, de validat cu primii clienți pilot.", { x: M, y: 6.35, w: W - 2 * M, h: 0.3, fontSize: 11, color: C.accent6, objectName: "Nota preturi" });
    s.addNotes("TIMP: 2:15–2:30\n„De ce are sens ca business? Avem 3 clienți direcți pe aceeași infrastructură:\n1. Festivalurile (licență pe ediție, ipoteză 5–15k €) primesc reclame din propriul public chiar în seara show-ului.\n2. Casele de discuri (1,5–4k € / campanie): reclame UGC sincronizate pe master și Harta Hook-ului.\n3. Sponsorii (2–5k € / pachet): logo pe varianta #1 deja validată, cu brand-safety.”");
  }

  // =============== 8 · UNIT ECONOMICS ===============
  {
    const s = content("Business", "07 · UNIT ECONOMICS", "Din 3–7 zile de agenție, în sub un minut");
    const tw = 7.6, y = 2.65;
    const rows = [
      ["Prima reclamă", "3–7 zile", "< 1 min"],
      ["Cost pe variantă", "500–2.000 €", "< 0,01 €"],
      ["Testul hook-ului", "buget de ads", "retenție 3 s"],
    ];
    const c1 = 2.4, c2 = 2.45, c3 = tw - c1 - c2, rh = 1.0;
    tb(s, "AGENȚIE", { x: M + c1, y, w: c2, h: 0.35, fontFace: "Manrope ExtraBold", fontSize: 11, color: C.accent6, charSpacing: 2, objectName: "Col agentie" });
    tb(s, "PULSE", { x: M + c1 + c2 + 0.3, y, w: c3, h: 0.35, fontFace: "Manrope ExtraBold", fontSize: 11, color: C.accent1, charSpacing: 2, objectName: "Col pulse" });
    card(s, M + c1 + c2, y + 0.45, c3, rh * rows.length + 0.1, "PULSE coloana", { fill: C.accent1, t: 88, line: C.accent1 });
    rows.forEach(([k, a, p], i) => {
      const ry = y + 0.5 + i * rh;
      if (i > 0) s.addShape(pres.shapes.LINE, { x: M, y: ry, w: c1 + c2 - 0.2, h: 0, line: { color: C.accent5, width: 1 }, objectName: "Separator " + i });
      tb(s, k, { x: M, y: ry, w: c1 - 0.2, h: rh, fontSize: 15, bold: true, color: C.background1, valign: "middle", objectName: "Criteriu " + (i + 1) });
      tb(s, a, { x: M + c1, y: ry, w: c2 - 0.2, h: rh, fontFace: HEAD, fontSize: 18, color: C.background2, valign: "middle", objectName: "Agentie " + (i + 1) });
      tb(s, p, { x: M + c1 + c2 + 0.3, y: ry, w: c3 - 0.35, h: rh, fontFace: HEAD, fontSize: 18, color: C.background1, valign: "middle", objectName: "Pulse " + (i + 1) });
    });
    tb(s, "Costurile de agenție sunt estimări de piață.", { x: M, y: 6.35, w: tw, h: 0.3, fontSize: 11, color: C.accent6, objectName: "Nota agentie" });

    const rx = M + tw + 0.5, rw = W - M - rx;
    card(s, rx, y, rw, 3.55, "Marja card");
    tb(s, "> 90%", { x: rx + 0.35, y: y + 0.3, w: rw - 0.7, h: 0.95, fontFace: HEAD, fontSize: 48, color: C.accent1, objectName: "Marja" });
    tb(s, "marjă brută: generarea costă sub un cent", { x: rx + 0.35, y: y + 1.25, w: rw - 0.7, h: 0.6, fontSize: 14, color: C.background1, valign: "top", objectName: "Marja eticheta" });
    s.addShape(pres.shapes.LINE, { x: rx + 0.35, y: y + 2.0, w: rw - 0.7, h: 0, line: { color: C.accent5, width: 1 }, objectName: "Marja separator" });
    await iconDot(s, rx + 0.35, y + 2.25, 0.55, "LuRepeat", HEX.magenta, "Flywheel");
    tb(s, "Fanul primește „Ești în reclama B” și o distribuie: reach organic, gratuit.", { x: rx + 1.1, y: y + 2.2, w: rw - 1.4, h: 1.05, fontSize: 13, color: C.background2, valign: "top", objectName: "Flywheel text" });
    s.addNotes("TIMP: 2:30–2:45\n„Costul nostru de generare e sub 1 cent, marja brută trece de 90%, și înlocuim 3–7 zile de agenție cu mai puțin de un minut. Plus efectul de flywheel: când fanul vede în aplicație «Ești în reclama B», o distribuie organic.”");
  }

  // =============== 9 · URMEAZĂ ===============
  sec("Final");
  {
    const s = content("Final", "08 · URMEAZĂ", "Până mâine la 10:00, apoi primul pilot");
    const ph = [
      ["Până mâine, 10:00", ["Brand-safety legat în pipeline", "Praguri calibrate pe footage real", "Upload care reia după căderea 4G", "Deploy public"]],
      ["Luna 1", ["Pilot gratuit la un concert sau showcase", "Țintă: Global Records, NIBIRU", "Măsurăm CPA și retenția de 3 s"]],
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
    s.addNotes("TIMP: 2:45–2:55\n„Până mâine la 10:00 continuăm exact acest produs: integrăm complet moderarea brand-safety în pipeline, calibrăm pragurile pe footage real, adăugăm upload resumable pentru rețele aglomerate de festival și deploy public. După hackathon, țintim primul pilot gratuit cu Global Records sau NIBIRU ca să validăm ROAS-ul.”");
  }

  // =============== 10 · FINAL ===============
  {
    const s = pres.addSlide({ masterName: "PULSE Closing", sectionTitle: "Final" });
    tb(s, "MULȚUMIM", { x: M, y: 0.7, w: 5, h: 0.3, fontFace: "Manrope ExtraBold", fontSize: 12, color: C.accent1, charSpacing: 3, objectName: "Multumim" });
    tb(s, [
      { text: "Nu noi alegem hook-ul.", options: { color: C.background1, breakLine: true } },
      { text: "Îl alege publicul.", options: { color: C.accent1 } },
    ], { x: M, y: 1.6, w: 11.5, h: 2.3, fontFace: HEAD, fontSize: 48, lineSpacingMultiple: 1.1, valign: "top", objectName: "Mesaj final" });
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
    s.addNotes("TIMP: 2:55–3:00\n„Nu noi alegem hook-ul. Îl alege publicul. Mulțumim, așteptăm întrebările!”\nLasă slide-ul pe ecran în timpul celor 2 minute de Q&A. Răspunsurile pregătite sunt în pitch/SCRIPT_PREJURIZARE_20.md.");
  }

  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log("wrote", OUT);
})().catch((e) => { console.error(e); process.exit(1); });
