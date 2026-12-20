import { useState } from 'react'
import { backend } from '../backend'
import { ThemeButton } from '../theme'

export default function Login({ onLogin }: { onLogin: (id: string) => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await backend.signIn(username, password)
      const id = await backend.sessionUserId()
      if (id) onLogin(id)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login">
      <ThemeButton />
      <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" width={96} height={96} />
      <h1>Home Play</h1>
      <p className="muted">A casa em dia vale ponto 🦡🐿️</p>
      <form onSubmit={submit} className="card login-card">
        <label>
          Usuário
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoCapitalize="none" autoCorrect="off" autoComplete="username" required />
        </label>
        <label>
          Senha
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
      </form>
      {backend.mode === 'demo' && (
        <p className="muted small center">Modo demo: entre com <b>rafael</b>, <b>wendy</b> ou <b>admin</b>, senha <b>1234</b>.</p>
      )}
    </div>
  )
}
