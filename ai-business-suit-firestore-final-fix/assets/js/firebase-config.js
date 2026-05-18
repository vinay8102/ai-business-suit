// AI Business Suit Firebase configuration
// Browser-safe Firebase config. Your OpenAI key must NEVER be placed here.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
import { getAnalytics, isSupported } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-analytics.js";

export const firebaseConfig = {
  apiKey: "AIzaSyBx40bo40P4SRAE5Ya5_WqabC_l1JERKPw",
  authDomain: "ai-business-suite-5cd0b.firebaseapp.com",
  projectId: "ai-business-suite-5cd0b",
  storageBucket: "ai-business-suite-5cd0b.firebasestorage.app",
  messagingSenderId: "601563692175",
  appId: "1:601563692175:web:56d80bfd9737866984c4fa",
  measurementId: "G-S48259ERLT"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();
export const analyticsPromise = isSupported().then((yes) => (yes ? getAnalytics(app) : null)).catch(() => null);
