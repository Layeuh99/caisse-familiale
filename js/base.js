// Accès à Firestore. Chaque écriture porte l'identifiant et le nom de son
// auteur, ainsi que l'heure du serveur ; les règles le vérifient.
import {
  collection, doc, getDoc, onSnapshot, setDoc, updateDoc, deleteDoc, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { db } from "./firebase-config.js";

export const nid = () => doc(collection(db, "x")).id;

const avecDelai = (p) => Promise.race([p, new Promise((_, non) => setTimeout(() => non({ code: "unavailable" }), 15000))]);

// t : { c: collection, id, op: 'set' | 'upd' | 'del', data }
export function ecrireUn(t, moi) {
  if (!navigator.onLine) return Promise.reject({ code: "hors-ligne" });
  const r = doc(db, t.c, t.id);
  if (t.op === "del") return avecDelai(deleteDoc(r));
  const srv = serverTimestamp();
  if (t.op === "upd") return avecDelai(updateDoc(r, { ...t.data, majPar: moi.uid, majNom: moi.nom, srv }));
  return avecDelai(setDoc(r, { par: moi.uid, parNom: moi.nom, ...t.data, srv }));
}

const sansSrv = ({ srv, ...x }) => x;
export const suivreCollection = (c, f, ko) => onSnapshot(collection(db, c), (s) => f(s.docs.map((x) => ({ ...sansSrv(x.data()), id: x.id }))), ko);
export const suivreDoc = (chemin, f, ko) => onSnapshot(doc(db, chemin), (s) => f(s.exists() ? sansSrv(s.data()) : null), ko);

// Fiche du compte connecté : on attend la réponse du serveur. Une fiche tout
// juste créée ne donne ses droits qu'une fois enregistrée, et une absence lue
// hors ligne ne prouve rien.
export const suivreConfirme = (chemin, f, ko) => onSnapshot(doc(db, chemin), { includeMetadataChanges: true }, (s) => {
  if (s.metadata.hasPendingWrites || (s.metadata.fromCache && !s.exists())) return;
  f(s.exists() ? s.data() : null);
}, ko);
export const lireDoc = async (chemin) => { const s = await avecDelai(getDoc(doc(db, chemin))); return s.exists() ? s.data() : null; };
