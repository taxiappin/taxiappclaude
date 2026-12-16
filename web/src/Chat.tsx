import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './api'
import { useApp } from './ctx'
import type { Chat, Msg } from './types'
import { Back, Empty, Spinner } from './ui'

const time = (ms: number) => { const d = new Date(ms), n = new Date(); return d.toDateString() === n.toDateString() ? d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) }
const Av = ({ c }: { c: Pick<Chat, 'title' | 'online' | 'kind'> }) => <span className={'av cav' + (c.kind === 'support' ? ' sup' : '')}>{c.kind === 'support' ? '?' : c.title[0]}{c.online && <i className="on-dot" />}</span>

export function ChatList() {
  const { openChatWith, unreadChats } = useApp()
  const [filter, setFilter] = useState('all'), [q, setQ] = useState(''), [chats, setChats] = useState<Chat[] | null>(null)
  const load = useCallback(() => api('/chats?filter=' + filter).then((r) => setChats(r.chats)).catch(() => setChats([])), [filter])
  useEffect(() => { setChats(null); load() }, [load])
  useEffect(() => { const i = setInterval(load, 8000), h = () => load(); window.addEventListener('tx-msg', h); return () => { clearInterval(i); window.removeEventListener('tx-msg', h) } }, [load])
  const shown = (chats ?? []).filter((c) => c.title.toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="page chats"><h1>Chats</h1>
      <div className="inline"><div className="search plain grow"><input placeholder="Search chats…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search chats" /></div><button className="btn ghost sm" onClick={() => openChatWith(null)}>Support</button></div>
      <div className="chips scroll">{[['all', `All${filter === 'all' && chats ? ` (${chats.length})` : ''}`], ['rider', 'Riders'], ['driver', 'Drivers'], ['support', 'Support']].map(([k, l]) => <button key={k} className={'chip' + (filter === k ? ' on' : '')} onClick={() => setFilter(k)}>{l}</button>)}</div>
      {chats === null && <div className="center pad"><Spinner /></div>}
      {chats && !shown.length && <Empty title="No conversations" text="Chat with a driver or rider from a ride, or message our support desk." action="Message support" onAction={() => openChatWith(null)} />}
      <div className="clist">{shown.map((c) => (
        <button key={c.id} className="crow" onClick={() => openChatWith(c.kind === 'support' ? null : c.otherId)}>
          <Av c={c} /><span className="who"><b>{c.title}{c.role !== 'Support' && <em className="role">{c.role}</em>}</b><small className={c.unread ? 'strong' : 'muted'}>{c.last ? (c.last.mine ? 'You: ' : '') + c.last.text : 'No messages yet'}</small></span>
          <span className="cmeta"><small className="muted">{c.last ? time(c.last.at) : ''}</small>{c.unread > 0 && <i className="count">{c.unread}</i>}</span></button>))}</div>
      {unreadChats > 0 && <p className="fine center">{unreadChats} unread</p>}
    </div>)
}

const QUICK = ['On my way! 🏃', 'Got stuck in traffic 🚗', 'Reached the location 📍', 'Please call me', 'Thank you 🙏']
const EMOJI = ['🤩', '😂', '😅', '😎', '😐', '🙂', '😢', '👍']
export function ChatView({ id, onBack }: { id: string; onBack: () => void }) {
  const { toast } = useApp()
  const [chat, setChat] = useState<Chat | null>(null), [msgs, setMsgs] = useState<Msg[] | null>(null), [text, setText] = useState(''), [sending, setSending] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const load = useCallback(() => api(`/chats/${id}/messages`).then((r) => { setChat(r.chat); setMsgs(r.messages) }).catch(() => setMsgs([])), [id])
  useEffect(() => { load(); const i = setInterval(load, 5000), h = (e: Event) => { if ((e as CustomEvent).detail?.chatId === id) load() }; window.addEventListener('tx-msg', h); return () => { clearInterval(i); window.removeEventListener('tx-msg', h) } }, [load, id])
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [msgs?.length])
  const send = async (body: object) => {
    setSending(true)
    try { const r = await api(`/chats/${id}/messages`, 'POST', body); setMsgs((m) => (m && !m.some((x) => x.id === r.message.id) ? [...m, { id: r.message.id, mine: true, text: r.message.text, kind: r.message.kind, lat: r.message.lat, lng: r.message.lng, at: r.message.at, expires: r.message.expires }] : m)); setText('') }
    catch (e: any) { toast(e.message) } finally { setSending(false) }
  }
  const share = () => navigator.geolocation ? navigator.geolocation.getCurrentPosition((p) => send({ kind: 'location', lat: p.coords.latitude, lng: p.coords.longitude }), () => send({ kind: 'location', lat: 17.4126, lng: 78.4482 }), { timeout: 4000 }) : send({ kind: 'location', lat: 17.4126, lng: 78.4482 })
  return (
    <div className="chatview">
      <header className="chat-head"><button className="back" onClick={onBack} aria-label="Back"><Back /></button>{chat && <Av c={chat} />}<div><b>{chat?.title ?? '…'}</b><small className="muted">{chat ? (chat.kind === 'support' ? 'Support' : chat.role) + (chat.online ? ' · online' : '') : ''}</small></div></header>
      <div className="msgs"><p className="expire">⏱ MESSAGES AUTOMATICALLY EXPIRE IN 24 HOURS</p>
        {msgs === null && <div className="center pad"><Spinner /></div>}
        {msgs?.map((m) => <div key={m.id} className={'bub' + (m.mine ? ' me' : '')}>{m.kind === 'location' ? <a href={`https://www.google.com/maps?q=${m.lat},${m.lng}`} target="_blank" rel="noreferrer">📍 Shared location<small>Open in maps</small></a> : m.text}<small>{time(m.at)}</small></div>)}
        <div ref={end} /></div>
      <div className="composer">
        <div className="quick">{QUICK.map((q) => <button key={q} onClick={() => send({ text: q })} disabled={sending}>{q}</button>)}</div>
        <div className="emoji">{EMOJI.map((e) => <button key={e} onClick={() => setText((t) => t + e)} aria-label={'Add ' + e}>{e}</button>)}</div>
        <form className="send" onSubmit={(e) => { e.preventDefault(); if (text.trim()) send({ text }) }}>
          <button type="button" className="round loc" onClick={share} aria-label="Share location"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg></button>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message…" maxLength={1000} aria-label="Message" />
          <button type="button" className="round send-b" disabled={sending || !text.trim()} onClick={() => text.trim() && send({ text })} aria-label="Send"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4z" /></svg></button>
        </form></div>
    </div>)
}
