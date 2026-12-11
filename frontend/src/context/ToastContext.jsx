import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

const ToastContext = createContext(null);
const TOAST_DURATION_MS = 4000;

let nextId = 1;

function ToastItem({ toast, onDismiss }) {
  const timerRef = useRef(null);
  const remainingRef = useRef(TOAST_DURATION_MS);
  const startedAtRef = useRef(null);

  const startTimer = useCallback(
    (duration) => {
      startedAtRef.current = Date.now();
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        onDismiss(toast.id);
      }, duration);
    },
    [onDismiss, toast.id]
  );

  useEffect(() => {
    startTimer(remainingRef.current);
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [startTimer]);

  const pauseTimer = () => {
    if (timerRef.current === null) {
      return;
    }
    clearTimeout(timerRef.current);
    timerRef.current = null;
    const elapsed = Date.now() - startedAtRef.current;
    remainingRef.current = Math.max(0, remainingRef.current - elapsed);
  };

  const resumeTimer = () => {
    if (timerRef.current !== null || remainingRef.current <= 0) {
      return;
    }
    startTimer(remainingRef.current);
  };

  return (
    <button
      type="button"
      onClick={() => onDismiss(toast.id)}
      onMouseEnter={pauseTimer}
      onMouseLeave={resumeTimer}
      title="Dismiss notification"
      className="block rounded-md bg-slate-900 px-4 py-2 text-left text-sm text-white shadow-lg"
    >
      {toast.message}
    </button>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismissToast = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback((message, variant = "info") => {
    const id = nextId++;
    setToasts((current) => {
      const duplicate = current.some(
        (toast) => toast.message === message && toast.variant === variant
      );
      return duplicate ? current : [...current, { id, message, variant }];
    });
    return id;
  }, []);

  const value = useMemo(
    () => ({ toasts, showToast, dismissToast }),
    [toasts, showToast, dismissToast]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fixed bottom-4 right-4 z-50 space-y-2" aria-live="polite">
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={dismissToast} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
}
