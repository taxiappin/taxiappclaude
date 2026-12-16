import { createContext, useContext } from 'react'
import type { Trip, User } from './types'
import { dict, type Key, type Lang } from './i18n'
export type Tab = 'home' | 'market' | 'request' | 'rides' | 'chat'
export type Overlay = { k: 'chat'; id: string } | { k: 'notifs' } | { k: 'earn' } | { k: 'profile' } | { k: 'prefs' } | { k: 'wallet' } | { k: 'pass' } | { k: 'referrals' } | { k: 'reviews' } | { k: 'leaderboard' } | { k: 'analytics' } | { k: 'places' } | { k: 'safety' } | { k: 'admin' } | { k: 'receipt'; id: string } | null
export type Config = { demo: boolean; promo: string; demoLogin: { phone: string; password: string } | null }
export type Ctx = {
  user: User; setUser: (u: User) => void; lang: Lang; t: (k: Key) => string
  trip: Trip | null; setTrip: (t: Trip | null) => void; driverLoc: { lat: number; lng: number } | null
  toast: (m: string) => void; mode: 'rider' | 'driver'; setMode: (m: 'rider' | 'driver') => void; logout: () => void
  goTab: (t: Tab, sub?: string) => void; open: (o: Overlay) => void; openChatWith: (userId: string | null) => Promise<void>
  unreadChats: number; unreadNotifs: number; refreshBadges: () => void
}
export const AppCtx = createContext<Ctx>(null as any)
export const useApp = () => useContext(AppCtx)
export const mk = (lang: Lang) => (k: Key) => dict[lang][k] ?? dict.en[k]
