import { useRef, useEffect } from 'react'
import { motion } from 'motion/react'

/**
 * Aesthetic 4-digit OTP input — strictly 4 numeric blocks with paste,
 * backspace navigation, golden active glow, and shake feedback on error.
 */
export default function OtpFourBoxes({
  value = '',
  onChange,
  onComplete,
  error = false,
  disabled = false,
  autoFocus = true,
}) {
  const inputRefs = useRef([])
  const digits = [0, 1, 2, 3].map((i) => value[i] || '')

  useEffect(() => {
    if (autoFocus && !disabled) {
      inputRefs.current[0]?.focus()
    }
  }, [autoFocus, disabled])

  const emit = (nextDigits) => {
    const joined = nextDigits.join('').slice(0, 4)
    onChange?.(joined)
    if (joined.length === 4 && /^\d{4}$/.test(joined)) {
      onComplete?.(joined)
    }
  }

  const handleDigitChange = (idx, raw) => {
    const cleaned = raw.replace(/\D/g, '')
    if (!cleaned) {
      const next = [...digits]
      next[idx] = ''
      emit(next)
      return
    }

    // Handle multi-digit typing / mobile autofill inside one box
    const next = [...digits]
    const chars = cleaned.slice(0, 4 - idx).split('')
    chars.forEach((ch, offset) => {
      if (idx + offset < 4) next[idx + offset] = ch
    })
    emit(next)

    const focusIdx = Math.min(idx + chars.length, 3)
    inputRefs.current[focusIdx]?.focus()
  }

  const handleKeyDown = (idx, e) => {
    if (e.key === 'Backspace') {
      if (digits[idx]) {
        const next = [...digits]
        next[idx] = ''
        emit(next)
      } else if (idx > 0) {
        inputRefs.current[idx - 1]?.focus()
        const next = [...digits]
        next[idx - 1] = ''
        emit(next)
      }
      e.preventDefault()
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      inputRefs.current[idx - 1]?.focus()
    } else if (e.key === 'ArrowRight' && idx < 3) {
      inputRefs.current[idx + 1]?.focus()
    }
  }

  const handlePaste = (e) => {
    e.preventDefault()
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 4)
    if (!pasted) return
    const next = [0, 1, 2, 3].map((i) => pasted[i] || '')
    emit(next)
    inputRefs.current[Math.min(pasted.length, 3)]?.focus()
  }

  return (
    <motion.div
      animate={error ? { x: [0, -8, 8, -6, 6, 0] } : { x: 0 }}
      transition={{ duration: 0.35 }}
      className="flex items-center justify-center gap-3.5 sm:gap-4"
      onPaste={handlePaste}
      role="group"
      aria-label="4-digit verification code"
    >
      {digits.map((digit, idx) => {
        const filled = Boolean(digit)
        return (
          <motion.div
            key={idx}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0, scale: filled ? 1.04 : 1 }}
            transition={{
              delay: idx * 0.05,
              type: 'spring',
              stiffness: 420,
              damping: 26,
            }}
            className="relative"
          >
            <input
              ref={(el) => {
                inputRefs.current[idx] = el
              }}
              type="text"
              inputMode="numeric"
              autoComplete={idx === 0 ? 'one-time-code' : 'off'}
              maxLength={4}
              value={digit}
              disabled={disabled}
              aria-label={`OTP digit ${idx + 1}`}
              onChange={(e) => handleDigitChange(idx, e.target.value)}
              onKeyDown={(e) => handleKeyDown(idx, e)}
              onFocus={(e) => e.target.select()}
              className={`h-16 w-14 sm:h-[72px] sm:w-[64px] rounded-2xl border-2 text-center text-3xl font-extrabold tracking-tight text-white outline-none transition-all duration-200 select-none ${
                error
                  ? 'border-rose-500/80 bg-rose-950/25 shadow-[0_0_24px_rgba(244,63,94,0.28)]'
                  : filled
                    ? 'border-yellow-400 bg-gradient-to-b from-yellow-400/15 to-zinc-950 shadow-[0_0_28px_rgba(250,204,21,0.3)]'
                    : 'border-zinc-700 bg-zinc-950/90 hover:border-zinc-500 focus:border-yellow-400 focus:shadow-[0_0_24px_rgba(250,204,21,0.25)]'
              } disabled:opacity-50`}
            />
            {filled && !error && (
              <motion.span
                layoutId={`otp-dot-${idx}`}
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="pointer-events-none absolute -bottom-1.5 left-1/2 h-1 w-6 -translate-x-1/2 rounded-full bg-yellow-400 shadow-[0_0_10px_rgba(250,204,21,0.9)]"
              />
            )}
          </motion.div>
        )
      })}
    </motion.div>
  )
}
