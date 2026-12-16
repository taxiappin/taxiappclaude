// Generate realistic curved routes between two points.
// In production, replace with a real routing API (OSRM, Valhalla, Ola Maps).
// This version creates plausible road-like paths using intermediate waypoints
// and cubic spline interpolation, so the map looks like a real navigation app.

import { GEO, type Geo } from './places'

const R = 6371, DEG = Math.PI / 180
const hav = (a: number, b: number, c: number, d: number) => {
  const dl = (d - b) * DEG, dp = (c - a) * DEG
  const h = Math.sin(dp / 2) ** 2 + Math.cos(a * DEG) * Math.cos(c * DEG) * Math.sin(dl / 2) ** 2
  return R * 2 * Math.asin(Math.sqrt(h))
}

// Interpolate along a great-circle arc
function gcInterp(lat1: number, lng1: number, lat2: number, lng2: number, f: number): [number, number] {
  if (f <= 0) return [lat1, lng1]
  if (f >= 1) return [lat2, lng2]
  return [lat1 + (lat2 - lat1) * f, lng1 + (lng2 - lng1) * f]
}

// Add slight perpendicular offsets to make a path look like it follows roads
function jog(lat: number, lng: number, bearing: number, dist: number): [number, number] {
  const perp = bearing + Math.PI / 2
  return [lat + Math.cos(perp) * dist, lng + Math.sin(perp) * dist / Math.cos(lat * DEG)]
}

function bearing(lat1: number, lng1: number, lat2: number, lng2: number): number {
  return Math.atan2(lng2 - lng1, lat2 - lat1)
}

// Find nearby GEO points that lie roughly between from and to (corridor)
function corridorPlaces(from: Geo, to: Geo, tolKm: number): Geo[] {
  const dx = to.lng - from.lng, dy = to.lat - from.lat, len2 = dx * dx + dy * dy
  if (len2 < 1e-10) return []
  return GEO.filter(g => {
    if (g === from || g === to) return false
    const px = g.lng - from.lng, py = g.lat - from.lat
    const t = Math.max(0, Math.min(1, (px * dx + py * dy) / len2))
    const proj = [from.lat + dy * t, from.lng + dx * t]
    const dist = hav(g.lat, g.lng, proj[0], proj[1])
    return dist < tolKm && hav(from.lat, from.lng, g.lat, g.lng) > 0.3
  }).sort((a, b) => {
    const pa = ((a.lng - from.lng) * dx + (a.lat - from.lat) * dy) / len2
    const pb = ((b.lng - from.lng) * dx + (b.lat - from.lat) * dy) / len2
    return pa - pb
  })
}

// Catmull-Rom spline through points → smooth cubic segments
function catmullRom(pts: [number, number][], samples = 8): [number, number][] {
  if (pts.length < 2) return pts
  const out: [number, number][] = [pts[0]]
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]
    const p1 = pts[i], p2 = pts[i + 1]
    const p3 = pts[Math.min(pts.length - 1, i + 2)]
    for (let j = 1; j <= samples; j++) {
      const t = j / samples, t2 = t * t, t3 = t2 * t
      out.push([
        0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
      ])
    }
  }
  return out
}

// Build a realistic route between two coordinates
export function buildRoute(fromLat: number, fromLng: number, toLat: number, toLng: number): [number, number][] {
  const km = hav(fromLat, fromLng, toLat, toLng)
  const from = { lat: fromLat, lng: fromLng } as Geo
  const to = { lat: toLat, lng: toLng } as Geo
  
  // Find corridor places to route through
  const tol = km > 50 ? 16 : km > 10 ? 4 : 2.5
  const waypoints = corridorPlaces(
    { ...from, name: '', t: 'area' },
    { ...to, name: '', t: 'area' },
    tol
  )
  
  // Build ordered waypoint list
  const raw: [number, number][] = [[fromLat, fromLng]]
  
  if (km < 3) {
    // Short route: add 2-3 slight road-like bends
    const b = bearing(fromLat, fromLng, toLat, toLng)
    const n = 2 + Math.round(km)
    for (let i = 1; i <= n; i++) {
      const f = i / (n + 1)
      const [lat, lng] = gcInterp(fromLat, fromLng, toLat, toLng, f)
      const offset = (Math.sin(f * Math.PI * 2.5 + km) * 0.0008 + Math.cos(f * Math.PI * 1.7) * 0.0004)
      raw.push(jog(lat, lng, b, offset))
    }
  } else if (waypoints.length > 0) {
    // Use real places as waypoints, with slight offsets for realism
    const sel = waypoints.length > 6 ? waypoints.filter((_, i) => i % Math.ceil(waypoints.length / 6) === 0) : waypoints
    for (const wp of sel) {
      const offset = (Math.sin(wp.lat * 1000) * 0.001)
      raw.push([wp.lat + offset * 0.3, wp.lng + offset * 0.2])
    }
  } else {
    // No waypoints: create S-curve bends
    const b = bearing(fromLat, fromLng, toLat, toLng)
    const n = Math.max(3, Math.min(8, Math.round(km / 5)))
    for (let i = 1; i <= n; i++) {
      const f = i / (n + 1)
      const [lat, lng] = gcInterp(fromLat, fromLng, toLat, toLng, f)
      const offset = Math.sin(f * Math.PI * 2 + km * 0.1) * Math.min(0.012, km * 0.0003)
      raw.push(jog(lat, lng, b, offset))
    }
  }
  
  raw.push([toLat, toLng])
  
  // Smooth with Catmull-Rom spline
  const samplesPerSeg = km < 5 ? 6 : km < 20 ? 8 : 10
  return catmullRom(raw, samplesPerSeg)
}

// Given a route path and a fraction 0..1, return position and heading
export function posOnRoute(route: [number, number][], fraction: number): { lat: number; lng: number; heading: number } {
  if (!route.length) return { lat: 0, lng: 0, heading: 0 }
  if (fraction <= 0) return { lat: route[0][0], lng: route[0][1], heading: route.length > 1 ? bearing(route[0][0], route[0][1], route[1][0], route[1][1]) * 180 / Math.PI : 0 }
  if (fraction >= 1) { const l = route.length - 1; return { lat: route[l][0], lng: route[l][1], heading: l > 0 ? bearing(route[l-1][0], route[l-1][1], route[l][0], route[l][1]) * 180 / Math.PI : 0 } }
  
  // Compute cumulative distances
  const dists: number[] = [0]
  for (let i = 1; i < route.length; i++) {
    const d = Math.hypot(route[i][0] - route[i-1][0], route[i][1] - route[i-1][1])
    dists.push(dists[i-1] + d)
  }
  const total = dists[route.length - 1]
  const target = fraction * total
  
  // Find segment
  let seg = 1
  while (seg < route.length - 1 && dists[seg] < target) seg++
  
  const segStart = dists[seg - 1], segLen = dists[seg] - segStart
  const t = segLen > 0 ? (target - segStart) / segLen : 0
  const lat = route[seg-1][0] + (route[seg][0] - route[seg-1][0]) * t
  const lng = route[seg-1][1] + (route[seg][1] - route[seg-1][1]) * t
  const hdg = bearing(route[seg-1][0], route[seg-1][1], route[seg][0], route[seg][1]) * 180 / Math.PI
  
  return { lat, lng, heading: hdg }
}

// Cumulative distance of route in degrees (for progress display)
export function routeLength(route: [number, number][]): number {
  let d = 0
  for (let i = 1; i < route.length; i++) d += Math.hypot(route[i][0] - route[i-1][0], route[i][1] - route[i-1][1])
  return d
}
