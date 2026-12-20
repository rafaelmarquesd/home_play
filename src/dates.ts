// Datas sempre como texto "AAAA-MM-DD" no fuso do celular.

export function toISO(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function fromISO(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function today(): string {
  return toISO(new Date())
}

export function addDays(s: string, n: number): string {
  const d = fromISO(s)
  d.setDate(d.getDate() + n)
  return toISO(d)
}

/** Segunda-feira da semana da data (a semana vai de segunda a domingo). */
export function weekStart(s: string): string {
  const d = fromISO(s)
  const dow = (d.getDay() + 6) % 7 // 0 = segunda
  d.setDate(d.getDate() - dow)
  return toISO(d)
}

export function weekDays(start: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

export function daysBetween(a: string, b: string): number {
  return Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86400000)
}

/** Mês ao qual a semana pertence: o mês do domingo (dia em que ela termina). Formato "AAAA-MM". */
export function weekMonth(start: string): string {
  return addDays(start, 6).slice(0, 7)
}

/** Todas as semanas (segundas) que terminam dentro do mês "AAAA-MM". */
export function weeksOfMonth(month: string): string[] {
  const first = `${month}-01`
  let mon = weekStart(first)
  const out: string[] = []
  for (let i = 0; i < 7; i++) {
    if (weekMonth(mon) === month) out.push(mon)
    mon = addDays(mon, 7)
  }
  return out
}

export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return toISO(d).slice(0, 7)
}

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

export function weekdayShort(s: string): string {
  return WEEKDAYS[fromISO(s).getDay()]
}

export function dayLabel(s: string): string {
  const t = today()
  if (s === t) return 'Hoje'
  if (s === addDays(t, -1)) return 'Ontem'
  const d = fromISO(s)
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()}/${d.getMonth() + 1}`
}

export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return `${MONTHS[m - 1]} ${y}`
}

export function shortDate(s: string): string {
  const d = fromISO(s)
  return `${d.getDate()}/${d.getMonth() + 1}`
}

export function timeAgo(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (mins < 1) return 'agora'
  if (mins < 60) return `há ${mins} min`
  const h = Math.floor(mins / 60)
  if (h < 24) return `há ${h} h`
  const d = Math.floor(h / 24)
  return `há ${d} dia${d > 1 ? 's' : ''}`
}
