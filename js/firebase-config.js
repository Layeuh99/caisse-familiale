// Connexion Firebase. Ces valeurs sont publiques par nature : ce sont les
// règles de firestore.rules qui protègent les données, pas ces clés.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-app.js";
import { initializeFirestore } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyD1oKyEUew-z0_j16_A7Eh-FFQanNPUM0c",
  authDomain: "caisse-familiale-1cb20.firebaseapp.com",
  projectId: "caisse-familiale-1cb20",
  storageBucket: "caisse-familiale-1cb20.firebasestorage.app",
  messagingSenderId: "840258234625",
  appId: "1:840258234625:web:9d9797a97d30e6d9ac5300",
};

export const configure = firebaseConfig.apiKey !== "A_REMPLIR";
export const app = configure ? initializeApp(firebaseConfig) : null;
export const db = configure ? initializeFirestore(app, {}) : null;
