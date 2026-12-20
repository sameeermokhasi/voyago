import { AnimatePresence, motion } from 'motion/react'
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react'
import { useToastStore } from '../store/toastStore'

const VARIANT_STYLES = {
  success: {
    border: 'border-emerald-500/40',
    glow: 'shadow-emerald-500/15',
    bar: 'bg-emerald-400',
    iconWrap: 'bg-emerald-500/15 text-emerald-400',
    Icon: CheckCircle2,
  },
  error: {
    border: 'border-rose-500/40',
    glow: 'shadow-rose-500/15',
    bar: 'bg-rose-400',
    iconWrap: 'bg-rose-500/15 text-rose-400',
    Icon: XCircle,
  },
  warning: {
    border: 'border-amber-500/40',
    glow: 'shadow-amber-500/15',
    bar: 'bg-amber-400',
    iconWrap: 'bg-amber-500/15 text-amber-400',
    Icon: AlertTriangle,
  },
  info: {
    border: 'border-yellow-500/40',
    glow: 'shadow-yellow-500/15',
    bar: 'bg-yellow-400',
    iconWrap: 'bg-yellow-500/15 text-yellow-400',
    Icon: Info,
  },
}

export default function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts)
  const removeToast = useToastStore((s) => s.removeToast)

  return (
    <div
      className="fixed top-5 right-5 z-[120] flex flex-col gap-3 w-[calc(100vw-2.5rem)] max-w-sm pointer-events-none"
      aria-live="polite"
      aria-atomic="false"
    >
      <AnimatePresence mode="popLayout">
        {toasts.map((item) => {
          const style = VARIANT_STYLES[item.type] || VARIANT_STYLES.info
          const Icon = style.Icon
          return (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, x: 48, scale: 0.94 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 56, scale: 0.92 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className={`pointer-events-auto relative overflow-hidden rounded-2xl border ${style.border} bg-zinc-950/95 backdrop-blur-xl shadow-2xl ${style.glow} px-4 py-3.5`}
            >
              <div className="flex items-start gap-3">
                <div className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${style.iconWrap}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1 pr-2">
                  {item.title && (
                    <p className="text-sm font-semibold text-white tracking-tight">{item.title}</p>
                  )}
                  <p className="text-xs leading-relaxed text-zinc-300 mt-0.5 break-words">{item.message}</p>
                </div>
                <button
                  type="button"
                  onClick={() => removeToast(item.id)}
                  aria-label="Dismiss notification"
                  className="rounded-lg p-1 text-zinc-500 hover:bg-white/10 hover:text-white transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {item.duration > 0 && (
                <motion.div
                  initial={{ scaleX: 1 }}
                  animate={{ scaleX: 0 }}
                  transition={{ duration: item.duration / 1000, ease: 'linear' }}
                  style={{ transformOrigin: 'left center' }}
                  className={`absolute bottom-0 left-0 right-0 h-[2px] ${style.bar} opacity-75`}
                />
              )}
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
