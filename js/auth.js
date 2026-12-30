import { initializeApp, deleteApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  getAuth, initializeAuth, inMemoryPersistence, indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  deleteUser, sendPasswordResetEmail, reauthenticateWithCredential, updatePassword, EmailAuthProvider,
  onAuthStateChanged, signOut,
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { app } from "./firebase-config.js";

// Même mémoire de connexion que getAuth, sans le module des fenêtres Google, inutile ici.
export const auth = app && initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence] });
if (auth) auth.languageCode = "fr"; // langue des mails envoyés par Firebase

// Un nom d'utilisateur devient une adresse technique : Firebase ne connaît que
// des adresses. Aucun mail n'y arrive.
const DOMAINE = "@membre.caisse-familiale-1cb20.firebaseapp.com";
export function versMail(x) {
  x = x.trim().toLowerCase();
  if (x.includes("@")) return x;
  // Un numéro s'écrit de plusieurs façons : 77 123 45 67, +221771234567.
  if (/^\+?[\d\s.-]{9,20}$/.test(x)) x = x.replace(/\D/g, "").replace(/^(00)?221(?=\d{9}$)/, "");
  x = x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, ".");
  return /^[a-z0-9]([a-z0-9._-]{1,28})[a-z0-9]$/.test(x) && !x.includes("..") ? x + DOMAINE : "";
}
export const parNomSeul = (mail) => mail.endsWith(DOMAINE);
export const versNom = (mail) => (parNomSeul(mail) ? mail.slice(0, -DOMAINE.length) : mail);

// Inscription par lien : si la fiche est refusée, le compte est effacé.
export async function inscrire(mail, mdp, suite) {
  const { user } = await createUserWithEmailAndPassword(auth, mail, mdp);
  try {
    await suite(user);
  } catch (e) {
    await deleteUser(user).catch(() => {});
    throw e;
  }
  return user;
}

export const connecter = (mail, mdp) => signInWithEmailAndPassword(auth, mail, mdp);
export const deconnecter = () => signOut(auth);
export const suivreConnexion = (f) => onAuthStateChanged(auth, f);

// Lien pour choisir son mot de passe : sert au responsable et aux comptes avec adresse mail.
// Il est valable une heure.
export async function envoyerLien(mail) {
  try {
    await sendPasswordResetEmail(auth, mail, { url: `${location.origin}${location.pathname}?connexion` });
  } catch (e) {
    if (e?.code !== "auth/unauthorized-continue-uri") throw e;
    await sendPasswordResetEmail(auth, mail);
  }
}

export async function changerMotDePasse(actuel, nouveau) {
  const u = auth.currentUser;
  await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, actuel));
  await updatePassword(u, nouveau);
}

// Crée le compte d'une autre personne sans déconnecter le responsable, grâce à
// une seconde connexion temporaire. Le mot de passe est tiré au hasard, ni
// affiché ni conservé : la personne choisit le sien avec le lien reçu par mail.
export async function creerCompte(mail, inscrire = async () => {}) {
  const temp = initializeApp(app.options, `creation-${Date.now()}`);
  try {
    const a = initializeAuth(temp, { persistence: inMemoryPersistence });
    const hasard = Array.from(crypto.getRandomValues(new Uint8Array(24)), (o) => o.toString(16).padStart(2, "0")).join("");
    const { user } = await createUserWithEmailAndPassword(a, mail, `Aa1!${hasard}`);
    try {
      await inscrire(user.uid);
    } catch (e) {
      await deleteUser(user).catch(() => {});
      throw e;
    }
  } finally {
    await deleteApp(temp);
  }
}
