// Home Play — função "notify" (Supabase Edge Function).
// Chamada por um Database Webhook da tabela "completions" (INSERT e UPDATE).
// - Novo check-in      → avisa o parceiro para confirmar.
// - Check-in confirmado → avisa o dono do check-in.
// - Check-in contestado → avisa o dono do check-in.
//
// Secrets necessários (Edge Functions → Secrets):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, WEBHOOK_SECRET
// (gerados em Admin → Regras → Notificações, no próprio app)
import webpush from 'npm:web-push@3.6.7'
import { createClient } from 'npm:@supabase/supabase-js@2'

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

webpush.setVapidDetails(
  'mailto:homeplay@example.com',
  Deno.env.get('VAPID_PUBLIC_KEY')!,
  Deno.env.get('VAPID_PRIVATE_KEY')!,
)

Deno.serve(async (req) => {
  if (req.headers.get('x-webhook-secret') !== Deno.env.get('WEBHOOK_SECRET')) {
    return new Response('forbidden', { status: 403 })
  }
  const body = await req.json().catch(() => null)
  const id = body?.record?.id
  if (!id) return new Response('ignored')

  // lê o registro de novo no banco (não confia no conteúdo do webhook)
  const { data: c, error } = await supabase.from('completions').select('*').eq('id', id).maybeSingle()
  if (error) {
    console.error('erro ao ler completions', error.message)
    return new Response(`db error: ${error.message}`, { status: 500 })
  }
  if (!c) return new Response('not found')

  const [{ data: task }, { data: profiles }] = await Promise.all([
    supabase.from('tasks').select('title, emoji, kind').eq('id', c.task_id).maybeSingle(),
    supabase.from('profiles').select('id, display_name, emoji, role'),
  ])
  const byId = new Map((profiles ?? []).map((p) => [p.id, p]))
  const doer = byId.get(c.user_id)
  const taskName = `${task?.emoji ?? ''} ${task?.title ?? 'tarefa'}`.trim()

  let targets: string[] = []
  let payload: Record<string, unknown> | null = null

  if (body.type === 'INSERT') {
    targets = (profiles ?? []).filter((p) => p.role === 'player' && p.id !== c.user_id).map((p) => p.id)
    payload = {
      title: `${doer?.emoji ?? ''} ${doer?.display_name ?? 'Alguém'} fez ${task?.kind === 'bonus' ? 'um bônus' : 'uma tarefa'}`,
      body: `${taskName} — toque para confirmar`,
      tag: `checkin-${c.id}`,
      url: '?tab=feed',
    }
  } else if (body.type === 'UPDATE' && c.status === 'confirmed' && body.old_record?.status !== 'confirmed') {
    const reviewer = byId.get(c.reviewed_by)
    targets = [c.user_id]
    payload = {
      title: `✅ ${reviewer?.display_name ?? 'Seu parceiro'} confirmou seu check-in`,
      body: `${taskName}${task?.kind === 'bonus' ? ' — bônus garantido ⭐' : ''}`,
      tag: `confirm-${c.id}`,
      url: '?tab=today',
    }
  } else if (body.type === 'UPDATE' && c.status === 'contested' && body.old_record?.status !== 'contested') {
    const reviewer = byId.get(c.reviewed_by)
    targets = [c.user_id]
    payload = {
      title: `⚠️ ${reviewer?.display_name ?? 'Seu parceiro'} contestou um check-in`,
      body: `${taskName}${c.contest_reason ? ` — “${c.contest_reason}”` : ''}`,
      tag: `contest-${c.id}`,
      url: '?tab=feed',
    }
  }
  if (!payload || !targets.length) return new Response('nothing to send')

  const { data: subs, error: subsError } = await supabase.from('push_subscriptions').select('*').in('user_id', targets)
  if (subsError) return new Response(`db error: ${subsError.message}`, { status: 500 })
  let sent = 0
  await Promise.all(
    (subs ?? []).map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload))
        sent++
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode
        // celular desinstalou / cancelou: remove a inscrição
        if (status === 404 || status === 410) await supabase.from('push_subscriptions').delete().eq('id', s.id)
        else console.error('push error', status, (e as Error).message)
      }
    }),
  )
  return new Response(JSON.stringify({ sent }), { headers: { 'content-type': 'application/json' } })
})
