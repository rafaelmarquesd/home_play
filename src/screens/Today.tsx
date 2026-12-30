import { useEffect, useMemo, useRef, useState } from 'react'
import { useGame } from '../App'
import { backend, compressImage } from '../backend'
import { dayLabel, shortDate, today, weekStart, weekdayShort } from '../dates'
import { effectiveStatus, fmt, markableDays, scoreWeek, tasksForDay } from '../game'
import type { Completion, Task } from '../types'
import { Avatar, Progress, Sheet, StatusChip } from '../ui'
import { ThemeButton } from '../theme'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

export default function Today() {
  const { data, me, partner, act, toast } = useGame()
  const days = markableDays()
  const [date, setDate] = useState(today())
  const [checkin, setCheckin] = useState<Task | null>(null)
  const [detail, setDetail] = useState<Completion | null>(null)
  const chipsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    chipsRef.current?.querySelector('.day-chip.active')?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [date])
  const hours = data.settings.auto_confirm_hours
  const goal = data.settings.weekly_goal

  const monday = weekStart(date)
  const my = scoreWeek(data, me.id, monday)
  const their = partner ? scoreWeek(data, partner.id, monday) : null
  const fixed = tasksForDay(data, me.id, date)
  const bonusTasks = data.tasks.filter((t) => t.kind === 'bonus' && t.active).sort((a, b) => a.sort - b.sort)
  const isOff = data.days_off.some((o) => o.user_id === me.id && o.date === date)
  const month = date.slice(0, 7)
  const offsThisMonth = data.days_off.filter((o) => o.user_id === me.id && o.date.slice(0, 7) === month).length
  const offsLeft = data.settings.days_off_per_month - offsThisMonth

  const dailyLeft = fixed.filter((f) => f.task.frequency === 'daily' && !f.dayCompletions.length).length
  const remove = (c: Completion) => act(() => backend.remove('completions', c.id), 'Registro desfeito')

  const toggleOff = () => {
    const off = data.days_off.find((o) => o.user_id === me.id && o.date === date)
    if (off) return act(() => backend.remove('days_off', off.id), 'Folga cancelada')
    if (offsLeft <= 0) return act(async () => { throw new Error(`Você já usou as ${data.settings.days_off_per_month} folgas deste mês.`) })
    if (!confirm(`Usar uma folga em ${dayLabel(date).toLowerCase()}? As tarefas diárias desse dia saem da sua meta. Restam ${offsLeft}.`)) return
    return act(() => backend.insert('days_off', { user_id: me.id, date }), 'Folga registrada 😴')
  }

  /** Toque em qualquer parte do cartão: registra se ainda dá, senão abre o registro do dia. */
  const tapTask = (task: Task, canAdd: boolean, dayList: Completion[], reason?: string) => {
    if (canAdd) setCheckin(task)
    else if (dayList.length) setDetail(dayList[0])
    else if (reason) toast(reason)
  }
  const cardProps = (onTap: () => void) => ({
    role: 'button' as const,
    tabIndex: 0,
    onClick: onTap,
    onKeyDown: (e: React.KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onTap()),
  })

  return (
    <div className="page">
      <header className="greet">
        <div>
          <h1>{greeting()},<br />{me.display_name}</h1>
          <p className="muted">
            {dailyLeft > 0 && date === today() ? `Faltam ${dailyLeft} tarefa${dailyLeft > 1 ? 's' : ''} diária${dailyLeft > 1 ? 's' : ''} antes de dormir` : 'Bora pontuar!'}
          </p>
        </div>
        <div className="greet-side">
          <ThemeButton />
          <Avatar p={me} size={52} />
        </div>
      </header>

      <div className="day-chips" ref={chipsRef}>
        {days.map((d) => (
          <button key={d} className={`day-chip ${d === date ? 'active' : ''} ${weekStart(d) !== weekStart(today()) ? 'prev' : ''}`} onClick={() => setDate(d)}>
            <b>{shortDate(d).split('/')[0]}</b>
            <span>{weekdayShort(d)}</span>
            <i className="dot" />
          </button>
        ))}
      </div>

      <section className="week-card">
        <div className="week-stat">
          <span className="label">🏠 Casa da semana</span>
          <b className="big">{Math.floor(my.casa)}<small>/{goal}</small></b>
          <Progress value={my.pct} color="var(--tone-fixed)" height={8} />
        </div>
        <div className="week-stat">
          <span className="label">⭐ Bônus</span>
          <b className="big">{fmt(my.bonus)}{my.pct < 1 && my.bonusRaw > 0 ? <small> de {fmt(my.bonusRaw)}</small> : null}</b>
          {partner && their && (
            <div className="partner-row">
              <Avatar p={partner} size={22} />
              <Progress value={their.pct} color={partner.color} height={6} />
              <span className="small">{Math.floor(their.casa)}</span>
            </div>
          )}
        </div>
      </section>
      <p className="hint center week-total">
        🏆 Sua semana: <b>{fmt(my.total)} pts</b>
        {their && partner && <> · {partner.emoji} {fmt(their.total)} pts</>}
      </p>
      {my.pct < 1 && my.bonusRaw > 0 && <p className="hint">Seus bônus valem {Math.floor(my.pct * 100)}% porque a casa da semana está em {Math.floor(my.pct * 100)}%. Eles sobem junto conforme você faz as tarefas da casa.</p>}
      {date !== today() && <p className="hint center">Marcando para {dayLabel(date).toLowerCase()} ({shortDate(date)}) — fica registrado como retroativo.</p>}

      {isOff && (
        <div className="card off-banner">
          😴 Dia de folga: as tarefas diárias de {dayLabel(date).toLowerCase()} não contam na meta.
        </div>
      )}

      <h2 className="section-title">Tarefas de hoje</h2>
      <div className="list">
        {fixed.map(({ task, planned, weekCount, dayCompletions }) => {
          const isDaily = task.frequency === 'daily'
          const doneToday = dayCompletions.length > 0
          const full = !isDaily && weekCount >= planned
          // feita no dia escolhido (diária ou semanal) → aparece riscada, como as outras
          const done = doneToday || full
          const disabled = done || (isDaily && isOff)
          return (
            <div
              key={task.id}
              className={`task tone tone-fixed tappable ${done ? 'done' : ''}`}
              {...cardProps(() => tapTask(task, !disabled, dayCompletions, isDaily && isOff ? 'Dia de folga 😴' : 'Semana completa ✓'))}
            >
              <span className="task-emoji">{task.emoji}</span>
              <div className="task-body">
                <div className="task-title">{task.title}</div>
                <div className="task-meta">
                  {isDaily ? 'todo dia' : task.frequency === 'biweekly' ? 'quinzenal' : `${planned}x por semana`} · {fmt(Number(task.points))} pts
                </div>
                {!isDaily && planned > 1 && (
                  <div className="week-count" aria-label={`${Math.min(weekCount, planned)} de ${planned} na semana`}>
                    {Array.from({ length: planned }, (_, i) => <i key={i} className={i < weekCount ? 'on' : ''} />)}
                    <span>{Math.min(weekCount, planned)}/{planned} na semana{full && !doneToday ? ' · completa ✓' : ''}</span>
                  </div>
                )}
                {dayCompletions.map((c) => (
                  <button key={c.id} className="done-pill" onClick={(e) => { e.stopPropagation(); setDetail(c) }}>
                    {c.photo_url ? '📷 ' : ''}feito <StatusChip status={effectiveStatus(c, hours)} />
                  </button>
                ))}
              </div>
              <span className={`check ${done ? 'checked' : ''} ${disabled && !done ? 'off' : ''}`} aria-hidden="true">
                {done ? '✓' : ''}
              </span>
            </div>
          )
        })}
        {!fixed.length && <p className="muted center">Nenhuma tarefa fixa cadastrada ainda.</p>}
      </div>

      <div>
        <h2 className="section-title">Bônus ⭐</h2>
        <p className="subtitle">Contam para o prêmio do mês</p>
      </div>
      <div className="list">
        {bonusTasks.map((task) => {
          const mineToday = data.completions.filter((c) => c.task_id === task.id && c.user_id === me.id && c.done_date === date)
          const full = mineToday.length >= task.daily_limit
          return (
            <div key={task.id} className={`task tone tone-bonus tappable ${full ? 'done' : ''}`} {...cardProps(() => tapTask(task, !full, mineToday))}>
              <span className="task-emoji">{task.emoji}</span>
              <div className="task-body">
                <div className="task-title">{task.title}</div>
                <div className="task-meta">+{fmt(Number(task.points))} ⭐ · até {task.daily_limit}x por dia</div>
                {mineToday.map((c) => (
                  <button key={c.id} className="done-pill" onClick={(e) => { e.stopPropagation(); setDetail(c) }}>
                    {c.photo_url ? '📷 ' : ''}feito <StatusChip status={effectiveStatus(c, hours)} />
                  </button>
                ))}
              </div>
              <span className={`check star ${full ? 'checked' : ''}`} aria-hidden="true">
                {full ? '✓' : '⭐'}
              </span>
            </div>
          )
        })}
      </div>

      <button className="btn btn-ghost btn-block off-btn" onClick={toggleOff}>
        {isOff ? 'Cancelar folga deste dia' : `😴 Usar folga neste dia · restam ${Math.max(0, offsLeft)}`}
      </button>

      <CheckinSheet task={checkin} date={date} onClose={() => setCheckin(null)} />
      <Sheet open={!!detail} onClose={() => setDetail(null)} title="Registro">
        {detail && (
          <CompletionDetail
            c={detail}
            onUndo={async () => {
              if (await remove(detail)) setDetail(null)
            }}
          />
        )}
      </Sheet>
    </div>
  )
}

