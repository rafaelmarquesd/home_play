// Regras do jogo: tudo o que calcula pontos fica aqui.
import { addDays, daysBetween, today, weekDays, weekStart } from './dates'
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
  bonus: number        // bônus feitos na semana (1 ponto cada)
  daysOff: string[]
  pendingReview: number
  contested: number
  /** bônus brutos por dia (AAAA-MM-DD → ⭐), para cortar a semana na virada do mês */
  bonusByDay: Record<string, number>
  /** pontos da casa ganhos em cada dia (já na escala da meta) */
  casaByDay: Record<string, number>
  /** pontos da casa disponíveis em cada dia (diárias no dia; semanais divididas pelos 7 dias) */
  availByDay: Record<string, number>
  /** pontuação da semana: casa + bônus */
  total: number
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
  const doneByDay: Record<string, number> = {}
  const planByDay: Record<string, number> = {}
  const plan = (d: string, v: number) => { planByDay[d] = (planByDay[d] ?? 0) + v }
  const add = (d: string, v: number) => { done += v; doneByDay[d] = (doneByDay[d] ?? 0) + v }
  for (const t of data.tasks) {
    if (t.kind !== 'fixed' || t.owner_id !== userId || !t.active) continue
    const pts = Number(t.points)
    const tc = valid.filter((c) => c.task_id === t.id)
    if (t.frequency === 'daily') {
      for (const d of days) {
        if (offSet.has(d)) continue
        planned += pts
        plan(d, pts)
        if (tc.some((c) => c.done_date === d)) add(d, pts)
      }
    } else {
      const times = plannedTimes(t, monday)
      planned += times * pts
      for (const d of days) plan(d, (times * pts) / 7)
      // as primeiras vezes da semana (até o previsto) valem, cada uma no dia em que foi feita
      ;[...tc].sort((a, b) => a.done_date.localeCompare(b.done_date)).slice(0, times).forEach((c) => add(c.done_date, pts))
    }
  }
  const scale = planned > 0 ? goal / planned : 0
  const casaByDay: Record<string, number> = {}
  for (const d of Object.keys(doneByDay)) casaByDay[d] = doneByDay[d] * scale
  const availByDay: Record<string, number> = {}
  for (const d of Object.keys(planByDay)) availByDay[d] = planByDay[d] * scale

  let bonusRaw = 0
  const bonusByDay: Record<string, number> = {}
  for (const t of data.tasks) {
    if (t.kind !== 'bonus' || !t.active) continue
    const tc = valid.filter((c) => c.task_id === t.id)
    for (const d of days) {
      const n = tc.filter((c) => c.done_date === d).length
      const v = Math.min(n, t.daily_limit) * Number(t.points)
      bonusRaw += v
      bonusByDay[d] = (bonusByDay[d] ?? 0) + v
    }
  }

  const pct = planned > 0 ? Math.min(1, done / planned) : 1
  // bônus somam cheios: 1 bônus = 1 ponto, sem porcentagem
  const bonus = bonusRaw
  return {
    monday,
    plannedPts: planned,
    donePts: done,
    pct,
    casa: pct * goal,
    bonusRaw,
    bonus,
    daysOff: offs,
    pendingReview: mine.filter((c) => effectiveStatus(c, hours) === 'pending').length,
    contested: mine.filter((c) => effectiveStatus(c, hours) === 'contested').length,
    bonusByDay,
    casaByDay,
    availByDay,
    total: Math.round((pct * goal + bonus) * 10) / 10,
  }
}

export interface MonthWeek extends WeekScore {
  /** primeiro e último dia desta semana que caem dentro do mês */
  from: string
  to: string
  /** bônus desta semana que contam para o mês (só os dias do mês) */
  monthBonus: number
  /** pontos da casa desta semana feitos em dias do mês */
  monthCasa: number
  /** pontos da casa possíveis nos dias desta semana que caem no mês (100 numa semana inteira) */
  monthAvail: number
  monthTotal: number
}

export interface MonthScore {
  userId: string
  /** pontuação do mês = casa + bônus; é ela que decide quem ganha */
  total: number
  casa: number
  bonus: number
  weeks: MonthWeek[]
  completeWeeks: number
  /** true enquanto o mês ainda não acabou */
  provisional: boolean
}

/** Pontuação do mês = pontos da casa + bônus. O corte é por dia: cada ponto conta no mês do dia em que foi feito.
 *  Os bônus somam 1 ponto cada, sem porcentagem. */
export function scoreMonth(data: GameData, userId: string, month: string): MonthScore {
  const first = `${month}-01`
  const last = addDays(`${shiftMonthStr(month, 1)}-01`, -1)
  const t = today()
  const weeks: MonthWeek[] = []
  for (let mon = weekStart(first); mon <= last && mon <= t; mon = addDays(mon, 7)) {
    const w = scoreWeek(data, userId, mon)
    const from = mon < first ? first : mon
    const sun = addDays(mon, 6)
    const to = sun > last ? last : sun
    let raw = 0
    let casa = 0
    let avail = 0
    for (let d = from; d <= to; d = addDays(d, 1)) {
      raw += w.bonusByDay[d] ?? 0
      casa += w.casaByDay[d] ?? 0
      avail += w.availByDay[d] ?? 0
    }
    const monthBonus = raw
    const monthCasa = Math.round(casa * 10) / 10
    weeks.push({ ...w, from, to, monthBonus, monthCasa, monthAvail: Math.round(avail), monthTotal: Math.round((monthCasa + monthBonus) * 10) / 10 })
  }
  const casa = Math.round(weeks.reduce((s, w) => s + w.monthCasa, 0) * 10) / 10
  const bonus = Math.round(weeks.reduce((s, w) => s + w.monthBonus, 0) * 10) / 10
  return {
    userId,
    total: Math.round((casa + bonus) * 10) / 10,
    casa,
    bonus,
    weeks,
    completeWeeks: weeks.filter((w) => w.pct >= 1).length,
    provisional: t <= last,
  }
}

function shiftMonthStr(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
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

/** Mês do calendário da data ("AAAA-MM"). */
export function monthOf(date: string): string {
  return date.slice(0, 7)
}

