import { useEffect, useState } from 'react'
import { fetchChampionship, fetchDrivers } from '../api.js'
import { downloadPagePdf, downloadMobileCapture } from '../pdf.js'

const TABS = [
  { id: 'projected', label: '🏁 Classement final projeté' },
  { id: 'championship', label: '🏆 Championnat 2026 (réel)' },
  { id: 'predictions', label: '🔮 Prédictions par GP (moy.)' },
]

export default function Drivers() {
  const [view, setView] = useState('projected')
  const [champ, setChamp] = useState(null)
  const [pred, setPred] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    Promise.all([fetchChampionship(), fetchDrivers()])
      .then(([c, d]) => {
        setChamp(c)
        setPred(d.standing)
      })
      .catch((e) => setError(e.message))
  }, [])

  if (error) return <div className="error">Erreur API : {error}</div>
  if (!champ || !pred) return <div className="loading">Chargement du classement…</div>

  const totalRows =
    view === 'projected'
      ? null // affiché spécifiquement : 2 → 22
      : view === 'championship' ? champ.standing.length
      : pred.length

  return (
    <div id="pdf-content">
      <div className="page-head">
        <h2>
          {view === 'projected'
            ? 'Classement des pilotes (2 → 22)'
            : `Classement des pilotes (1 → ${totalRows})`}
        </h2>
        <div className="page-actions">
          <button
            className="btn-pdf"
            onClick={() => downloadPagePdf('classement-pilotes-f1-2026')}
          >
            📥 PDF
          </button>
          <button
            className="btn-pdf btn-capture"
            onClick={() =>
              downloadMobileCapture(
                view === 'projected'
                  ? 'classement-final-projete-2026-mobile'
                  : view === 'championship'
                    ? 'championnat-pilotes-2026-mobile'
                    : 'predictions-pilotes-2026-mobile',
                view === 'projected'
                  ? '🏁 Classement final projeté'
                  : view === 'championship'
                    ? '🏆 Championnat pilotes 2026'
                    : '🔮 Prédictions par GP (moy.)',
                view === 'projected'
                  ? 'Points actuels + gain prédit Abu Dhabi'
                  : 'Classement réel · estimations ML',
              )
            }
          >
            📱 Capture mobile
          </button>
          <button
            className="btn-pdf btn-capture"
            onClick={() =>
              downloadMobileCapture(
                view === 'projected'
                  ? 'classement-final-projete-2026-top8-mobile'
                  : view === 'championship'
                    ? 'championnat-pilotes-2026-top8-mobile'
                    : 'predictions-pilotes-2026-top8-mobile',
                view === 'projected'
                  ? 'Top 8 — Classement final projeté'
                  : view === 'championship'
                    ? 'Top 8 — Championnat pilotes 2026'
                    : 'Top 8 — Prédictions par GP',
                view === 'projected'
                  ? '8 premiers · points actuels + gain prédit'
                  : '8 premiers · classement / estimations ML',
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

      {view === 'projected' && <ProjectedView champ={champ} />}
      {view === 'championship' && <ChampionshipView champ={champ} />}
      {view === 'predictions' && <PredictionsView pred={pred} />}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Classement final projeté : Kimi #1 hors tableau + 21 pilotes (2→22) */
/* ------------------------------------------------------------------ */
function ProjectedView({ champ }) {
  const rows = champ.projected_final || []
  const champion = rows.find((r) => r.is_champion)
  const others = rows.filter((r) => !r.is_champion)
  const maxPts = Math.max(...others.map((r) => r.projected_points), 1)

  return (
    <div>
      {champ.champion_declared && champion && (
        <div className="champion-banner">
          <span className="champion-crown">👑</span>
          <div>
            <strong>Position 1 — {champion.name} · déjà champion du monde</strong>
            <p className="muted">
              Le titre est acquis : sa place n'est pas prédite, elle est réelle.
              Le classement ci-dessous commence à la{' '}
              <strong>position 2</strong> et couvre les{' '}
              <strong>{others.length} pilotes restants</strong> (2 → {others.length + 1}).
            </p>
          </div>
        </div>
      )}

      <p className="muted">
        Points projetés = points actuels + points estimés grâce aux positions
        prédites du(s) GP restant(s) (Abu Dhabi).
      </p>

      {others.length > 0 && (
        <table className="table table-ranking table-projected">
          <thead>
            <tr>
              <th>Pos.</th>
              <th>Pilote</th>
              <th>Écurie</th>
              <th>Points actuels</th>
              <th>Gain prédit (3 GP)</th>
              <th>Points projetés</th>
            </tr>
          </thead>
          <tbody>
            {others.map((d) => (
              <ProjectedRow key={d.driverId} d={d} maxPts={maxPts} />
            ))}
          </tbody>
        </table>
      )}

      <p className="disclaimer">
        Modèle ML + classement réel — estimation, pas un résultat certain.
        Kimi Antonelli (position 1) est déjà champion : il n'apparaît pas dans
        ce classement prédictif qui commence au rang 2.
      </p>
    </div>
  )
}

function ChampionRow({ d, maxPts }) {
  return (
    <tr className="champion-row">
      <td className="rank-cell" data-label="Pos.">
        <span className="medal medal-gold">👑</span>
      </td>
      <td data-label="Pilote">
        <strong>{d.name}</strong>
        <span className="badge-champion">CHAMPION</span>
      </td>
      <td data-label="Écurie"><span className="team-tag">{d.team_ref}</span></td>
      <td data-label="Points actuels">{d.points}</td>
      <td data-label="Gain prédit" className="gain-pos">+{d.predicted_gain}</td>
      <td data-label="Points projetés">
        <div className="pts-cell">
          <strong>{d.projected_points}</strong>
          <div className="bar bar-gold">
            <div className="bar-fill fill-gold" style={{ width: `${(d.projected_points / maxPts) * 100}%` }} />
          </div>
        </div>
      </td>
    </tr>
  )
}

function ProjectedRow({ d, maxPts }) {
  const medal =
    d.final_rank === 2 ? 'medal-silver'
    : d.final_rank === 3 ? 'medal-bronze'
    : ''
  return (
    <tr className={d.final_rank <= 3 ? 'podium-row' : ''}>
      <td className="rank-cell" data-label="Pos.">
        <span className={`medal ${medal}`}>{d.final_rank}</span>
      </td>
      <td data-label="Pilote"><strong>{d.name}</strong></td>
      <td data-label="Écurie"><span className="team-tag">{d.team_ref}</span></td>
      <td data-label="Points actuels">{d.points}</td>
      <td data-label="Gain prédit" className="gain-pos">+{d.predicted_gain}</td>
      <td data-label="Points projetés">
        <div className="pts-cell">
          <strong>{d.projected_points}</strong>
          <div className="bar">
            <div className="bar-fill" style={{ width: `${(d.projected_points / maxPts) * 100}%` }} />
          </div>
        </div>
      </td>
    </tr>
  )
}

/* ------------------------------------------------------------------ */
/* Championnat réel 2026                                               */
/* ------------------------------------------------------------------ */
function ChampionshipView({ champ }) {
  return (
    <div>
      {champ.champion_declared && (
        <div className="champion-banner">
          <span className="champion-crown">👑</span>
          <div>
            <strong>Champion du monde 2026 : {champ.champion_name}</strong>
            <p className="muted">
              Titre mathématiquement acquis après le round {champ.completed_round} —
              {' '}{champ.races_remaining} GP restants ({champ.max_points_remaining} pts max).
            </p>
          </div>
        </div>
      )}

      <p className="muted">
        Classement réel basé sur les points des {champ.completed_round} courses jouées
        en 2026 · {champ.races_remaining} courses restantes.
      </p>

      <table className="table table-ranking">
        <thead>
          <tr>
            <th>#</th>
            <th>Pilote</th>
            <th>Écurie</th>
            <th>Points</th>
            <th>Écart</th>
            <th>Victoires</th>
            <th>Podiums</th>
            <th>Courses</th>
          </tr>
        </thead>
        <tbody>
          {champ.standing.map((d) => (
            <tr
              key={d.driverId}
              className={
                champ.champion_driver_id === d.driverId ? 'champion-row'
                : d.rank <= 3 ? 'podium-row' : ''
              }
            >
              <td className="rank-cell" data-label="#">
                <span className={`medal ${d.rank <= 3 ? ['', 'medal-gold', 'medal-silver', 'medal-bronze'][d.rank] : ''}`}>
                  {champ.champion_driver_id === d.driverId ? '👑' : d.rank}
                </span>
              </td>
              <td data-label="Pilote">
                <strong>{d.name}</strong>
                {champ.champion_driver_id === d.driverId && (
                  <span className="badge-champion">CHAMPION</span>
                )}
              </td>
              <td data-label="Écurie"><span className="team-tag">{d.team_ref}</span></td>
              <td data-label="Points"><strong>{d.points}</strong></td>
              <td data-label="Écart">{d.rank === 1 ? '—' : `−${d.gap_to_leader}`}</td>
              <td data-label="Victoires">{d.wins}</td>
              <td data-label="Podiums">{d.podiums}</td>
              <td data-label="Courses">{d.starts}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="disclaimer">
        Source : résultats réels des courses 2026 (results.csv) — aucune prédiction
        dans ce tableau.
      </p>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Prédictions moyennes par GP (avant qualifications)                  */
/* ------------------------------------------------------------------ */
function PredictionsView({ pred }) {
  const maxProb = Math.max(...pred.map((d) => d.avg_podium_proba), 1)
  return (
    <div>
      <p className="muted">
        Position prédite moyenne sur les GP restants (scénario POST Abu Dhabi
        avec grille réelle). Les 22 pilotes sont classés — Antonelli compris,
        son titre est déjà acquis.
      </p>

      <table className="table table-ranking">
        <thead>
          <tr>
            <th>#</th>
            <th>Pilote</th>
            <th>Écurie</th>
            <th>Pos. prédite moy.</th>
            <th>Meilleur → pire</th>
            <th>Proba podium moy.</th>
            <th>Barre</th>
          </tr>
        </thead>
        <tbody>
          {pred.map((d) => (
            <tr key={d.driverId} className={d.overall_rank <= 3 ? 'podium-row' : ''}>
              <td className="rank-cell" data-label="#">
                <span className={`medal ${d.overall_rank <= 3 ? ['', 'medal-gold', 'medal-silver', 'medal-bronze'][d.overall_rank] : ''}`}>
                  {d.overall_rank}
                </span>
              </td>
              <td data-label="Pilote">
                <strong>{d.driver_name}</strong>
                {d.driver_name.includes('Antonelli') && (
                  <span className="badge-champion">CHAMPION</span>
                )}
              </td>
              <td data-label="Écurie"><span className="team-tag">{d.team_ref}</span></td>
              <td data-label="Pos. prédite moy.">P{d.avg_pred_position}</td>
              <td data-label="Meilleur → pire">P{d.best_pred_rank} → P{d.worst_pred_rank}</td>
              <td data-label="Proba podium moy.">{d.avg_podium_proba}%</td>
              <td className="bar-cell">
                <div className="bar">
                  <div
                    className="bar-fill"
                    style={{ width: `${(d.avg_podium_proba / maxProb) * 100}%` }}
                  />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="disclaimer">
        Statistiques agrégées sur les GP à venir — estimations ML, pas des résultats certains.
      </p>
    </div>
  )
}
