import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import "../pages/RulesPage.css";

const LETTER = /[a-zà-ú0-9]/i;

/** Separa o texto em pedaços { type, text }; os termos só contam como palavra inteira. */
function splitTerms(text, terms) {
  const ranges = [];
  for (const { term, type } of terms) {
    for (let at = text.indexOf(term); at >= 0; at = text.indexOf(term, at + term.length)) {
      const end = at + term.length;
      if (!LETTER.test(text[at - 1] || "") && !LETTER.test(text[end] || "")) ranges.push({ at, end, type });
    }
  }
  // Num empate, vale o termo mais longo: "Overheat Forçado" em vez de "Overheat".
  ranges.sort((a, b) => a.at - b.at || b.end - a.end);
  const parts = [];
  let last = 0;
  for (const r of ranges) {
    if (r.at < last) continue;
    if (r.at > last) parts.push({ text: text.slice(last, r.at) });
    parts.push({ type: r.type, text: text.slice(r.at, r.end) });
    last = r.end;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

/** Página de leitura do sistema (regras ou lore): seções com termos destacados. */
export default function SectionsPage({ doc }) {
  const terms = useMemo(
    () => doc.highlightPatterns.flatMap((p) => p.pattern.split("|").map((term) => ({ term: term.trim(), type: p.type }))).filter((t) => t.term),
    [doc]
  );
  return (
    <div className="rules-page">
      <header className="rules-header">
        <Link to="/" className="rules-back">
          ← Voltar
        </Link>
        <h1 className="rules-title">{doc.title}</h1>
        {doc.subtitle && <p className="rules-subtitle">{doc.subtitle}</p>}
      </header>
      <article className="rules-content">
        {doc.sections.length === 0 && <p className="muted">O mestre ainda não escreveu nada aqui.</p>}
        {doc.sections.map((section) => (
          <section key={section.id} className="rules-section">
            <h2 className="rules-section-title">{section.title}</h2>
            <div className="rules-section-body">
              {[].concat(section.content).map((paragraph, i) => (
                <p key={i} className="rules-para">
                  {splitTerms(paragraph, terms).map((part, n) =>
                    part.type ? (
                      <span key={n} className={`rules-highlight rules-highlight--${part.type}`}>
                        {part.text}
                      </span>
                    ) : (
                      part.text
                    )
                  )}
                </p>
              ))}
            </div>
          </section>
        ))}
      </article>
      <footer className="rules-footer">
        <Link to="/" className="rules-back-bottom">
          Voltar ao editor
        </Link>
      </footer>
    </div>
  );
}
