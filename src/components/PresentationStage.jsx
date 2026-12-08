import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLibraryUrl } from "../hooks/useGmLibrary";
import "./PresentationStage.css";

/**
 * Entrada de chefe: a tela escurece e mostra imagem e nome. A música vem da trilha da sessão.
 * Só aparece para quem já estava na sessão quando o mestre apresentou.
 */
export default function PresentationStage({ presentation, owner }) {
  const at = presentation?.at || 0;
  const last = useRef(at);
  const [shown, setShown] = useState(null);
  const url = useLibraryUrl(owner, "images", shown?.imageId);

  useEffect(() => {
    if (at === last.current) return;
    last.current = at;
    setShown(at ? presentation : null);
  }, [at, presentation]);

  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setShown(null), shown.seconds * 1000);
    const onKey = (e) => e.key === "Escape" && setShown(null);
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [shown]);

  if (!shown) return null;
  const image = url || shown.image;
  return createPortal(
    <div
      key={shown.at}
      className="presentation"
      role="status"
      style={{ "--boss": shown.color, "--time": `${shown.seconds}s` }}
      onClick={() => setShown(null)}
    >
      {image && <img src={image} alt="" />}
      <div className="presentation-name">
        <strong>{shown.name}</strong>
        {shown.subtitle && <span>{shown.subtitle}</span>}
      </div>
    </div>,
    document.body
  );
}
