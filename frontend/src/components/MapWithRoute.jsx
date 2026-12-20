import { useEffect, useState } from 'react'
import { MapContainer, TileLayer, Marker, Popup, Polyline, Circle, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Clock, Navigation, Car, Radio } from 'lucide-react'

// Fix for default marker icons in Leaflet with Vite
delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
})

// Custom marker icons
const pickupIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-green.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
})

const destinationIcon = new L.Icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-red.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
})

const driverCarIcon = new L.DivIcon({
  className: 'voyago-driver-marker',
  html: `<div style="width:32px;height:32px;border-radius:9999px;background:#facc15;border:2px solid #09090b;box-shadow:0 4px 14px rgba(250,204,21,0.55);display:flex;align-items:center;justify-content:center;font-size:16px;">🚗</div>`,
  iconSize: [32, 32],
  iconAnchor: [16, 16],
  popupAnchor: [0, -16],
})

// Component to fit bounds when markers change
function MapBounds({ pickup, destination }) {
  const map = useMap()

  useEffect(() => {
    if (pickup && destination && pickup.lat && destination.lat) {
      const bounds = L.latLngBounds([
        [pickup.lat, pickup.lng],
        [destination.lat, destination.lng]
      ])
      map.fitBounds(bounds, { padding: [50, 50] })
    }
  }, [pickup, destination, map])

  return null
}

// Component to update center when it changes
function MapUpdater({ center }) {
  const map = useMap()
  useEffect(() => {
    if (center && Number.isFinite(center[0]) && Number.isFinite(center[1])) {
      map.setView(center, Math.max(map.getZoom(), 13))
    }
  }, [center[0], center[1], map])
  return null
}

