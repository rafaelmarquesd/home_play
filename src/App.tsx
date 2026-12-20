import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { backend } from './backend'
import type { GameData, Profile } from './types'
import Login from './screens/Login'
import Today from './screens/Today'
import Feed from './screens/Feed'
import Scoreboard from './screens/Scoreboard'
import Admin from './screens/Admin'
import Me from './screens/Me'
import { effectiveStatus } from './game'

interface Ctx {
  data: GameData
  me: Profile
  players: Profile[]
  partner: Profile | null
  reload: () => Promise<void>
  /** Executa uma alteração, mostra erro se falhar e recarrega os dados. */
  act: (fn: () => Promise<unknown>, okMsg?: string) => Promise<boolean>
  toast: (msg: string) => void
}

const GameCtx = createContext<Ctx | null>(null)
export const useGame = () => useContext(GameCtx)!

type Tab = 'today' | 'feed' | 'score' | 'admin' | 'me'

export default function App() {
  const [userId, setUserId] = useState<string | null | undefined>(undefined)
  const [data, setData] = useState<GameData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>(() => (new URLSearchParams(location.search).get('tab') === 'feed' ? 'feed' : 'today'))
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  const reload = useCallback(async () => {
    try {
      setData(await backend.loadAll())
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [])

  useEffect(() => {
    backend.sessionUserId().then(setUserId)
    // tocar numa notificação com o app aberto → vai para a aba Casal
    const onMsg = (e: MessageEvent) => e.data?.type === 'open-tab' && setTab('feed')
    navigator.serviceWorker?.addEventListener('message', onMsg)
    if (location.search) history.replaceState(null, '', location.pathname)
    return () => navigator.serviceWorker?.removeEventListener('message', onMsg)
  }, [])

  useEffect(() => {
    if (!userId) return
    reload()
    const unsub = backend.subscribe(() => reload())
    // recarrega de tempos em tempos (para as confirmações automáticas de 24h aparecerem)
    const timer = setInterval(reload, 60_000)
    const onVisible = () => document.visibilityState === 'visible' && reload()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      unsub()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [userId, reload])

  const toast = useCallback((msg: string) => {
    setToastMsg(msg)
    setTimeout(() => setToastMsg((m) => (m === msg ? null : m)), 2600)
  }, [])

  const act = useCallback(
    async (fn: () => Promise<unknown>, okMsg?: string) => {
      try {
        await fn()
        await reload()
        if (okMsg) toast(okMsg)
        return true
      } catch (e) {
        toast(`Erro: ${(e as Error).message}`)
        return false
      }
    },
    [reload, toast],
  )

  if (userId === undefined) return <Splash />
  if (!userId) return <Login onLogin={(id) => setUserId(id)} />

  const logout = async () => {
    await backend.signOut()
    setData(null)
    setError(null)
    setUserId(null)
    setTab('today')
  }
  if (!data)
    return error ? (
      <Splash text={`Erro ao carregar: ${error}`}>
        <button className="btn btn-primary" onClick={reload}>Tentar de novo</button>
        <button className="btn btn-ghost" onClick={logout}>Sair</button>
      </Splash>
    ) : (
      <Splash />
    )

  const me = data.profiles.find((p) => p.id === userId)
  if (!me || me.role === 'pending') {
    return (
      <Splash text="Seu login ainda não foi ativado pelo admin.">
        <button className="btn" onClick={logout}>Sair</button>
      </Splash>
    )
  }

  const players = data.profiles.filter((p) => p.role === 'player')
  const partner = me.role === 'player' ? players.find((p) => p.id !== me.id) ?? null : null
  const isAdmin = me.role === 'admin'
  const current: Tab = isAdmin && tab === 'today' ? 'admin' : tab

  // pendências do parceiro para eu revisar (badge na aba Casal)
  const toReview = partner
    ? data.completions.filter((c) => c.user_id === partner.id && effectiveStatus(c, data.settings.auto_confirm_hours) === 'pending').length
    : 0

  const tabs: { id: Tab; icon: string; label: string; badge?: number }[] = isAdmin
    ? [
        { id: 'admin', icon: '🛠️', label: 'Admin' },
        { id: 'score', icon: '🏆', label: 'Placar' },
        { id: 'feed', icon: '📰', label: 'Atividade' },
        { id: 'me', icon: '⚙️', label: 'Conta' },
      ]
    : [
        { id: 'today', icon: '✅', label: 'Tarefas' },
        { id: 'feed', icon: '💑', label: 'Casal', badge: toReview },
        { id: 'score', icon: '🏆', label: 'Placar' },
        { id: 'me', icon: '🙂', label: 'Eu' },
      ]

  return (
    <GameCtx.Provider value={{ data, me, players, partner, reload, act, toast }}>
      <div className="app">
        {backend.mode === 'demo' && <div className="demo-bar">Modo demo · dados só neste navegador</div>}
        <main className="content">
          {current === 'today' && <Today />}
          {current === 'feed' && <Feed />}
          {current === 'score' && <Scoreboard />}
          {current === 'admin' && <Admin />}
          {current === 'me' && <Me onLogout={logout} />}
        </main>
        <nav className="tabbar">
          {tabs.map((t) => (
            <button key={t.id} className={`tab ${current === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
              <span className="tab-icon">
                {t.icon}
                {!!t.badge && <span className="badge">{t.badge}</span>}
              </span>
              <span className="tab-label">{t.label}</span>
            </button>
          ))}
        </nav>
        {toastMsg && <div className="toast">{toastMsg}</div>}
      </div>
    </GameCtx.Provider>
  )
}

function Splash({ text, children }: { text?: string; children?: React.ReactNode }) {
  return (
    <div className="splash">
      <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" width={88} height={88} />
      <h1>Home Play</h1>
      {text ? <p>{text}</p> : <div className="spinner" />}
      {children}
    </div>
  )
}
