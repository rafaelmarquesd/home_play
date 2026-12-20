// Regras do jogo: tudo o que calcula pontos fica aqui.
import { addDays, daysBetween, today, weekDays, weekStart, weeksOfMonth } from './dates'
import type { Completion, CompletionStatus, GameData, Task } from './types'

/** Status efetivo: um registro pendente vira "confirmado" sozinho depois do prazo. */
export function effectiveStatus(c: Completion, autoConfirmHours: number): CompletionStatus {
  if (c.status !== 'pending') return c.status
  const age = (Date.now() - new Date(c.created_at).getTime()) / 3600000
  return age >= autoConfirmHours ? 'confirmed' : 'pending'
}

export function canStillContest(c: Completion, autoConfirmHours: number): boolean {
  return effectiveStatus(c, autoConfirmHours) === 'pending'
}

/** Registro feito depois do dia da tarefa ("marcado retroativamente"). */
export function isRetroactive(c: Completion): boolean {
  return localDateOf(c.created_at) > c.done_date
}

function localDateOf(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Tarefa quinzenal acontece nesta semana? */
export function biweeklyDue(task: Task, monday: string): boolean {
  const anchor = weekStart(task.anchor_date ?? monday)
  const weeks = Math.round(daysBetween(anchor, monday) / 7)
  return ((weeks % 2) + 2) % 2 === 0
}

/** Quantas vezes a tarefa fixa está prevista na semana (sem contar folgas). */
export function plannedTimes(task: Task, monday: string): number {
  if (task.frequency === 'daily') return 7
  if (task.frequency === 'weekly') return task.times_per_week
  return biweeklyDue(task, monday) ? 1 : 0
}

/** Dias da semana que o jogador pode marcar: da segunda até hoje.
 *  Na segunda-feira ainda dá para marcar a semana anterior (ela fecha segunda à noite). */
export function markableDays(): string[] {
  const t = today()
  const mon = weekStart(t)
  const start = t === mon ? addDays(mon, -7) : mon
  const out: string[] = []
  for (let d = start; d <= t; d = addDays(d, 1)) out.push(d)
  return out
}

export interface WeekScore {
  monday: string
  plannedPts: number
  donePts: number
  pct: number          // 0..1, progresso da meta da casa
  casa: number         // pontos de casa na escala da meta (ex.: 0..100)
  bonusRaw: number
  bonus: number        // bônus já descontado pela proporção da meta
  daysOff: string[]
  pendingReview: number
  contested: number
}

/** Pontuação de um jogador numa semana. */
export function scoreWeek(data: GameData, userId: string, monday: string): WeekScore {
  const goal = data.settings.weekly_goal
  const hours = data.settings.auto_confirm_hours
  const days = weekDays(monday)
  const daySet = new Set(days)
  const offs = data.days_off.filter((o) => o.user_id === userId && daySet.has(o.date)).map((o) => o.date)
  const offSet = new Set(offs)

  const mine = data.completions.filter((c) => c.user_id === userId && daySet.has(c.done_date))
  const valid = mine.filter((c) => effectiveStatus(c, hours) !== 'contested')

  let planned = 0
  let done = 0
  for (const t of data.tasks) {
    if (t.kind !== 'fixed' || t.owner_id !== userId || !t.active) continue
    const pts = Number(t.points)
    const tc = valid.filter((c) => c.task_id === t.id)
    if (t.frequency === 'daily') {
      for (const d of days) {
        if (offSet.has(d)) continue
        planned += pts
        if (tc.some((c) => c.done_date === d)) done += pts
      }
    } else {
      const times = plannedTimes(t, monday)
      planned += times * pts
      done += Math.min(tc.length, times) * pts
    }
  }

  let bonusRaw = 0
  for (const t of data.tasks) {
    if (t.kind !== 'bonus' || !t.active) continue
    const tc = valid.filter((c) => c.task_id === t.id)
    for (const d of days) {
      const n = tc.filter((c) => c.done_date === d).length
      bonusRaw += Math.min(n, t.daily_limit) * Number(t.points)
    }
  }

  const pct = planned > 0 ? Math.min(1, done / planned) : 1
  return {
    monday,
    plannedPts: planned,
    donePts: done,
    pct,
    casa: pct * goal,
    bonusRaw,
    bonus: Math.round(bonusRaw * pct * 10) / 10,
    daysOff: offs,
    pendingReview: mine.filter((c) => effectiveStatus(c, hours) === 'pending').length,
    contested: mine.filter((c) => effectiveStatus(c, hours) === 'contested').length,
  }
}

export interface MonthScore {
  userId: string
  bonus: number
  weeks: WeekScore[]
  completeWeeks: number
}

export function scoreMonth(data: GameData, userId: string, month: string): MonthScore {
  const weeks = weeksOfMonth(month)
    .filter((m) => m <= today())
    .map((m) => scoreWeek(data, userId, m))
  return {
    userId,
    bonus: Math.round(weeks.reduce((s, w) => s + w.bonus, 0) * 10) / 10,
    weeks,
    completeWeeks: weeks.filter((w) => w.pct >= 1).length,
  }
}

/** Tarefas fixas do jogador que valem num dia, com o que já foi feito. */
export function tasksForDay(data: GameData, userId: string, date: string) {
  const monday = weekStart(date)
  const days = new Set(weekDays(monday))
  const hours = data.settings.auto_confirm_hours
  const mine = data.completions.filter((c) => c.user_id === userId && days.has(c.done_date))
  const list = data.tasks
    .filter((t) => t.kind === 'fixed' && t.owner_id === userId && t.active && plannedTimes(t, monday) > 0)
    .sort((a, b) => a.sort - b.sort || a.title.localeCompare(b.title))
  return list.map((t) => {
    const all = mine.filter((c) => c.task_id === t.id)
    const today = all.filter((c) => c.done_date === date)
    return {
      task: t,
      planned: plannedTimes(t, monday),
      weekCount: all.filter((c) => effectiveStatus(c, hours) !== 'contested').length,
      dayCompletions: today,
    }
  })
}

/** Total de pontos previstos por semana para cada jogador (para o admin conferir o equilíbrio). */
export function weeklyPlanFor(tasks: Task[], userId: string, monday: string): number {
  return tasks
    .filter((t) => t.kind === 'fixed' && t.owner_id === userId && t.active)
    .reduce((s, t) => s + plannedTimes(t, monday) * Number(t.points), 0)
}

export function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ',')
}

export function monthOf(date: string): string {
  return addDays(weekStart(date), 6).slice(0, 7)
}

