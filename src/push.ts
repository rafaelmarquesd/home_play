// Notificações no celular (Web Push).
import { backend } from './backend'

const BASE = import.meta.env.BASE_URL
const DENIED = 'As notificações estão bloqueadas para o Home Play. Libere nos ajustes do celular (ou do navegador) e tente de novo.'

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${BASE}sw.js`, { scope: BASE }).catch(() => {})
  })
}

function b64urlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (s.length % 4)) % 4)
  const bin = atob((s + pad).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(new ArrayBuffer(bin.length))
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function bytesToB64url(b: ArrayBuffer | Uint8Array): string {
  const bytes = b instanceof Uint8Array ? b : new Uint8Array(b)
  let s = ''
  bytes.forEach((x) => (s += String.fromCharCode(x)))
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function registration() {
  return (await navigator.serviceWorker.getRegistration(BASE)) ?? (await navigator.serviceWorker.register(`${BASE}sw.js`, { scope: BASE }))
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null
  const reg = await navigator.serviceWorker.getRegistration(BASE)
  return (await reg?.pushManager.getSubscription()) ?? null
}

export async function enablePush(userId: string, vapidPublicKey: string) {
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error(DENIED)
  const reg = await registration()
  await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  const key = b64urlToBytes(vapidPublicKey)
  // se a chave do servidor mudou, refaz a inscrição
  const current = sub?.options.applicationServerKey
  if (sub && current && bytesToB64url(current) !== vapidPublicKey) {
    await sub.unsubscribe()
    sub = null
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  const json = sub.toJSON()
  await backend.savePushSubscription({
    user_id: userId,
    endpoint: sub.endpoint,
    p256dh: json.keys!.p256dh,
    auth: json.keys!.auth,
    device: navigator.userAgent.slice(0, 160),
  })
}

export async function disablePush() {
  const sub = await currentSubscription()
  if (!sub) return
  await backend.removePushSubscription(sub.endpoint).catch(() => {})
  await sub.unsubscribe()
}

export async function testNotification() {
  if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') throw new Error(DENIED)
  const reg = await registration()
  await reg.showNotification('Home Play 🦡🐿️', {
    body: 'As notificações estão funcionando neste celular.',
    icon: `${BASE}icon-192.png`,
    tag: 'test',
  })
}

/** Gera as chaves VAPID e o segredo do webhook no próprio navegador (nada passa por servidor). */
export async function generatePushKeys() {
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const pub = await crypto.subtle.exportKey('raw', kp.publicKey)
  const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey)
  const secret = crypto.getRandomValues(new Uint8Array(24))
  return { publicKey: bytesToB64url(pub), privateKey: jwk.d!, webhookSecret: bytesToB64url(secret) }
}
