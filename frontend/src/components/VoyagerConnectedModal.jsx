import { useEffect, useMemo } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Car, CheckCircle2, Sparkles, ShieldCheck, X } from 'lucide-react'

const MESSAGE_WORDS = ['connected', 'you', 'to', 'a', 'voyager', ',', 'hope', 'you', 'have', 'a', 'great', 'drive']

export default function VoyagerConnectedModal({ isOpen, driverInfo, onClose }) {
  const particles = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => {
        const angle = (i / 18) * Math.PI * 2
        const distance = 115 + (i % 3) * 32
        return {
          id: i,
          x: Math.cos(angle) * distance,
          y: Math.sin(angle) * distance,
          size: 4 + (i % 3) * 2,
          delay: 0.08 + (i % 5) * 0.04,
          color: i % 3 === 0 ? '#facc15' : i % 3 === 1 ? '#38bdf8' : '#34d399',
        }
      }),
    []
  )

  useEffect(() => {
    if (!isOpen) return
    const timer = setTimeout(() => {
      onClose?.()
    }, 9000)
    return () => clearTimeout(timer)
  }, [isOpen, onClose])

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="voyager-connected-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
          onClick={onClose}
        >
          {/* Ambient radial glow */}
          <motion.div
            initial={{ scale: 0.4, opacity: 0 }}
            animate={{ scale: 1.4, opacity: 0.45 }}
            exit={{ scale: 0.8, opacity: 0 }}
            transition={{ duration: 1.1, ease: 'easeOut' }}
            className="pointer-events-none absolute w-[520px] h-[520px] rounded-full bg-gradient-to-tr from-yellow-500/30 via-amber-400/20 to-emerald-400/25 blur-3xl"
          />

          <motion.div
            key="voyager-connected-card"
            initial={{ opacity: 0, scale: 0.72, y: 40, rotateX: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0, rotateX: 0 }}
            exit={{ opacity: 0, scale: 0.85, y: 24 }}
            transition={{ type: 'spring', stiffness: 280, damping: 22 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md overflow-hidden rounded-3xl border border-yellow-400/40 bg-gradient-to-b from-zinc-900 via-zinc-950 to-black p-7 text-center shadow-[0_0_80px_rgba(250,204,21,0.22)]"
          >
            {/* Shimmer sweep */}
            <motion.div
              initial={{ x: '-120%' }}
              animate={{ x: '220%' }}
              transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 2.2, ease: 'easeInOut' }}
              className="pointer-events-none absolute inset-y-0 w-24 -skew-x-12 bg-gradient-to-r from-transparent via-yellow-300/15 to-transparent"
            />

            <button
              type="button"
              onClick={onClose}
              aria-label="Close popup"
              className="absolute top-4 right-4 rounded-full p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Pulse rings + particle burst + emblem */}
            <div className="relative mx-auto mb-6 flex h-32 w-32 items-center justify-center">
              {[0, 0.35, 0.7].map((delay) => (
                <motion.span
                  key={delay}
                  initial={{ scale: 0.45, opacity: 0.85 }}
                  animate={{ scale: 2.05, opacity: 0 }}
                  transition={{ duration: 1.8, delay, repeat: Infinity, ease: 'easeOut' }}
                  className="pointer-events-none absolute h-20 w-20 rounded-full border-2 border-yellow-400/50"
                />
              ))}

              {particles.map((p) => (
                <motion.span
                  key={p.id}
                  initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
                  animate={{ x: p.x, y: p.y, scale: [0, 1.3, 0], opacity: [1, 1, 0] }}
                  transition={{ duration: 1.15, delay: p.delay, ease: 'easeOut' }}
                  style={{
                    width: p.size,
                    height: p.size,
                    backgroundColor: p.color,
                  }}
                  className="pointer-events-none absolute rounded-full"
                />
              ))}

              <motion.div
                initial={{ scale: 0, rotate: -160 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 320, damping: 18, delay: 0.1 }}
                className="relative z-10 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-yellow-400 via-amber-500 to-emerald-400 shadow-[0_0_40px_rgba(250,204,21,0.5)]"
              >
                <Car className="w-10 h-10 text-black" strokeWidth={2.4} />
              </motion.div>

              <motion.div
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.4, type: 'spring', stiffness: 400, damping: 18 }}
                className="absolute -bottom-0.5 right-4 z-20 flex h-8 w-8 items-center justify-center rounded-full border-2 border-zinc-950 bg-emerald-500 text-black shadow-lg"
              >
                <CheckCircle2 className="w-5 h-5" />
              </motion.div>
            </div>

            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-emerald-300 mb-3"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Voyager Matched
            </motion.div>

            {/* Exact requested animated text */}
            <h2 className="text-2xl sm:text-[26px] font-extrabold leading-snug tracking-tight mb-5">
              {MESSAGE_WORDS.map((word, idx) => (
                <motion.span
                  key={`${word}-${idx}`}
                  initial={{ opacity: 0, y: 18, filter: 'blur(8px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  transition={{ delay: 0.22 + idx * 0.065, duration: 0.42, ease: 'easeOut' }}
                  className={`inline-block ${word === ',' ? '-ml-1 mr-1.5' : 'mr-1.5'} ${
                    word === 'voyager'
                      ? 'bg-gradient-to-r from-yellow-300 via-amber-400 to-emerald-300 bg-clip-text text-transparent'
                      : 'text-white'
                  }`}
                >
                  {word}
                </motion.span>
              ))}
            </h2>

            {/* Driver details card */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.72, duration: 0.45 }}
              className="rounded-2xl border border-zinc-800 bg-white/[0.04] p-4 mb-5 text-left"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-wider text-zinc-400">Your Voyager</p>
                  <p className="text-lg font-bold text-white truncate">
                    {driverInfo?.driverName || 'Assigned Voyager'}
                  </p>
                  <p className="text-xs text-zinc-300 mt-0.5 truncate">
                    {driverInfo?.vehicle || 'Verified Vehicle'}
                  </p>
                </div>
                <div className="flex flex-col items-end shrink-0 gap-1">
                  {driverInfo?.vehicleType && (
                    <span className="rounded-full bg-yellow-400/15 border border-yellow-400/35 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-yellow-300">
                      {driverInfo.vehicleType}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Ride #{driverInfo?.rideId || '—'}
                  </span>
                </div>
              </div>
            </motion.div>

            <motion.button
              type="button"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.9 }}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={onClose}
              className="w-full rounded-xl bg-gradient-to-r from-yellow-400 to-amber-500 py-3 font-bold text-black shadow-lg shadow-yellow-500/20 hover:brightness-110 transition-all"
            >
              Track Live Ride
            </motion.button>

            {/* Auto-close progress bar */}
            <motion.div
              initial={{ scaleX: 1 }}
              animate={{ scaleX: 0 }}
              transition={{ duration: 9, ease: 'linear' }}
              style={{ transformOrigin: 'left center' }}
              className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-yellow-400 via-amber-400 to-emerald-400"
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
