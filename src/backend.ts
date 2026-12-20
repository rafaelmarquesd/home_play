// Camada de dados. Com as variáveis do Supabase configuradas, usa o banco online
// (os dois celulares veem a mesma coisa em tempo real). Sem elas, roda em MODO DEMO,
// com os dados salvos só neste navegador — útil para testar.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { seedTasks } from './seed'
import type { GameData, Settings, TableName } from './types'

export const EMAIL_DOMAIN = 'homeplay.app'
export const usernameToEmail = (u: string) => `${u.trim().toLowerCase()}@${EMAIL_DOMAIN}`

export interface Backend {
  mode: 'demo' | 'supabase'
  sessionUserId(): Promise<string | null>
  signIn(username: string, password: string): Promise<void>
  signOut(): Promise<void>
  changePassword(password: string): Promise<void>
  loadAll(): Promise<GameData>
  insert(table: TableName, row: Record<string, unknown>): Promise<void>
  insertMany(table: TableName, rows: Record<string, unknown>[]): Promise<void>
  update(table: TableName, id: string | number, patch: Record<string, unknown>): Promise<void>
  remove(table: TableName, id: string | number): Promise<void>
  createLogin(username: string, password: string): Promise<string>
  uploadPhoto(blob: Blob): Promise<string>
  savePushSubscription(row: { user_id: string; endpoint: string; p256dh: string; auth: string; device: string }): Promise<void>
  removePushSubscription(endpoint: string): Promise<void>
  subscribe(onChange: () => void): () => void
}

const DEFAULT_SETTINGS: Settings = { id: 1, weekly_goal: 100, auto_confirm_hours: 24, days_off_per_month: 2, reminder_hour: 21 }

// ---------------- Supabase ----------------

