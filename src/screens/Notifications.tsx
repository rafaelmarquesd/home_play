import { useEffect, useState } from 'react'
import { useGame } from '../App'
import { backend } from '../backend'
import { currentSubscription, disablePush, enablePush, generatePushKeys, isIOS, isStandalone, pushSupported, testNotification } from '../push'

/** Cartão "Notificações" na aba Eu: cada celular ativa as suas. */
export function NotificationsCard() {
  const { data, me, act } = useGame()
  const [subscribed, setSubscribed] = useState<boolean | null>(null)
  const vapid = data.settings.vapid_public_key

  useEffect(() => {
    currentSubscription().then((s) => setSubscribed(!!s))
  }, [])

  let body: React.ReactNode
  if (isIOS() && !isStandalone()) {
    body = (
      <p className="muted small">
        No iPhone, as notificações só funcionam com o app instalado: no Safari toque em <b>Compartilhar → Adicionar à Tela de Início</b>,
        abra o Home Play pelo ícone e volte aqui. (Precisa do iOS 16.4 ou mais novo.)
      </p>
    )
  } else if (!pushSupported()) {
    body = <p className="muted small">Este navegador não aceita notificações. No Android use o Chrome; no iPhone, o app instalado na tela inicial.</p>
  } else if (backend.mode === 'demo') {
    body = (
      <>
        <p className="muted small">No modo demo não há servidor para mandar avisos. Dá só para testar se o celular mostra notificações.</p>
        <button className="btn btn-ghost btn-block" onClick={() => act(testNotification, 'Notificação enviada')}>Testar notificação</button>
      </>
    )
  } else if (!vapid) {
    body = <p className="muted small">O admin ainda não configurou as notificações (Admin → Regras → Notificações).</p>
  } else if (subscribed) {
    body = (
      <>
        <p className="small">✅ Ativadas neste celular. Você recebe um aviso quando {me.role === 'player' ? 'seu parceiro fizer um check-in ou contestar um seu' : 'houver check-ins'}.</p>
        <div className="row">
          <button className="btn btn-ghost grow" onClick={() => act(testNotification, 'Teste enviado')}>Testar</button>
          <button className="btn btn-danger grow" onClick={() => act(async () => { await disablePush(); setSubscribed(false) }, 'Notificações desativadas')}>Desativar</button>
        </div>
      </>
    )
  } else {
    body = (
      <>
        <p className="muted small">Receba um aviso quando seu parceiro fizer um check-in (para confirmar) ou contestar um check-in seu.</p>
        <button
          className="btn btn-primary btn-block"
          onClick={() => act(async () => { await enablePush(me.id, vapid); setSubscribed(true) }, 'Notificações ativadas 🔔')}
        >
          🔔 Ativar notificações
        </button>
      </>
    )
  }

  return (
    <section className="card">
      <h3>Notificações</h3>
      {body}
    </section>
  )
}

/** Configuração única das notificações, no Admin → Regras. */
export function NotificationsSetup() {
  const { data, act } = useGame()
  const [keys, setKeys] = useState<{ publicKey: string; privateKey: string; webhookSecret: string } | null>(null)
  const configured = !!data.settings.vapid_public_key

  const generate = async () => {
    if (configured && !confirm('Gerar chaves novas? Os celulares terão que ativar as notificações de novo e você terá que atualizar os Secrets no Supabase.')) return
    const k = await generatePushKeys()
    const ok = await act(
      () => backend.update('settings', 1, { vapid_public_key: k.publicKey }).catch((e: Error) => {
        throw new Error(/vapid/i.test(e.message) ? 'Rode antes o arquivo supabase/notifications.sql no SQL Editor.' : e.message)
      }),
      'Chave pública salva',
    )
    if (ok) setKeys(k)
  }

  const copy = (v: string) => navigator.clipboard.writeText(v).then(() => act(async () => {}, 'Copiado'))

  return (
    <section className="card">
      <h3>🔔 Notificações</h3>
      {backend.mode === 'demo' ? (
        <p className="muted small">Disponível só com o Supabase configurado.</p>
      ) : (
        <>
          <p className="muted small">
            {configured ? 'Chaves configuradas ✓. Só gere novas se algo der errado.' : 'Configure uma vez: gere as chaves e cole no Supabase seguindo o README (seção Notificações).'}
          </p>
          {!keys && (
            <button className={`btn btn-block ${configured ? 'btn-ghost' : 'btn-primary'}`} onClick={generate}>
              {configured ? 'Gerar novas chaves' : 'Gerar chaves de notificação'}
            </button>
          )}
          {keys && (
            <div className="form">
              <p className="small">Copie cada valor para <b>Edge Functions → Secrets</b> no Supabase. Eles só aparecem agora.</p>
              {([
                ['VAPID_PUBLIC_KEY', keys.publicKey],
                ['VAPID_PRIVATE_KEY', keys.privateKey],
                ['WEBHOOK_SECRET', keys.webhookSecret],
              ] as const).map(([name, value]) => (
                <div key={name} className="secret-row">
                  <div className="grow">
                    <div className="field-label">{name}</div>
                    <code>{value}</code>
                  </div>
                  <button className="btn btn-small btn-ghost" onClick={() => copy(value)}>Copiar</button>
                </div>
              ))}
              <p className="hint">O WEBHOOK_SECRET também vai no cabeçalho <b>x-webhook-secret</b> do Database Webhook.</p>
            </div>
          )}
        </>
      )}
    </section>
  )
}
