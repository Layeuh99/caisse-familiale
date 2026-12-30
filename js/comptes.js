// Comptes : chacun s'inscrit avec un lien et choisit son nom d'utilisateur et
// son mot de passe. Le lien fixe le rôle ; les règles Firestore le vérifient.
import { doc, setDoc, updateDoc, deleteDoc, getDocFromServer, writeBatch, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { db } from "./firebase-config.js";
import { suivreCollection, suivreConfirme } from "./base.js";

export const ROLES = { responsable: "Responsable", gestionnaire: "Gestionnaire", lecteur: "Visualisation", famille: "Visiteur" };
export const DROITS = {
  responsable: "Gère tout : comptes, tarifs, cotisations, dépenses.",
  gestionnaire: "Remplit la caisse : membres, cotisations, dépenses.",
  lecteur: "Consulte la caisse et le bilan, et peut publier le message du mois.",
  famille: "Voit les cotisations de tout le monde, sans rien modifier.",
};
const fiche = (uid) => doc(db, "comptes", uid);
const lien = (code) => doc(db, "acces", code);

export const suivreMoi = (uid, f, ko) => suivreConfirme(`comptes/${uid}`, f, ko);
export const suivreComptes = (f, ko) => suivreCollection("comptes", (l) => f(l.filter((x) => !x.supprime), l), ko);
export const noterConnexion = (uid) => updateDoc(fiche(uid), { derniereConnexion: serverTimestamp() });
export const modifierCompte = (uid, champs) => updateDoc(fiche(uid), champs);

// Première connexion du propriétaire : les règles n'acceptent cette fiche que
// si son adresse vérifiée est celle inscrite dans systeme/proprietaire.
export const devenirResponsable = (user, nom) =>
  setDoc(fiche(user.uid), { nom, email: user.email, role: "responsable", actif: true, creeLe: serverTimestamp(), creePar: user.email });

// Liens d'accès. Le code de 20 caractères tirés au hasard sert de clé.
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
function code() {
  let c = "";
  while (c.length < 20) for (const o of crypto.getRandomValues(new Uint8Array(32))) if (o < 224 && c.length < 20) c += ALPHA[o % 56];
  return c;
}
export const suivreAcces = (f, ko) => suivreCollection("acces", f, ko);
export async function lireAcces(id) {
  const d = await getDocFromServer(lien(id));
  if (!d.exists()) throw { code: "not-found" };
  return { ...d.data(), id };
}
export async function creerAcces(liste) {
  const lot = writeBatch(db);
  let id;
  for (const a of liste) lot.set(lien((id = code())), { ...a, actif: true, uid: "", creeLe: serverTimestamp() });
  await lot.commit();
  return id;
}
export const modifierAcces = (id, champs) => updateDoc(lien(id), champs);
export const supprimerAcces = (id) => deleteDoc(lien(id));

// Inscription avec un lien. Celui du bureau est personnel : il se ferme aussitôt.
export function rejoindre(user, nom, a) {
  const lot = writeBatch(db);
  lot.set(fiche(user.uid), { nom, email: user.email, role: a.role, actif: true, creeLe: serverTimestamp(), creePar: user.email, acces: a.id });
  if (a.type === "bureau") lot.update(lien(a.id), { uid: user.uid });
  return lot.commit();
}
