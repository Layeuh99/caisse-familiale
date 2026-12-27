// Connexion Firebase. Ces valeurs sont publiques par nature : ce sont les
// règles de firestore.rules qui protègent les données, pas ces clés.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-app.js";
import { initializeFirestore } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "A_REMPLIR",
  authDomain: "A_REMPLIR",
  projectId: "A_REMPLIR",
  storageBucket: "A_REMPLIR",
  messagingSenderId: "A_REMPLIR",
  appId: "A_REMPLIR",
};

export const configure = firebaseConfig.apiKey !== "A_REMPLIR";
export const app = configure ? initializeApp(firebaseConfig) : null;
export const db = configure ? initializeFirestore(app, {}) : null;
