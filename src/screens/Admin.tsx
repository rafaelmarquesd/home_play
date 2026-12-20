import { useState } from 'react'
import { useGame } from '../App'
import { backend } from '../backend'
import { addDays, dayLabel, today, weekStart } from '../dates'
import { biweeklyDue, effectiveStatus, fmt, weeklyPlanFor } from '../game'
import { seedTasks } from '../seed'
import type { Completion, Profile, Task } from '../types'
import { Avatar, Empty, Sheet, StatusChip } from '../ui'
import { CompletionDetail } from './Today'
import { NotificationsSetup } from './Notifications'

type Section = 'tasks' | 'players' | 'records' | 'rules'

export default function Admin() {
  const [section, setSection] = useState<Section>('tasks')
  return (
    <div className="page">
      <h1 className="page-title">Admin</h1>
      <div className="segmented">
        {([['tasks', 'Tarefas'], ['players', 'Jogadores'], ['records', 'Check-ins'], ['rules', 'Regras']] as const).map(([id, label]) => (
          <button key={id} className={section === id ? 'active' : ''} onClick={() => setSection(id)}>{label}</button>
        ))}
      </div>
      {section === 'tasks' && <TasksAdmin />}
      {section === 'players' && <PlayersAdmin />}
      {section === 'records' && <RecordsAdmin />}
      {section === 'rules' && <RulesAdmin />}
    </div>
  )
}

// ---------------- Tarefas ----------------

const FREQ_LABEL = { daily: 'todo dia', weekly: 'x por semana', biweekly: 'a cada 15 dias' }

