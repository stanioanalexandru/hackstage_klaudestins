// PULSE · Dosarul pentru juriu ca PowerPoint (16:9), în forma lui PULSE_Dosar_Juriu.pdf.
// Imaginile (ilustrații și capturi) se iau direct din PDF, ca JPEG-uri, fără pierderi.
// Rulare: SKILL=<pptx skill dir> NODE_PATH=<node_modules cu pptxgenjs, sharp, react, react-icons> node dosar_deck_generator.js
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");
const sharp = require("sharp");
const React = require("react");
const RDS = require("react-dom/server");
const lu = require("react-icons/lu");
const { applyTheme } = require(process.env.SKILL + "/scripts/apply_theme.js");

const PDF = path.join(__dirname, "..", "PULSE_Dosar_Juriu.pdf");
const OUT = process.argv[2] || path.join(__dirname, "PULSE_Dosar_Juriu.pptx");

const HEX = {
  ink: "170F21", paper: "FBF9FB", night: "0E0A16", muted: "5B5067",
  magenta: "FF2E7E", violet: "5B3FD0", sea: "0D7D6F", rose: "C9125B", rule: "E6E1EB", pink: "FFE3EF",
  lavender: "E5DFFA", mint: "DAF6F0", onDark: "F7F1F4", onDarkMuted: "BDB3C7",
  darkPink: "FE6FA6", darkViolet: "BAA4FF", darkSea: "5DE6D0",
};

const THEME = {
  name: "PULSE Dosar",
  headFontFace: "Unbounded ExtraBold",
  bodyFontFace: "Manrope",
  colors: {
    dk1: HEX.ink, lt1: HEX.paper, dk2: HEX.night, lt2: HEX.muted,
    accent1: HEX.magenta, accent2: HEX.violet, accent3: HEX.sea,
    accent4: HEX.rose, accent5: HEX.rule, accent6: HEX.pink,
    hlink: HEX.rose, folHlink: HEX.violet,
  },
};

const W = 13.333, H = 7.5, M = 0.7, CW = W - 2 * M;
const HEADF = "+mj-lt"; // theme heading font (Unbounded)

// ---------- images from the PDF ----------
function pdfJpegs() {
  const d = fs.readFileSync(PDF);
  const s = d.toString("latin1");
  const out = {};
  const re = /(\d+) 0 obj\s*<<([\s\S]*?)>>\s*stream\r?\n/g;
  let m;
  while ((m = re.exec(s))) {
    if (!m[2].includes("/DCTDecode")) continue;
    const len = +/\/Length (\d+)/.exec(m[2])[1];
    const start = m.index + m[0].length;
    out[m[1]] = d.subarray(start, start + len);
  }
  return out;
}

// Rounded corners and an optional frame, returned as a PNG data URI.
async function framed(buf, { radius, border = 0, borderColor = "#0E0A16", borderOpacity = 1 }) {
  const meta = await sharp(buf).metadata();
  const w = meta.width, h = meta.height;
  const mask = Buffer.from(`<svg width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${radius}" ry="${radius}"/></svg>`);
  const inner = await sharp(buf).ensureAlpha().composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
  let png = inner;
  if (border) {
    const W2 = w + 2 * border, H2 = h + 2 * border, R2 = radius + border;
    const frame = Buffer.from(`<svg width="${W2}" height="${H2}"><rect width="${W2}" height="${H2}" rx="${R2}" ry="${R2}" fill="${borderColor}" fill-opacity="${borderOpacity}"/></svg>`);
    png = await sharp(frame).composite([{ input: inner, left: border, top: border }]).png().toBuffer();
  }
  return "image/png;base64," + png.toString("base64");
}

async function icon(name, color, px = 256) {
  const svg = RDS.renderToStaticMarkup(React.createElement(lu[name], { color: "#" + color, size: px, strokeWidth: 2 }));
  const buf = await sharp(Buffer.from(svg)).resize(px, px).png().toBuffer();
  return "image/png;base64," + buf.toString("base64");
}

