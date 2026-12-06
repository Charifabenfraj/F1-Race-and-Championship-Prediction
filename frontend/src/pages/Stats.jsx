import { useEffect, useState } from 'react'
import { fetchStats, fetchHealth } from '../api.js'
import { downloadPagePdf } from '../pdf.js'

export default function Stats() {
  const [stats, setStats] = useState(null)
  const [health, setHealth] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    Promise.all([fetchStats(), fetchHealth()])
      .then(([s, h]) => {
        setStats(s)
        setHealth(h)
      })
      .catch((e) => setError(e.message))
  }, [])

  if (error) return <div className="error">Erreur API : {error}</div>
  if (!stats) return <div className="loading">Chargement des statistiques…</div>

  const ds = stats.dataset
  const metrics = stats.model_metrics_test
  const champ = stats.championship

  return (
    <div id="pdf-content">
      <div className="page-head">
        <h2>Statistiques du projet</h2>
        <div className="page-actions">
          <button className="btn-pdf" onClick={() => downloadPagePdf('statistiques-f1-2026')}>
            📥 PDF
          </button>
        </div>
      </div>

      {champ?.champion_declared && (
        <div className="champion-banner">
          <span className="champion-crown">👑</span>
          <div>
            <strong>Champion du monde 2026 : {champ.champion_name}</strong>
            <p className="muted">
              Titre acquis après le round {champ.completed_round} —
              {' '}{champ.races_remaining} GP restants.
            </p>
          </div>
        </div>
      )}

      <div className="cards">
        <Card label="Lignes historiques (pilote × course)" value={ds.historic_rows_pilot_race?.toLocaleString('fr-FR')} />
        <Card label="Période des données" value={ds.years ? `${ds.years[0]} → ${ds.years[1]}` : '—'} />
        <Card label="Taux de podium historique" value={ds.historic_podium_rate_pct != null ? `${ds.historic_podium_rate_pct} %` : '—'} />
        <Card label="GP prédits" value={ds.future_gprs_predicted} />
        <Card label="Pilotes par GP" value={ds.drivers_per_gp} />
        <Card label="API" value={health?.status === 'ok' ? 'En ligne ✓' : 'Hors ligne'} />
      </div>

      <h3>Modèles entraînés</h3>
      <div className="cards">
        <Card label="Régression (position)" value={stats.models?.reg_pre || '—'} />
        <Card label="Classification (podium)" value={stats.models?.clf_pre || '—'} />
      </div>

      <h3>Performances sur le test (2023–2026)</h3>
      <table className="table">
        <thead>
          <tr>
            <th>Tâche</th>
            <th>Scénario</th>
            <th>Modèle</th>
            <th>MAE</th>
            <th>R²</th>
            <th>F1</th>
            <th>ROC-AUC</th>
          </tr>
        </thead>
        <tbody>
          {metrics && Object.entries(metrics).map(([key, m]) => (
            <tr key={key}>
              <td>{m.task}</td>
              <td>{m.scenario}</td>
              <td><strong>{m.model}</strong></td>
              <td>{m.MAE != null ? m.MAE.toFixed(3) : '—'}</td>
              <td>{m.R2 != null ? m.R2.toFixed(4) : '—'}</td>
              <td>{m.F1 != null ? m.F1.toFixed(4) : '—'}</td>
              <td>{m.ROC_AUC != null ? m.ROC_AUC.toFixed(4) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Podiums prédits par GP</h3>
      <div className="cards">
        {stats.predictions?.map((p) => (
          <div key={p.round} className="card card-wide">
            <div className="card-label">Round {p.round} — {p.gp_name}</div>
            <div className="card-value small">{p.gp_date}</div>
            <ul className="podium-list">
              {p.podium_predicted?.map((d) => (
                <li key={d.driver_name}>
                  <span className="rank">P{d.pred_rank}</span>
                  {d.driver_name} <span className="muted">({d.team_ref})</span>
                  <span className="prob">{d.podium_proba}%</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <p className="disclaimer">{stats.disclaimer}</p>
    </div>
  )
}

function Card({ label, value }) {
  return (
    <div className="card">
      <div className="card-label">{label}</div>
      <div className="card-value">{value}</div>
    </div>
  )
}