function TasksAdmin() {
  const { data, players, act } = useGame()
  const [owner, setOwner] = useState<string>(players[0]?.id ?? 'bonus')
  const [editing, setEditing] = useState<Partial<Task> | null>(null)
  const goal = data.settings.weekly_goal
  const thisWeek = weekStart(today())
  const nextWeek = addDays(thisWeek, 7)

  const list = data.tasks
    .filter((t) => (owner === 'bonus' ? t.kind === 'bonus' : t.kind === 'fixed' && t.owner_id === owner))
    .sort((a, b) => a.sort - b.sort)

  const loadSeed = () => {
    const r = players.find((p) => p.username === 'rafael')?.id ?? null
    const w = players.find((p) => p.username === 'wendy')?.id ?? null
    if (!r || !w) return act(async () => { throw new Error('Crie e ative os logins "rafael" e "wendy" primeiro.') })
    if (!confirm('Criar as tarefas combinadas (fixas do Rafael, da Wendy e os bônus)?')) return
    return act(() => backend.insertMany('tasks', seedTasks(r, w) as unknown as Record<string, unknown>[]), 'Tarefas criadas')
  }

  return (
    <>
      <div className="owner-tabs">
        {players.map((p) => (
          <button key={p.id} className={owner === p.id ? 'active' : ''} onClick={() => setOwner(p.id)}>{p.emoji} {p.display_name}</button>
        ))}
        <button className={owner === 'bonus' ? 'active' : ''} onClick={() => setOwner('bonus')}>⭐ Bônus</button>
      </div>

      {owner !== 'bonus' && (
        <div className="card plan-card">
          {[thisWeek, nextWeek].map((w, i) => {
            const total = weeklyPlanFor(data.tasks, owner, w)
            return (
              <div key={w} className="week-row">
                <span>{i === 0 ? 'Previsto nesta semana' : 'Previsto na próxima'}</span>
                <b className={total === goal ? 'ok' : 'warn'}>{fmt(total)} pts</b>
              </div>
            )
          })}
          <p className="hint">
            A meta é sempre {goal}: se o total previsto for diferente (ex.: semana do banheiro), o app ajusta proporcionalmente. O ideal é a semana normal somar {goal}.
          </p>
        </div>
      )}

      <div className="list">
        {list.map((t) => (
          <button key={t.id} className={`task admin-task ${t.active ? '' : 'inactive'}`} onClick={() => setEditing(t)}>
            <span className="task-emoji">{t.emoji}</span>
            <div className="task-body">
              <div className="task-title">{t.title}</div>
              <div className="task-meta">
                {t.kind === 'bonus'
                  ? `+${fmt(Number(t.points))} ⭐ · até ${t.daily_limit}x/dia`
                  : `${t.frequency === 'weekly' ? `${t.times_per_week}x por semana` : FREQ_LABEL[t.frequency]} · ${fmt(Number(t.points))} pts por vez`}
                {t.frequency === 'biweekly' && t.kind === 'fixed' && ` · ${biweeklyDue(t, thisWeek) ? 'tem nesta semana' : 'próxima semana'}`}
                {!t.active && ' · desativada'}
              </div>
            </div>
            <span className="muted">›</span>
          </button>
        ))}
        {!list.length && <Empty>Nenhuma tarefa aqui.</Empty>}
      </div>

      <button
        className="btn btn-primary btn-block"
        onClick={() =>
          setEditing(
            owner === 'bonus'
              ? { kind: 'bonus', owner_id: null, frequency: 'daily', times_per_week: 7, points: 1, daily_limit: 1, emoji: '⭐', title: '', active: true, sort: list.length + 1 }
              : { kind: 'fixed', owner_id: owner, frequency: 'daily', times_per_week: 7, points: 1, daily_limit: 1, emoji: '✅', title: '', active: true, sort: list.length + 1 },
          )
        }
      >
        + Nova tarefa
      </button>
      {data.tasks.length === 0 && (
        <button className="btn btn-ghost btn-block" onClick={loadSeed}>Carregar tarefas combinadas</button>
      )}

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Editar tarefa' : 'Nova tarefa'}>
        {editing && <TaskForm initial={editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </>
  )
}

function TaskForm({ initial, onDone }: { initial: Partial<Task>; onDone: () => void }) {
  const { players, act } = useGame()
  const [t, setT] = useState<Partial<Task>>(initial)
  const set = (patch: Partial<Task>) => setT((x) => ({ ...x, ...patch }))
  const isBonus = t.kind === 'bonus'
  const thisWeek = weekStart(today())

  const save = async () => {
    if (!t.title?.trim()) return
    const row = {
      title: t.title.trim(),
      emoji: t.emoji || '✅',
      kind: t.kind,
      owner_id: isBonus ? null : t.owner_id,
      frequency: isBonus ? 'daily' : t.frequency,
      times_per_week: t.frequency === 'daily' ? 7 : t.frequency === 'biweekly' ? 1 : Number(t.times_per_week) || 1,
      points: Number(t.points) || 0,
      daily_limit: Number(t.daily_limit) || 1,
      anchor_date: t.frequency === 'biweekly' ? t.anchor_date ?? thisWeek : null,
      active: t.active ?? true,
      sort: Number(t.sort) || 0,
    }
    const ok = await act(() => (t.id ? backend.update('tasks', t.id, row) : backend.insert('tasks', row)), 'Tarefa salva')
    if (ok) onDone()
  }

  const del = async () => {
    if (!t.id || !confirm('Apagar esta tarefa e todos os registros dela? Para só pausar, use "desativada".')) return
    if (await act(() => backend.remove('tasks', t.id!), 'Tarefa apagada')) onDone()
  }

  return (
    <div className="form">
      <div className="row">
        <label className="w-emoji">Emoji<input value={t.emoji ?? ''} onChange={(e) => set({ emoji: e.target.value })} /></label>
        <label className="grow">Nome<input value={t.title ?? ''} onChange={(e) => set({ title: e.target.value })} /></label>
      </div>
      {!isBonus && (
        <>
          <label>
            De quem
            <select value={t.owner_id ?? ''} onChange={(e) => set({ owner_id: e.target.value })}>
              {players.map((p) => <option key={p.id} value={p.id}>{p.emoji} {p.display_name}</option>)}
            </select>
          </label>
          <label>
            Frequência
            <select value={t.frequency} onChange={(e) => set({ frequency: e.target.value as Task['frequency'] })}>
              <option value="daily">Todo dia</option>
              <option value="weekly">Algumas vezes por semana</option>
              <option value="biweekly">A cada 15 dias</option>
            </select>
          </label>
          {t.frequency === 'weekly' && (
            <label>Vezes por semana<input type="number" inputMode="numeric" min={1} max={14} value={t.times_per_week ?? 1} onChange={(e) => set({ times_per_week: Number(e.target.value) })} /></label>
          )}
          {t.frequency === 'biweekly' && (
            <label>
              Acontece
              <select value={biweeklyDue({ ...(t as Task), anchor_date: t.anchor_date ?? thisWeek }, thisWeek) ? 'this' : 'next'} onChange={(e) => set({ anchor_date: e.target.value === 'this' ? thisWeek : addDays(thisWeek, 7) })}>
                <option value="this">Nesta semana (e a cada 15 dias)</option>
                <option value="next">Na próxima semana (e a cada 15 dias)</option>
              </select>
            </label>
          )}
        </>
      )}
      <div className="row">
        <label className="grow">{isBonus ? '⭐ por vez' : 'Pontos por vez'}<input type="number" inputMode="decimal" step="0.5" min={0} value={t.points ?? 0} onChange={(e) => set({ points: Number(e.target.value) })} /></label>
        {isBonus && <label className="grow">Máx. por dia<input type="number" inputMode="numeric" min={1} value={t.daily_limit ?? 1} onChange={(e) => set({ daily_limit: Number(e.target.value) })} /></label>}
        <label className="grow">Ordem<input type="number" inputMode="numeric" value={t.sort ?? 0} onChange={(e) => set({ sort: Number(e.target.value) })} /></label>
      </div>
      <label className="switch">
        <input type="checkbox" checked={t.active ?? true} onChange={(e) => set({ active: e.target.checked })} /> Ativa
      </label>
      <button className="btn btn-primary btn-block btn-big" onClick={save} disabled={!t.title?.trim()}>Salvar</button>
      {t.id && <button className="btn btn-danger btn-block" onClick={del}>Apagar tarefa</button>}
    </div>
  )
}

// ---------------- Jogadores ----------------

function PlayersAdmin() {
  const { data, act } = useGame()
  const [editing, setEditing] = useState<Profile | null>(null)
  const [creating, setCreating] = useState(false)

  return (
    <>
      <div className="list">
        {data.profiles.map((p) => (
          <button key={p.id} className="task admin-task" onClick={() => setEditing(p)}>
            <Avatar p={p} size={40} />
            <div className="task-body">
              <div className="task-title">{p.display_name}</div>
              <div className="task-meta">@{p.username} · {p.role === 'admin' ? 'admin' : p.role === 'player' ? 'jogador' : 'aguardando ativação'}</div>
            </div>
            <span className="muted">›</span>
          </button>
        ))}
      </div>
      <button className="btn btn-primary btn-block" onClick={() => setCreating(true)}>+ Criar login de jogador</button>

      <Sheet open={!!editing} onClose={() => setEditing(null)} title="Editar perfil">
        {editing && (
          <ProfileForm
            initial={editing}
            onSave={async (patch) => {
              if (await act(() => backend.update('profiles', editing.id, patch), 'Perfil salvo')) setEditing(null)
            }}
          />
        )}
      </Sheet>
      <Sheet open={creating} onClose={() => setCreating(false)} title="Novo jogador">
        {creating && <CreatePlayer onDone={() => setCreating(false)} />}
      </Sheet>
    </>
  )
}

function ProfileForm({ initial, onSave }: { initial: Profile; onSave: (p: Partial<Profile>) => void }) {
  const [p, setP] = useState(initial)
  return (
    <div className="form">
      <div className="row">
        <label className="w-emoji">Emoji<input value={p.emoji} onChange={(e) => setP({ ...p, emoji: e.target.value })} /></label>
        <label className="grow">Nome no jogo<input value={p.display_name} onChange={(e) => setP({ ...p, display_name: e.target.value })} /></label>
        <label className="w-color">Cor<input type="color" value={p.color} onChange={(e) => setP({ ...p, color: e.target.value })} /></label>
      </div>
      <label>
        Tipo
        <select value={p.role} onChange={(e) => setP({ ...p, role: e.target.value as Profile['role'] })}>
          <option value="player">Jogador</option>
          <option value="admin">Admin</option>
          <option value="pending">Desativado</option>
        </select>
      </label>
      <button className="btn btn-primary btn-block btn-big" onClick={() => onSave({ display_name: p.display_name, emoji: p.emoji, color: p.color, role: p.role })}>Salvar</button>
    </div>
  )
}

function CreatePlayer({ onDone }: { onDone: () => void }) {
  const { act } = useGame()
  const [f, setF] = useState({ username: '', password: '', display_name: '', emoji: '🙂', color: '#7c6cff' })
  const valid = /^[a-z0-9._-]{3,}$/.test(f.username) && f.password.length >= 6 && f.display_name.trim()

  const save = async () => {
    const ok = await act(async () => {
      const id = await backend.createLogin(f.username, f.password)
      await backend.update('profiles', id, { display_name: f.display_name.trim(), emoji: f.emoji, color: f.color, role: 'player' })
    }, 'Jogador criado')
    if (ok) onDone()
  }

  return (
    <div className="form">
      <label>Usuário (para entrar)<input value={f.username} autoCapitalize="none" onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase().trim() })} placeholder="ex.: wendy" /></label>
      <label>Senha<input value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} placeholder="mínimo 6 caracteres" /></label>
      <div className="row">
        <label className="w-emoji">Emoji<input value={f.emoji} onChange={(e) => setF({ ...f, emoji: e.target.value })} /></label>
        <label className="grow">Nome no jogo<input value={f.display_name} onChange={(e) => setF({ ...f, display_name: e.target.value })} /></label>
        <label className="w-color">Cor<input type="color" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} /></label>
      </div>
      <button className="btn btn-primary btn-block btn-big" disabled={!valid} onClick={save}>Criar jogador</button>
    </div>
  )
}

