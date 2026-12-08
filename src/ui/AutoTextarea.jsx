import React, { useLayoutEffect, useRef } from "react";

const NATIVE = typeof CSS !== "undefined" && CSS.supports("field-sizing", "content");

/** Campo de texto que cresce com o conteúdo. `rows` é a altura mínima. */
export default function AutoTextarea({ rows = 4, className = "", ...props }) {
  const ref = useRef(null);

  useLayoutEffect(() => {
    if (NATIVE) return; // o navegador ajusta sozinho (ver .auto-textarea)
    const el = ref.current;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  }, [props.value]);

  return <textarea ref={ref} rows={rows} className={`auto-textarea ${className}`} style={{ "--rows": rows }} {...props} />;
}
