import type { Place } from './types'
export const HYD = { lat: 17.4126, lng: 78.4482 }
export const PLACES: Place[] = [
  { name: 'Banjara Hills', lat: 17.4126, lng: 78.4482 }, { name: 'Jubilee Hills', lat: 17.4326, lng: 78.4071 },
  { name: 'Hitech City', lat: 17.4435, lng: 78.3772 }, { name: 'Madhapur', lat: 17.4486, lng: 78.3908 },
  { name: 'Gachibowli', lat: 17.4401, lng: 78.3489 }, { name: 'Ameerpet', lat: 17.4375, lng: 78.4483 },
  { name: 'Begumpet', lat: 17.444, lng: 78.4676 }, { name: 'Secunderabad Station', lat: 17.4399, lng: 78.4983 },
  { name: 'Kukatpally', lat: 17.4948, lng: 78.3996 }, { name: 'Miyapur', lat: 17.4967, lng: 78.3535 },
  { name: 'Charminar', lat: 17.3616, lng: 78.4747 }, { name: 'Dilsukhnagar', lat: 17.3688, lng: 78.5247 },
  { name: 'Uppal', lat: 17.3984, lng: 78.5583 }, { name: 'LB Nagar', lat: 17.3457, lng: 78.5522 },
  { name: 'Shamshabad Airport', lat: 17.2403, lng: 78.4294 },
]
// Intercity suggestions (the server knows their coordinates too). Replace with a Places/geocoding API in production.
export const CITIES = ['Warangal', 'Vijayawada', 'Karimnagar', 'Suryapet', 'Nizamabad', 'Khammam', 'Tirupati', 'Visakhapatnam', 'Bengaluru', 'Chennai']
export const ALL_PLACE_NAMES = [...PLACES.map((p) => p.name), ...CITIES]
