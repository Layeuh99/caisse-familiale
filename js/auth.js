import { initializeApp, deleteApp } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-app.js";
import {
  getAuth, initializeAuth, inMemoryPersistence, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  deleteUser, sendPasswordResetEmail, reauthenticateWithCredential, updatePassword, EmailAuthProvider,
  onAuthStateChanged, signOut,
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js";
import { app } from "./firebase-config.js";

export const auth = app && getAuth(app);
if (auth) auth.languageCode = "fr"; // langue des mails envoyés par Firebase

export const connecter = (mail, mdp) => signInWithEmailAndPassword(auth, mail, mdp);
export const deconnecter = () => signOut(auth);
export const suivreConnexion = (f) => onAuthStateChanged(auth, f);

// Lien pour choisir son mot de passe : sert à l'invitation comme à l'oubli.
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
