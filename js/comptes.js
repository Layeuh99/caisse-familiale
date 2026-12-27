// Comptes : le responsable ajoute des personnes par leur adresse mail, change
// leur rôle, les désactive ou les retire. Même principe qu'Alerte Secours.
import { doc, setDoc, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";
import { db } from "./firebase-config.js";
import { auth, creerCompte, envoyerLien } from "./auth.js";
import { suivreCollection, suivreConfirme } from "./base.js";

export const ROLES = { responsable: "Responsable", gestionnaire: "Gestionnaire", lecteur: "Lecture seule" };
export const DROITS = {
  responsable: "Gère tout : comptes, tarifs, cotisations, dépenses.",
  gestionnaire: "Remplit la caisse : membres, cotisations, dépenses.",
  lecteur: "Consulte la caisse et le bilan, sans rien modifier.",
};
const fiche = (uid) => doc(db, "comptes", uid);

export const suivreMoi = (uid, f, ko) => suivreConfirme(`comptes/${uid}`, f, ko);
export const suivreComptes = (f, ko) => suivreCollection("comptes", (l) => f(l.filter((x) => !x.supprime), l), ko);
export const noterConnexion = (uid) => updateDoc(fiche(uid), { derniereConnexion: serverTimestamp() });

// Première connexion du propriétaire : les règles n'acceptent cette fiche que
// si son adresse vérifiée est celle inscrite dans systeme/proprietaire.
export const devenirResponsable = (user, nom) =>
  setDoc(fiche(user.uid), { nom, email: user.email, role: "responsable", actif: true, creeLe: serverTimestamp(), creePar: user.email });

export async function inviter({ nom, email, role }, tous) {
  try {
    await creerCompte(email, (uid) =>
      setDoc(fiche(uid), { nom, email, role, actif: true, creeLe: serverTimestamp(), creePar: auth.currentUser.email }));
  } catch (e) {
    // Personne retirée puis ajoutée de nouveau : son compte existe encore.
    const ancien = tous.find((x) => x.email === email && x.supprime);
    if (e?.code !== "auth/email-already-in-use" || !ancien) throw e;
    await updateDoc(fiche(ancien.id), { nom, role, actif: true, supprime: false });
  }
  await envoyerLien(email);
}
export const modifierCompte = (uid, champs) => updateDoc(fiche(uid), champs);
