export class ApiError extends Error { constructor(msg: string, public status: number) { super(msg) } }
// test build: each browser tab has its own login (sessionStorage) while rides/drivers are shared between tabs
const memStore = (): Storage => { const m: Record<string, string> = {}; return { getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => { m[k] = String(v) }, removeItem: (k: string) => { delete m[k] } } as Storage }
export const store: Storage = (() => { try { const s = import.meta.env.VITE_MOCK ? sessionStorage : localStorage; s.setItem('__t', '1'); s.removeItem('__t'); return s } catch { return memStore() } })()
let token: string | null = store.getItem('tx_token')
export const getToken = () => token
export const setToken = (t: string | null) => { token = t; t ? store.setItem('tx_token', t) : store.removeItem('tx_token') }
export async function api<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let r: Response
  try {
    r = await fetch('/api' + path, { method, headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) })
  } catch { throw new ApiError('No internet connection. Please try again.', 0) }
  const data = await r.json().catch(() => ({}))
  if (!r.ok) { if (r.status === 401 && token) window.dispatchEvent(new Event('tx-logout')); throw new ApiError(data.error ?? 'Something went wrong', r.status) }
  return data as T
}
export const inr = (n: number | null | undefined) => (n == null ? '₹--' : (n < 0 ? '-₹' : '₹') + Math.abs(Math.round(n)).toLocaleString('en-IN'))
