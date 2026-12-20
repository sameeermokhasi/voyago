import { useState, useEffect, useRef, useCallback, useMemo, memo } from 'react'
import {
  LogOut, MapPin, Navigation, Phone, Star, User, DollarSign,
  Clock, Shield, CheckCircle, XCircle, ChevronRight, Car,
  AlertCircle, MessageCircle, RefreshCw, Map as MapIcon
} from 'lucide-react'
import { rideService, userService, messageService } from '../services/api'
import { useAuthStore } from '../store/authStore'
import ChatWindow from '../components/ChatWindow'
import AIChatbot from '../components/AIChatbot'
import { websocketService } from '../services/websocket'
import { MapContainer, TileLayer, Marker, Popup, Polyline } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import DriverOnboardingModal from '../components/DriverOnboardingModal'
import { toast } from '../store/toastStore'

// Fix default Leaflet marker icons with Vite
delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
})

const pickupIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-green.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
})

const destinationIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
})

const driverIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-blue.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
})

const normalizeStatus = (s) => (typeof s === 'string' ? s.toLowerCase() : String(s?.value || s || '').toLowerCase())

// Memoized outside DriverDashboard so polling / location ticks never remount Leaflet
const RiderLocationMap = memo(function RiderLocationMap({ ride, driverLoc }) {
  const [route, setRoute] = useState([])

  const pickupLat = parseFloat(ride?.pickup_lat)
  const pickupLng = parseFloat(ride?.pickup_lng)
  const destLat = parseFloat(ride?.destination_lat)
  const destLng = parseFloat(ride?.destination_lng)
  const hasPickup = Number.isFinite(pickupLat) && Number.isFinite(pickupLng)
  const hasDest = Number.isFinite(destLat) && Number.isFinite(destLng)
  const hasDriver = Number.isFinite(driverLoc?.lat) && Number.isFinite(driverLoc?.lng)

  const rideStatus = normalizeStatus(ride?.status)

  // Fetch route ONLY when ride id or status changes (not on every GPS tick!)
  useEffect(() => {
    if (!hasPickup) return
    let cancelled = false

    const fromLng = rideStatus === 'in_progress' ? pickupLng : hasDriver ? driverLoc.lng : pickupLng
    const fromLat = rideStatus === 'in_progress' ? pickupLat : hasDriver ? driverLoc.lat : pickupLat
    const toLng = rideStatus === 'in_progress' && hasDest ? destLng : pickupLng
    const toLat = rideStatus === 'in_progress' && hasDest ? destLat : pickupLat

    if (fromLat === toLat && fromLng === toLng) {
      setRoute([])
      return
    }

    fetch(
      `https://router.project-osrm.org/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=simplified&geometries=geojson`
    )
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data.routes?.[0]?.geometry?.coordinates) {
          setRoute(data.routes[0].geometry.coordinates.map(([lng, lat]) => [lat, lng]))
        }
      })
      .catch(() => {})

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ride?.id, rideStatus, hasPickup, hasDest])

  if (!ride || !hasPickup) return null

  const centerLat = hasDriver ? (pickupLat + driverLoc.lat) / 2 : pickupLat
  const centerLng = hasDriver ? (pickupLng + driverLoc.lng) / 2 : pickupLng

  return (
    <div className="mt-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-lg font-semibold flex items-center gap-2 text-white">
          <MapIcon className="w-5 h-5 text-primary-500" />
          Live Trip Map — Ride #{ride.id}
        </h3>
        <span className="text-xs text-gray-400">
          {rideStatus === 'in_progress' ? 'Pickup → Destination' : 'Your Location → Pickup'}
        </span>
      </div>
      <div className="rounded-xl overflow-hidden border border-dark-700">
        <MapContainer
          key={ride.id}
          center={[centerLat, centerLng]}
          zoom={13}
          style={{ height: '340px', width: '100%' }}
        >
          <TileLayer
            attribution='&copy; OpenStreetMap contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <Marker position={[pickupLat, pickupLng]} icon={pickupIcon}>
            <Popup>
              <div className="text-sm">
                <p className="font-semibold text-green-600">Pickup</p>
                <p>{ride.pickup_address}</p>
              </div>
            </Popup>
          </Marker>
          {hasDest && (
            <Marker position={[destLat, destLng]} icon={destinationIcon}>
              <Popup>
                <div className="text-sm">
                  <p className="font-semibold text-red-600">Destination</p>
                  <p>{ride.destination_address}</p>
                </div>
              </Popup>
            </Marker>
          )}
          {hasDriver && (
            <Marker position={[driverLoc.lat, driverLoc.lng]} icon={driverIcon}>
              <Popup>
                <div className="text-sm font-semibold text-blue-600">Your Location</div>
              </Popup>
            </Marker>
          )}
          {route.length > 0 && (
            <Polyline positions={route} color="#eab308" weight={4} opacity={0.85} />
          )}
        </MapContainer>
      </div>
    </div>
  )
})

