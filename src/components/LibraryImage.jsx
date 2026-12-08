import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useGmLibrary, useLibraryUrl } from "../hooks/useGmLibrary";
import { addGmLibraryItem } from "../services/gmLibraryService";
import { blobToCompressedDataUrl } from "../utils/imageCompress";
import { notifyError } from "../ui/feedback";
import "./LibraryImage.css";

/** Imagem da biblioteca de alguém; o clique amplia. */
export function LibraryImage({ owner, id, alt = "Imagem" }) {
  const url = useLibraryUrl(owner, "images", id);
  const [open, setOpen] = useState(false);
  if (!url) return null;
  return (
    <>
      <button type="button" className="library-image" onClick={() => setOpen(true)} aria-label={`Ampliar: ${alt}`}>
        <img src={url} alt={alt} />
      </button>
      {open &&
        createPortal(
          <div className="session-handout-overlay library-image-full" onClick={() => setOpen(false)}>
            <img src={url} alt={alt} className="session-handout-img" />
            <button type="button" className="btn-outline">
              Fechar
            </button>
          </div>,
          // Dentro de um diálogo aberto, o resto da página fica atrás dele.
          document.querySelector("dialog[open]") || document.body
        )}
    </>
  );
}

function Picker({ username, onPick, onClose }) {
  const ref = useRef(null);
  const { images } = useGmLibrary(username);
  const [busy, setBusy] = useState(false);
  useEffect(() => ref.current?.showModal(), []);

  const upload = async (file) => {
    if (!file) return;
    setBusy(true);
    try {
      const url = await blobToCompressedDataUrl(file, { maxSide: 1280 });
      onPick(await addGmLibraryItem(username, "images", { name: file.name.replace(/\.\w+$/, ""), url }));
    } catch (err) {
      notifyError("Não foi possível enviar a imagem: " + err.message);
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={ref}
      className="ui-dialog"
      aria-label="Escolher imagem"
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="ui-dialog-body">
        <h3>Escolher imagem</h3>
        <label className="btn-outline library-upload">
          {busy ? "Enviando…" : "Enviar do aparelho"}
          <input type="file" accept="image/*" disabled={busy} onChange={(e) => upload(e.target.files?.[0])} />
        </label>
        {images.length > 0 && (
          <div className="library-grid">
            {images.map((img) => (
              <button key={img.id} type="button" onClick={() => onPick(img.id)} title={img.name}>
                <img src={img.url} alt={img.name} loading="lazy" />
              </button>
            ))}
          </div>
        )}
        <div className="ui-dialog-actions">
          <button type="button" className="btn-outline" onClick={onClose}>
            Cancelar
          </button>
        </div>
      </div>
    </dialog>
  );
}

/** Escolhe uma imagem da própria biblioteca, ou envia uma nova para ela. `value` é o id. */
export function ImageField({ username, value, onChange, label = "Imagem" }) {
  const url = useLibraryUrl(username, "images", value);
  const [picking, setPicking] = useState(false);
  return (
    <div className="image-field">
      {url && <img src={url} alt="" />}
      <button type="button" className="btn-outline" onClick={() => setPicking(true)}>
        {value ? "Trocar imagem" : label}
      </button>
      {value && (
        <button type="button" className="icon-btn" aria-label="Tirar imagem" onClick={() => onChange("")}>
          ×
        </button>
      )}
      {picking && (
        <Picker
          username={username}
          onClose={() => setPicking(false)}
          onPick={(id) => {
            onChange(id);
            setPicking(false);
          }}
        />
      )}
    </div>
  );
}
