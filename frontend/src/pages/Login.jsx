import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Car, Phone, AlertCircle, ShieldCheck, ArrowLeft, Sparkles } from 'lucide-react'
import { authService } from '../services/api'
import { useAuthStore } from '../store/authStore'
import { toast } from '../store/toastStore'
import api from '../lib/axios'
import OtpFourBoxes from '../components/OtpFourBoxes'

const extractError = (err, fallback) => {
  const detail = err?.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map((e) => e.msg || JSON.stringify(e)).join(', ')
  return err?.message || fallback
}

export default function Login() {
  const [phone, setPhone] = useState('')
  const [otp, setOtp] = useState('')
  const [step, setStep] = useState('phone') // 'phone' | 'otp'
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [demoOtp, setDemoOtp] = useState(null)
  const [serverStatus, setServerStatus] = useState('checking')

  const navigate = useNavigate()
  const login = useAuthStore((state) => state.login)

  const checkServerStatus = async () => {
    setServerStatus('checking')
    try {
      const healthUrl = api.defaults.baseURL.replace(/\/api$/, '') + '/ping'
      await api.get(healthUrl, { baseURL: '', timeout: 45000 })
      setServerStatus('online')
    } catch {
      setServerStatus('offline')
    }
  }

  useEffect(() => {
    checkServerStatus()
  }, [])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  const normalizedDigits = phone.replace(/\D/g, '').slice(0, 10)

  const handleSendOtp = async (e) => {
    e?.preventDefault()
    setError('')
    if (normalizedDigits.length !== 10 || !'6789'.includes(normalizedDigits[0])) {
      setError('Enter a valid 10-digit Indian mobile number')
      return
    }

    setLoading(true)
    try {
      const res = await authService.sendOTP(normalizedDigits, 'login')
      setStep('otp')
      setOtp('')
      setCooldown(res.cooldown || 60)
      if (res.demo_mode && res.demo_otp) {
        setDemoOtp(res.demo_otp)
        toast.info(`Test OTP ready (SMS provider not yet connected): ${res.demo_otp}`, 'Demo OTP')
      } else {
        setDemoOtp(null)
        toast.success(`4-digit code sent to +91 ${normalizedDigits}`, 'OTP Sent')
      }
    } catch (err) {
      setError(extractError(err, 'Could not send OTP. Please try again.'))
    } finally {
      setLoading(false)
    }
  }

  const handleVerifyOtp = async (codeOverride) => {
    const code = (typeof codeOverride === 'string' ? codeOverride : otp).replace(/\D/g, '')
    setError('')
    if (code.length !== 4) {
      setError('Please enter all 4 digits of your OTP')
      return
    }

    setLoading(true)
    try {
      const data = await authService.verifyOTP(normalizedDigits, code)
      const role = data.user.role
      await login(data.access_token, data.user, data.refresh_token || null)
      toast.success(`Welcome back, ${data.user.name}!`, 'Signed in')
      if (role === 'rider') navigate('/rider')
      else if (role === 'driver') navigate('/driver')
      else if (role === 'admin') navigate('/admin')
      else navigate('/')
    } catch (err) {
      setError(extractError(err, 'Verification failed. Please try again.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-black py-12 px-4 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-primary-900/10 via-black to-black" />

      {/* Server Status Badge */}
      <div
        onClick={checkServerStatus}
        className={`absolute top-4 right-4 z-50 px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-all border ${
          serverStatus === 'online'
            ? 'bg-green-500/20 text-green-400 border-green-500/50 hover:bg-green-500/30'
            : serverStatus === 'offline'
              ? 'bg-red-500/20 text-red-400 border-red-500/50 hover:bg-red-500/30'
              : 'bg-yellow-500/20 text-yellow-400 border-yellow-500/50 animate-pulse'
        }`}
      >
        {serverStatus === 'online'
          ? '🟢 System Operational'
          : serverStatus === 'offline'
            ? '🔴 Server Offline (Tap to Retry)'
            : '🟡 Connecting to Server...'}
      </div>

      <div className="max-w-md w-full relative z-10">
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center justify-center mb-6 group">
            <div className="bg-primary-500 p-3 rounded-xl shadow-lg shadow-primary-500/20 group-hover:scale-105 transition-transform duration-300">
              <Car className="w-8 h-8 text-black" />
            </div>
            <span className="ml-3 text-2xl font-bold text-white tracking-tight">Voyago</span>
          </Link>
          <h2 className="text-3xl font-bold text-white mb-2">
            {step === 'phone' ? 'Welcome Back' : 'Verify Your Number'}
          </h2>
          <p className="text-gray-400">
            {step === 'phone'
              ? 'Sign in instantly with your mobile number'
              : `Enter the 4-digit code sent to +91 ${normalizedDigits}`}
          </p>
        </div>

        <div className="bg-dark-800/95 rounded-3xl shadow-2xl p-8 border border-dark-700 backdrop-blur-xl">
          {error && (
            <div className="mb-6 p-3.5 bg-red-900/20 border border-red-900/50 rounded-xl flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
              <p className="text-red-400 text-sm">{error}</p>
            </div>
          )}

          {demoOtp && step === 'otp' && (
            <div className="mb-5 rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-amber-200">
                <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  Test mode OTP (SMS credits not linked): <strong className="tracking-widest text-white">{demoOtp}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOtp(demoOtp)
                  setError('')
                }}
                className="text-[11px] font-bold text-amber-300 hover:text-white underline shrink-0"
              >
                Autofill
              </button>
            </div>
          )}

          {step === 'phone' ? (
            <form onSubmit={handleSendOtp} className="space-y-6">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Mobile Number
                </label>
                <div className="flex items-center rounded-xl bg-dark-900 border border-dark-600 focus-within:border-primary-500 transition-colors overflow-hidden">
                  <span className="px-3.5 py-3.5 text-sm font-bold text-gray-300 border-r border-dark-700 bg-dark-800/70 select-none">
                    +91
                  </span>
                  <div className="relative flex-1">
                    <Phone className="absolute left-3 top-3.5 w-4 h-4 text-gray-500" />
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={normalizedDigits}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      className="w-full bg-transparent pl-9 pr-4 py-3.5 text-white placeholder-gray-500 outline-none tracking-wider font-medium"
                      placeholder="9876543210"
                      required
                    />
                  </div>
                </div>
                <p className="mt-2 text-xs text-gray-500">
                  No password or email needed. We’ll verify with a 4-digit OTP.
                </p>
              </div>

              <button
                type="submit"
                disabled={loading || normalizedDigits.length !== 10}
                className="w-full btn-primary disabled:opacity-50 disabled:cursor-not-allowed text-lg py-3.5 rounded-xl font-bold"
              >
                {loading ? 'Sending OTP...' : 'Send 4-Digit OTP'}
              </button>
            </form>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                handleVerifyOtp()
              }}
              className="space-y-7"
            >
              <div className="flex items-center justify-center gap-2 text-xs text-emerald-400 font-semibold">
                <ShieldCheck className="w-4 h-4" />
                <span>4-Digit Verification Code</span>
              </div>

              <OtpFourBoxes
                value={otp}
                onChange={(val) => {
                  setOtp(val)
                  if (error) setError('')
                }}
                onComplete={(code) => handleVerifyOtp(code)}
                error={Boolean(error)}
                disabled={loading}
              />

              <button
                type="submit"
                disabled={loading || otp.length !== 4}
                className="w-full btn-primary disabled:opacity-50 disabled:cursor-not-allowed text-lg py-3.5 rounded-xl font-bold"
              >
                {loading ? 'Verifying...' : 'Verify & Sign In'}
              </button>

              <div className="flex items-center justify-between text-sm pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep('phone')
                    setOtp('')
                    setError('')
                    setDemoOtp(null)
                  }}
                  className="inline-flex items-center gap-1 text-gray-400 hover:text-white transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Change number
                </button>
                <button
                  type="button"
                  disabled={cooldown > 0 || loading}
                  onClick={handleSendOtp}
                  className="font-semibold text-primary-500 hover:text-primary-400 disabled:text-gray-500 disabled:cursor-not-allowed transition-colors"
                >
                  {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
                </button>
              </div>
            </form>
          )}

          <div className="mt-8 text-center">
            <p className="text-gray-400">
              New to Voyago?{' '}
              <Link to="/register" className="text-primary-500 hover:text-primary-400 font-bold transition-colors">
                Create account
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