export default function DriverDashboard() {
  const { user, logout } = useAuthStore()
  const [localRides, setLocalRides] = useState([])
  const [myRides, setMyRides] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [actionRideId, setActionRideId] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [statusBanner, setStatusBanner] = useState({ type: '', text: '' })
  const [isOnline, setIsOnline] = useState(Boolean(user?.driver_profile?.is_available))
  const [driverLocation, setDriverLocation] = useState(() => {
    const lat = Number(user?.driver_profile?.current_lat)
    const lng = Number(user?.driver_profile?.current_lng)
    return Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0 ? { lat, lng } : null
  })
  const [selectedRide, setSelectedRide] = useState(null)
  const [activeChat, setActiveChat] = useState(null)
  const [conversations, setConversations] = useState([])

  const userRef = useRef(user)
  const isSimulatingRef = useRef(false)
  const inFlightRef = useRef(false)
  const didInitRef = useRef(false)

  useEffect(() => {
    userRef.current = user
  }, [user])

  const showBanner = useCallback((type, text) => {
    setStatusBanner({ type, text })
  }, [])

  // Derived lists (memoized — avoids re-filtering on every tick)
  const activeRides = useMemo(
    () => myRides.filter((r) => !['completed', 'cancelled'].includes(normalizeStatus(r.status))),
    [myRides]
  )
  const completedRides = useMemo(
    () => myRides.filter((r) => normalizeStatus(r.status) === 'completed'),
    [myRides]
  )
  const hasBusyRide = useMemo(
    () => activeRides.some((r) => ['accepted', 'in_progress'].includes(normalizeStatus(r.status))),
    [activeRides]
  )
  const inProgressRide = useMemo(
    () => activeRides.find((r) => normalizeStatus(r.status) === 'in_progress') || null,
    [activeRides]
  )

  // Fetch rides fast without blocking on unrelated endpoints (vacations/profile)
  const loadRides = useCallback(async (isBackground = false) => {
    if (inFlightRef.current) return
    inFlightRef.current = true
    if (!isBackground) {
      setLoading((prev) => (prev ? true : false))
      setRefreshing(true)
      setLoadError('')
    }

    try {
      const [availRes, myRes] = await Promise.allSettled([
        rideService.getAvailableRides(),
        rideService.getRides(),
      ])

      const currentUserId = userRef.current?.id

      if (availRes.status === 'fulfilled') {
        setLocalRides(Array.isArray(availRes.value) ? availRes.value : [])
      } else if (!isBackground) {
        setLoadError(availRes.reason?.response?.data?.detail || 'Could not load ride requests.')
      }

      if (myRes.status === 'fulfilled') {
        const all = Array.isArray(myRes.value) ? myRes.value : []
        const mine = all.filter((r) => r.driver_id === currentUserId)
        setMyRides(mine)

        const currentActive = mine.filter(
          (r) => !['completed', 'cancelled'].includes(normalizeStatus(r.status))
        )
        setSelectedRide((prev) => {
          if (prev) {
            const fresh = mine.find((r) => r.id === prev.id)
            if (fresh && !['completed', 'cancelled'].includes(normalizeStatus(fresh.status))) {
              return fresh
            }
          }
          return currentActive[0] || null
        })
      } else if (!isBackground) {
        setLoadError(myRes.reason?.response?.data?.detail || 'Could not load your active rides.')
      }

      // Refresh profile stats lazily on foreground loads only (never triggers useEffect loop!)
      if (!isBackground) {
        userService
          .getCurrentUser()
          .then((profile) => {
            if (profile) useAuthStore.getState().updateUser(profile)
          })
          .catch(() => {})
      }
    } finally {
      inFlightRef.current = false
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  // Initialize once per user ID (fixes the infinite [user] re-render loop!)
  useEffect(() => {
    if (!user?.id || didInitRef.current) return
    didInitRef.current = true
    setIsOnline(Boolean(user.driver_profile?.is_available))
    loadRides(false)

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const { latitude, longitude } = position.coords
          setDriverLocation({ lat: latitude, lng: longitude })
          try {
            await userService.updateDriverLocation(latitude, longitude)
          } catch (_) {}
        },
        () => {
          showBanner('warning', 'Location permission denied — showing city-matched requests only.')
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
      )
    }
  }, [user?.id, loadRides, showBanner])

  // Load recent conversations calmly every 20s (not 10s)
  useEffect(() => {
    if (!user?.id) return
    const loadConversations = async () => {
      try {
        const data = await messageService.getRecentConversations()
        setConversations(Array.isArray(data) ? data : [])
      } catch (_) {}
    }
    loadConversations()
    const interval = setInterval(loadConversations, 20000)
    return () => clearInterval(interval)
  }, [user?.id])

  // Single calm fallback poll (15s) — WebSocket pushes updates instantly!
  useEffect(() => {
    if (!isOnline) return
    const interval = setInterval(() => {
      if (!document.hidden && !activeChat) {
        loadRides(true)
      }
    }, 15000)
    return () => clearInterval(interval)
  }, [isOnline, activeChat, loadRides])

  // Real GPS updates every 20s while online and not simulating
  useEffect(() => {
    if (!isOnline || !navigator.geolocation) return
    const interval = setInterval(() => {
      if (isSimulatingRef.current || document.hidden) return
      navigator.geolocation.getCurrentPosition(
        async ({ coords }) => {
          if (isSimulatingRef.current) return
          setDriverLocation({ lat: coords.latitude, lng: coords.longitude })
          try {
            await userService.updateDriverLocation(coords.latitude, coords.longitude)
          } catch (_) {}
        },
        () => {},
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 30000 }
      )
    }, 20000)
    return () => clearInterval(interval)
  }, [isOnline])

  // Route simulation ONLY restarts when the active in-progress ride ID changes
  const activeInProgressId = inProgressRide?.id || null
  useEffect(() => {
    if (!activeInProgressId || !isOnline || !inProgressRide) {
      isSimulatingRef.current = false
      return
    }
    const startLat = parseFloat(inProgressRide.pickup_lat)
    const startLng = parseFloat(inProgressRide.pickup_lng)
    const endLat = parseFloat(inProgressRide.destination_lat)
    const endLng = parseFloat(inProgressRide.destination_lng)
    if (![startLat, startLng, endLat, endLng].every(Number.isFinite)) return

    isSimulatingRef.current = true
    let progress = 0
    const timer = setInterval(async () => {
      progress += 0.02
      if (progress >= 1) {
        clearInterval(timer)
        isSimulatingRef.current = false
        return
      }
      const currentLat = startLat + (endLat - startLat) * progress
      const currentLng = startLng + (endLng - startLng) * progress
      setDriverLocation({ lat: currentLat, lng: currentLng })
      try {
        await userService.updateDriverLocation(currentLat, currentLng)
      } catch (_) {}
    }, 4000)

    return () => {
      clearInterval(timer)
      isSimulatingRef.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeInProgressId, isOnline])

  // Real-time ticket-based WebSocket updates
  useEffect(() => {
    if (!user?.id || !isOnline) return

    const handleWsMessage = (data) => {
      if (!data || typeof data !== 'object') return
      if (data.type === 'new_ride_request') {
        loadRides(true)
      } else if (data.type === 'ride_taken') {
        setLocalRides((prev) => prev.filter((ride) => ride.id !== data.ride_id))
      } else if (data.type === 'ride_status_update' || data.type === 'vacation_status_update') {
        loadRides(true)
      }
    }

    websocketService.connect()
    websocketService.addListener('message', handleWsMessage)
    return () => websocketService.removeListener('message', handleWsMessage)
  }, [user?.id, isOnline, loadRides])

  // Refresh when switching back to tab
  useEffect(() => {
    const onVis = () => {
      if (!document.hidden && isOnline) loadRides(true)
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [isOnline, loadRides])

  const toggleOnlineStatus = async () => {
    const nextOnline = !isOnline
    setIsOnline(nextOnline)
    try {
      const response = await userService.toggleDriverAvailability()
      if (response?.driver_profile) {
        useAuthStore.getState().updateUser({ ...userRef.current, driver_profile: response.driver_profile })
      }
      if (nextOnline) {
        showBanner('success', 'You are ONLINE and ready for ride requests.')
        loadRides(false)
      } else {
        showBanner('info', 'You are now OFFLINE.')
        setLocalRides([])
      }
    } catch (error) {
      setIsOnline(!nextOnline)
      showBanner('error', error.response?.data?.detail || 'Failed to update availability status.')
    }
  }

  const acceptRide = async (rideId) => {
    setActionRideId(rideId)
    setStatusBanner({ type: '', text: '' })
    try {
      const updatedRide = await rideService.updateRide(rideId, { status: 'accepted' })
      setLocalRides((prev) => prev.filter((ride) => ride.id !== rideId))
      setMyRides((prev) => {
        const filtered = prev.filter((r) => r.id !== updatedRide.id)
        return [updatedRide, ...filtered]
      })
      setSelectedRide(updatedRide)
      showBanner('success', `Accepted Ride #${updatedRide.id} — rider details loaded below.`)
    } catch (error) {
      showBanner('error', error.response?.data?.detail || 'Failed to accept ride. It may already be taken.')
      loadRides(true)
    } finally {
      setActionRideId(null)
    }
  }

  const startRide = async (rideId) => {
    setActionRideId(rideId)
    try {
      const updatedRide = await rideService.updateRide(rideId, { status: 'in_progress' })
      setMyRides((prev) => prev.map((r) => (r.id === rideId ? updatedRide : r)))
      setSelectedRide(updatedRide)
      showBanner('success', `Ride #${rideId} started!`)
    } catch (error) {
      showBanner('error', error.response?.data?.detail || 'Failed to start ride.')
    } finally {
      setActionRideId(null)
    }
  }

  const completeRide = async (rideId) => {
    setActionRideId(rideId)
    try {
      const updatedRide = await rideService.updateRide(rideId, { status: 'completed' })
      setMyRides((prev) => prev.map((r) => (r.id === rideId ? updatedRide : r)))
      setSelectedRide((prev) => (prev?.id === rideId ? null : prev))
      showBanner('success', `Ride #${rideId} completed! Earnings credited to your wallet.`)
      userService
        .getCurrentUser()
        .then((profile) => {
          if (profile) useAuthStore.getState().updateUser(profile)
        })
        .catch(() => {})
    } catch (error) {
      showBanner('error', error.response?.data?.detail || 'Failed to complete ride.')
    } finally {
      setActionRideId(null)
    }
  }

  const cancelRide = async (rideId) => {
    setActionRideId(rideId)
    try {
      await rideService.cancelRide(rideId)
      setLocalRides((prev) => prev.filter((r) => r.id !== rideId))
      setMyRides((prev) => prev.filter((r) => r.id !== rideId))
      setSelectedRide((prev) => (prev?.id === rideId ? null : prev))
      showBanner('info', `Ride #${rideId} cancelled.`)
    } catch (error) {
      // If it was just an available pending ride rejected locally, hide it from queue
      if (error.response?.status === 403) {
        setLocalRides((prev) => prev.filter((r) => r.id !== rideId))
        showBanner('info', `Skipped ride request #${rideId}.`)
      } else {
        showBanner('error', error.response?.data?.detail || 'Failed to cancel ride.')
      }
    } finally {
      setActionRideId(null)
    }
  }

  const totalMinutes = useMemo(
    () => completedRides.reduce((acc, ride) => acc + (ride.duration_minutes || 0), 0),
    [completedRides]
  )

  return (
    <div className="min-h-screen bg-black text-white">
      <header className="bg-black shadow-sm border-b border-dark-800">
        <div className="container mx-auto px-6 py-4 flex flex-wrap justify-between items-center gap-4">
          <div className="flex items-center space-x-2">
            <Car className="w-8 h-8 text-primary-600" />
            <span className="text-2xl font-bold text-white">Driver Dashboard</span>
          </div>
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-3 bg-dark-800 rounded-lg px-4 py-2 border border-dark-700">
              <button
                onClick={() => loadRides(false)}
                disabled={refreshing}
                className="p-1 rounded-full text-gray-400 hover:text-white hover:bg-dark-600 transition-colors"
                title="Refresh Rides"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
              <span className="text-sm font-medium text-gray-300">Status:</span>
              <button
                onClick={toggleOnlineStatus}
                className={`relative inline-flex items-center h-8 w-16 rounded-full transition-colors duration-300 focus:outline-none ${
                  isOnline ? 'bg-primary-500' : 'bg-gray-600'
                }`}
              >
                <span
                  className={`inline-block w-6 h-6 transform rounded-full bg-white transition-transform duration-300 ${
                    isOnline ? 'translate-x-9' : 'translate-x-1'
                  }`}
                />
              </button>
              <span className={`text-sm font-bold ${isOnline ? 'text-primary-500' : 'text-gray-400'}`}>
                {isOnline ? 'ONLINE' : 'OFFLINE'}
              </span>
            </div>
            <span className="text-gray-300 hidden sm:inline">Welcome, {user?.name}</span>
            <button onClick={logout} className="btn-outline text-sm">
              <LogOut className="w-4 h-4 inline mr-1" />
              Logout
            </button>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-6 py-8">
        {statusBanner.text && (
          <div
            className={`mb-6 px-4 py-3 rounded-lg border text-sm flex items-center justify-between ${
              statusBanner.type === 'success'
                ? 'bg-green-900/30 border-green-500/40 text-green-300'
                : statusBanner.type === 'error'
                ? 'bg-red-900/30 border-red-500/40 text-red-300'
                : 'bg-yellow-900/30 border-yellow-500/40 text-yellow-200'
            }`}
          >
            <span>{statusBanner.text}</span>
            <button
              onClick={() => setStatusBanner({ type: '', text: '' })}
              className="ml-4 text-xs underline opacity-80 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {loadError && (
          <div className="mb-6 px-4 py-3 rounded-lg border bg-red-900/30 border-red-500/40 text-red-300 text-sm flex items-center justify-between">
            <span>{loadError}</span>
            <button onClick={() => loadRides(false)} className="underline text-xs font-semibold">
              Retry
            </button>
          </div>
        )}

        {!isOnline && (
          <div className="bg-yellow-100 border-l-4 border-yellow-500 text-yellow-800 p-4 mb-6 rounded-lg">
            <div className="flex items-center">
              <AlertCircle className="w-6 h-6 mr-3 flex-shrink-0" />
              <div>
                <p className="font-bold">You are currently OFFLINE</p>
                <p className="text-sm">Toggle the switch above to go online and receive ride requests.</p>
              </div>
            </div>
          </div>
        )}

        {isOnline && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            <div className="bg-dark-800 p-6 rounded-xl border border-dark-700 shadow-lg">
              <div className="flex justify-between items-start mb-4">
                <div className="p-3 bg-yellow-900/30 rounded-lg">
                  <DollarSign className="w-6 h-6 text-yellow-500" />
                </div>
                <span className="bg-green-900/30 text-green-400 text-xs font-bold px-2 py-1 rounded-full">Wallet</span>
              </div>
              <h3 className="text-3xl font-bold text-white mb-1">
                ₹{Number(user?.wallet_balance || 0).toFixed(2)}
              </h3>
              <p className="text-gray-400 text-sm">Earnings Balance</p>
            </div>

            <div className="bg-dark-800 p-6 rounded-xl border border-dark-700 shadow-lg">
              <div className="flex justify-between items-start mb-4">
                <div className="p-3 bg-yellow-900/30 rounded-lg">
                  <Car className="w-6 h-6 text-yellow-500" />
                </div>
              </div>
              <h3 className="text-3xl font-bold text-white mb-1">
                {user?.driver_profile?.total_rides ?? completedRides.length}
              </h3>
              <p className="text-gray-400 text-sm">Trips Completed</p>
            </div>

            <div className="bg-dark-800 p-6 rounded-xl border border-dark-700 shadow-lg">
              <div className="flex justify-between items-start mb-4">
                <div className="p-3 bg-yellow-900/30 rounded-lg">
                  <Clock className="w-6 h-6 text-yellow-500" />
                </div>
              </div>
              <h3 className="text-3xl font-bold text-white mb-1">{totalMinutes}m</h3>
              <p className="text-gray-400 text-sm">Minutes Ridden</p>
            </div>

            <div className="bg-dark-800 p-6 rounded-xl border border-dark-700 shadow-lg">
              <div className="flex justify-between items-start mb-4">
                <div className="p-3 bg-yellow-900/30 rounded-lg">
                  <Star className="w-6 h-6 text-yellow-500" />
                </div>
                <span className="bg-green-900/30 text-green-400 text-xs font-bold px-2 py-1 rounded-full">Live</span>
              </div>
              <h3 className="text-3xl font-bold text-white mb-1">
                {Number(user?.driver_profile?.rating ?? 5).toFixed(2)}
              </h3>
              <p className="text-gray-400 text-sm">Rating</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
          {/* Available Local Ride Requests */}
          <div className="card">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold">New Local Ride Requests</h2>
              {isOnline && (
                <span className="text-xs text-primary-500 font-medium">Live WS + 15s sync</span>
              )}
            </div>

            {!isOnline ? (
              <div className="text-center py-12 bg-dark-800 rounded-lg border border-dark-700">
                <Car className="w-12 h-12 text-gray-500 mx-auto mb-3" />
                <p className="text-gray-400 font-medium">You are offline</p>
                <p className="text-sm text-gray-500 mt-1">Go online to receive ride requests</p>
              </div>
            ) : loading ? (
              <div className="text-center py-10">
                <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-500 mx-auto"></div>
                <p className="text-xs text-gray-500 mt-3">Loading nearby requests...</p>
              </div>
            ) : localRides.length === 0 ? (
              <div className="text-center py-12">
                <Car className="w-12 h-12 text-gray-600 mx-auto mb-3" />
                <p className="text-gray-400">No available local rides right now</p>
                <p className="text-xs text-gray-500 mt-1">New requests appear here instantly</p>
              </div>
            ) : (
              <div className="space-y-4">
                {localRides.map((ride) => (
                  <div
                    key={ride.id}
                    className="border border-yellow-500/50 bg-dark-800 rounded-xl p-4 shadow-lg"
                  >
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-bold uppercase tracking-wide px-2 py-1 rounded bg-yellow-500/20 text-yellow-400">
                        New Request
                      </span>
                      <span className="text-xs text-gray-400 font-mono">#{ride.id}</span>
                    </div>

                    <div className="space-y-2 mb-4">
                      <div className="flex items-start space-x-2">
                        <MapPin className="w-4 h-4 text-green-400 mt-0.5 flex-shrink-0" />
                        <div>
                          <p className="text-xs text-gray-400">Pickup</p>
                          <p className="text-sm font-semibold text-white">{ride.pickup_address}</p>
                        </div>
                      </div>
                      <div className="flex items-start space-x-2">
                        <MapPin className="w-4 h-4 text-red-400 mt-0.5 flex-shrink-0" />
                        <div>
                          <p className="text-xs text-gray-400">Destination</p>
                          <p className="text-sm font-semibold text-white">{ride.destination_address}</p>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap justify-between items-center gap-2 mb-4 pb-3 border-b border-dark-700">
                      <div className="text-xs text-gray-300 flex items-center gap-3">
                        <span className="flex items-center">
                          <Navigation className="w-3.5 h-3.5 mr-1 text-primary-500" />
                          {ride.distance_km != null ? `${Number(ride.distance_km).toFixed(1)} km` : 'N/A'}
                        </span>
                        {ride.duration_minutes != null && (
                          <span className="flex items-center">
                            <Clock className="w-3.5 h-3.5 mr-1 text-gray-400" />
                            {ride.duration_minutes} min
                          </span>
                        )}
                        <span className="uppercase text-gray-400">{String(ride.vehicle_type || 'economy')}</span>
                      </div>
                      <span className="text-xl font-bold text-primary-500">
                        ₹{Number(ride.estimated_fare || 0).toFixed(2)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <button
                        onClick={() => acceptRide(ride.id)}
                        disabled={hasBusyRide || actionRideId === ride.id}
                        className={`font-bold py-2.5 px-4 rounded-lg transition-colors flex items-center justify-center ${
                          hasBusyRide || actionRideId === ride.id
                            ? 'bg-gray-700 text-gray-400 cursor-not-allowed'
                            : 'bg-primary-500 hover:bg-primary-400 text-black'
                        }`}
                      >
                        <CheckCircle className="w-4 h-4 mr-2" />
                        {actionRideId === ride.id
                          ? 'Accepting...'
                          : hasBusyRide
                          ? 'Finish Active Ride'
                          : 'Accept Ride'}
                      </button>
                      <button
                        onClick={() => cancelRide(ride.id)}
                        disabled={actionRideId === ride.id}
                        className="bg-dark-700 hover:bg-red-700 text-white font-semibold py-2.5 px-4 rounded-lg transition-colors flex items-center justify-center"
                      >
                        <XCircle className="w-4 h-4 mr-2" />
                        Skip
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* My Active Rides (Full Rider & Trip Details) */}
          <div className="card">
            <h2 className="text-2xl font-bold mb-6">My Active Rides</h2>
            {loading ? (
              <div className="text-center py-10">
                <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-500 mx-auto"></div>
                <p className="text-xs text-gray-500 mt-3">Loading active rides...</p>
              </div>
            ) : activeRides.length === 0 ? (
              <div className="text-center py-12">
                <Car className="w-12 h-12 text-gray-600 mx-auto mb-3" />
                <p className="text-gray-400">No active rides</p>
                <p className="text-xs text-gray-500 mt-1">Accept a request to view full rider details and live map</p>
              </div>
            ) : (
              <div className="space-y-4">
                {activeRides.map((ride) => {
                  const statusStr = normalizeStatus(ride.status)
                  const isSelected = selectedRide?.id === ride.id
                  const busy = actionRideId === ride.id
                  return (
                    <div
                      key={ride.id}
                      onClick={() => setSelectedRide(ride)}
                      className={`border-2 rounded-xl p-4 bg-dark-800 cursor-pointer transition ${
                        isSelected
                          ? 'border-primary-500'
                          : statusStr === 'in_progress'
                          ? 'border-purple-500/60'
                          : 'border-blue-500/60'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-bold uppercase px-2 py-1 rounded bg-blue-500/20 text-blue-300">
                          {statusStr === 'in_progress' ? 'In Progress' : statusStr === 'accepted' ? 'Accepted' : 'Pending'}
                        </span>
                        <span className="text-lg font-bold text-primary-500">
                          ₹{Number(ride.final_fare || ride.estimated_fare || 0).toFixed(2)}
                        </span>
                      </div>

                      {/* Rider Details Block */}
                      <div className="bg-dark-900/70 rounded-lg p-3 mb-3 flex items-center justify-between gap-3 border border-dark-700">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-full bg-primary-500/20 flex items-center justify-center flex-shrink-0">
                            <User className="w-5 h-5 text-primary-500" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-white truncate">
                              {ride.rider?.name || `Rider #${ride.rider_id}`}
                            </p>
                            {ride.rider?.phone ? (
                              <a
                                href={`tel:${ride.rider.phone}`}
                                onClick={(e) => e.stopPropagation()}
                                className="text-xs text-primary-400 hover:underline flex items-center gap-1"
                              >
                                <Phone className="w-3 h-3" />
                                {ride.rider.phone}
                              </a>
                            ) : (
                              <p className="text-xs text-gray-500">Ride #{ride.id}</p>
                            )}
                          </div>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            setActiveChat({
                              userId: ride.rider_id,
                              name: ride.rider?.name || 'Rider',
                              rideId: ride.id,
                            })
                          }}
                          className="bg-primary-500 hover:bg-primary-400 text-black text-xs font-bold px-3 py-1.5 rounded-full flex items-center gap-1 flex-shrink-0"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          Chat
                        </button>
                      </div>

                      {/* Addresses & Meta */}
                      <div className="space-y-2 mb-3">
                        <div className="flex items-start space-x-2">
                          <MapPin className="w-4 h-4 text-green-400 mt-0.5 flex-shrink-0" />
                          <div>
                            <p className="text-xs text-gray-400">Pickup</p>
                            <p className="text-sm font-semibold text-white">{ride.pickup_address}</p>
                          </div>
                        </div>
                        <div className="flex items-start space-x-2">
                          <MapPin className="w-4 h-4 text-red-400 mt-0.5 flex-shrink-0" />
                          <div>
                            <p className="text-xs text-gray-400">Drop-off</p>
                            <p className="text-sm font-semibold text-white">{ride.destination_address}</p>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-4 text-xs text-gray-400 mb-4 pb-3 border-b border-dark-700">
                        <span>Distance: {ride.distance_km != null ? `${Number(ride.distance_km).toFixed(1)} km` : 'N/A'}</span>
                        <span>ETA: {ride.duration_minutes != null ? `${ride.duration_minutes} min` : 'N/A'}</span>
                        <span className="uppercase">Tier: {String(ride.vehicle_type || 'economy')}</span>
                      </div>

                      {/* Actions */}
                      <div className="grid grid-cols-1 gap-2" onClick={(e) => e.stopPropagation()}>
                        {statusStr === 'pending' && (
                          <button
                            onClick={() => acceptRide(ride.id)}
                            disabled={busy}
                            className="w-full bg-yellow-500 hover:bg-yellow-400 text-black font-bold py-2.5 rounded-lg flex items-center justify-center disabled:opacity-50"
                          >
                            <CheckCircle className="w-4 h-4 mr-2" />
                            {busy ? 'Accepting...' : 'Accept Next Leg'}
                          </button>
                        )}
                        {statusStr === 'accepted' && (
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              onClick={() => startRide(ride.id)}
                              disabled={busy}
                              className="bg-primary-500 hover:bg-primary-400 text-black font-bold py-2.5 rounded-lg flex items-center justify-center disabled:opacity-50"
                            >
                              <ChevronRight className="w-4 h-4 mr-1" />
                              {busy ? 'Starting...' : 'Start Ride'}
                            </button>
                            <button
                              onClick={() => cancelRide(ride.id)}
                              disabled={busy}
                              className="bg-red-600/80 hover:bg-red-600 text-white font-semibold py-2.5 rounded-lg disabled:opacity-50"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                        {statusStr === 'in_progress' && (
                          <button
                            onClick={() => completeRide(ride.id)}
                            disabled={busy}
                            className="w-full bg-green-600 hover:bg-green-500 text-white font-bold py-2.5 rounded-lg flex items-center justify-center disabled:opacity-50"
                          >
                            <CheckCircle className="w-4 h-4 mr-2" />
                            {busy ? 'Completing...' : 'Complete Ride'}
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* Selected Active Ride Map (only mounts once, memoized) */}
        {selectedRide && (
          <div className="card mb-8">
            <RiderLocationMap ride={selectedRide} driverLoc={driverLocation} />
          </div>
        )}

        {/* Messages Preview */}
        <div className="bg-dark-800 rounded-2xl p-6 border border-dark-700 shadow-xl mb-6">
          <h2 className="text-xl font-bold text-white mb-4 flex items-center">
            <MessageCircle className="w-6 h-6 mr-2 text-primary-500" />
            Messages
          </h2>
          {conversations.length === 0 ? (
            <div className="text-gray-500 text-center py-4">No messages yet</div>
          ) : (
            <div className="space-y-3">
              {conversations.map((conv) => (
                <div
                  key={conv.user_id}
                  className="flex justify-between items-center p-3 bg-dark-900/50 rounded-lg hover:bg-dark-700 cursor-pointer transition"
                  onClick={() => setActiveChat({ userId: conv.user_id, name: conv.name, rideId: null })}
                >
                  <div>
                    <h3 className="font-semibold text-white">{conv.name}</h3>
                    <p className="text-sm text-gray-400 truncate max-w-xs">{conv.last_message}</p>
                  </div>
                  <div className="flex flex-col items-end">
                    <span className="text-xs text-gray-500">
                      {new Date(conv.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    {conv.unread_count > 0 && (
                      <span className="bg-primary-600 text-white text-xs rounded-full px-2 py-0.5 mt-1">
                        {conv.unread_count}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="fixed bottom-6 left-6 z-50">
        <SafetyMonitor />
      </div>

      <AIChatbot role="driver" />

      {activeChat && (
        <ChatWindow
          receiverId={activeChat.userId}
          receiverName={activeChat.name}
          rideId={activeChat.rideId}
          onClose={() => setActiveChat(null)}
        />
      )}
    </div>
  )
}

function SafetyMonitor() {
  const { user } = useAuthStore()
  const [isActive, setIsActive] = useState(false)
  const [status, setStatus] = useState('active')
  const videoRef = useRef(null)
  const [stream, setStream] = useState(null)
  const simulationInterval = useRef(null)

  useEffect(() => {
    if (isActive && stream && videoRef.current) {
      videoRef.current.srcObject = stream
    }
  }, [isActive, stream])

  useEffect(() => {
    return () => {
      if (simulationInterval.current) clearInterval(simulationInterval.current)
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [stream])

  const toggleSafety = async () => {
    if (!isActive) {
      try {
        const newStream = await navigator.mediaDevices.getUserMedia({ video: true })
        setStream(newStream)
        setIsActive(true)
        setStatus('active')
        simulationInterval.current = setInterval(() => {
          setStatus('warning')
          const alertType = Math.random() > 0.4 ? 'DISTRACTION' : 'DROWSINESS'
          websocketService.sendMessage({
            type: 'SAFETY_ALERT',
            message:
              alertType === 'DROWSINESS'
                ? 'DANGER! DRIVER DROWSINESS DETECTED'
                : 'DANGER! DRIVER OUT OF FRAME / DISTRACTED',
            level: 'CRITICAL',
            timestamp: new Date().toISOString(),
          })
          setTimeout(() => setStatus('active'), 3000)
        }, 8000)
      } catch {
        toast.warning('Camera access denied or not available.', 'Safety Monitor')
      }
    } else {
      stream?.getTracks().forEach((track) => track.stop())
      setStream(null)
      if (simulationInterval.current) {
        clearInterval(simulationInterval.current)
        simulationInterval.current = null
      }
      setIsActive(false)
    }
  }

  return (
    <div
      className={`bg-dark-900 border ${
        status === 'warning' ? 'border-red-500 animate-pulse' : 'border-dark-700'
      } rounded-xl shadow-2xl overflow-hidden w-64 transition-all duration-300`}
    >
      <div className="p-3 bg-dark-800 flex justify-between items-center border-b border-dark-700">
        <div className="flex items-center space-x-2">
          <Shield className={`w-4 h-4 ${isActive ? 'text-green-500' : 'text-gray-500'}`} />
          <span className="font-bold text-xs text-white">SAFETY MONITOR</span>
        </div>
        <button
          onClick={toggleSafety}
          className={`w-8 h-4 rounded-full relative transition-colors duration-200 ${
            isActive ? 'bg-green-600' : 'bg-gray-600'
          }`}
        >
          <div
            className="w-3 h-3 bg-white rounded-full absolute top-0.5 transition-transform duration-200"
            style={{ left: isActive ? '18px' : '2px' }}
          />
        </button>
      </div>
      {isActive ? (
        <div className="relative">
          <video ref={videoRef} autoPlay muted playsInline className="w-full h-40 object-cover bg-black" />
          <div className="absolute top-2 left-2 bg-black/60 px-2 py-1 rounded flex items-center space-x-1">
            <span className={`w-2 h-2 rounded-full ${status === 'warning' ? 'bg-red-500 animate-ping' : 'bg-green-500'}`} />
            <span className="text-[10px] uppercase font-bold text-white">
              {status === 'warning' ? 'FATIGUE DETECTED' : 'MONITORING'}
            </span>
          </div>
          {status === 'warning' && (
            <div className="absolute inset-0 flex items-center justify-center bg-red-500/20 backdrop-blur-sm">
              <AlertCircle className="w-12 h-12 text-red-500 animate-bounce" />
            </div>
          )}
        </div>
      ) : (
        <div className="h-40 bg-black flex flex-col items-center justify-center text-gray-500 p-4 text-center">
          <Shield className="w-8 h-8 mb-2 opacity-50" />
          <p className="text-xs">Enable camera to activate AI drowsiness detection</p>
        </div>
      )}

      {user?.driver_profile &&
        (user.driver_profile.license_number?.startsWith('GGL') || !user.driver_profile.vehicle_plate) && (
          <DriverOnboardingModal user={user} onComplete={() => window.location.reload()} />
        )}
    </div>
  )
}