(async () => {
  const J = pdfJpegs();
  const need = ["14", "21", "25", "29", "32", "33", "35", "39", "42", "45", "47", "48", "49"];
  for (const n of need) if (!J[n]) throw new Error("image object " + n + " missing from the PDF");

  const IMG = {
    coverL: await framed(J["14"], { radius: 34, border: 3, borderColor: "#FFFFFF", borderOpacity: 0.28 }),
    coverC: await framed(J["25"], { radius: 34, border: 3, borderColor: "#FFFFFF", borderOpacity: 0.32 }),
    coverR: await framed(J["21"], { radius: 34, border: 3, borderColor: "#FFFFFF", borderOpacity: 0.28 }),
    up: await framed(J["29"], { radius: 64, border: 14 }),
    vote: await framed(J["32"], { radius: 64, border: 14 }),
    rank: await framed(J["33"], { radius: 64, border: 14 }),
    morning: await framed(J["39"], { radius: 64, border: 14 }),
    studio: await framed(J["35"], { radius: 40, border: 8 }),
    screen: await framed(J["42"], { radius: 40, border: 8 }),
    moder: await framed(J["49"], { radius: 40, border: 8 }),
    f1: await framed(J["25"], { radius: 30, border: 5, borderColor: "#1D1530" }),
    f2: await framed(J["45"], { radius: 30, border: 5, borderColor: "#1D1530" }),
    f3: await framed(J["47"], { radius: 30, border: 5, borderColor: "#1D1530" }),
    f4: await framed(J["48"], { radius: 30, border: 5, borderColor: "#1D1530" }),
  };
  // phone frame: 800x1520 + 2*14 border
  const PHONE_AR = (800 + 28) / (1520 + 28);
  const FRAME_AR = (450 + 10) / (800 + 10);
  const COVER_AR = (450 + 6) / (800 + 6);
  const ar = (w, h, b) => (w + 2 * b) / (h + 2 * b);

  const pres = new pptxgen();
  pres.layout = "LAYOUT_WIDE";
  pres.title = "PULSE · Dosar pentru juriu";
  pres.author = "Echipa PULSE";
  pres.subject = "HackStage 2026 · Live & Festivals";
  pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
  const C = pres.SchemeColor;

  // ---------- layouts ----------
  pres.defineSlideMaster({
    title: "PULSE Cover",
    background: { color: HEX.night },
    objects: [
      { placeholder: { options: { name: "title", type: "title", x: M, y: 1.55, w: 6.7, h: 2.95, fontFace: THEME.headFontFace, fontSize: 40, color: HEX.onDark, align: "left", valign: "top", margin: 0, lineSpacingMultiple: 1.02 }, text: "Titlu" } },
    ],
  });
  const footer = [
    { text: { text: "PULSE", options: { x: M, y: 6.92, w: 0.9, h: 0.3, fontFace: THEME.headFontFace, fontSize: 11, color: HEX.ink, margin: 0, valign: "middle" } } },
    { text: { text: ".", options: { x: M + 0.625, y: 6.92, w: 0.2, h: 0.3, fontFace: THEME.headFontFace, fontSize: 11, color: HEX.magenta, margin: 0, valign: "middle" } } },
  ];
  pres.defineSlideMaster({
    title: "PULSE Content",
    background: { color: HEX.paper },
    objects: [
      ...footer,
      { placeholder: { options: { name: "title", type: "title", x: M, y: 0.5, w: CW, h: 1.2, fontFace: THEME.headFontFace, fontSize: 30, color: HEX.ink, align: "left", valign: "top", margin: 0, lineSpacingMultiple: 1.0 }, text: "Titlu" } },
    ],
    slideNumber: { x: W - M - 0.6, y: 6.92, w: 0.6, h: 0.3, fontSize: 10, color: HEX.muted, align: "right", margin: 0 },
  });
  pres.defineSlideMaster({
    title: "PULSE Closing",
    background: { color: HEX.paper },
    objects: [...footer],
    slideNumber: { x: W - M - 0.6, y: 6.92, w: 0.6, h: 0.3, fontSize: 10, color: HEX.muted, align: "right", margin: 0 },
  });

  // ---------- helpers ----------
  const tb = (s, text, o) => s.addText(text, { isTextBox: true, margin: 0, valign: "top", color: C.text1, fontSize: 15, ...o });
  const lead = (b, rest, o = {}) => [
    { text: b, options: { bold: true, ...o } },
    { text: " " + rest, options: { ...o } },
  ];
  const content = (title, section) => {
    const s = pres.addSlide({ masterName: "PULSE Content", sectionTitle: section });
    s.addText(title, { placeholder: "title" });
    return s;
  };
  const rule = (s, x, y, w, name, color = C.accent5, width = 1) =>
    s.addShape(pres.shapes.LINE, { x, y, w, h: 0, line: { color, width }, objectName: name });
  const card = (s, x, y, w, h, fill, name) =>
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.22, fill: { color: fill }, line: { type: "none" }, objectName: name });
  // table cells: horizontal rules only
  const B = (top) => [top ? { type: "solid", pt: 1, color: HEX.rule } : { type: "none" }, { type: "none" }, { type: "solid", pt: 1, color: HEX.rule }, { type: "none" }];
  const cell = (text, o = {}) => ({ text, options: { border: B(o.top), margin: [8, 12, 8, 0], valign: "top", fontSize: 14.5, color: C.text1, ...o } });

  // =============== 1 · COPERTA ===============
  pres.addSection({ title: "Copertă" });
  {
    const s = pres.addSlide({ masterName: "PULSE Cover", sectionTitle: "Copertă" });
    tb(s, [{ text: "PULSE", options: { color: HEX.onDark } }, { text: ".", options: { color: HEX.magenta } }],
      { x: M, y: 0.55, w: 2, h: 0.4, fontFace: HEADF, fontSize: 18, objectName: "Logo" });
    tb(s, "HackStage 2026 · Live & Festivals", { x: W - M - 5, y: 0.6, w: 5, h: 0.3, fontSize: 13, color: HEX.onDarkMuted, align: "right", objectName: "Eveniment" });
    s.addText("Publicul filmează festivalul. PULSE face din filmări reclama lui.", { placeholder: "title" });
    tb(s, "Oamenii urcă și votează clipurile. Festivalul primește reclame verticale de 15 secunde, tăiate pe beat, în aproximativ un minut.",
      { x: M, y: 4.6, w: 6.7, h: 1.0, fontSize: 16, color: HEX.onDarkMuted, lineSpacingMultiple: 1.2, objectName: "Subtitlu" });
    tb(s, [
      { text: "Marian, David, Alex", options: { bold: true, color: HEX.onDark, breakLine: true } },
      { text: "Dosar pentru juriu · 13 decembrie 2026", options: { color: HEX.onDarkMuted } },
    ], { x: M, y: 6.3, w: 5, h: 0.6, fontSize: 13, lineSpacingMultiple: 1.15, objectName: "Echipa" });
    // three ad covers, fanned
    const sw = 2.05, sh = sw / COVER_AR, cw = 2.4, ch = cw / COVER_AR;
    s.addImage({ data: IMG.coverL, x: 7.55, y: 1.75, w: sw, h: sh, rotate: -8, altText: "Ilustrație: copertă de reclamă „POV: you stayed home”", objectName: "Reclama stânga" });
    s.addImage({ data: IMG.coverR, x: 10.6, y: 1.75, w: sw, h: sh, rotate: 8, altText: "Ilustrație: copertă de reclamă cu apus și roata mare", objectName: "Reclama dreapta" });
    s.addImage({ data: IMG.coverC, x: 8.95, y: 1.2, w: cw, h: ch, altText: "Ilustrație: copertă de reclamă „See what you missed”", objectName: "Reclama centru" });
    tb(s, "Scenele din acest document sunt ilustrații, nu persoane filmate.",
      { x: W - M - 4.6, y: 6.55, w: 4.6, h: 0.3, fontSize: 11, color: HEX.onDarkMuted, align: "right", objectName: "Notă ilustrații" });
  }

  // =============== 2 · PROBLEMA ===============
  pres.addSection({ title: "Problema" });
  {
    const s = content("Cele mai bune cadre ale festivalului rămân în telefoane", "Problema");
    tb(s, "Mii de oameni filmează același drop, din mii de unghiuri, apoi clipurile se pierd în galerie. Între timp, festivalul are nevoie de conținut nou în fiecare zi și îl produce cu câteva camere.",
      { x: M, y: 1.75, w: 11.2, h: 1.0, fontSize: 17, color: C.text2, lineSpacingMultiple: 1.25, objectName: "Context" });
    const cols = [
      ["Ce câștigă oamenii", "Clipul lor nu mai rămâne uitat în galerie. Poate ajunge în top, pe ecranul mare și în reclama oficială, iar asta poate aduce premii: acces backstage, merch.", HEX.magenta, C.accent1, "LuUsers"],
      ["Ce câștigă festivalul", "Filmări deja notate și filtrate, aprobate cu un click, și reclame gata de postat, făcute din propriul public.", HEX.violet, C.accent2, "LuTicket"],
    ];
    const cw = (CW - 0.5) / 2, fills = [HEX.pink, HEX.lavender];
    for (let i = 0; i < 2; i++) {
      const [h, t, hex, sc, ic] = cols[i];
      const x = M + i * (cw + 0.5), y = 3.05;
      rule(s, x, y, cw, "Linie " + h, sc, 3);
      card(s, x, y + 0.25, cw, 3.25, fills[i], "Card " + h);
      s.addImage({ data: await icon(ic, hex), x: x + 0.45, y: y + 0.6, w: 0.55, h: 0.55, altText: "", objectName: "Icon " + h });
      tb(s, h, { x: x + 0.45, y: y + 1.35, w: cw - 0.9, h: 0.45, fontSize: 21, bold: true, objectName: "Titlu " + h });
      tb(s, t, { x: x + 0.45, y: y + 1.9, w: cw - 0.9, h: 1.45, fontSize: 16.5, lineSpacingMultiple: 1.25, objectName: "Text " + h });
    }
  }
  {
    const s = content("Urci, votezi, urci în top", "Problema");
    const items = [
      [IMG.up, "Urci.", "Codul de pe brățară, zona, acordul și clipul. Merge din browser, fără aplicație de instalat.", "Captură: ecranul de upload"],
      [IMG.vote, "Votezi.", "Clipurile aprobate apar unul sub altul. Votul din festival cântărește mai mult decât cel de acasă.", "Captură: feed-ul cu vot"],
      [IMG.rank, "Urci în top.", "Scorul se vede pe componente: voturi 40%, energie 30%, atenție 30%.", "Captură: clasamentul"],
    ];
    const colw = 3.7, gap = (CW - 3 * colw) / 2, ph = 3.5, pw = ph * PHONE_AR;
    items.forEach(([img, b, t, alt], i) => {
      const x = M + i * (colw + gap);
      s.addImage({ data: img, x, y: 1.55, w: pw, h: ph, altText: alt, objectName: "Telefon " + (i + 1) });
      tb(s, lead(b, t), { x, y: 5.2, w: colw, h: 1.0, fontSize: 14.5, lineSpacingMultiple: 1.2, objectName: "Text telefon " + (i + 1) });
    });
    tb(s, "Toate capturile din document sunt din aplicația reală, cu date demonstrative. Interfața este în engleză, pentru publicul internațional al festivalurilor.",
      { x: M, y: 6.42, w: CW, h: 0.3, fontSize: 11, color: C.text2, objectName: "Notă capturi" });
  }

  // =============== 3 · CUM FUNCȚIONEAZĂ ===============
  pres.addSection({ title: "Cum funcționează" });
  {
    const s = content("De la clip la reclamă, în cinci pași", "Cum funcționează");
    const steps = [
      ["Clipul se urcă", "Din telefonul publicului sau, ca lot, de pe camerele festivalului."],
      ["PULSE îl analizează", "Măsoară energia fiecărei secunde, din mișcare și sunet, și alege momentul cel mai puternic. Clipurile negre, neclare sau zguduite sunt lăsate deoparte, cu motivul scris."],
      ["Echipa aprobă", "Niciun clip urcat de public nu apare în feed fără aprobarea organizatorului."],
      ["Publicul votează", "Cele mai votate clipuri primesc un avantaj atunci când se aleg cadrele pentru reclamă."],
      ["Se montează reclamele", "PULSE recunoaște piesa care se aude în clipuri și o folosește automat, sau echipa alege alta. Trei reclame ies în aproximativ un minut, iar echipa le păstrează pe cele bune."],
    ];
    const rows = steps.map(([a, b], i) => [
      cell(String(i + 1), { top: i === 0, fontFace: HEADF, fontSize: 22, color: C.accent1, margin: [14, 0, 14, 0] }),
      cell(a, { top: i === 0, bold: true, fontSize: 17, margin: [14, 12, 14, 0] }),
      cell(b, { top: i === 0, fontSize: 16, margin: [14, 0, 14, 0] }),
    ]);
    s.addTable(rows, { x: M, y: 1.45, w: CW, colW: [0.6, 3.3, CW - 3.9], objectName: "Cinci pași" });
  }
  {
    const s = content("Studio, ecranul echipei", "Cum funcționează");
    const iw = 7.75, ih = iw / ar(1800, 1167, 8);
    s.addImage({ data: IMG.studio, x: M, y: 1.45, w: iw, h: ih, altText: "Captură: Studio, cu trei reclame gata și harta hook-ului", objectName: "Captură Studio" });
    const rx = M + iw + 0.5, rw = W - M - rx;
    tb(s, "Trei reclame cu trei începuturi: momentul mare, energia și atmosfera. Jos se vede în ce secundă a piesei filmează publicul.",
      { x: rx, y: 1.5, w: rw, h: 1.4, fontSize: 15, lineSpacingMultiple: 1.25, objectName: "Explicație Studio" });
    const stats = [["74", "clipuri analizate pentru demo"], ["132", "reclame generate în teste și demo"], ["38–63\u00A0s", "pentru trei reclame, măsurat pe un laptop"], ["15\u00A0s", "vertical, 9:16, cu sunet, gata de postat"]];
    const sw = (rw - 0.3) / 2;
    stats.forEach(([n, l], i) => {
      const x = rx + (i % 2) * (sw + 0.3), y = 3.15 + Math.floor(i / 2) * 1.65;
      rule(s, x, y, sw, "Linie cifră " + (i + 1));
      tb(s, n, { x, y: y + 0.18, w: sw, h: 0.5, fontFace: HEADF, fontSize: 21, objectName: "Cifră " + (i + 1) });
      tb(s, l, { x, y: y + 0.72, w: sw, h: 0.75, fontSize: 12.5, color: C.text2, lineSpacingMultiple: 1.15, objectName: "Etichetă cifră " + (i + 1) });
    });
  }

  // =============== 4 · EXPERIENȚA ===============
  pres.addSection({ title: "Experiența" });
  {
    const s = content("Seara trăiești concertul.\nDimineața deschizi PULSE.", "Experiența");
    tb(s, "Nu vrem oameni cu ochii în telefon la festival. La concert filmezi cum ai filma oricum, iar PULSE nu îți cere nimic. Feed\u2011ul este pentru a doua zi, când vrei să vezi ce s-a întâmplat aseară.",
      { x: M, y: 1.68, w: 11.4, h: 0.75, fontSize: 15, color: C.text2, lineSpacingMultiple: 1.2, objectName: "Context" });
    const ph = 3.7, pw = ph * PHONE_AR;
    s.addImage({ data: IMG.morning, x: M, y: 2.6, w: pw, h: ph, altText: "Captură: feed-ul dimineața, clip de pe plajă", objectName: "Telefon dimineața" });
    tb(s, "Dimineața, la hotel: momentele pe care le-ai trăit și cele pe care le-ai ratat.",
      { x: M, y: 6.38, w: 3.2, h: 0.45, fontSize: 10.5, color: C.text2, objectName: "Legendă telefon" });
    const tx = M + 3.5, tw = W - M - tx, iw = (tw - 0.4) / 2;
    const moments = [
      ["Seara", HEX.ink, C.text1, "Telefonul rămâne în buzunar.", "Filmezi momentul tău preferat, apoi te întorci la concert. Fără feed, fără notificări, fără upload pe o rețea aglomerată."],
      ["Dimineața", HEX.rose, C.accent4, "Povestea serii, la cafea.", "Urci clipurile din galerie, pe Wi-Fi. Vezi seara din alte unghiuri și votezi ce ți-a plăcut. Cei rămași acasă văd și ei ce au ratat."],
      ["La prânz", HEX.violet, C.accent2, "Festivalul alege.", "Echipa are clipurile notate și clasamentul publicului. Aprobă și generează reclamele zilei."],
      ["Seara următoare", HEX.sea, C.accent3, "Reclamele sunt gata.", "Festivalul promovează ziua a doua cu imagini din prima, iar topul clipurilor apare pe ecranul mare."],
    ];
    moments.forEach(([h, , sc, b, t], i) => {
      const x = tx + (i % 2) * (iw + 0.4), y = 2.6 + Math.floor(i / 2) * 1.58;
      tb(s, h, { x, y, w: iw, h: 0.4, fontFace: HEADF, fontSize: 16, color: sc, objectName: "Moment " + h });
      tb(s, lead(b, t), { x, y: y + 0.4, w: iw, h: 1.05, fontSize: 12.5, lineSpacingMultiple: 1.2, objectName: "Text " + h });
    });
    rule(s, tx, 5.82, tw, "Linie beneficii");
    const ben = [["Pentru public", "Trăiește seara o dată pe viu și încă o dată a doua zi."], ["Pentru rețea", "Upload-ul se mută de pe 4G-ul din mulțime pe Wi-Fi-ul de dimineață."], ["Pentru organizator", "Votul de dimineață spune ce merită arătat seara."]];
    const bw = (tw - 0.6) / 3;
    ben.forEach(([h, t], i) => {
      const x = tx + i * (bw + 0.3);
      tb(s, h, { x, y: 5.95, w: bw, h: 0.3, fontSize: 13.5, bold: true, objectName: h });
      tb(s, t, { x, y: 6.27, w: bw, h: 0.6, fontSize: 11.5, color: C.text2, lineSpacingMultiple: 1.15, objectName: "Text " + h });
    });
  }
  {
    const s = content("De ce ai urca și de ce ai vota", "Experiența");
    tb(s, "Câștigă și cine filmează, și cine votează. Premiile sunt propuneri, le stabilește festivalul.",
      { x: M, y: 1.2, w: CW, h: 0.4, fontSize: 15, color: C.text2, objectName: "Context" });
    card(s, M, 1.8, CW, 1.85, HEX.pink, "Card clip bun");
    tb(s, "Urci un clip bun", { x: M + 0.45, y: 2.0, w: 6, h: 0.45, fontFace: HEADF, fontSize: 19, objectName: "Titlu clip bun" });
    const half = (CW - 0.9 - 0.5) / 2;
    [["Ajunge în top", "Apari pe ecranul mare cu @numele tău și poți câștiga merch sau un upgrade VIP."], ["Ajunge în reclamă", "Momentul tău promovează festivalul, iar tu poți primi acces backstage."]].forEach(([h, t], i) => {
      const x = M + 0.45 + i * (half + 0.5);
      tb(s, h, { x, y: 2.55, w: half, h: 0.38, fontFace: HEADF, fontSize: 14, color: C.accent4, objectName: h });
      tb(s, t, { x, y: 2.95, w: half, h: 0.6, fontSize: 13.5, lineSpacingMultiple: 1.2, objectName: "Text " + h });
    });
    card(s, M, 3.85, CW, 2.5, HEX.night, "Card vânător de hituri");
    tb(s, "Votezi ca un vânător de hituri", { x: M + 0.45, y: 4.05, w: 8, h: 0.45, fontFace: HEADF, fontSize: 19, color: HEX.onDark, objectName: "Titlu vânător" });
    tb(s, "propunere, după hackathon", { x: W - M - 3.45, y: 4.12, w: 3.0, h: 0.3, fontSize: 12, color: HEX.onDarkMuted, align: "right", objectName: "Propunere" });
    const third = (CW - 0.9 - 0.8) / 3;
    [["Votezi devreme", HEX.darkPink, "Ai un număr limitat de voturi pe zi, deci le dai doar clipurilor în care crezi."],
     ["Ghicești hitul", HEX.darkViolet, "Clipul intră în top sau în reclamă? Primești puncte, mai multe dacă l-ai votat printre primii."],
     ["Câștigi", HEX.darkSea, "Cei mai buni vânători primesc premii de la festival, inclusiv bilet la ediția următoare."]].forEach(([h, col, t], i) => {
      const x = M + 0.45 + i * (third + 0.4);
      tb(s, h, { x, y: 4.7, w: third, h: 0.38, fontFace: HEADF, fontSize: 14, color: col, objectName: h });
      tb(s, t, { x, y: 5.12, w: third, h: 1.3, fontSize: 13.5, color: HEX.onDark, lineSpacingMultiple: 1.2, objectName: "Text " + h });
    });
  }
  {
    const s = content("La festival și acasă", "Experiența");
    const lw = 7.3;
    const hdr = (t) => cell(t, { bold: true, fontSize: 12, color: C.text2, border: [{ type: "none" }, { type: "none" }, { type: "solid", pt: 1, color: HEX.rule }, { type: "none" }] });
    s.addTable([
      [hdr(""), hdr("De ce votează"), hdr("Ce poate câștiga")],
      [cell("La festival", { bold: true }), cell("Votul lui contează mai mult, pentru că are codul de pe brățară. Își poate duce prietenii în top."), cell("Upgrade VIP, acces backstage, merch")],
      [cell("Acasă", { bold: true }), cell("Vede ce a ratat și are un cuvânt de spus în reclama festivalului."), cell("Bilet la ediția următoare, acces devreme la bilete")],
    ], { x: M, y: 1.45, w: lw, colW: [1.45, 3.35, lw - 4.8], objectName: "Tabel festival și acasă" });
    tb(s, lead("De ce i-ar conveni festivalului.", "Oamenii care votează de acasă sunt exact cei cărora vrea să le vândă bilete. Cu un premiu mic, află cine sunt cei mai implicați și ce moment i-a convins."),
      { x: M, y: 4.05, w: lw, h: 1.5, fontSize: 15.5, lineSpacingMultiple: 1.25, objectName: "De ce i-ar conveni" });
    const rx = M + lw + 0.55, rw = W - M - rx, ih = rw / ar(1800, 1013, 8);
    s.addImage({ data: IMG.screen, x: rx, y: 1.5, w: rw, h: ih, altText: "Captură: clasamentul pentru ecranul mare", objectName: "Captură ecran mare" });
    tb(s, "Ce merge deja astăzi", { x: rx, y: 1.5 + ih + 0.3, w: rw, h: 0.4, fontSize: 16, bold: true, objectName: "Titlu ce merge" });
    tb(s, "Votul cu și fără cod de festival, câte un vot pe dispozitiv pentru fiecare clip, clasamentul live și modul pentru ecranul mare. După upload, fiecare om vede drumul clipului său: analizat, aprobat, locul în top, ales în reclamă.",
      { x: rx, y: 1.5 + ih + 0.75, w: rw, h: 2.0, fontSize: 13, color: C.text2, lineSpacingMultiple: 1.25, objectName: "Text ce merge" });
  }

  // =============== 5 · RECLAMA ===============
  pres.addSection({ title: "Reclama" });
  {
    const s = content("Cincisprezece secunde,\nconstruite pe muzică", "Reclama");
    const fr = [
      [IMG.f1, "0–2,5 s · Cârligul", "Un cadru lung cu scena, o frază scurtă și numele festivalului."],
      [IMG.f2, "~4 s · Drop-ul", "Pornesc tăieturile pe fiecare beat, cu un cuvânt mare pe ecran."],
      [IMG.f3, "4–13 s · Publicul", "Cele mai bune momente, pe măsura intensității piesei."],
      [IMG.f4, "13–15 s · Îndemnul", "Imaginea se blurează și rămâne mesajul: cumpără bilet."],
    ];
    const colw = 2.75, gap = (CW - 4 * colw) / 3, fh = 3.55, fw = fh * FRAME_AR;
    fr.forEach(([img, h, t], i) => {
      const x = M + i * (colw + gap);
      s.addImage({ data: img, x, y: 1.75, w: fw, h: fh, altText: "Ilustrație: " + h, objectName: "Cadru " + (i + 1) });
      tb(s, h, { x, y: 5.5, w: colw, h: 0.3, fontSize: 14, bold: true, objectName: "Timp cadru " + (i + 1) });
      tb(s, t, { x, y: 5.85, w: colw, h: 0.85, fontSize: 13, color: C.text2, lineSpacingMultiple: 1.2, objectName: "Text cadru " + (i + 1) });
    });
  }
  {
    const s = content("Trei începuturi, trei feluri de a opri scroll-ul", "Reclama");
    const cw = (CW - 0.6) / 2;
    tb(s, "Cum se aleg cadrele", { x: M, y: 1.75, w: cw, h: 0.4, fontSize: 18, bold: true, objectName: "Titlu cadre" });
    tb(s, [
      { text: "Energia", options: { bold: true } }, { text: " din imagine și sunet. " },
      { text: "Voturile", options: { bold: true } }, { text: " publicului, ca avantaj. " },
      { text: "Potrivirea cu piesa", options: { bold: true } }, { text: ": cadre calme pe partea liniștită, cadre puternice pe drop. " },
      { text: "Calitatea imaginii", options: { bold: true } }, { text: " și " }, { text: "varietatea", options: { bold: true } }, { text: "." },
    ], { x: M, y: 2.2, w: cw, h: 1.9, fontSize: 14.5, lineSpacingMultiple: 1.25, objectName: "Text cadre" });
    const x2 = M + cw + 0.6;
    tb(s, "Începutul live", { x: x2, y: 1.75, w: cw, h: 0.4, fontSize: 18, bold: true, objectName: "Titlu început live" });
    tb(s, [
      { text: "Dacă cineva din public a filmat artistul chiar pe piesa aleasă, reclama poate începe cu sunetul real din telefon. La refren intră varianta de studio, din aceeași secundă a piesei, pe beat.", options: { breakLine: true } },
      { text: "Așa se aude trecerea de la „eram acolo” la reclamă.", options: {} },
    ], { x: x2, y: 2.2, w: cw, h: 2.0, fontSize: 14.5, lineSpacingMultiple: 1.25, paraSpaceAfter: 6, objectName: "Text început live" });
    const kw = (CW - 0.6) / 3;
    [["A · Momentul mare", "Pornește cu vârful de energie al serii.", HEX.pink],
     ["B · Energia", "Pornește cu mulțimea în mișcare.", HEX.lavender],
     ["C · Atmosfera", "Pornește calm, cu locul și oamenii.", HEX.mint]].forEach(([h, t, f], i) => {
      const x = M + i * (kw + 0.3);
      card(s, x, 4.45, kw, 1.35, f, "Card " + h);
      tb(s, h, { x: x + 0.3, y: 4.65, w: kw - 0.6, h: 0.38, fontFace: HEADF, fontSize: 14, objectName: h });
      tb(s, t, { x: x + 0.3, y: 5.1, w: kw - 0.6, h: 0.6, fontSize: 13.5, objectName: "Text " + h });
    });
    const L = (t, url) => ({ text: t, options: { bold: true, color: C.accent4, hyperlink: { url } } });
    tb(s, [
      { text: "Exemple generate de PULSE: " },
      L("reclama 1", "https://github.com/user-attachments/assets/6342935e-e125-464a-9c0c-2a059fcbe570"), { text: " · " },
      L("reclama 2", "https://github.com/user-attachments/assets/c04f808b-6b64-4ef6-8520-9efd31c3580e"), { text: " · " },
      L("reclama 3", "https://github.com/user-attachments/assets/cfc3642d-035a-4932-bd3e-f7aca6ef349a"),
      { text: ". Cadrele de pe slide-ul anterior sunt ilustrații ale structurii." },
    ], { x: M, y: 6.1, w: CW, h: 0.4, fontSize: 13.5, objectName: "Exemple de reclamă" });
  }

  // =============== 6 · AI ȘI DATE ===============
  pres.addSection({ title: "AI și date" });
  {
    const s = content("AI-ul alege. Oamenii decid.\nFețele nu se analizează.", "AI și date");
    tb(s, "Partea grea rulează pe calculatorul nostru. În exterior, către modelul care ia decizii, pleacă doar cifre și etichete.",
      { x: M, y: 1.7, w: CW, h: 0.4, fontSize: 15, color: C.text2, objectName: "Context" });
    const hdr = (t) => cell(t, { bold: true, fontSize: 12, color: C.text2, border: [{ type: "none" }, { type: "none" }, { type: "solid", pt: 1, color: HEX.rule }, { type: "none" }] });
    const rows = [
      ["Măsoară energia", "OpenCV, NumPy, ffmpeg, local", "Mișcarea și sunetul clipului"],
      ["Recunoaște tipul cadrului", "MobileCLIP2 și clasificatoarele din macOS, local", "Imagini micșorate și blurate, în care nicio față nu se poate recunoaște"],
      ["Alege cadrele și textele", "liquid/d1.3-ultra, prin OpenRouter", "Doar cifre, etichete și textele scrise de noi"],
      ["Taie pe beat și montează", "librosa, Pillow, ffmpeg, local", "Clipurile aprobate și piesa"],
      ["Compune muzică de festival", "ElevenLabs Music", "Doar o descriere în text"],
    ].map(([a, b, c]) => [cell(a, { bold: true, fontSize: 15.5, margin: [12, 12, 12, 0] }), cell(b, { fontSize: 15.5, margin: [12, 12, 12, 0] }), cell(c, { fontSize: 15.5, margin: [12, 12, 12, 0] })]);
    s.addTable([[hdr("Ce face"), hdr("Cu ce"), hdr("Ce date vede")], ...rows], { x: M, y: 2.35, w: CW, colW: [3.3, 4.2, CW - 7.5], objectName: "Tabel AI" });
  }
  {
    const s = content("Reguli pe care le respectăm", "AI și date");
    const lw = 5.0;
    s.addImage({ data: await icon("LuEyeOff", HEX.rose), x: M, y: 1.55, w: 0.5, h: 0.5, altText: "", objectName: "Icon reguli" });
    tb(s, "Nu facem recunoaștere facială și nu trimitem fețe în unelte AI. Fanul își dă acordul la upload, iar originalele stau într-un spațiu privat.",
      { x: M, y: 2.25, w: lw, h: 1.5, fontSize: 16, lineSpacingMultiple: 1.25, objectName: "Text reguli" });
    s.addImage({ data: await icon("LuShieldCheck", HEX.sea), x: M, y: 3.95, w: 0.5, h: 0.5, altText: "", objectName: "Icon AI nu răspunde" });
    tb(s, "Dacă AI-ul nu răspunde", { x: M, y: 4.6, w: lw, h: 0.45, fontSize: 18, bold: true, objectName: "Titlu AI nu răspunde" });
    tb(s, "Regulile locale aleg cadrele și reclama iese oricum. Modelul nu scrie texte, doar alege din biblioteca noastră.",
      { x: M, y: 5.1, w: lw, h: 1.3, fontSize: 16, lineSpacingMultiple: 1.25, objectName: "Text AI nu răspunde" });
    const rx = M + lw + 0.6, rw = W - M - rx, ih = rw / ar(1800, 1111, 8);
    s.addImage({ data: IMG.moder, x: rx, y: 1.5, w: rw, h: ih, altText: "Captură: moderarea, cu lista de clipuri și detaliul unui clip", objectName: "Captură moderare" });
    tb(s, lead("Moderare.", "Ultimul cuvânt îl are echipa."), { x: rx, y: 1.5 + ih + 0.2, w: rw, h: 0.35, fontSize: 13, color: C.text2, objectName: "Legendă moderare" });
  }
  {
    const s = content("Ce merge astăzi și ce urmează", "AI și date");
    const cw = (CW - 0.4) / 2;
    const lists = [
      ["Funcționează", C.accent3, HEX.mint, "LuCircleCheck", HEX.sea, ["Upload cu cod și acord", "Analiza și filtrul de calitate", "Moderarea", "Feed-ul cu vot", "Clasamentul și ecranul mare", "Studio", "Reclame din lotul de pe camerele festivalului"]],
      ["Urmează", C.accent4, HEX.pink, "LuArrowRight", HEX.rose, ["Vânătorul de hituri și premiile pentru clipuri și voturi", "Moderarea automată a conținutului, testată deja local", "Upload care reia după pierderea semnalului", "Test A/B pe reclame, în Meta și TikTok Ads"]],
    ];
    for (let i = 0; i < 2; i++) {
      const [h, sc, fill, ic, ichex, items] = lists[i];
      const x = M + i * (cw + 0.4);
      card(s, x, 1.45, cw, 4.25, fill, "Card " + h);
      s.addImage({ data: await icon(ic, ichex), x: x + 0.4, y: 1.75, w: 0.42, h: 0.42, altText: "", objectName: "Icon " + h });
      tb(s, h, { x: x + 0.95, y: 1.76, w: cw - 1.4, h: 0.42, fontFace: HEADF, fontSize: 17, color: sc, valign: "middle", objectName: "Titlu " + h });
      tb(s, items.map((t, k) => ({ text: t, options: { bullet: true, breakLine: k < items.length - 1 } })),
        { x: x + 0.4, y: 2.45, w: cw - 0.8, h: 3.1, fontSize: 15.5, paraSpaceAfter: 8, objectName: "Listă " + h });
    }
    tb(s, [
      { text: "Datele din demo.", options: { bold: true } },
      { text: " Clipuri publice de la NIBIRU și filmări de pe canale oficiale, folosite doar pentru eveniment.", options: { color: C.text2, breakLine: true } },
      { text: "Aplicația:", options: { bold: true } },
      { text: " React, TypeScript, Vite și Supabase. Detaliile despre biblioteci, date și unelte sunt în README.", options: { color: C.text2 } },
    ], { x: M, y: 5.95, w: CW, h: 0.65, fontSize: 12, lineSpacingMultiple: 1.2, objectName: "Date și aplicație" });
  }

  // =============== 7 · BUSINESS ===============
  pres.addSection({ title: "Business" });
  {
    const s = content("Cine plătește și de ce", "Business");
    const rows = [
      ["Festivalul", "Pe ediție, pentru reclame făcute din propriul public, cât timp festivalul este încă în desfășurare.", "LuTent"],
      ["Casa de discuri", "Pe campanie, pentru reclame pe piesa artistului ei, cu momentele filmate de fani.", "LuDisc3"],
      ["Sponsorul", "Pentru varianta cu logo-ul lui la final.", "LuBadgeCheck"],
    ];
    s.addTable(rows.map(([a, b], i) => [
      cell("", { top: i === 0, margin: [14, 0, 14, 0] }),
      cell(a, { top: i === 0, bold: true, fontSize: 16, margin: [14, 12, 14, 0] }),
      cell(b, { top: i === 0, fontSize: 15.5, margin: [14, 0, 14, 0] }),
    ]), { x: M, y: 1.5, w: CW, colW: [0.7, 2.9, CW - 3.6], rowH: 0.78, objectName: "Cine plătește" });
    for (let i = 0; i < 3; i++) {
      s.addImage({ data: await icon(rows[i][2], HEX.magenta), x: M, y: 1.5 + i * 0.78 + 0.2, w: 0.38, h: 0.38, altText: "", objectName: "Icon " + rows[i][0] });
    }
    card(s, M, 4.45, CW, 1.65, HEX.pink, "Card pilot");
    tb(s, [
      { text: "Pentru public, aplicația este gratuită. Primul pas este un " },
      { text: "pilot gratuit la un festival", options: { bold: true } },
      { text: ", în care comparăm reclamele PULSE cu cele clasice: cât costă fiecare bilet vândut. Prețurile le stabilim după ce avem aceste date." },
    ], { x: M + 0.45, y: 4.7, w: CW - 0.9, h: 1.2, fontSize: 16, lineSpacingMultiple: 1.25, objectName: "Pilot" });
  }
  {
    const s = content("Întrebări firești", "Business");
    const qa = [
      ["De ce nu doar pe TikTok?", "Acolo clipul se pierde între milioane. Aici ajunge undeva: în topul festivalului, pe ecranul mare și în reclama oficială."],
      ["Cu ce diferă de un editor video?", "Un editor montează ce îi dai. PULSE adună clipurile, le notează, află ce îi place publicului și abia apoi montează."],
      ["Dacă urcă puțini oameni?", "Festivalul poate încărca filmările de pe camerele lui și primește reclamele la fel."],
      ["Ce se întâmplă cu muzica?", "În folosirea reală, festivalul sau casa de discuri vine cu piesa și cu drepturile pe ea. Altfel, folosim piese generate pentru festival."],
      ["Cât costă decizia AI?", "Sub 0,001 dolari pe lot, pentru că modelul primește doar cifre. Analiza și montajul rulează local."],
    ];
    s.addTable(qa.map(([q, a], i) => [cell(q, { top: i === 0, bold: true, fontSize: 16, margin: [15, 12, 15, 0] }), cell(a, { top: i === 0, fontSize: 16, margin: [15, 12, 15, 0] })]),
      { x: M, y: 1.45, w: CW, colW: [3.9, CW - 3.9], objectName: "Întrebări" });
  }

  // =============== 8 · FINAL ===============
  pres.addSection({ title: "Final" });
  {
    const s = pres.addSlide({ masterName: "PULSE Closing", sectionTitle: "Final" });
    card(s, M, 0.6, CW, 6.0, HEX.night, "Card final");
    tb(s, "Oamenii trăiesc seara. Dimineața o revăd. Festivalul o transformă în următorul bilet vândut.",
      { x: M + 0.6, y: 1.1, w: 9.6, h: 2.6, fontFace: HEADF, fontSize: 32, color: HEX.onDark, lineSpacingMultiple: 1.1, objectName: "Mesaj final" });
    const L = (t, url) => ({ text: t, options: { bold: true, color: HEX.darkPink, hyperlink: { url } } });
    const g = (t) => ({ text: t, options: { color: HEX.onDarkMuted } });
    tb(s, [
      g("Cod și documentație: "), { text: "github.com/stanioanalexandru/hackstage_klaudestins", options: { bold: true, color: HEX.darkPink, hyperlink: { url: "https://github.com/stanioanalexandru/hackstage_klaudestins" }, breakLine: true } },
      g("Prezentarea video: "), { text: "youtube.com/watch?v=7ixzSTQ9EVQ", options: { bold: true, color: HEX.darkPink, hyperlink: { url: "https://www.youtube.com/watch?v=7ixzSTQ9EVQ" }, breakLine: true } },
      g("Exemple de reclamă: "),
      L("video 1", "https://github.com/user-attachments/assets/6342935e-e125-464a-9c0c-2a059fcbe570"), g(" · "),
      L("video 2", "https://github.com/user-attachments/assets/c04f808b-6b64-4ef6-8520-9efd31c3580e"), g(" · "),
      { text: "video 3", options: { bold: true, color: HEX.darkPink, hyperlink: { url: "https://github.com/user-attachments/assets/cfc3642d-035a-4932-bd3e-f7aca6ef349a" }, breakLine: true } },
      { text: "Echipa PULSE:", options: { bold: true, color: HEX.onDark } }, g(" Marian, David, Alex"),
    ], { x: M + 0.6, y: 3.95, w: CW - 1.2, h: 1.9, fontSize: 16, lineSpacingMultiple: 1.45, objectName: "Linkuri" });
  }

  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log("wrote", OUT);
})().catch((e) => { console.error(e); process.exit(1); });