export default function MapWithRoute({
  pickup,
  destination,
  onRouteCalculated,
  nearbyDrivers = [],
  radiusKm = 3,
  vehicleType = 'economy',
  loadingDrivers = false,
}) {
  const [route, setRoute] = useState([])
  const [routeInfo, setRouteInfo] = useState(null)

  // Calculate route when pickup and destination change
  useEffect(() => {
    if (pickup && destination && pickup.lat && destination.lat) {
      calculateRoute()
    }
  }, [pickup, destination])

  const calculateRoute = async () => {
    try {
      // Use OSRM (Open Source Routing Machine) for routing
      const response = await fetch(
        `https://router.project-osrm.org/route/v1/driving/${pickup.lng},${pickup.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson`
      )
      const data = await response.json()

      if (data.routes && data.routes.length > 0) {
        const routeData = data.routes[0]
        const coordinates = routeData.geometry.coordinates.map(coord => [coord[1], coord[0]])
        setRoute(coordinates)

        // Calculate distance and time
        const distanceKm = (routeData.distance / 1000).toFixed(1)
        const durationMin = Math.round(routeData.duration / 60)

        // Calculate ETA
        const now = new Date()
        const pickupTime = new Date(now.getTime() + 10 * 60000) // 10 mins to pickup
        const dropoffTime = new Date(pickupTime.getTime() + routeData.duration * 1000)

        const info = {
          distance: distanceKm,
          duration: durationMin,
          pickupETA: pickupTime.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          dropoffETA: dropoffTime.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
        }

        setRouteInfo(info)

        // Call parent callback if provided
        if (onRouteCalculated) {
          onRouteCalculated(info)
        }
      }
    } catch (error) {
      console.error('Failed to calculate route:', error)
      // Fallback to simple straight line in case of error
      setRoute([
        [pickup.lat, pickup.lng],
        [destination.lat, destination.lng]
      ])
    }
  }

  // Default center (India)
  const defaultCenter = [20.5937, 78.9629]
  const center = pickup ? [pickup.lat, pickup.lng] : defaultCenter

  const validDrivers = (Array.isArray(nearbyDrivers) ? nearbyDrivers : []).filter((d) => {
    const lat = parseFloat(d?.driver_profile?.current_lat)
    const lng = parseFloat(d?.driver_profile?.current_lng)
    return Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0)
  })
  const hasPickup = Boolean(pickup && Number.isFinite(Number(pickup.lat)) && Number.isFinite(Number(pickup.lng)) && !(Number(pickup.lat) === 0 && Number(pickup.lng) === 0))

  return (
    <div className="relative">
      <MapContainer
        center={center}
        zoom={13}
        style={{ height: '400px', width: '100%', borderRadius: '12px' }}
        className="z-0"
      >
        <TileLayer
          attribution='Tiles &copy; Esri &mdash; Source: Esri, DeLorme, NAVTEQ, USGS, Intermap, iPC, NRCAN, Esri Japan, METI, Esri China (Hong Kong), Esri (Thailand), TomTom, 2012'
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}"
        />
        <MapUpdater center={center} />

        {hasPickup && (
          <Circle
            center={[Number(pickup.lat), Number(pickup.lng)]}
            radius={radiusKm * 1000}
            pathOptions={{
              color: '#facc15',
              fillColor: '#facc15',
              fillOpacity: 0.08,
              weight: 1.5,
              dashArray: '6 6',
            }}
          />
        )}

        {hasPickup && (
          <Marker position={[pickup.lat, pickup.lng]} icon={pickupIcon}>
            <Popup>
              <div className="text-sm">
                <p className="font-semibold text-green-600">📍 Pickup Location</p>
                <p className="text-gray-600">{pickup.address || 'Pickup Point'}</p>
              </div>
            </Popup>
          </Marker>
        )}

        {validDrivers.map((driver) => {
          const dp = driver.driver_profile
          return (
            <Marker
              key={driver.id}
              position={[parseFloat(dp.current_lat), parseFloat(dp.current_lng)]}
              icon={driverCarIcon}
            >
              <Popup>
                <div className="text-sm min-w-[160px]">
                  <p className="font-bold text-gray-900">{driver.name}</p>
                  <p className="text-xs text-gray-600 capitalize">
                    {dp.vehicle_type} {dp.vehicle_model ? `• ${dp.vehicle_model}` : ''}
                  </p>
                  {dp.vehicle_plate && (
                    <p className="text-xs font-mono text-gray-700 mt-0.5">{dp.vehicle_plate}</p>
                  )}
                  <p className="text-xs text-amber-600 font-semibold mt-1">
                    ⭐ {Number(dp.rating || 5).toFixed(1)} • Within {radiusKm} km
                  </p>
                </div>
              </Popup>
            </Marker>
          )
        })}

        {destination && destination.lat && (
          <Marker position={[destination.lat, destination.lng]} icon={destinationIcon}>
            <Popup>
              <div className="text-sm">
                <p className="font-semibold text-red-600">🎯 Destination</p>
                <p className="text-gray-600">{destination.address || 'Drop-off Point'}</p>
              </div>
            </Popup>
          </Marker>
        )}

        {route.length > 0 && (
          <Polyline
            positions={route}
            color="#3b82f6"
            weight={4}
            opacity={0.7}
          />
        )}

        {hasPickup && destination && destination.lat && (
          <MapBounds pickup={pickup} destination={destination} />
        )}
      </MapContainer>

      {/* Nearby Matching Drivers Status Overlay */}
      {hasPickup && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-[400] w-[calc(100%-2rem)] max-w-md pointer-events-none">
          {loadingDrivers ? (
            <div className="flex items-center justify-center gap-2 rounded-full border border-zinc-700 bg-zinc-950/90 backdrop-blur-md px-4 py-2 text-xs text-zinc-200 shadow-xl">
              <Radio className="w-3.5 h-3.5 text-yellow-400 animate-pulse" />
              <span>Scanning {vehicleType} voyagers within {radiusKm} km...</span>
            </div>
          ) : validDrivers.length === 0 ? (
            <div className="flex items-center justify-center gap-2.5 rounded-2xl border border-yellow-400/40 bg-zinc-950/92 backdrop-blur-md px-5 py-2.5 text-sm font-medium text-yellow-200 shadow-[0_8px_30px_rgba(0,0,0,0.65)]">
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-yellow-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-yellow-400" />
              </span>
              <span className="truncate">waiting for voyager to connect with you</span>
            </div>
          ) : (
            <div className="inline-flex mx-auto w-full items-center justify-center gap-2 rounded-full border border-emerald-500/40 bg-zinc-950/90 backdrop-blur-md px-4 py-2 text-xs font-semibold text-emerald-300 shadow-xl">
              <Car className="w-3.5 h-3.5" />
              <span>
                {validDrivers.length} {vehicleType.toUpperCase()} voyager{validDrivers.length > 1 ? 's' : ''} online within {radiusKm} km
              </span>
            </div>
          )}
        </div>
      )}

      {/* Route Info Overlay */}
      {routeInfo && (
        <div className="absolute top-4 right-4 bg-white rounded-lg shadow-lg p-4 z-10 max-w-xs">
          <h4 className="font-bold text-gray-800 mb-3">📍 Route Information</h4>
          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-gray-600">Distance:</span>
              <span className="font-semibold">{routeInfo.distance} km</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-gray-600">Duration:</span>
              <span className="font-semibold">{routeInfo.duration} min</span>
            </div>
            <div className="border-t pt-2 mt-2">
              <div className="flex items-center space-x-2 text-green-600">
                <Clock className="w-4 h-4" />
                <span className="font-medium">Pickup ETA: {routeInfo.pickupETA}</span>
              </div>
              <div className="flex items-center space-x-2 text-blue-600 mt-1">
                <Navigation className="w-4 h-4" />
                <span className="font-medium">Drop-off ETA: {routeInfo.dropoffETA}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
