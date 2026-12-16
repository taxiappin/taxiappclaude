import { useEffect, useRef, useCallback } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

export type Mk = { id: string; lat: number; lng: number; kind: 'me' | 'from' | 'to' | 'veh'; img?: string; rot?: number; sel?: boolean; label?: string; onClick?: () => void }
type Props = { markers: Mk[]; route?: [number, number][]; center: [number, number]; fit?: [number, number][]; onTap?: (lat: number, lng: number) => void; padBottom?: number; padTop?: number; locateBottom?: number }

const wideNow = () => typeof window !== 'undefined' && window.matchMedia('(min-width:700px)').matches

// SVG icons for from/to/me markers
const dotIcon = (kind: 'from' | 'to' | 'me', label?: string) => {
  const colors: Record<string, string> = { from: '#6c5ce7', to: '#fdcb6e', me: '#6c63ff' }
  const c = colors[kind] || '#6c5ce7'
  const ring = kind === 'me' ? `<circle cx="16" cy="16" r="14" fill="${c}" opacity=".18"/><circle cx="16" cy="16" r="8" fill="#fff" stroke="${c}" stroke-width="3"/>` :
    kind === 'from' ? `<circle cx="16" cy="16" r="10" fill="${c}"/><circle cx="16" cy="16" r="5" fill="#fff"/>` :
    `<circle cx="16" cy="16" r="10" fill="${c}"/><circle cx="16" cy="16" r="4" fill="#fff"/>`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">${ring}</svg>`
  return L.divIcon({
    html: `<img src="data:image/svg+xml,${encodeURIComponent(svg)}" style="width:32px;height:32px"/>` +
      (label ? `<b class="bubble"><i></i>${label}</b>` : ''),
    className: `mk2 ${kind}`,
    iconSize: [32, 32],
    iconAnchor: [16, 16]
  })
}

const vehIcon = (img: string, rot: number, sel: boolean) => L.divIcon({
  html: `<div class="veh2${sel ? ' veh-sel' : ''}"><img src="${img}" style="transform:rotate(${rot.toFixed(1)}deg)" draggable="false"/></div>`,
  className: 'mk2 veh' + (sel ? ' sel' : ''),
  iconSize: [20, 34],
  iconAnchor: [10, 17]
})

export default function MapView({ markers, route, center, fit, onTap, padBottom = 0, padTop = 0 }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markersRef = useRef<Map<string, L.Marker>>(new Map())
  const routeRef = useRef<L.Polyline | null>(null)
  const fitKey = useRef('')

  // Init map once
  useEffect(() => {
    if (mapRef.current || !box.current) return
    const map = L.map(box.current, {
      center: [center[0], center[1]],
      zoom: 14,
      zoomControl: false,
      attributionControl: false
    })
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      crossOrigin: true
    }).addTo(map)
    L.control.zoom({ position: 'bottomright' }).addTo(map)
    L.control.attribution({ position: 'bottomleft', prefix: false }).addTo(map)
      .addAttribution('© <a href="https://openstreetmap.org">OSM</a>')
    mapRef.current = map

    return () => { map.remove(); mapRef.current = null }
  }, [])

  // Handle taps
  useEffect(() => {
    const map = mapRef.current; if (!map || !onTap) return
    const handler = (e: L.LeafletMouseEvent) => onTap(e.latlng.lat, e.latlng.lng)
    map.on('click', handler)
    return () => { map.off('click', handler) }
  }, [onTap])

  // Fit bounds
  const doFit = useCallback(() => {
    const map = mapRef.current; if (!map) return
    const pts = fit && fit.length ? fit : [center]
    const key = pts.map(p => p.map(n => n.toFixed(4)).join()).join('|') + padBottom
    if (key === fitKey.current) return
    fitKey.current = key

    const wide = wideNow()
    const padL = wide ? 440 : 40, padR = 40
    const pt = wide ? 50 : 40 + padTop, pb = wide ? 50 : 40 + padBottom

    if (pts.length === 1) {
      map.setView([pts[0][0], pts[0][1]], 14, { animate: true })
    } else {
      const bounds = L.latLngBounds(pts.map(p => [p[0], p[1]] as [number, number]))
      map.fitBounds(bounds, { paddingTopLeft: [padL, pt], paddingBottomRight: [padR, pb], animate: true, maxZoom: 16 })
    }
  }, [fit, center, padBottom, padTop])

  useEffect(() => { doFit() }, [doFit])

  // Update route
  useEffect(() => {
    const map = mapRef.current; if (!map) return
    if (routeRef.current) { routeRef.current.remove(); routeRef.current = null }
    if (!route || route.length < 2) return

    // Shadow line
    L.polyline(route, { color: 'rgba(0,0,0,0.12)', weight: 9, lineCap: 'round', lineJoin: 'round' }).addTo(map)
    // Main line
    const main = L.polyline(route, { color: '#6c5ce7', weight: 5, lineCap: 'round', lineJoin: 'round', opacity: 0.9 }).addTo(map)
    // Dashed overlay
    L.polyline(route, { color: 'rgba(255,255,255,0.45)', weight: 2, lineCap: 'round', dashArray: '8 12' }).addTo(map)

    routeRef.current = main
    return () => {
      map.eachLayer(layer => { if (layer instanceof L.Polyline && !(layer instanceof L.TileLayer)) map.removeLayer(layer) })
      routeRef.current = null
    }
  }, [route])

  // Update markers
  useEffect(() => {
    const map = mapRef.current; if (!map) return
    const existing = markersRef.current
    const seen = new Set<string>()

    for (const m of markers) {
      seen.add(m.id)
      const icon = m.kind === 'veh'
        ? vehIcon(m.img || '', m.rot ?? 0, !!m.sel)
        : dotIcon(m.kind, m.label)

      const prev = existing.get(m.id)
      if (prev) {
        // Smoothly move existing marker
        const cur = prev.getLatLng()
        if (Math.abs(cur.lat - m.lat) > 0.00001 || Math.abs(cur.lng - m.lng) > 0.00001) {
          // Animate position change
          const start = { lat: cur.lat, lng: cur.lng }
          const dur = m.kind === 'veh' ? 3000 : 500
          const t0 = performance.now()
          const step = () => {
            const f = Math.min(1, (performance.now() - t0) / dur)
            const ease = f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2
            prev.setLatLng([start.lat + (m.lat - start.lat) * ease, start.lng + (m.lng - start.lng) * ease])
            if (f < 1) requestAnimationFrame(step)
          }
          requestAnimationFrame(step)
        }
        prev.setIcon(icon)
      } else {
        const marker = L.marker([m.lat, m.lng], { icon, interactive: !!m.onClick, zIndexOffset: m.kind === 'veh' ? (m.sel ? 1000 : 500) : 800 }).addTo(map)
        if (m.onClick) marker.on('click', m.onClick)
        existing.set(m.id, marker)
      }
    }

    // Remove markers no longer in list
    for (const [id, marker] of existing) {
      if (!seen.has(id)) { marker.remove(); existing.delete(id) }
    }
  }, [markers])

  return (
    <div className="map real-map">
      <div ref={box} style={{ width: '100%', height: '100%' }} />
    </div>
  )
}
