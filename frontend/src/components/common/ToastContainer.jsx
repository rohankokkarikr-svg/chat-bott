import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useUiStore } from '../../store/useUiStore';

const TONE_MAP = {
  success: {
    icon: CheckCircle2,
    classes:
      'border-emerald-200 dark:border-emerald-500/30 bg-white dark:bg-[#14161e] text-emerald-700 dark:text-emerald-300',
  },
  error: {
    icon: AlertCircle,
    classes:
      'border-red-200 dark:border-red-500/30 bg-white dark:bg-[#14161e] text-red-700 dark:text-red-300',
  },
  info: {
    icon: Info,
    classes:
      'border-neutral-200 dark:border-neutral-700/80 bg-white dark:bg-[#14161e] text-neutral-800 dark:text-neutral-200',
  },
};

export default function ToastContainer() {
  const toasts = useUiStore((s) => s.toasts);
  const dismissToast = useUiStore((s) => s.dismissToast);

  if (!toasts || toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-full max-w-xs flex-col gap-2 sm:bottom-5 sm:right-5"
    >
      {toasts.map((toast) => {
        const tone = TONE_MAP[toast.type] || TONE_MAP.info;
        const Icon = tone.icon;

        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 shadow-lg animate-nexa-fade-up ${tone.classes}`}
          >
            <Icon size={16} className="mt-0.5 shrink-0" />
            <p className="min-w-0 flex-1 text-xs font-medium leading-relaxed text-neutral-800 dark:text-neutral-100">
              {toast.message}
            </p>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="shrink-0 rounded-md p-0.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200 transition"
            >
              <X size={13} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