function supabaseBackend(url: string, key: string): Backend {
  const sb: SupabaseClient = createClient(url, key)
  const check = <T>(r: { data: T; error: { message: string } | null }) => {
    if (r.error) throw new Error(r.error.message)
    return r.data
  }
  return {
    mode: 'supabase',
    async sessionUserId() {
      const { data } = await sb.auth.getSession()
      return data.session?.user.id ?? null
    },
    async signIn(username, password) {
      const { error } = await sb.auth.signInWithPassword({ email: usernameToEmail(username), password })
      if (error) throw new Error('Usuário ou senha incorretos.')
    },
    async signOut() {
      await sb.auth.signOut()
    },
    async changePassword(password) {
      const { error } = await sb.auth.updateUser({ password })
      if (error) throw new Error(error.message)
    },
    async loadAll() {
      const since = new Date()
      since.setMonth(since.getMonth() - 4)
      const sinceISO = since.toISOString().slice(0, 10)
      const [profiles, tasks, completions, daysOff, settings] = await Promise.all([
        sb.from('profiles').select('*').order('created_at'),
        sb.from('tasks').select('*').order('sort'),
        sb.from('completions').select('*').gte('done_date', sinceISO).order('created_at', { ascending: false }).range(0, 9999),
        sb.from('days_off').select('*').gte('date', sinceISO),
        sb.from('settings').select('*').eq('id', 1).maybeSingle(),
      ])
      return {
        profiles: check(profiles) ?? [],
        tasks: check(tasks) ?? [],
        completions: check(completions) ?? [],
        days_off: check(daysOff) ?? [],
        settings: (check(settings) as Settings | null) ?? DEFAULT_SETTINGS,
      }
    },
    async insert(table, row) {
      check(await sb.from(table).insert(row))
    },
    async insertMany(table, rows) {
      check(await sb.from(table).insert(rows))
    },
    async update(table, id, patch) {
      check(await sb.from(table).update(patch).eq('id', id))
    },
    async remove(table, id) {
      check(await sb.from(table).delete().eq('id', id))
    },
    async createLogin(username, password) {
      // Cliente separado, para o admin continuar logado enquanto cria o novo login.
      const temp = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'hp-temp' } })
      const { data, error } = await temp.auth.signUp({ email: usernameToEmail(username), password })
      if (error) throw new Error(error.message)
      if (!data.user) throw new Error('Não foi possível criar o login.')
      return data.user.id
    },
    async uploadPhoto(blob) {
      const path = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.jpg`
      const { error } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' })
      if (error) throw new Error(error.message)
      return sb.storage.from('photos').getPublicUrl(path).data.publicUrl
    },
    async savePushSubscription(row) {
      check(await sb.from('push_subscriptions').upsert(row, { onConflict: 'endpoint' }))
    },
    async removePushSubscription(endpoint) {
      check(await sb.from('push_subscriptions').delete().eq('endpoint', endpoint))
    },
    subscribe(onChange) {
      const ch = sb
        .channel('home-play')
        .on('postgres_changes', { event: '*', schema: 'public' }, () => onChange())
        .subscribe()
      return () => {
        sb.removeChannel(ch)
      }
    },
  }
}

// ---------------- Modo demo (localStorage) ----------------

interface DemoStore {
  data: GameData
  users: Record<string, { id: string; password: string }>
}

const DEMO_KEY = 'homeplay-demo-v1'
const DEMO_SESSION = 'homeplay-demo-session'

function demoSeed(): DemoStore {
  const now = new Date().toISOString()
  const ids = { admin: crypto.randomUUID(), rafael: crypto.randomUUID(), wendy: crypto.randomUUID() }
  const data: GameData = {
    profiles: [
      { id: ids.admin, username: 'admin', display_name: 'Admin', emoji: '🛠️', color: '#6e6a73', role: 'admin', created_at: now },
      { id: ids.rafael, username: 'rafael', display_name: 'Rafael', emoji: '🦡', color: '#3a6ea5', role: 'player', created_at: now },
      { id: ids.wendy, username: 'wendy', display_name: 'Wendy', emoji: '🐿️', color: '#a8703f', role: 'player', created_at: now },
    ],
    tasks: seedTasks(ids.rafael, ids.wendy).map((t) => ({ ...t, id: crypto.randomUUID(), created_at: now })),
    completions: [],
    days_off: [],
    settings: { ...DEFAULT_SETTINGS },
  }
  return {
    data,
    users: {
      admin: { id: ids.admin, password: '1234' },
      rafael: { id: ids.rafael, password: '1234' },
      wendy: { id: ids.wendy, password: '1234' },
    },
  }
}

function demoBackend(): Backend {
  const listeners = new Set<() => void>()
  const read = (): DemoStore => {
    const raw = localStorage.getItem(DEMO_KEY)
    if (raw) return JSON.parse(raw)
    const s = demoSeed()
    localStorage.setItem(DEMO_KEY, JSON.stringify(s))
    return s
  }
  const write = (s: DemoStore) => {
    localStorage.setItem(DEMO_KEY, JSON.stringify(s))
    listeners.forEach((l) => l())
  }
  const rows = (s: DemoStore, table: TableName) => s.data[table] as unknown as Record<string, unknown>[]
  window.addEventListener('storage', (e) => {
    if (e.key === DEMO_KEY) listeners.forEach((l) => l())
  })

  return {
    mode: 'demo',
    async sessionUserId() {
      return localStorage.getItem(DEMO_SESSION)
    },
    async signIn(username, password) {
      const u = read().users[username.trim().toLowerCase()]
      if (!u || u.password !== password) throw new Error('Usuário ou senha incorretos.')
      localStorage.setItem(DEMO_SESSION, u.id)
    },
    async signOut() {
      localStorage.removeItem(DEMO_SESSION)
    },
    async changePassword(password) {
      const s = read()
      const id = localStorage.getItem(DEMO_SESSION)
      for (const u of Object.values(s.users)) if (u.id === id) u.password = password
      write(s)
    },
    async loadAll() {
      return structuredClone(read().data)
    },
    async insert(table, row) {
      const s = read()
      rows(s, table).push({ id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row })
      write(s)
    },
    async insertMany(table, list) {
      const s = read()
      for (const row of list) rows(s, table).push({ id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row })
      write(s)
    },
    async update(table, id, patch) {
      const s = read()
      if (table === 'settings') Object.assign(s.data.settings, patch)
      else {
        const r = rows(s, table).find((x) => x.id === id)
        if (r) Object.assign(r, patch)
      }
      write(s)
    },
    async remove(table, id) {
      const s = read()
      const list = rows(s, table)
      const i = list.findIndex((x) => x.id === id)
      if (i >= 0) list.splice(i, 1)
      if (table === 'tasks') s.data.completions = s.data.completions.filter((c) => c.task_id !== id)
      write(s)
    },
    async createLogin(username, password) {
      const s = read()
      const u = username.trim().toLowerCase()
      if (s.users[u]) throw new Error('Esse usuário já existe.')
      const id = crypto.randomUUID()
      s.users[u] = { id, password }
      s.data.profiles.push({ id, username: u, display_name: u, emoji: '🙂', color: '#7c6cff', role: 'pending', created_at: new Date().toISOString() })
      write(s)
      return id
    },
    async uploadPhoto(blob) {
      return await new Promise<string>((resolve) => {
        const r = new FileReader()
        r.onload = () => resolve(String(r.result))
        r.readAsDataURL(blob)
      })
    },
    async savePushSubscription() {
      // modo demo: não há servidor para enviar notificações
    },
    async removePushSubscription() {},
    subscribe(onChange) {
      listeners.add(onChange)
      return () => listeners.delete(onChange)
    },
  }
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const backend: Backend = url && key ? supabaseBackend(url, key) : demoBackend()

/** Reduz a foto antes de enviar (máx. 1000px, JPEG) para economizar dados e espaço. */
export async function compressImage(file: File, max = 1000): Promise<Blob> {
  const img = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.width * scale)
  canvas.height = Math.round(img.height * scale)
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  return await new Promise<Blob>((res) => canvas.toBlob((b) => res(b!), 'image/jpeg', 0.75))
}
