// Reçus en image JPEG et en PDF (jsPDF, chargé seulement quand on en a besoin).
// Les deux sortent de la même mise en page : dessiner().
const U = ["", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"];
const DZ = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];
function centaine(n, final) {
  const c = Math.floor(n / 100), r = n % 100, m = [];
  if (c) m.push(c === 1 ? "cent" : `${U[c]} cent${!r && final ? "s" : ""}`);
  if (r && r < 20) m.push(U[r]);
  else if (r) {
    const d = Math.floor(r / 10), u = r % 10, x = d === 7 || d === 9 ? u + 10 : u;
    if (!x) m.push(DZ[d] + (d === 8 && final ? "s" : ""));
    else m.push(DZ[d] + ((x === 1 || x === 11) && d < 8 ? " et " : "-") + U[x]);
  }
  return m.join(" ");
}
// 2000 → "deux mille"
export function enLettres(n) {
  n = Math.round(n);
  if (!n) return "zéro";
  const M = Math.floor(n / 1e6), k = Math.floor((n % 1e6) / 1000), r = n % 1000, m = [];
  if (M) m.push(`${centaine(M, true)} million${M > 1 ? "s" : ""}`);
  if (k) m.push(k === 1 ? "mille" : `${centaine(k, false)} mille`);
  if (r) m.push(centaine(r, true));
  return m.join(" ");
}

let attente;
const charger = () => (attente ??= new Promise((ok, non) => {
  if (window.jspdf) return ok();
  const s = document.createElement("script");
  s.src = "js/vendor/jspdf.umd.min.js";
  s.onload = ok;
  s.onerror = () => { attente = null; non(new Error("jspdf")); };
  document.head.append(s);
}));

// Les polices du PDF ne connaissent pas les espaces fines.
const net = (t) => String(t ?? "").replace(/[\u202f\u00a0]/g, " ").replace(/’/g, "'").replace(/−/g, "-");
const NOIR = [20, 22, 28], GRIS = [92, 97, 110];
const TEINTES = { bleu: [20, 78, 160], vert: [11, 107, 74], terre: [150, 73, 31], bissap: [161, 18, 72] };
const clair = (c, t) => c.map((v) => Math.round(v + (255 - v) * t));
let portrait;
const image = () => (portrait ??= fetch("icons/portrait.png").then((r) => r.blob()).then((b) => new Promise((ok, non) => { const l = new FileReader(); l.onload = () => ok(l.result); l.onerror = non; l.readAsDataURL(b); })).catch(() => { portrait = null; return null; }));

