// Reçus en PDF (jsPDF, chargé seulement quand on en a besoin).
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

// r : { caisse, titre, numero, champs: [[nom, valeur]], tableau: [[a, b, c]], entetes, total, lettres, note, etabli, signature, signataire }
export async function pdfRecu(r) {
  const [tete] = await Promise.all([image(), charger()]);
  const TON = TEINTES[r.couleur] || TEINTES.bleu;
  const d = new window.jspdf.jsPDF({ unit: "mm", format: "a5", compress: true });
  const G = 14, D = 134;
  const t = (x, a, b, o = {}) => { d.setFont("helvetica", o.gras ? "bold" : o.ital ? "italic" : "normal"); d.setFontSize(o.t || 10.5); d.setTextColor(...(o.c || NOIR)); d.text(net(x), a, b, { align: o.a || "left", maxWidth: o.m }); };
  d.setProperties({ title: net(`${r.titre} ${r.numero}`), author: net(r.caisse) });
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
  if (r.note) t(r.note, G, y, { t: 9.5, m: D - G, c: GRIS });

  const s = Math.min(160, Math.max(y + 6, 158));
  t(`Établi le ${r.etabli}`, G, s + 4, { t: 9.5, c: GRIS });
  t("Le responsable de la caisse", D, s + 4, { t: 9.5, a: "right", c: GRIS });
  if (r.signature) {
    const p = d.getImageProperties(r.signature), h = Math.min(22, (46 * p.height) / p.width), w = (h * p.width) / p.height;
    d.addImage(r.signature, "PNG", D - w, s + 6.5, w, h, "sig", "MEDIUM");
  }
  t(r.signataire || "", D, s + 33.5, { t: 10, gras: 1, a: "right" });
  d.setDrawColor(...TON); d.setLineWidth(0.6); d.line(G, 199, D, 199);
  t(`${r.caisse}, reçu n° ${r.numero}`, 74, 203.5, { t: 8, a: "center", c: GRIS });
  return d.output("blob");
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
