import type { WebSocket } from 'ws'
const sockets = new Map<string, Set<WebSocket>>()
export const hub = {
  add(id: string, s: WebSocket) { (sockets.get(id) ?? sockets.set(id, new Set()).get(id)!).add(s) },
  remove(id: string, s: WebSocket) { sockets.get(id)?.delete(s) },
  send(id: string, msg: unknown) { const m = JSON.stringify(msg); sockets.get(id)?.forEach((s) => s.readyState === 1 && s.send(m)) },
}