// Tampon rond « PAYÉ », dessiné à l'encre de la couleur de l'application.
export async function tampon({ caisse, date, couleur }) {
  try { await Promise.all([700, 900].map((g) => document.fonts.load(`${g} 40px Figtree`, "PAYÉ"))); } catch { /* police de secours */ }
  const c = document.createElement("canvas"); c.width = c.height = 420;
  const x = c.getContext("2d"), ton = `rgb(${TEINTES[couleur] || TEINTES.bleu})`;
  x.scale(420 / 260, 420 / 260); x.translate(130, 130); x.rotate(-Math.PI / 18);
  x.strokeStyle = x.fillStyle = ton; x.textAlign = "center"; x.textBaseline = "alphabetic";
  const police = (g, t) => { x.font = `${g} ${t}px Figtree, Arial, sans-serif`; };
  const rond = (r, l, a = 0, b = 2 * Math.PI) => { x.lineWidth = l; x.beginPath(); x.arc(0, 0, r, a, b); x.stroke(); };
  rond(120, 6); rond(111, 1.8);
  const a = Math.asin(30 / 82); rond(82, 1.8, Math.PI + a, -a); rond(82, 1.8, a, Math.PI - a);
  x.lineWidth = 4; for (const y of [-29, 29]) { x.beginPath(); x.moveTo(-90, y); x.lineTo(90, y); x.stroke(); }
  // texte posé sur le cercle, réduit s'il est trop long
  const courbe = (texte, r, taille, espace, bas) => {
    const l = [...texte], larg = () => l.map((k) => x.measureText(k).width + espace);
    police(800, taille); let w = larg(), tot = w.reduce((m, v) => m + v, 0); const max = r * 2.75;
    if (tot > max) { police(800, taille * max / tot); espace *= max / tot; w = larg(); tot = w.reduce((m, v) => m + v, 0); }
    let p = -tot / 2;
    l.forEach((k, i) => { const g = (p + w[i] / 2) / r; p += w[i]; x.save(); x.rotate(bas ? -g : g); x.fillText(k, 0, bas ? r : -r); x.restore(); });
  };
  courbe(caisse.toUpperCase(), 90.5, 17.3, 0.8, false);
  courbe("CAISSE FAMILIALE", 104, 16.5, 2, true);
  police(900, 50); [..."PAYÉ"].reduce((p, k) => { const w = x.measureText(k).width; x.fillText(k, p + w / 2, 17); return p + w + 5; }, -([..."PAYÉ"].reduce((m, k) => m + x.measureText(k).width, 15)) / 2);
  police(700, 18); x.fillText(date, 0, 52);
  // petits manques d'encre, toujours les mêmes
  x.globalCompositeOperation = "destination-out"; let g = 7; const h = () => (g = (g * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 3800; i++) { x.globalAlpha = 0.25 + h() * 0.6; x.beginPath(); x.arc(h() * 260 - 130, h() * 260 - 130, 0.25 + h() * 0.6, 0, 7); x.fill(); }
  return c.toDataURL("image/png");
}

// r : { caisse, titre, numero, champs: [[nom, valeur]], tableau: [[a, b, c]], entetes, total, lettres, note, etabli, signature, signataire, role, tampon }
function dessiner(d, r, { tete, cachet, signature }) {
  const TON = TEINTES[r.couleur] || TEINTES.bleu;
  const G = 14, D = 134;
  const t = (x, a, b, o = {}) => { d.setFont("helvetica", o.gras ? "bold" : o.ital ? "italic" : "normal"); d.setFontSize(o.t || 10.5); d.setTextColor(...(o.c || NOIR)); d.text(net(x), a, b, { align: o.a || "left", maxWidth: o.m }); };
  d.setFillColor(...TON); d.rect(0, 0, 148, 36, "F");
  if (tete) {
    d.setFillColor(255, 255, 255); d.circle(G + 11, 18, 11.8, "F");
    d.addImage(tete, "PNG", G, 7, 22, 22, "portrait", "MEDIUM");
  }
  t(r.caisse, 42, 16.5, { t: 16, gras: 1, c: [255, 255, 255], m: 92 });
  t(r.titre, 42, 24.5, { t: 11, c: [255, 255, 255] });
  t(`N° ${r.numero}`, D, 24.5, { t: 9.5, a: "right", c: [255, 255, 255] });

  let y = 47;
  for (const [k, v] of r.champs) {
    if (!v) continue;
    d.setFont("helvetica", "bold"); d.setFontSize(10.5);
    const l = d.splitTextToSize(net(v), 78);
    t(k, G, y, { c: GRIS }); t(l, D, y, { gras: 1, a: "right" });
    y += 5 * l.length + 2.6;
  }
  y += 1;
  if (r.tableau?.length) {
    const L = 6.6;
    d.setFillColor(...clair(TON, 0.93)); d.rect(G, y, D - G, 7, "F");
    t(r.entetes[0], G + 3, y + 4.8, { t: 9, gras: 1, c: GRIS }); t(r.entetes[1], 88, y + 4.8, { t: 9, gras: 1, c: GRIS, a: "right" }); t(r.entetes[2], D - 3, y + 4.8, { t: 9, gras: 1, c: GRIS, a: "right" });
    y += 7;
    for (const [a, b, c] of r.tableau) {
      t(a, G + 3, y + L * 0.7, { t: 10 }); t(b, 88, y + L * 0.7, { t: 10, a: "right" }); t(c, D - 3, y + L * 0.7, { t: 10, a: "right" });
      y += L; d.setDrawColor(...clair(TON, 0.82)); d.setLineWidth(0.2); d.line(G, y, D, y);
    }
    y += 4;
  }
  d.setFillColor(...clair(TON, 0.84)); d.roundedRect(G, y, D - G, 14, 3, 3, "F");
  t("Montant", G + 5, y + 8.8, { t: 11, gras: 1 }); t(r.total, D - 5, y + 9.4, { t: 17, gras: 1, a: "right" });
  y += 20;
  t(`Arrêté à la somme de ${r.lettres} francs CFA.`, G, y, { t: 9.5, ital: 1, m: D - G });
  y += 5.5 * d.splitTextToSize(net(`Arrêté à la somme de ${r.lettres} francs CFA.`), D - G).length;
  if (r.note) { t(r.note, G, y, { t: 9.5, m: D - G, c: GRIS }); y += 4 * (d.splitTextToSize(net(r.note), D - G).length - 1); }

  const s = Math.min(160, Math.max(y + 6, 158));
  t(`Établi le ${r.etabli}`, G, s + 4, { t: 9.5, c: GRIS });
  t(r.role || "Le responsable de la caisse", D, s + 4, { t: 9.5, a: "right", c: GRIS });
  if (cachet) d.addImage(cachet, "PNG", 47.6, Math.min(154, Math.max(y + 3, s - 18)), 42, 42, "tampon", "MEDIUM");
  if (signature) {
    const p = d.getImageProperties(signature), h = Math.min(22, (46 * p.height) / p.width), w = (h * p.width) / p.height;
    d.addImage(signature, "PNG", D - w, s + 6.5, w, h, "sig", "MEDIUM");
  }
  t(r.signataire || "", D, s + 33.5, { t: 10, gras: 1, a: "right" });
  d.setDrawColor(...TON); d.setLineWidth(0.6); d.line(G, 199, D, 199);
  t(`${r.caisse}, reçu n° ${r.numero}`, 74, 203.5, { t: 8, a: "center", c: GRIS });
}

export async function pdfRecu(r) {
  const [tete, cachet, signature] = await Promise.all([image(), r.tampon, r.signature && reduire(r.signature, 420), charger()]);
  const d = new window.jspdf.jsPDF({ unit: "mm", format: "a5", compress: true });
  d.setProperties({ title: net(`${r.titre} ${r.numero}`), author: net(r.caisse) });
  dessiner(d, r, { tete, cachet, signature });
  return d.output("blob");
}

const lire = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };
async function reduire(src, max) {
  const i = await lire(src), e = max / Math.max(i.width, i.height);
  if (e >= 1) return src;
  const c = document.createElement("canvas"); c.width = Math.round(i.width * e); c.height = Math.round(i.height * e);
  const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(i, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}

// Une toile qui répond aux mêmes ordres que jsPDF, en millimètres.
function toile(larg, vues) {
  const c = document.createElement("canvas"), PT = 25.4 / 72;
  c.width = larg; c.height = Math.round((larg * 210) / 148);
  const x = c.getContext("2d"); x.imageSmoothingQuality = "high";
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.scale(larg / 148, larg / 148);
  let style = "normal", taille = 10, encre = "", fond = "", trait = "";
  // Dessin des lettres à grande échelle : certains navigateurs arrondissent les petites tailles.
  const Z = 0.05, police = () => { x.font = `${style === "italic" ? "italic 400" : style === "bold" ? 700 : 400} ${(taille * PT) / Z}px Figtree, Arial, sans-serif`; };
  const large = (t) => { police(); return x.measureText(t).width * Z; };
  const couper = (t, max) => String(t).split("\n").flatMap((l) => {
    const r = [""];
    for (const m of l.split(" ")) { const e = r[r.length - 1], n = e ? `${e} ${m}` : m; if (e && large(n) > max) r.push(m); else r[r.length - 1] = n; }
    return r;
  });
  return {
    c, setFont: (_, s) => { style = s; }, setFontSize: (t) => { taille = t; },
    setTextColor: (...k) => { encre = `rgb(${k})`; }, setFillColor: (...k) => { fond = `rgb(${k})`; }, setDrawColor: (...k) => { trait = `rgb(${k})`; }, setLineWidth: (l) => { x.lineWidth = l; },
    splitTextToSize: couper,
    text(t, a, b, o = {}) {
      const l = (Array.isArray(t) ? t : [t]).flatMap((u) => (o.maxWidth ? couper(u, o.maxWidth) : [u]));
      police(); x.fillStyle = encre; x.textAlign = o.align || "left";
      l.forEach((u, i) => { x.save(); x.translate(a, b + i * taille * PT * 1.15); x.scale(Z, Z); x.fillText(u, 0, 0); x.restore(); });
    },
    rect: (a, b, w, h) => { x.fillStyle = fond; x.fillRect(a, b, w, h); },
    circle: (a, b, r) => { x.fillStyle = fond; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); },
    roundedRect: (a, b, w, h, r) => { x.fillStyle = fond; x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.fill(); },
    line: (a, b, e, f) => { x.strokeStyle = trait; x.beginPath(); x.moveTo(a, b); x.lineTo(e, f); x.stroke(); },
    getImageProperties: (s) => vues.get(s), addImage: (s, _, a, b, w, h) => x.drawImage(vues.get(s), a, b, w, h),
  };
}

