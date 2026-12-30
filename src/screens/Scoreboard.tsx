import { useState } from 'react'
import { useGame } from '../App'
import { addDays, monthLabel, shiftMonth, shortDate, today, weekStart } from '../dates'
import { fmt, monthOf, scoreMonth } from '../game'
import { Avatar, Empty, Progress } from '../ui'

export default function Scoreboard() {
  const { data, players } = useGame()
  const currentMonth = monthOf(today())
  const [month, setMonth] = useState(currentMonth)
  const goal = data.settings.weekly_goal

  if (players.length < 2) return <div className="page"><h1 className="page-title">Placar</h1><Empty>Cadastre os dois jogadores no admin.</Empty></div>

  const scores = players.map((p) => ({ p, s: scoreMonth(data, p.id, month) }))
  const sorted = [...scores].sort((a, b) => b.s.total - a.s.total)
  const tie = sorted.length > 1 && sorted[0].s.total === sorted[1].s.total
  const finished = month < currentMonth
  const max = Math.max(1, ...scores.map((x) => x.s.total))
  const weeks = scores[0].s.weeks
  const thisWeek = weekStart(today())

  const history = [1, 2, 3].map((n) => {
    const m = shiftMonth(currentMonth, -n)
    const ms = players.map((p) => ({ p, s: scoreMonth(data, p.id, m) }))
    const r = ms.map(({ p, s }) => ({ p, b: s.total }))
    r.sort((a, b) => b.b - a.b)
    return { m, r }
  }).filter((h) => h.r.some((x) => x.b > 0))

  return (
    <div className="page">
      <h1 className="page-title">Placar</h1>
      <div className="month-nav">
        <button className="btn btn-ghost btn-small" onClick={() => setMonth(shiftMonth(month, -1))}>‹</button>
        <b>{monthLabel(month)}</b>
        <button className="btn btn-ghost btn-small" disabled={month >= currentMonth} onClick={() => setMonth(shiftMonth(month, 1))}>›</button>
      </div>

      <section className="card podium">
        {sorted.map(({ p, s }, i) => (
          <div key={p.id} className="podium-row">
            <span className="podium-crown">{!tie && i === 0 && s.total > 0 ? '👑' : ''}</span>
            <Avatar p={p} size={44} />
            <div className="podium-body">
              <div className="podium-name">{p.display_name}</div>
              <Progress value={s.total / max} color={p.color} />
              <div className="small muted">🏠 {fmt(s.casa)} + ⭐ {fmt(s.bonus)}</div>
            </div>
            <div className="podium-score">{fmt(s.total)}<small> pts</small></div>
          </div>
        ))}
        <p className="center muted small">
          {tie
            ? sorted[0].s.total > 0 ? '🤝 Empate! Se terminar assim, vocês dividem o prêmio.' : 'O mês está só começando.'
            : finished
              ? `🏆 ${sorted[0].p.display_name} ganhou ${monthLabel(month)} e usa o cartão!`
              : `${sorted[0].p.display_name} está na frente por ${fmt(Math.round((sorted[0].s.total - sorted[1].s.total) * 10) / 10)} pts`}
        </p>
      </section>

      <h2 className="section-title">Semana a semana</h2>
      {weeks.length ? (
        <div className="card weeks">
          {weeks.map((wk, wi) => (
            <div key={wk.monday} className="week-block">
              <div className="week-label">
                <span className="nowrap-date">{shortDate(wk.monday)} – {shortDate(addDays(wk.monday, 6))}</span> {wk.monday === thisWeek && <span className="chip chip-pending">em andamento</span>}
                {(wk.from !== wk.monday || wk.to !== addDays(wk.monday, 6)) && (
                  <div className="small muted split-note">conta para este mês: só de {shortDate(wk.from)} a {shortDate(wk.to)} (casa proporcional a esses dias)</div>
                )}
              </div>
              {scores.map(({ p, s }) => {
                const w = s.weeks[wi]
                return (
                  <div key={p.id} className="week-line">
                    <span>{p.emoji}</span>
                    <Progress value={w.monthAvail > 0 ? w.monthCasa / w.monthAvail : 0} color={p.color} height={8} />
                    <span className="small nowrap">🏠 {fmt(w.monthCasa)}<span className="muted">/{w.monthAvail}</span></span>
                    <span className="small nowrap">⭐ {fmt(w.monthBonus)}</span>
                    <b className="small nowrap">= {fmt(w.monthTotal)}</b>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      ) : (
        <Empty>Nenhuma semana deste mês começou ainda.</Empty>
      )}

      {history.length > 0 && (
        <>
          <h2 className="section-title">Meses anteriores</h2>
          <div className="list">
            {history.map(({ m, r }) => (
              <div key={m} className="card history-row">
                <span className="cap">{monthLabel(m)}</span>
                <span>
                  {r[0].b === r[1]?.b ? '🤝 empate' : <>👑 {r[0].p.emoji} {r[0].p.display_name}</>} · {r.map((x) => `${fmt(x.b)}`).join(' × ')} pts
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      <section className="card rules">
        <h3>Como funciona</h3>
        <ul>
          <li>🏠 Cada um tem suas tarefas fixas, que somam <b>{goal} pontos</b> por semana (segunda a domingo).</li>
          <li>⭐ Cada bônus feito soma 1 ponto (até 1 de cada por dia).</li>
          <li>🏆 Pontuação = pontos da casa + bônus. Quem somar mais no mês ganha o cartão. Empate: dividem.</li>
          <li>✓ O parceiro pode contestar um registro em até {data.settings.auto_confirm_hours}h; depois disso confirma sozinho.</li>
          <li>😴 Cada um tem {data.settings.days_off_per_month} folgas por mês.</li>
          <li>📅 O mês fecha no último dia do mês e o novo começa zerado. Se virar no meio da semana, cada mês fica com a parte proporcional da casa: os pontos dos dias dele (as tarefas semanais contam no dia em que foram feitas).</li>
        </ul>
      </section>
    </div>
  )
}
