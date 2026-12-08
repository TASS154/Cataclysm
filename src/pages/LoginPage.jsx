import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import ChangelogModal from "../components/ChangelogModal";
import { hasUnreadChangelog } from "../data/changelogData";
import { isLocalBackend } from "../config/firebase";
import { checkLogin, createAccount, rememberLogin } from "../services/authService";
import { listCustomSystems, switchSystem } from "../services/systemService";
import { confirmDialog } from "../ui/feedback";
import { hasLore, listSystems, system } from "../systems";

export default function LoginPage({ onLogin }) {
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [unread, setUnread] = useState(hasUnreadChangelog);
  const [systems, setSystems] = useState(() => (system.custom ? [...listSystems(), system] : listSystems()));
  useEffect(() => {
    listCustomSystems()
      .then((custom) => setSystems((known) => [...known, ...custom.filter((c) => !known.some((s) => s.id === c.id))]))
      .catch((err) => console.warn("Sistemas criados pela tela indisponíveis:", err));
  }, []);
  const inSession = useLocation().pathname.startsWith("/session/");

  const submit = async (e) => {
    e.preventDefault();
    const user = name.trim();
    if (!user || !password) return setError("Preencha nome de usuário e senha.");
    if (user.includes("/") || user.startsWith(".") || user.startsWith("__")) {
      return setError("O nome não pode ter barra nem começar com ponto ou __.");
    }
    setError("");
    setBusy(true);
    try {
      const result = await checkLogin(user, password);
      if (result === "wrong-password") return setError("Senha incorreta.");
      if (result === "not-found") {
        const create = await confirmDialog(`Criar a conta "${user}"?`, {
          message: "Ainda não existe ninguém com esse nome. Se você já tem conta, cancele e confira o que digitou.",
          confirmLabel: "Criar conta",
        });
        if (!create) return;
        await createAccount(user, password);
      }
      if (remember) await rememberLogin(user, password);
      onLogin(user);
    } catch (err) {
      console.error("Login error", err);
      setError("Erro ao entrar: " + err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login-container">
      <div className="login-panel">
        <header className="login-brand">
          <h1>{system.name}</h1>
          <p>{inSession ? "Entre para abrir a sessão." : system.description || "Fichas, dados e mapa para a sua mesa."}</p>
        </header>
        {isLocalBackend && (
          <p className="login-local">
            Modo local: tudo fica salvo só neste navegador. Use um nome que comece com “mestre” para criar sessões.
          </p>
        )}
        <form onSubmit={submit}>
          <div className="form-group">
            <label htmlFor="login-name">Nome de usuário</label>
            <input
              id="login-name"
              className="input-login"
              autoComplete="username"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label htmlFor="login-password">Senha</label>
            <input
              id="login-password"
              type="password"
              className="input-login"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <label className="login-remember">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            Continuar conectado neste navegador
          </label>
          {error && (
            <div className="error-message" role="alert">
              {error}
            </div>
          )}
          <button type="submit" className="btn-primary fullwidth" disabled={busy}>
            {busy ? "Entrando…" : "Entrar ou criar conta"}
          </button>
        </form>
        <nav className="login-links">
          <Link to="/regras">Regras</Link>
          {hasLore && <Link to="/lore">Lore</Link>}
          <button type="button" onClick={() => setChangelogOpen(true)}>
            Novidades{unread && <span className="login-dot" aria-label="novas" />}
          </button>
        </nav>
        {systems.length > 1 && (
          <label className="login-system">
            Sistema de regras
            <select className="select" value={system.id} onChange={(e) => switchSystem(e.target.value).catch((err) => setError(err.message))}>
              {systems.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <ChangelogModal
        open={changelogOpen}
        onClose={() => {
          setChangelogOpen(false);
          setUnread(false);
        }}
      />
    </main>
  );
}
