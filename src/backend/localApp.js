/** Substitui "firebase/app" no modo local. */
export const initializeApp = (config) => ({ name: "local", options: config });
