import { useState } from 'react'
import { useGame } from '../App'
import { backend } from '../backend'
import { addDays, dayLabel, timeAgo, today } from '../dates'
import { canStillContest, effectiveStatus, isRetroactive } from '../game'
import type { Completion } from '../types'
import { Avatar, Empty, Sheet, StatusChip } from '../ui'
import { CompletionDetail } from './Today'

export default function Feed() {
  const { data, me, partner, act } = useGame()
  const [contesting, setContesting] = useState<Completion | null>(null)
  const [reason, setReason] = useState('')
  const [detail, setDetail] = useState<Completion | null>(null)
  const hours = data.settings.auto_confirm_hours
  const since = addDays(today(), -10)
  const isAdmin = me.role === 'admin'

  const recent = data.completions
    .filter((c) => c.done_date >= since)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))

  const toReview = partner ? recent.filter((c) => c.user_id === partner.id && effectiveStatus(c, hours) === 'pending') : []
  const myContested = recent.filter((c) => c.user_id === me.id && effectiveStatus(c, hours) === 'contested')
  const theirContested = partner ? recent.filter((c) => c.user_id === partner.id && effectiveStatus(c, hours) === 'contested') : []
  const offs = data.days_off.filter((o) => o.date >= since).sort((a, b) => b.date.localeCompare(a.date))

  const confirm = (c: Completion) =>
    act(() => backend.update('completions', c.id, { status: 'confirmed', reviewed_by: me.id, reviewed_at: new Date().toISOString(), contest_reason: null }), 'Confirmado ✓')

  const sendContest = async () => {
    if (!contesting || !reason.trim()) return
    const ok = await act(
      () => backend.update('completions', contesting.id, { status: 'contested', contest_reason: reason.trim(), reviewed_by: me.id, reviewed_at: new Date().toISOString() }),
      'Contestação enviada',
    )
    if (ok) {
      setContesting(null)
      setReason('')
    }
  }

  const profileOf = (id: string) => data.profiles.find((p) => p.id === id)
  const taskOf = (id: string) => data.tasks.find((t) => t.id === id)

  const Item = ({ c, actions }: { c: Completion; actions?: React.ReactNode }) => {
    const p = profileOf(c.user_id)
    const t = taskOf(c.task_id)
    const st = effectiveStatus(c, hours)
    return (
      <div className="feed-item">
        {p && <Avatar p={p} size={36} />}
        <div className="feed-body" onClick={() => setDetail(c)}>
          <div>
            <b>{p?.display_name}</b> {t?.kind === 'bonus' ? 'fez o bônus' : 'fez'} <b>{t?.emoji} {t?.title}</b>
          </div>
          <div className="feed-meta">
            {dayLabel(c.done_date)} · {timeAgo(c.created_at)}
            {isRetroactive(c) && <span className="chip chip-retro">marcado depois</span>}
            {c.photo_url && <span> · 📷</span>}
            {c.note && <span> · 📝</span>}
          </div>
          <StatusChip status={st} />
          {st === 'contested' && c.contest_reason && <div className="feed-reason">“{c.contest_reason}”</div>}
        </div>
        {actions && <div className="feed-actions">{actions}</div>}
      </div>
    )
  }

  return (
    <div className="page">
      <h1 className="page-title">{isAdmin ? 'Atividade' : 'Casal'}</h1>

      {!isAdmin && (
        <>
          <h2 className="section-title">Para você revisar {toReview.length > 0 && <span className="badge-inline">{toReview.length}</span>}</h2>
          <p className="hint">Se não fizer nada, confirma sozinho em {hours}h.</p>
          {toReview.length ? (
            <div className="list">
              {toReview.map((c) => (
                <Item
                  key={c.id}
                  c={c}
                  actions={
                    canStillContest(c, hours) && (
                      <>
                        <button className="btn btn-small btn-primary" onClick={() => confirm(c)}>✓</button>
                        <button className="btn btn-small btn-danger" onClick={() => setContesting(c)}>✗</button>
                      </>
                    )
                  }
                />
              ))}
            </div>
          ) : (
            <Empty>Nada pendente 🎉</Empty>
          )}

          {(myContested.length > 0 || theirContested.length > 0) && <h2 className="section-title">Em discussão ⚠️</h2>}
          {myContested.map((c) => (
            <Item key={c.id} c={c} actions={<button className="btn btn-small btn-ghost" onClick={() => act(() => backend.remove('completions', c.id), 'Registro desfeito')}>Desfazer</button>} />
          ))}
          {theirContested.map((c) => (
            <Item key={c.id} c={c} actions={<button className="btn btn-small btn-primary" onClick={() => confirm(c)}>Aceitar</button>} />
          ))}
        </>
      )}

      {offs.length > 0 && (
        <>
          <h2 className="section-title">Folgas</h2>
          <div className="list">
            {offs.map((o) => {
              const p = profileOf(o.user_id)
              return (
                <div key={o.id} className="feed-item">
                  {p && <Avatar p={p} size={36} />}
                  <div className="feed-body">
                    <b>{p?.display_name}</b> usou uma folga 😴
                    <div className="feed-meta">{dayLabel(o.date)}</div>
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}

      <h2 className="section-title">Últimos dias</h2>
      {recent.length ? (
        <div className="list">
          {recent.slice(0, 80).map((c) => (
            <Item
              key={c.id}
              c={c}
              actions={
                isAdmin && (
                  <button
                    className="btn btn-danger btn-cancel"
                    onClick={() => window.confirm('Cancelar este check-in? Os pontos dele saem do placar.') && act(() => backend.remove('completions', c.id), 'Check-in cancelado')}
                  >
                    ✕ Cancelar
                  </button>
                )
              }
            />
          ))}
        </div>
      ) : (
        <Empty>Ninguém marcou nada ainda.</Empty>
      )}

      <Sheet open={!!contesting} onClose={() => setContesting(null)} title="Contestar registro">
        <p className="muted">Explique o que aconteceu. O registro não conta pontos até vocês resolverem.</p>
        <textarea autoFocus rows={3} placeholder="Ex.: a louça da janta ficou na pia" value={reason} onChange={(e) => setReason(e.target.value)} />
        <button className="btn btn-danger btn-block btn-big" disabled={!reason.trim()} onClick={sendContest}>Enviar contestação</button>
      </Sheet>
      <Sheet open={!!detail} onClose={() => setDetail(null)} title="Registro">
        {detail && <CompletionDetail c={detail} />}
      </Sheet>
    </div>
  )
}
