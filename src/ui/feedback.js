/**
 * Avisos e diálogos do app, no lugar de alert/confirm/prompt (que travam a página
 * e, numa sessão, param o som e o mapa). Desenhados por <FeedbackHost />.
 */
let state = { toasts: [], dialog: null };
const subscribers = new Set();
const queue = [];
let nextId = 1;

function setState(patch) {
  state = { ...state, ...patch };
  subscribers.forEach((fn) => fn());
}

export const subscribeFeedback = (fn) => {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
};
export const getFeedback = () => state;

export function dismissToast(id) {
  setState({ toasts: state.toasts.filter((t) => t.id !== id) });
}

/** @param {"info"|"success"|"error"} [type] */
export function toast(message, type = "info", { duration = type === "error" ? 6500 : 3800, action } = {}) {
  const id = nextId++;
  setState({ toasts: [...state.toasts.slice(-3), { id, message: String(message), type, action }] });
  setTimeout(() => dismissToast(id), duration);
  return id;
}

function showNext() {
  if (!state.dialog && queue.length) setState({ dialog: queue.shift() });
}

/**
 * Abre um diálogo e espera a resposta.
 * Devolve o `value` do botão clicado; com `fields`, devolve { campo: valor }. Fechar devolve null.
 */
export function openDialog({ title, message, choices, fields }) {
  return new Promise((resolve) => {
    queue.push({ id: nextId++, title, message, choices, fields, resolve });
    showNext();
  });
}

export function closeDialog(result) {
  const { dialog } = state;
  if (!dialog) return;
  setState({ dialog: null });
  dialog.resolve(result);
  showNext();
}

export async function confirmDialog(title, { message, confirmLabel = "Confirmar", danger = false } = {}) {
  const answer = await openDialog({
    title,
    message,
    choices: [{ value: true, label: confirmLabel, tone: danger ? "danger" : "primary" }],
  });
  return answer === true;
}

export const notifyError = (message) => toast(message, "error");
