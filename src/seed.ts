// Tarefas combinadas pelo casal. Usadas no modo demo e no botão
// "Carregar tarefas combinadas" do admin.
import { weekStart, today } from './dates'
import type { Task } from './types'

type NewTask = Omit<Task, 'id' | 'created_at'>

function fixed(owner: string, sort: number, emoji: string, title: string, frequency: Task['frequency'], times: number, points: number): NewTask {
  return {
    title, emoji, kind: 'fixed', owner_id: owner, frequency, times_per_week: times, points,
    daily_limit: 1, anchor_date: frequency === 'biweekly' ? weekStart(today()) : null, active: true, sort,
  }
}

function bonus(sort: number, emoji: string, title: string, points = 1, limit = 1): NewTask {
  return {
    title, emoji, kind: 'bonus', owner_id: null, frequency: 'daily', times_per_week: 7, points,
    daily_limit: limit, anchor_date: null, active: true, sort,
  }
}

export function seedTasks(rafaelId: string | null, wendyId: string | null): NewTask[] {
  const out: NewTask[] = []
  if (rafaelId) {
    out.push(
      fixed(rafaelId, 1, '🐶', 'Xixi e cocô do Cris', 'daily', 7, 5),
      fixed(rafaelId, 2, '🛏️', 'Arrumar a cama', 'daily', 7, 2),
      fixed(rafaelId, 3, '👕', 'Guardar minhas roupas espalhadas', 'daily', 7, 2),
      fixed(rafaelId, 4, '👟', 'Guardar meus calçados', 'daily', 7, 1),
      fixed(rafaelId, 5, '🧺', 'Colocar roupa para lavar', 'weekly', 3, 5),
      fixed(rafaelId, 6, '🗑️', 'Levar o lixo', 'weekly', 3, 2),
      fixed(rafaelId, 7, '🏠', 'Organizar a casa', 'weekly', 1, 9),
    )
  }
  if (wendyId) {
    out.push(
      fixed(wendyId, 1, '🍽️', 'Lavar a louça', 'daily', 7, 8),
      fixed(wendyId, 2, '👚', 'Guardar minhas roupas espalhadas', 'daily', 7, 2),
      fixed(wendyId, 3, '👡', 'Guardar meus calçados', 'daily', 7, 1),
      fixed(wendyId, 4, '🧺', 'Guardar a roupa lavada', 'weekly', 3, 4),
      fixed(wendyId, 5, '🧹', 'Varrer a casa', 'weekly', 1, 5),
      fixed(wendyId, 6, '🪣', 'Passar pano', 'weekly', 1, 6),
      fixed(wendyId, 7, '🚿', 'Lavar o banheiro', 'biweekly', 1, 12),
    )
  }
  out.push(
    bonus(1, '📖', 'Ler 30 minutos'),
    bonus(2, '📚', 'Estudar'),
    bonus(3, '💪', 'Treinar'),
  )
  return out
}
