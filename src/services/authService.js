import { collection, doc, getDocs, query, setDoc, where } from "firebase/firestore";
import { db } from "../config/firebase";

const REMEMBER_KEY = "rpg-login";

async function findUser(username) {
  const snap = await getDocs(query(collection(db, "users"), where("username", "==", username)));
  return snap.empty ? null : snap.docs[0].data();
}

/** Resumo da senha guardado em "continuar conectado", para não gravar a senha no navegador. */
async function fingerprint(username, password) {
  if (!crypto.subtle) return null; // só existe em https ou localhost
  const bytes = new TextEncoder().encode(`${username}\n${password}`);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** @returns {Promise<"ok"|"wrong-password"|"not-found">} */
export async function checkLogin(username, password) {
  const user = await findUser(username);
  if (!user) return "not-found";
  return user.password === password ? "ok" : "wrong-password";
}

export async function createAccount(username, password) {
  await setDoc(doc(db, "users", username), { username, password });
}

export async function rememberLogin(username, password) {
  const check = await fingerprint(username, password);
  if (check) localStorage.setItem(REMEMBER_KEY, JSON.stringify({ username, check }));
}

export const forgetLogin = () => localStorage.removeItem(REMEMBER_KEY);
export const hasRememberedLogin = () => !!localStorage.getItem(REMEMBER_KEY);

/** Nome do usuário lembrado neste navegador, se a senha dele não mudou. */
export async function restoreLogin() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(REMEMBER_KEY));
  } catch {
    saved = null;
  }
  if (!saved?.username || !saved.check) return null;
  const user = await findUser(saved.username);
  if (user && (await fingerprint(saved.username, user.password)) === saved.check) return saved.username;
  forgetLogin();
  return null;
}
