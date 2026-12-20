export type Role = 'admin' | 'player' | 'pending'

export interface Profile {
  id: string
  username: string
  display_name: string
  emoji: string
  color: string
  role: Role
  created_at: string
}

export type Frequency = 'daily' | 'weekly' | 'biweekly'

export interface Task {
  id: string
  title: string
  emoji: string
  kind: 'fixed' | 'bonus'
  owner_id: string | null
  frequency: Frequency
  times_per_week: number
  points: number
  daily_limit: number
  anchor_date: string | null
  active: boolean
  sort: number
  created_at: string
}

export type CompletionStatus = 'pending' | 'confirmed' | 'contested'

export interface Completion {
  id: string
  task_id: string
  user_id: string
  done_date: string
  note: string | null
  photo_url: string | null
  status: CompletionStatus
  contest_reason: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  created_at: string
}

export interface DayOff {
  id: string
  user_id: string
  date: string
  reason: string | null
  created_at: string
}

export interface Settings {
  id: number
  weekly_goal: number
  auto_confirm_hours: number
  days_off_per_month: number
  vapid_public_key?: string | null
  reminder_hour?: number | null
}

export interface GameData {
  profiles: Profile[]
  tasks: Task[]
  completions: Completion[]
  days_off: DayOff[]
  settings: Settings
}

export type TableName = 'profiles' | 'tasks' | 'completions' | 'days_off' | 'settings'
