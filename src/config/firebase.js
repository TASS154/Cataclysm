import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

// Projeto padrão. Para usar o seu, preencha VITE_FIREBASE_* no arquivo .env (veja .env.example).
const defaultConfig = {
  apiKey: "AIzaSyC2SG2b9DeoVb1uILBVKPej53e9wHURq4E",
  authDomain: "num-sei-57bbb.firebaseapp.com",
  projectId: "num-sei-57bbb",
  storageBucket: "num-sei-57bbb.firebasestorage.app",
  messagingSenderId: "617984148831",
  appId: "1:617984148831:web:b7f14392449a4389a022ea",
  measurementId: "G-1390LQNF0M"
};

const env = import.meta.env;
const firebaseConfig = env.VITE_FIREBASE_PROJECT_ID
  ? {
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: env.VITE_FIREBASE_APP_ID,
    }
  : defaultConfig;

/** true quando os dados ficam só neste navegador (npm run dev:local). */
export const isLocalBackend = env.VITE_BACKEND === "local";

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export default app;