function CheckinSheet({ task, date, onClose }: { task: Task | null; date: string; onClose: () => void }) {
  const { me, act } = useGame()
  const [note, setNote] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo])

  const close = () => {
    setNote('')
    setPhoto(null)
    onClose()
  }

  const save = async () => {
    if (!task) return
    setBusy(true)
    const ok = await act(async () => {
      let photo_url: string | null = null
      if (photo) photo_url = await backend.uploadPhoto(await compressImage(photo, backend.mode === 'demo' ? 600 : 1000))
      await backend.insert('completions', {
        task_id: task.id,
        user_id: me.id,
        done_date: date,
        note: note.trim() || null,
        photo_url,
        status: 'pending',
      })
    }, task.kind === 'bonus' ? `+${fmt(Number(task.points))} ⭐` : 'Feito! ✅')
    setBusy(false)
    if (ok) close()
  }

  return (
    <Sheet open={!!task} onClose={close} title="Bora registrar ✨">
      <div className="field-label">Tarefa</div>
      <div className="pick-row">
        <div className="pick active">{task?.emoji} <span>{task?.title}</span></div>
      </div>
      <div className="field-label">Dia</div>
      <div className="pick-row">
        <div className="pick active"><b>{shortDate(date).split('/')[0]}</b> <span>{dayLabel(date)}</span></div>
      </div>
      <div className="field-label">Foto de check-in <span className="muted">(opcional)</span></div>
      <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
      {preview ? (
        <div className="photo-preview">
          <img src={preview} alt="" />
          <button className="btn btn-ghost" onClick={() => setPhoto(null)}>Remover foto</button>
        </div>
      ) : (
        <button className="photo-tile" onClick={() => fileRef.current?.click()}>📷<span>Tirar ou escolher foto</span></button>
      )}
      <div className="field-label">Observação</div>
      <textarea placeholder="Opcional" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
      <button className="btn btn-primary btn-block btn-big" disabled={busy} onClick={save}>
        {busy ? 'Salvando…' : 'Concluir ✅'}
      </button>
    </Sheet>
  )
}

export function CompletionDetail({ c, onUndo }: { c: Completion; onUndo?: () => void }) {
  const { data } = useGame()
  const task = data.tasks.find((t) => t.id === c.task_id)
  const status = effectiveStatus(c, data.settings.auto_confirm_hours)
  return (
    <div className="detail">
      <p className="detail-title">{task?.emoji} {task?.title}</p>
      <p className="muted">{dayLabel(c.done_date)} · <StatusChip status={status} /></p>
      {c.photo_url && <img className="detail-photo" src={c.photo_url} alt="Foto do check-in" />}
      {c.note && <p>📝 {c.note}</p>}
      {status === 'contested' && c.contest_reason && <p className="error">Motivo da contestação: {c.contest_reason}</p>}
      {onUndo && <button className="btn btn-danger btn-block" onClick={onUndo}>Desfazer este registro</button>}
    </div>
  )
}
