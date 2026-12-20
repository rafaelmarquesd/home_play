import { useState } from 'react'
import { useGame } from '../App'
import { backend } from '../backend'
import { Avatar } from '../ui'
import { useTheme, type ThemeChoice } from '../theme'
import { NotificationsCard } from './Notifications'

export default function Me({ onLogout }: { onLogout: () => void }) {
  const { me, act } = useGame()
  const [pass, setPass] = useState('')
  const theme = useTheme()

  return (
    <div className="page">
      <div className="me-head">
        <Avatar p={me} size={72} />
        <h1>{me.display_name}</h1>
        <p className="muted">@{me.username}{me.role === 'admin' ? ' · administrador' : ''}</p>
      </div>

      {me.role === 'player' && <NotificationsCard />}

      <section className="card">
        <h3>Aparência</h3>
        <div className="theme-toggle">
          {([['light', '☀️ Claro'], ['dark', '🌙 Escuro'], ['auto', '📱 Auto']] as [ThemeChoice, string][]).map(([id, label]) => (
            <button key={id} className={theme.choice === id ? 'active' : ''} onClick={() => theme.set(id)}>{label}</button>
          ))}
        </div>
        <p className="hint">Automático segue o tema do celular. Cada aparelho guarda a sua escolha.</p>
      </section>

      <section className="card">
        <h3>Trocar senha</h3>
        <input type="password" placeholder="Nova senha (mín. 6 caracteres)" value={pass} onChange={(e) => setPass(e.target.value)} />
        <button
          className="btn btn-primary btn-block"
          disabled={pass.length < 6}
          onClick={async () => {
            if (await act(() => backend.changePassword(pass), 'Senha alterada')) setPass('')
          }}
        >
          Salvar nova senha
        </button>
      </section>

      <section className="card">
        <h3>Instalar no celular</h3>
        <p className="muted small">
          iPhone: no Safari, toque em Compartilhar → “Adicionar à Tela de Início”.<br />
          Android: no Chrome, toque em ⋮ → “Instalar app” ou “Adicionar à tela inicial”.
        </p>
      </section>

      <button className="btn btn-ghost btn-block" onClick={onLogout}>Sair</button>
    </div>
  )
}
