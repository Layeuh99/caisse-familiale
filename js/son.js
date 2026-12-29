// Messages vocaux : enregistrement au micro ou fichier choisi, puis conversion
// en MP3 léger (voix, 32 kbit/s) que tous les téléphones savent lire.
export const MAX = 120; // secondes
const HZ = 22050;
export const microPossible = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

let lame;
const chargerLame = () => (lame ??= new Promise((ok, non) => {
  const s = document.createElement("script");
  s.src = "js/vendor/lamejs.iife.js";
  s.onload = () => ok(window.lamejs);
  s.onerror = () => { lame = null; non({ code: "unavailable" }); };
  document.head.append(s);
}));

// Ouvre le micro. niveau(v) reçoit la force de la voix, de 0 à 1.
export async function ouvrirMicro(niveau) {
  const flux = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const ctx = new (window.AudioContext || window.webkitAudioContext)(), an = ctx.createAnalyser();
  an.fftSize = 512;
  ctx.createMediaStreamSource(flux).connect(an);
  const tab = new Uint8Array(an.fftSize), rec = new MediaRecorder(flux), bouts = [];
  let vif = true;
  (function tour() {
    if (!vif) return;
    an.getByteTimeDomainData(tab);
    let m = 0;
    for (const x of tab) m = Math.max(m, Math.abs(x - 128) / 128);
    niveau(Math.min(1, m * 1.6));
    setTimeout(tour, 80);
  })();
  rec.ondataavailable = (e) => e.data.size && bouts.push(e.data);
  const fini = new Promise((ok) => (rec.onstop = () => ok(new Blob(bouts, { type: rec.mimeType }))));
  rec.start(1000);
  const fermer = () => { vif = false; flux.getTracks().forEach((t) => t.stop()); ctx.close().catch(() => {}); };
  return {
    arreter: async () => { if (rec.state !== "inactive") rec.stop(); const b = await fini; fermer(); return b; },
    abandonner: () => { try { if (rec.state !== "inactive") rec.stop(); } catch {} fermer(); },
  };
}

// Rend { mp3 (base64), duree, ondes (40 hauteurs de 0 à 9) }.
export async function versMp3(blob) {
  const { Mp3Encoder } = await chargerLame();
  const octets = await blob.arrayBuffer(), ctx = new (window.AudioContext || window.webkitAudioContext)();
  let son;
  try { son = await new Promise((ok, non) => { const p = ctx.decodeAudioData(octets, ok, non); p?.catch?.(non); }); }
  catch { throw { code: "son-illisible" }; }
  finally { ctx.close().catch(() => {}); }
  if (son.duration < 0.8) throw { code: "son-court" };
  if (son.duration > MAX + 3) throw { code: "son-long" };
  const off = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, Math.ceil(Math.min(son.duration, MAX) * HZ), HZ), src = off.createBufferSource();
  src.buffer = son; src.connect(off.destination); src.start();
  const v = (await off.startRendering()).getChannelData(0);
  let pic = 0;
  for (const x of v) pic = Math.max(pic, Math.abs(x));
  if (pic < 0.004) throw { code: "son-muet" };
  const g = Math.min(8, 0.92 / pic), n = v.length, pcm = new Int16Array(n);
  for (let i = 0; i < n; i++) pcm[i] = Math.max(-1, Math.min(1, v[i] * g)) * 32767;
  const enc = new Mp3Encoder(1, HZ, 32), sortie = [];
  for (let i = 0; i < n; i += 1152) {
    const m = enc.encodeBuffer(pcm.subarray(i, i + 1152));
    if (m.length) sortie.push(new Uint8Array(m));
    if (i % 115200 === 0) await new Promise((r) => setTimeout(r)); // laisse l'écran respirer
  }
  sortie.push(new Uint8Array(enc.flush()));
  const u = new Uint8Array(await new Blob(sortie).arrayBuffer());
  let b = "";
  for (let i = 0; i < u.length; i += 8192) b += String.fromCharCode(...u.subarray(i, i + 8192));
  const ondes = Array.from({ length: 40 }, (_, k) => { let m = 0; for (let i = Math.floor(k * n / 40); i < (k + 1) * n / 40; i += 7) m = Math.max(m, Math.abs(v[i] || 0)); return Math.round(Math.sqrt(m / pic) * 9); }).join("");
  return { mp3: btoa(b), duree: Math.max(1, Math.round(n / HZ)), ondes };
}
export const adresse = (mp3) => URL.createObjectURL(new Blob([Uint8Array.from(atob(mp3), (c) => c.charCodeAt(0))], { type: "audio/mpeg" }));
