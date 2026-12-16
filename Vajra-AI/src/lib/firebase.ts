
import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
} from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyBR6ClODhN0ZSFSkjbnIVXrB4JMhYrlxoQ",
  authDomain: "yachty-virtue-vc62s.firebaseapp.com",
  projectId: "yachty-virtue-vc62s",
  storageBucket: "yachty-virtue-vc62s.firebasestorage.app",
  messagingSenderId: "386026790425",
  appId: "1:386026790425:web:4b6cd4d6374034863a9488",
};

const firebaseApp = getApps().length
  ? getApp()
  : initializeApp(firebaseConfig);

export const auth = getAuth(firebaseApp);

export const googleProvider = new GoogleAuthProvider();

googleProvider.setCustomParameters({
  prompt: "select_account",
});
