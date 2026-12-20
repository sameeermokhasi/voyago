import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Car, User, Phone, AlertCircle, Calendar, CreditCard, MapPin, ShieldCheck, ArrowLeft, Sparkles,
} from 'lucide-react'
import { authService } from '../services/api'
import { useAuthStore } from '../store/authStore'
import { toast } from '../store/toastStore'
import OtpFourBoxes from '../components/OtpFourBoxes'

const extractError = (err, fallback) => {
  const detail = err?.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map((e) => e.msg || JSON.stringify(e)).join(', ')
  return err?.message || fallback
}

const CITIES = ['Bangalore', 'Goa', 'Hubli', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Kolkata', 'Mysuru', 'Mangaluru']

export default function Register() {
  const [formData, setFormData] = useState({
    role: 'rider',
    // Rider fields: full name, age, phone
    name: '',
    age: '',
    phone: '',
    // Driver extra fields: vehicle type, city, car num, licence num
    vehicle_type: 'economy',
    city: '',
    vehicle_plate: '',
    license_number: '',
  })
  const [step, setStep] = useState('details') // 'details' | 'otp'
  const [otp, setOtp] = useState('')
  const [demoOtp, setDemoOtp] = useState(null)
  const [cooldown, setCooldown] = useState(0)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const navigate = useNavigate()
  const login = useAuthStore((state) => state.login)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  const normalizedDigits = formData.phone.replace(/\D/g, '').slice(0, 10)

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({
      ...prev,
      [name]:
        name === 'vehicle_plate' || name === 'license_number'
          ? value.toUpperCase()
          : name === 'phone'
            ? value.replace(/\D/g, '').slice(0, 10)
            : value,
    }))
    if (error) setError('')
  }

  const validateDetails = () => {
    if (formData.name.trim().length < 2) return 'Please enter your full name.'
    if (normalizedDigits.length !== 10 || !'6789'.includes(normalizedDigits[0])) {
      return 'Enter a valid 10-digit Indian mobile number.'
    }
    if (formData.role === 'rider') {
      const ageNum = Number(formData.age)
      if (!Number.isInteger(ageNum) || ageNum < 18 || ageNum > 100) {
        return 'Age must be between 18 and 100.'
      }
    } else {
      if (!formData.city) return 'Please select your city.'
      if (formData.vehicle_plate.trim().length < 4) return 'Please enter your car number.'
      if (formData.license_number.trim().length < 4) return 'Please enter your licence number.'
    }
    return null
  }

  const handleSendOtp = async (e) => {
    e?.preventDefault()
    const validationErr = validateDetails()
    if (validationErr) {
      setError(validationErr)
      return
    }

    setError('')
    setLoading(true)
    try {
      const purpose = formData.role === 'driver' ? 'register_driver' : 'register_rider'
      const res = await authService.sendOTP(normalizedDigits, purpose)
      setStep('otp')
      setOtp('')
      setCooldown(res.cooldown || 60)
      if (res.demo_mode && res.demo_otp) {
        setDemoOtp(res.demo_otp)
        toast.info(`Test OTP ready (SMS provider not yet connected): ${res.demo_otp}`, 'Demo OTP')
      } else {
        setDemoOtp(null)
        toast.success(`4-digit OTP sent to +91 ${normalizedDigits}`, 'Verify Phone')
      }
    } catch (err) {
      setError(extractError(err, 'Failed to send OTP. Please try again.'))
    } finally {
      setLoading(false)
    }
  }

  const handleVerifyAndRegister = async (codeOverride) => {
    const code = (typeof codeOverride === 'string' ? codeOverride : otp).replace(/\D/g, '')
    setError('')
    if (code.length !== 4) {
      setError('Please enter all 4 digits of your OTP.')
      return
    }

    setLoading(true)
    try {
      let data
      if (formData.role === 'driver') {
        data = await authService.registerDriver({
          name: formData.name.trim(),
          phone: normalizedDigits,
          otp: code,
          vehicle_type: formData.vehicle_type,
          city: formData.city,
          vehicle_plate: formData.vehicle_plate.trim(),
          license_number: formData.license_number.trim(),
        })
      } else {
        data = await authService.registerRider({
          name: formData.name.trim(),
          age: Number(formData.age),
          phone: normalizedDigits,
          otp: code,
        })
      }

      await login(data.access_token, data.user, data.refresh_token || null)
      toast.success(`Welcome to Voyago, ${data.user.name}!`, 'Account Verified')
      navigate(data.user.role === 'driver' ? '/driver' : '/rider')
    } catch (err) {
      setError(extractError(err, 'Registration failed. Please try again.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-black py-12 px-4 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-primary-900/10 via-black to-black" />

      <div className="max-w-md w-full relative z-10">
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center justify-center mb-6 group">
            <div className="bg-primary-500 p-3 rounded-xl shadow-lg shadow-primary-500/20 group-hover:scale-105 transition-transform duration-300">
              <Car className="w-8 h-8 text-black" />
            </div>
            <span className="ml-3 text-2xl font-bold text-white tracking-tight">Voyago</span>
          </Link>
          <h2 className="text-3xl font-bold text-white mb-2">
            {step === 'details' ? 'Create Account' : 'Confirm Phone Number'}
          </h2>
          <p className="text-gray-400">
            {step === 'details'
              ? 'Phone verified — no password or email required'
              : `Enter the 4-digit OTP sent to +91 ${normalizedDigits}`}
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

          {step === 'details' ? (
            <form onSubmit={handleSendOtp} className="space-y-5">
              {/* Role Selection */}
              <div className="grid grid-cols-2 gap-3 p-1 bg-dark-900 rounded-xl border border-dark-700">
                <button
                  type="button"
                  onClick={() => setFormData((p) => ({ ...p, role: 'rider' }))}
                  className={`py-2.5 px-4 rounded-lg font-bold transition-all ${
                    formData.role === 'rider'
                      ? 'bg-primary-500 text-black shadow-lg'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  Rider
                </button>
                <button
                  type="button"
                  onClick={() => setFormData((p) => ({ ...p, role: 'driver' }))}
                  className={`py-2.5 px-4 rounded-lg font-bold transition-all ${
                    formData.role === 'driver'
                      ? 'bg-primary-500 text-black shadow-lg'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  Driver
                </button>
              </div>

              {formData.role === 'driver' && (
                <div className="space-y-4 p-4 bg-dark-900/60 rounded-2xl border border-dark-600">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-primary-400">
                    Vehicle & Licence Details
                  </h3>

                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1.5">Vehicle Type</label>
                    <select
                      name="vehicle_type"
                      value={formData.vehicle_type}
                      onChange={handleChange}
                      className="input-field bg-dark-800 border-dark-600 focus:border-primary-500 w-full"
                    >
                      <option value="economy">Economy (4 Seater)</option>
                      <option value="suv">SUV (6-7 Seater)</option>
                      <option value="luxury">Luxury (Premium)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1.5">City</label>
                    <div className="relative">
                      <MapPin className="absolute left-3 top-3.5 w-4 h-4 text-gray-500 pointer-events-none" />
                      <select
                        name="city"
                        value={formData.city}
                        onChange={handleChange}
                        className="input-field pl-9 bg-dark-800 border-dark-600 focus:border-primary-500 w-full"
                        required
                      >
                        <option value="">Select City</option>
                        {CITIES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1.5">
                      Car Number
                    </label>
                    <div className="relative">
                      <Car className="absolute left-3 top-3.5 w-4 h-4 text-gray-500" />
                      <input
                        type="text"
                        name="vehicle_plate"
                        value={formData.vehicle_plate}
                        onChange={handleChange}
                        className="input-field pl-9 bg-dark-800 border-dark-600 focus:border-primary-500 uppercase"
                        placeholder="e.g., KA01AB1234"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1.5">
                      Licence Number
                    </label>
                    <div className="relative">
                      <CreditCard className="absolute left-3 top-3.5 w-4 h-4 text-gray-500" />
                      <input
                        type="text"
                        name="license_number"
                        value={formData.license_number}
                        onChange={handleChange}
                        className="input-field pl-9 bg-dark-800 border-dark-600 focus:border-primary-500 uppercase"
                        placeholder="e.g., KA0120200012345"
                        required
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1.5">Full Name</label>
                <div className="relative">
                  <User className="absolute left-3 top-3.5 w-4 h-4 text-gray-500" />
                  <input
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    className="input-field pl-9 bg-dark-900 border-dark-600 focus:border-primary-500"
                    placeholder="Enter your full name"
                    required
                  />
                </div>
              </div>

              {formData.role === 'rider' && (
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Age</label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-3.5 w-4 h-4 text-gray-500" />
                    <input
                      type="number"
                      name="age"
                      min={18}
                      max={100}
                      value={formData.age}
                      onChange={handleChange}
                      className="input-field pl-9 bg-dark-900 border-dark-600 focus:border-primary-500"
                      placeholder="Enter your age (18+)"
                      required
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1.5">Phone Number</label>
                <div className="flex items-center rounded-xl bg-dark-900 border border-dark-600 focus-within:border-primary-500 transition-colors overflow-hidden">
                  <span className="px-3.5 py-3 text-sm font-bold text-gray-300 border-r border-dark-700 bg-dark-800/70 select-none">
                    +91
                  </span>
                  <div className="relative flex-1">
                    <Phone className="absolute left-3 top-3.5 w-4 h-4 text-gray-500" />
                    <input
                      type="tel"
                      name="phone"
                      inputMode="numeric"
                      maxLength={10}
                      value={normalizedDigits}
                      onChange={handleChange}
                      className="w-full bg-transparent pl-9 pr-4 py-3 text-white placeholder-gray-500 outline-none tracking-wider font-medium"
                      placeholder="9876543210"
                      required
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full btn-primary disabled:opacity-50 disabled:cursor-not-allowed text-lg py-3.5 rounded-xl font-bold"
              >
                {loading ? 'Sending OTP...' : 'Send 4-Digit OTP'}
              </button>

              <p className="text-[11px] text-center text-gray-500">
                By continuing, you agree to Voyago’s{' '}
                <Link to="/terms" className="text-primary-400 hover:underline">Terms</Link> &amp;{' '}
                <Link to="/policy" className="text-primary-400 hover:underline">Privacy Policy</Link>.
              </p>
            </form>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                handleVerifyAndRegister()
              }}
              className="space-y-7"
            >
              <div className="flex items-center justify-center gap-2 text-xs text-emerald-400 font-semibold">
                <ShieldCheck className="w-4 h-4" />
                <span>Confirm your phone with 4-digit OTP</span>
              </div>

              <OtpFourBoxes
                value={otp}
                onChange={(val) => {
                  setOtp(val)
                  if (error) setError('')
                }}
                onComplete={(code) => handleVerifyAndRegister(code)}
                error={Boolean(error)}
                disabled={loading}
              />

              <button
                type="submit"
                disabled={loading || otp.length !== 4}
                className="w-full btn-primary disabled:opacity-50 disabled:cursor-not-allowed text-lg py-3.5 rounded-xl font-bold"
              >
                {loading
                  ? 'Verifying...'
                  : formData.role === 'driver'
                    ? 'Verify & Create Driver Account'
                    : 'Verify & Create Account'}
              </button>

              <div className="flex items-center justify-between text-sm pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setStep('details')
                    setOtp('')
                    setError('')
                    setDemoOtp(null)
                  }}
                  className="inline-flex items-center gap-1 text-gray-400 hover:text-white transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Edit details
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
              Already have an account?{' '}
              <Link to="/login" className="text-primary-500 hover:text-primary-400 font-bold transition-colors">
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
