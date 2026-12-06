import { useEffect, useState } from 'react'
import { fetchPredictions } from '../api.js'
import { downloadPagePdf, downloadMobileCapture } from '../pdf.js'

const ROUND_LABELS = {
  21: 'Las Vegas GP',
  22: 'Qatar GP',
  23: 'Abu Dhabi GP',
}

export default function Predictions() {
  const [data, setData] = useState(null)
  const [round, setRound] = useState('23')
  const [error, setError] = useState(null)

  useEffect(() => {
    fetchPredictions()
      .then((d) => {
        setData(d)
        // Ouvre le GP le plus récent disponible (Abu Dhabi en priorité)
        const keys = Object.keys(d || {}).sort()
        if (keys.length && !d[round]) setRound(keys[keys.length - 1])
      })
      .catch((e) => setError(e.message))
  }, [])

  if (error) return <div className="error">Erreur API : {error}</div>
  if (!data) return <div className="loading">Chargement des prédictions…</div>

  const gp = data[round]
  if (!gp) return <div className="error">Aucune donnée pour le round {round}</div>

  const gpSlug = (gp.gp_name || 'gp').toLowerCase().replaceAll(' ', '-')

  return (
    <div id="pdf-content">
      <div className="page-head">
        <h2>Prédictions de course — Abu Dhabi GP 2026</h2>
        <div className="page-actions">
          <button
            className="btn-pdf"
            onClick={() => downloadPagePdf(`prediction-${gpSlug}-2026`)}
          >
            📥 PDF
          </button>
          <button
            className="btn-pdf btn-capture"
            onClick={() =>
              downloadMobileCapture(
                `prediction-${gpSlug}-2026-mobile`,
                `Prédictions — ${gp.gp_name || 'GP'} 2026`,
                'Positions prédites · proba podium · scénario POST',
              )
            }
          >
            📱 Capture mobile
          </button>
          <button
            className="btn-pdf btn-capture"
            onClick={() =>
              downloadMobileCapture(
                `prediction-${gpSlug}-2026-top8-mobile`,
                `Top 8 — ${gp.gp_name || 'GP'} 2026`,
                '8 premiers · positions prédites · proba podium',
                { limit: 8 },
              )
            }
          >
            🔝 Top 8
          </button>
        </div>
      </div>

      <div className="tabs">
        {Object.keys(data).sort().map((r) => (
          <button
            key={r}
            className={`tab ${r === round ? 'active' : ''}`}
            onClick={() => setRound(r)}
          >
            {ROUND_LABELS[r] || `Round ${r}`}
          </button>
        ))}
      </div>

      <div className="gp-header">
        <h3>{gp.gp_name}</h3>
        <span className="muted">
          {gp.gp_date} · {gp.ranking.length} pilotes ·{" "}
          {gp.scenario === 'POST' ? 'après qualifications (grille réelle)' : 'avant qualifications'}
        </span>
      </div>

      <table className="table table-ranking">
        <thead>
          <tr>
            <th>Rang</th>
            <th>Pilote</th>
            <th>Écurie</th>
            {gp.scenario === 'POST' && <th>Grille</th>}
            <th>Position prédite</th>
            <th>Proba podium</th>
            <th>Barre</th>
          </tr>
        </thead>
        <tbody>
          {gp.ranking.map((d) => (
            <tr key={d.driver_name} className={d.pred_rank <= 3 ? 'podium-row' : ''}>
              <td className="rank-cell" data-label="Rang">{d.pred_rank}</td>
              <td data-label="Pilote"><strong>{d.driver_name}</strong></td>
              <td data-label="Écurie"><span className="team-tag">{d.team_ref}</span></td>
              {gp.scenario === 'POST' && <td data-label="Grille">{d.grid}</td>}
              <td data-label="Pos. prédite">{d.pred_position_raw}</td>
              <td data-label="Proba podium">{d.podium_proba}%</td>
              <td className="bar-cell">
                <div className="bar">
                  <div className="bar-fill" style={{ width: `${d.podium_proba}%` }} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="disclaimer">
        Classement estimé par le modèle de régression (positions) et de classification
        (proba podium) — scénario{" "}
        <strong>
          {gp.scenario === 'POST'
            ? 'après qualifications (grille réelle avec pénalités)'
            : 'avant qualifications'}
        </strong>
        {gp.scenario !== 'POST' &&
          ' Les qualifications viendront compléter le scénario POST.'}
        {' '}Résultat probabiliste, pas un résultat certain.
      </p>
    </div>
  )
}