// ---------------- Check-ins (cancelar registros) ----------------

type Period = 'week' | 'last' | 'month' | 'all'

function RecordsAdmin() {
  const { data, me, act } = useGame()
  const [who, setWho] = useState('all')
  const [period, setPeriod] = useState<Period>('week')
  const [sel, setSel] = useState<Completion | null>(null)
  const hours = data.settings.auto_confirm_hours
  const mon = weekStart(today())
  const range: [string, string] =
    period === 'week' ? [mon, addDays(mon, 6)]
    : period === 'last' ? [addDays(mon, -7), addDays(mon, -1)]
    : period === 'month' ? [today().slice(0, 7) + '-01', today()]
    : ['0000', '9999']
  const inRange = (d: string) => d >= range[0] && d <= range[1]

  const list = data.completions
    .filter((c) => (who === 'all' || c.user_id === who) && inRange(c.done_date))
    .sort((a, b) => b.done_date.localeCompare(a.done_date) || b.created_at.localeCompare(a.created_at))
    .slice(0, 200)
  const offs = data.days_off
    .filter((o) => (who === 'all' || o.user_id === who) && inRange(o.date))
    .sort((a, b) => b.date.localeCompare(a.date))

  const label = (c: Completion) => {
    const t = data.tasks.find((x) => x.id === c.task_id)
    const p = data.profiles.find((x) => x.id === c.user_id)
    return `${p?.display_name}: ${t?.title} (${dayLabel(c.done_date).toLowerCase()})`
  }
  const cancel = async (c: Completion) => {
    if (!confirm(`Cancelar o check-in de ${label(c)}? Os pontos dele saem do placar.`)) return
    if (await act(() => backend.remove('completions', c.id), 'Check-in cancelado')) setSel(null)
  }
  const setStatus = (c: Completion, status: Completion['status']) =>
    act(() => backend.update('completions', c.id, { status, reviewed_by: me.id, reviewed_at: new Date().toISOString() }), 'Registro atualizado').then((ok) => ok && setSel(null))

  return (
    <>
      <div className="row">
        <select className="grow" value={who} onChange={(e) => setWho(e.target.value)}>
          <option value="all">Todos</option>
          {data.profiles.filter((p) => p.role === 'player').map((p) => <option key={p.id} value={p.id}>{p.emoji} {p.display_name}</option>)}
        </select>
        <select className="grow" value={period} onChange={(e) => setPeriod(e.target.value as Period)}>
          <option value="week">Esta semana</option>
          <option value="last">Semana passada</option>
          <option value="month">Este mês</option>
          <option value="all">Tudo</option>
        </select>
      </div>
      <p className="hint">Toque em <b>Cancelar</b> para desfazer um check-in feito por engano. Toque no registro para ver foto, observação e mudar o status.</p>
      <div className="list">
        {list.map((c) => {
          const t = data.tasks.find((x) => x.id === c.task_id)
          const p = data.profiles.find((x) => x.id === c.user_id)
          return (
            <div key={c.id} className="record">
              <button className="record-main" onClick={() => setSel(c)}>
                {p && <Avatar p={p} size={38} />}
                <div className="task-body">
                  <div className="task-title">{t?.emoji} {t?.title ?? 'Tarefa apagada'}</div>
                  <div className="task-meta">{dayLabel(c.done_date)}{c.photo_url ? ' · 📷' : ''}{c.note ? ' · 📝' : ''}</div>
                  <StatusChip status={effectiveStatus(c, hours)} />
                </div>
              </button>
              <button className="btn btn-danger btn-cancel" onClick={() => cancel(c)}>✕ Cancelar</button>
            </div>
          )
        })}
        {!list.length && <Empty>Nenhum check-in neste período.</Empty>}
      </div>

      {offs.length > 0 && (
        <>
          <h2 className="section-title">Folgas</h2>
          <div className="list">
            {offs.map((o) => {
              const p = data.profiles.find((x) => x.id === o.user_id)
              return (
                <div key={o.id} className="record">
                  <div className="record-main">
                    {p && <Avatar p={p} size={38} />}
                    <div className="task-body">
                      <div className="task-title">😴 Folga de {p?.display_name}</div>
                      <div className="task-meta">{dayLabel(o.date)}</div>
                    </div>
                  </div>
                  <button
                    className="btn btn-danger btn-cancel"
                    onClick={() => confirm(`Cancelar a folga de ${p?.display_name} em ${dayLabel(o.date).toLowerCase()}?`) && act(() => backend.remove('days_off', o.id), 'Folga cancelada')}
                  >
                    ✕ Cancelar
                  </button>
                </div>
              )
            })}
          </div>
        </>
      )}

      <Sheet open={!!sel} onClose={() => setSel(null)} title="Check-in">
        {sel && (
          <div className="form">
            <CompletionDetail c={sel} />
            <button className="btn btn-primary btn-block" onClick={() => setStatus(sel, 'confirmed')}>Marcar como confirmado</button>
            <button className="btn btn-ghost btn-block" onClick={() => setStatus(sel, 'contested')}>Marcar como contestado</button>
            <button className="btn btn-danger btn-block" onClick={() => cancel(sel)}>Cancelar este check-in</button>
          </div>
        )}
      </Sheet>
    </>
  )
}

