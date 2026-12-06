import { useEffect, useState } from 'react'
import { fetchTeams, fetchChampionship } from '../api.js'
import { downloadPagePdf, downloadMobileCapture } from '../pdf.js'

const TABS = [
  { id: 'race', label: '🏁 Abu Dhabi — résultats par équipe' },
  { id: 'standing', label: '🏆 Classement constructeurs 2026' },
]

export default function Teams() {
  const [view, setView] = useState('race')
  const [teams, setTeams] = useState(null)
  const [champ, setChamp] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    Promise.all([fetchTeams(), fetchChampionship()])
      .then(([t, c]) => {
        setTeams(t)
        setChamp(c)
      })
      .catch((e) => setError(e.message))
  }, [])

  if (error) return <div className="error">Erreur API : {error}</div>
  if (!teams) return <div className="loading">Chargement des équipes…</div>

  return (
    <div id="pdf-content">
      <div className="page-head">
        <h2>Classement des équipes — 2026</h2>
        <div className="page-actions">
          <button
            className="btn-pdf"
            onClick={() => downloadPagePdf('classement-equipes-f1-2026')}
          >
            📥 PDF
          </button>
          <button
            className="btn-pdf btn-capture"
            onClick={() =>
              downloadMobileCapture(
                view === 'standing'
                  ? 'classement-constructeurs-2026-mobile'
                  : 'abu-dhabi-equipes-2026-mobile',
                view === 'standing'
                  ? 'Classement constructeurs 2026'
                  : 'Abu Dhabi GP — résultats par équipe',
                view === 'standing'
                  ? 'Points réels + gain prédit Abu Dhabi'
                  : 'Points prédits par équipe · scénario POST',
              )
            }
          >
            📱 Capture mobile
          </button>
          <button
            className="btn-pdf btn-capture"
            onClick={() =>
              downloadMobileCapture(
                view === 'standing'
                  ? 'classement-constructeurs-2026-top8-mobile'
                  : 'abu-dhabi-equipes-2026-top8-mobile',
                view === 'standing'
                  ? 'Top 8 — Constructeurs 2026'
                  : 'Top 8 — Abu Dhabi par équipe',
                view === 'standing'
                  ? '8 premières écuries · points + gain prédit'
                  : '8 premières écuries · points prédits',
                { limit: 8 },
              )
            }
          >
            🔝 Top 8
          </button>
        </div>
      </div>

      <div className="tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`tab ${view === t.id ? 'active' : ''}`}
            onClick={() => setView(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {view === 'race' && <RaceTeamsView teams={teams} />}
      {view === 'standing' && <StandingView teams={teams} champ={champ} />}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Résultats prédits par équipe — Abu Dhabi GP                         */
/* ------------------------------------------------------------------ */
function RaceTeamsView({ teams }) {
  const race = teams.race_results || []
  const gpName = race[0]?.gp || 'Abu Dhabi Grand Prix'
  const maxPts = Math.max(...race.map((t) => t.points_pred), 1)

  if (!race.length) {
    return <div className="loading">Aucun résultat d'équipe disponible.</div>
  }

  return (
    <div>
      <div className="gp-header">
        <h3>{gpName}</h3>
        <span className="muted">
          scénario POST (grille réelle) · points F1 prédits par écurie
        </span>
      </div>

      <div className="cards">
        {race.slice(0, 3).map((t, i) => (
          <div key={t.team_ref} className="card card-wide">
            <div className="card-label">
              {['🥇', '🥈', '🥉'][i]} {t.team_ref.toUpperCase()} — {t.points_pred} pts
            </div>
            <ul className="podium-list">
              {t.drivers
                .slice()
                .sort((a, b) => a.pred_rank - b.pred_rank)
                .map((d) => (
                  <li key={d.driver_name}>
                    <span className="rank">P{d.pred_rank}</span>
                    {d.driver_name}
                    <span className="muted">
                      {' '}(grille {d.grid ?? '—'})
                    </span>
                    <span className="prob">{d.podium_proba}%</span>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>

      <table className="table table-ranking">
        <thead>
          <tr>
            <th>#</th>
            <th>Écurie</th>
            <th>Points course</th>
            <th>Mieux placé</th>
            <th>Moins bien placé</th>
            <th>Pilotes</th>
            <th>Barre</th>
          </tr>
        </thead>
        <tbody>
          {race.map((t, i) => (
            <tr key={t.team_ref} className={i < 3 ? 'podium-row' : ''}>
              <td className="rank-cell" data-label="#">{i + 1}</td>
              <td data-label="Écurie">
                <span className="team-tag">{t.team_ref}</span>
              </td>
              <td data-label="Points course">
                <strong>{t.points_pred}</strong>
              </td>
              <td data-label="Mieux placé">P{t.best_rank}</td>
              <td data-label="Moins bien placé">P{t.worst_rank}</td>
              <td data-label="Pilotes">
                {t.drivers
                  .slice()
                  .sort((a, b) => a.pred_rank - b.pred_rank)
                  .map((d) => `${d.driver_name} (P${d.pred_rank})`)
                  .join(' · ')}
              </td>
              <td className="bar-cell">
                <div className="bar">
                  <div
                    className="bar-fill"
                    style={{ width: `${(t.points_pred / maxPts) * 100}%` }}
                  />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="disclaimer">
        Points prédits = attribution F1 (25-18-15-12-10-8-6-4-2-1) sur les
        positions prédites par le modèle ML — estimation, pas un résultat certain.
      </p>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Classement constructeurs réel + projeté                             */
/* ------------------------------------------------------------------ */
function StandingView({ teams, champ }) {
  const rows = teams.standing || []
  const maxPts = Math.max(...rows.map((r) => r.projected_points), 1)

  return (
    <div>
      {champ?.champion_declared && (
        <div className="champion-banner">
          <span className="champion-crown">👑</span>
          <div>
            <strong>
              Champion constructeurs : {rows[0]?.name || '—'} ({rows[0]?.projected_points} pts projetés)
            </strong>
            <p className="muted">
              Titre pilotes acquis : {champ.champion_name} · après round{' '}
              {champ.completed_round} · {champ.races_remaining} GP restant(s).
            </p>
          </div>
        </div>
      )}

      <p className="muted">
        Points actuels (courses jouées) + gain prédit sur le(s) GP restant(s) =
        points projetés.
      </p>

      <table className="table table-ranking">
        <thead>
          <tr>
            <th>Projeté</th>
            <th>Actuel</th>
            <th>Écurie</th>
            <th>Points</th>
            <th>Écart</th>
            <th>Victoires</th>
            <th>Gain prédit</th>
            <th>Points projetés</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr
              key={t.constructorId}
              className={t.projected_rank <= 3 ? 'podium-row' : ''}
            >
              <td className="rank-cell" data-label="Projeté">
                <span
                  className={`medal ${
                    t.projected_rank <= 3
                      ? ['', 'medal-gold', 'medal-silver', 'medal-bronze'][t.projected_rank]
                      : ''
                  }`}
                >
                  {t.projected_rank}
                </span>
              </td>
              <td data-label="Actuel" className="muted">#{t.rank}</td>
              <td data-label="Écurie">
                <span className="team-tag">{t.team_ref}</span>{' '}
                <strong>{t.name}</strong>
              </td>
              <td data-label="Points">
                <strong>{t.points}</strong>
              </td>
              <td data-label="Écart">{t.rank === 1 ? '—' : `−${t.gap_to_leader}`}</td>
              <td data-label="Victoires">{t.wins}</td>
              <td data-label="Gain prédit" className="gain-pos">+{t.predicted_gain}</td>
              <td data-label="Points projetés">
                <div className="pts-cell">
                  <strong>{t.projected_points}</strong>
                  <div className="bar">
                    <div
                      className="bar-fill"
                      style={{
                        width: `${(t.projected_points / maxPts) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="disclaimer">{teams.disclaimer}</p>
    </div>
  )
}
