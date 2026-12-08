import { useState, useEffect, useCallback } from "react";
import { db } from "../config/firebase";
import { doc, getDoc, setDoc } from "firebase/firestore";

/** Tema claro/escuro. `username` é o usuário logado (vazio na tela de login). */
export const useTheme = (username) => {
  const [theme, setTheme] = useState(() => localStorage.getItem("theme") || "dark");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("theme", theme);
  }, [theme]);

  // Carrega a preferência da conta uma vez por login.
  useEffect(() => {
    if (!username) return;
    let active = true;
    getDoc(doc(db, "users", username, "preferences", "theme"))
      .then((snap) => {
        if (active && snap.exists() && snap.data().value) setTheme(snap.data().value);
      })
      .catch((error) => console.error("Error loading theme:", error));
    return () => {
      active = false;
    };
  }, [username]);

  const toggleTheme = useCallback(() => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    if (username) {
      setDoc(doc(db, "users", username, "preferences", "theme"), { value: next }).catch((error) =>
        console.error("Error saving theme:", error)
      );
    }
  }, [theme, username]);

  return [theme, toggleTheme];
};
