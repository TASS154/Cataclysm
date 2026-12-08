import { useEffect, useState } from "react";
import { getGmLibraryItem, subscribeGmLibrary } from "../services/gmLibraryService";

/** Imagens e sons do mestre, em tempo real. */
export function useGmLibrary(username, enabled = true) {
  const [images, setImages] = useState([]);
  const [sounds, setSounds] = useState([]);
  useEffect(() => {
    if (!username || !enabled) return;
    const stops = [subscribeGmLibrary(username, "images", setImages), subscribeGmLibrary(username, "sounds", setSounds)];
    return () => stops.forEach((stop) => stop());
  }, [username, enabled]);
  return { images, sounds };
}

const cache = new Map();

/** Endereço de um item da biblioteca do mestre. "" enquanto carrega ou se ele foi apagado. */
export function useLibraryUrl(owner, type, id) {
  const key = owner && id ? `${owner}/${type}/${id}` : "";
  const [loaded, setLoaded] = useState({ key: "", url: "" });
  useEffect(() => {
    if (!key) return;
    let active = true;
    if (!cache.has(key)) {
      const request = getGmLibraryItem(owner, type, id).then((item) => item?.url || "");
      request.catch(() => cache.delete(key));
      cache.set(key, request);
    }
    cache
      .get(key)
      .then((url) => active && setLoaded({ key, url }))
      .catch((err) => console.error("Mídia não carregada:", err));
    return () => {
      active = false;
    };
  }, [key, owner, type, id]);
  return key && loaded.key === key ? loaded.url : "";
}