// Reçu en image, léger, pour WhatsApp. type : "image/jpeg" ou "image/png".
export async function imageRecu(r, type = "image/jpeg") {
  const [tete, cachet] = await Promise.all([image(), r.tampon, ...[400, 700].map((g) => document.fonts.load(`${g} 40px Figtree`, "Reçu").catch(() => 0))]);
  const vues = new Map(await Promise.all([tete, cachet, r.signature].filter(Boolean).map(async (s) => [s, await lire(s)])));
  const d = toile(1080, vues);
  dessiner(d, r, { tete, cachet, signature: r.signature });
  return new Promise((ok, non) => d.c.toBlob((b) => (b ? ok(b) : non(new Error("image"))), type, 0.72));
}

// Image de signature : fond blanc rendu transparent, bords coupés.
export async function preparerSignature(source) {
  const im = source instanceof HTMLCanvasElement ? source : await createImageBitmap(source);
  const e = Math.min(1, 700 / Math.max(im.width, im.height)), c = document.createElement("canvas");
  c.width = Math.round(im.width * e); c.height = Math.round(im.height * e);
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(im, 0, 0, c.width, c.height);
  const p = x.getImageData(0, 0, c.width, c.height), a = p.data;
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let i = 0; i < a.length; i += 4) {
    const lum = 0.3 * a[i] + 0.59 * a[i + 1] + 0.11 * a[i + 2];
    a[i + 3] = Math.min(a[i + 3], lum > 200 ? 0 : lum > 130 ? ((200 - lum) / 70) * 255 : 255);
    if (a[i + 3] > 40) { const k = i / 4, q = k % c.width, r = Math.floor(k / c.width); x0 = Math.min(x0, q); x1 = Math.max(x1, q); y0 = Math.min(y0, r); y1 = Math.max(y1, r); }
  }
  if (x1 < x0 || x1 - x0 < 20) return null;
  x.putImageData(p, 0, 0);
  const o = document.createElement("canvas"); o.width = x1 - x0 + 9; o.height = y1 - y0 + 9;
  o.getContext("2d").drawImage(c, 4 - x0, 4 - y0);
  return o.toDataURL("image/png");
}