// ---------------- Regras ----------------

function RulesAdmin() {
  const { data, act } = useGame()
  const [s, setS] = useState(data.settings)
  return (
    <>
    <div className="card form">
      <label>Meta semanal da casa (pontos)<input type="number" inputMode="numeric" value={s.weekly_goal} onChange={(e) => setS({ ...s, weekly_goal: Number(e.target.value) })} /></label>
      <label>Horas para confirmar sozinho<input type="number" inputMode="numeric" value={s.auto_confirm_hours} onChange={(e) => setS({ ...s, auto_confirm_hours: Number(e.target.value) })} /></label>
      <label>Folgas por mês (cada um)<input type="number" inputMode="numeric" value={s.days_off_per_month} onChange={(e) => setS({ ...s, days_off_per_month: Number(e.target.value) })} /></label>
      {'reminder_hour' in data.settings && (
        <label>
          Lembrete da noite (tarefas diárias que faltam)
          <select value={s.reminder_hour ?? -1} onChange={(e) => setS({ ...s, reminder_hour: Number(e.target.value) < 0 ? null : Number(e.target.value) })}>
            <option value={-1}>Desligado</option>
            {[18, 19, 20, 21, 22, 23].map((h) => <option key={h} value={h}>{h}h</option>)}
          </select>
        </label>
      )}
      <button
        className="btn btn-primary btn-block btn-big"
        onClick={() => act(() => backend.update('settings', 1, { weekly_goal: s.weekly_goal, auto_confirm_hours: s.auto_confirm_hours, days_off_per_month: s.days_off_per_month, ...('reminder_hour' in data.settings ? { reminder_hour: s.reminder_hour ?? null } : {}) }), 'Regras salvas')}
      >
        Salvar regras
      </button>
    </div>
    <NotificationsSetup />
    </>
  )
}
