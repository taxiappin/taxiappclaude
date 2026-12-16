// Place database for suggesting stops and matching routes. Approximate coordinates (good for a demo corridor around Telangana / AP / Karnataka).
// Production: replace with a Places/Geocoding API + a routing API so stops follow real roads.
export type Geo = { name: string; lat: number; lng: number; t: 'area' | 'town' | 'city'; big?: boolean }
const A = (name: string, lat: number, lng: number): Geo => ({ name, lat, lng, t: 'area' })
const T = (name: string, lat: number, lng: number, big = false): Geo => ({ name, lat, lng, t: 'town', big })
const C = (name: string, lat: number, lng: number): Geo => ({ name, lat, lng, t: 'city', big: true })
export const GEO: Geo[] = [
  // Hyderabad areas
  A('Banjara Hills', 17.4126, 78.4482), A('Jubilee Hills', 17.4326, 78.4071), A('Hitech City', 17.4435, 78.3772), A('Madhapur', 17.4486, 78.3908), A('Gachibowli', 17.4401, 78.3489),
  A('Kondapur', 17.46, 78.364), A('Ameerpet', 17.4375, 78.4483), A('Begumpet', 17.444, 78.4676), A('Secunderabad', 17.4399, 78.4983), A('Paradise Circle', 17.4417, 78.4889),
  A('Kukatpally', 17.4948, 78.3996), A('Miyapur', 17.4967, 78.3535), A('Charminar', 17.3616, 78.4747), A('Dilsukhnagar', 17.3688, 78.5247), A('Uppal', 17.3984, 78.5583),
  A('LB Nagar', 17.3457, 78.5522), A('Shamshabad Airport', 17.2403, 78.4294), A('Mehdipatnam', 17.395, 78.439), A('Tolichowki', 17.406, 78.413), A('Nampally', 17.3925, 78.469),
  A('Koti', 17.385, 78.48), A('Abids', 17.391, 78.475), A('Lakdikapul', 17.404, 78.463), A('Panjagutta', 17.4256, 78.451), A('Somajiguda', 17.426, 78.458),
  A('Tarnaka', 17.429, 78.532), A('Habsiguda', 17.415, 78.54), A('Nagole', 17.377, 78.559), A('Ghatkesar', 17.448, 78.684), A('Medchal', 17.629, 78.481),
  A('Shamirpet', 17.5836, 78.5714), A('Patancheru', 17.533, 78.264), A('Bowenpally', 17.4720, 78.4730), A('Alwal', 17.5030, 78.5090), A('Kompally', 17.5400, 78.4870),
  // Warangal corridor (NH163)
  T('Bibinagar', 17.4733, 78.8167), T('Bhongir', 17.51, 78.889, true), T('Aler', 17.6465, 79.03), T('Jangaon', 17.724, 79.152, true), T('Station Ghanpur', 17.9647, 79.3), T('Hanamkonda', 18.0072, 79.558, true), C('Warangal', 17.9689, 79.5941),
  // Vijayawada corridor (NH65)
  A('Hayathnagar', 17.326, 78.6), T('Pedda Amberpet', 17.3188, 78.6658), T('Choutuppal', 17.249, 78.895, true), T('Narketpally', 17.2, 79.198), T('Nalgonda', 17.057, 79.268, true), T('Suryapet', 17.1405, 79.6236, true), T('Kodad', 16.998, 79.966, true), T('Jaggayyapeta', 16.892, 80.097), T('Nandigama', 16.771, 80.286), C('Vijayawada', 16.5062, 80.648),
  C('Khammam', 17.2473, 80.1514),
  // Karimnagar / Nizamabad / Adilabad
  T('Siddipet', 18.1018, 78.852, true), T('Husnabad', 18.273, 79.138), C('Karimnagar', 18.4386, 79.1288), T('Peddapalli', 18.613, 79.372), T('Ramagundam', 18.755, 79.474, true), T('Mancherial', 18.87, 79.459),
  T('Kamareddy', 18.32, 78.34, true), T('Armoor', 18.792, 78.287), C('Nizamabad', 18.6725, 78.0941), T('Nirmal', 19.095, 78.344, true), C('Adilabad', 19.6641, 78.532), T('Jagtial', 18.789, 78.912),
  T('Sangareddy', 17.619, 78.085, true), T('Zaheerabad', 17.681, 77.607),
  // Bengaluru corridor (NH44)
  T('Shadnagar', 17.073, 78.206, true), T('Jadcherla', 16.764, 78.141), T('Mahabubnagar', 16.738, 77.985, true), T('Kothakota', 16.368, 77.946), C('Kurnool', 15.8281, 78.0373), C('Anantapur', 14.6819, 77.6006), T('Penukonda', 14.085, 77.597), T('Hindupur', 13.828, 77.491), C('Bengaluru', 12.9716, 77.5946),
  C('Hyderabad', 17.385, 78.4867), C('Tirupati', 13.6288, 79.4192), C('Chennai', 13.0827, 80.2707), C('Visakhapatnam', 17.6868, 83.2185),
]
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
const byName = new Map(GEO.map((g) => [norm(g.name), g]))
export function findPlace(name: string): Geo | null {
  const n = norm(name); if (!n) return null
  if (byName.has(n)) return byName.get(n)!
  const starts = GEO.find((g) => norm(g.name).startsWith(n)); if (starts) return starts
  return GEO.find((g) => n.includes(norm(g.name)) || norm(g.name).includes(n)) ?? null
}
export function searchPlaces(q: string, limit = 8): Geo[] {
  const n = norm(q); if (!n) return GEO.filter((g) => g.big).slice(0, limit)
  const rank = (g: Geo) => { const s = norm(g.name); return s === n ? 0 : s.startsWith(n) ? 1 : s.split(' ').some((w) => w.startsWith(n)) ? 2 : s.includes(n) ? 3 : 9 }
  return GEO.map((g) => ({ g, r: rank(g) })).filter((x) => x.r < 9).sort((a, b) => a.r - b.r || Number(!!b.g.big) - Number(!!a.g.big)).slice(0, limit).map((x) => x.g)
}
