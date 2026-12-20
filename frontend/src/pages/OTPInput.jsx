import { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { Shield, ArrowLeft } from 'lucide-react'
import { authService } from '../services/api'
import { useAuthStore } from '../store/authStore'
import { toast } from '../store/toastStore'
import OtpFourBoxes from '../components/OtpFourBoxes'

export default function OTPInput() {
  const [otp, setOtp] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [cooldown, setCooldown] = useState(60)
  const [phone, setPhone] = useState('')

  const navigate = useNavigate()
  const location = useLocation()
  const login = useAuthStore((state) => state.login)

  useEffect(() => {
    if (location.state?.phone) {
      setPhone(location.state.phone)
    } else {
      navigate('/login')
    }
  }, [location, navigate])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  const handleSubmit = async (codeOverride) => {
    const code = (typeof codeOverride === 'string' ? codeOverride : otp).replace(/\D/g, '')
    setError('')
    if (code.length !== 4) {
      setError('Please enter a valid 4-digit code')
      return
    }

    setLoading(true)
    try {
      const data = await authService.verifyOTP(phone, code)
      await login(data.access_token, data.user, data.refresh_token || null)
      const role = data.user.role
      if (role === 'rider') navigate('/rider')
      else if (role === 'driver') navigate('/driver')
      else if (role === 'admin') navigate('/admin')
      else navigate('/')
    } catch (err) {
      setError(err.response?.data?.detail || 'Verification failed')
    } finally {
      setLoading(false)
    }
  }

  const handleResend = async () => {
    if (!phone || cooldown > 0) return
    setError('')
    try {
      const res = await authService.sendOTP(phone, 'login')
      setCooldown(res.cooldown || 60)
      toast.success('Fresh 4-digit OTP sent.', 'OTP Resent')
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not resend OTP')
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-black py-12 px-4 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-primary-900/10 via-black to-black" />

      <div className="max-w-md w-full relative z-10">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center mb-6">
            <div className="bg-primary-500 p-3 rounded-xl shadow-lg shadow-primary-500/20">
              <Shield className="w-8 h-8 text-black" />
            </div>
          </div>
          <h2 className="text-3xl font-bold text-white mb-2">Verify Phone Number</h2>
          <p className="text-gray-400">Enter the 4-digit code sent to</p>
          <p className="text-primary-400 text-sm font-semibold mt-1">{phone}</p>
        </div>

        <div className="bg-dark-800/95 rounded-3xl shadow-2xl p-8 border border-dark-700 backdrop-blur-xl">
          {error && (
            <div className="mb-6 p-3.5 bg-red-900/20 border border-red-900/50 rounded-xl text-center">
              <p className="text-red-400 text-sm">{error}</p>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault()
              handleSubmit()
            }}
            className="space-y-7"
          >
            <OtpFourBoxes
              value={otp}
              onChange={(val) => {
                setOtp(val)
                if (error) setError('')
              }}
              onComplete={(code) => handleSubmit(code)}
              error={Boolean(error)}
              disabled={loading}
            />

            <button
              type="submit"
              disabled={loading || otp.length !== 4}
              className="w-full btn-primary disabled:opacity-50 disabled:cursor-not-allowed text-lg py-3.5 rounded-xl font-bold"
            >
              {loading ? 'Verifying...' : 'Verify Code'}
            </button>
          </form>

          <div className="mt-8 flex items-center justify-between text-sm">
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="inline-flex items-center gap-1 text-gray-400 hover:text-white"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <button
              type="button"
              disabled={cooldown > 0}
              onClick={handleResend}
              className="text-primary-500 hover:text-primary-400 font-bold disabled:text-gray-500"
            >
              {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
