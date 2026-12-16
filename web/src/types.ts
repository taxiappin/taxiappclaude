export type RateCard = { min: number; perKm: number; waiting: number }
export type Prefs = { range: 'local' | 'intercity' | 'flexible'; mode: 'now' | 'later' | 'both'; radius: number; rates: { local: RateCard; intercity: RateCard } }
export type Costs = { mileage: number; fuelPrice: number; otherPerKm: number; margin: number }
export type VType = 'bike' | 'auto' | 'car' | 'truck'
export type Place = { name: string; lat: number; lng: number }
export type SoftPlace = { name: string; lat: number | null; lng: number | null }
export type DriverProfile = { category: string; vehicleType: VType; brand: string; model: string; plate: string; color: string; fuel: string; ratePerKm: number; minFare: number; online: boolean; kyc: 'pending' | 'submitted' | 'verified'; lat: number | null; lng: number | null; rating: number | null; upi: string; costs: Costs | null; prefs: Prefs }
export type User = { id: string; phone: string; email: string; name: string; lang: 'en' | 'te'; roles: string[]; city: string; emergency: { name: string; phone: string } | null; promoOptIn: boolean; driver: DriverProfile | null; admin?: boolean; referralCode?: string; womenSafety?: boolean; savedPlaces?: { label: string; name: string; lat: number; lng: number }[] }
export type Trip = {
  id: string; status: 'requested' | 'scheduled' | 'accepted' | 'arrived' | 'started' | 'completed' | 'cancelled'; vehicleType: VType; km: number; fare: number
  from: SoftPlace; to: SoftPlace; scheduledFor: string | null; startOtp?: string; rating: number | null; cancelReason: string | null; cancelFee?: number; cancelledBy?: string | null; stops?: { name: string; lat: number; lng: number; added: string; reached: boolean }[]; createdAt: number; updatedAt: number
  driver: { id: string; name: string; phone?: string; vehicleType: VType; model: string; plate: string; color: string; rating: number | null; lat: number | null; lng: number | null } | null
  rider: { id: string; name: string; phone?: string }
}
export type NearDriver = { id: string; name: string; vehicleType: VType; model: string; plate: string; lat: number; lng: number; ratePerKm: number; minFare: number; rating: number | null; distKm: number; fare: number | null; heading?: number }
export type QuoteOption = { type: VType; count: number; from: number | null; to: number | null; etaMin: number | null }
export type Stop = { name: string; lat: number; lng: number; km: number }
export type Match = { type: 'exact' | 'via' | 'nearby' | 'onroute'; boardIdx: number; alightIdx: number; board: string; alight: string; pickupOffKm: number; dropOffKm: number; legKm: number; price: number | null }
export type Post = { id: string; kind: 'offer' | 'request'; userId: string; name: string; rating: number | null; verified: boolean; from: SoftPlace; to: SoftPlace; stops: Stop[]; match?: Match; vehicleType: VType | null; when: string; now: boolean; intercity: boolean; vehiclePref: string; seats: number; seatsLeft: number | null; price: number | null; km: number; note: string; status: string; share?: string; expiresAt?: string | null; updated?: number | null; responses?: number; myResponse: string | null; vehicle: string | null }
export type Resp = { board: string | null; alight: string | null; legKm: number | null; id: string; userId: string; name: string; rating: number | null; vehicle: string | null; vehicleType: VType | null; seats: number; price: number | null; message: string; status: string }
export type Chat = { id: string; kind: 'user' | 'support'; title: string; otherId: string; role: 'Rider' | 'Driver' | 'Support'; online: boolean; last: { text: string; at: number; mine: boolean } | null; unread: number; lastAt: number }
export type Msg = { id: string; mine: boolean; text: string; kind: 'text' | 'location'; lat?: number; lng?: number; at: number; expires: number }
export type Notif = { id: string; title: string; body: string; type: string; at: number; read: boolean }
