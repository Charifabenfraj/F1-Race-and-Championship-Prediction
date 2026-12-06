import { Routes, Route, NavLink } from 'react-router-dom'
import Stats from './pages/Stats.jsx'
import Predictions from './pages/Predictions.jsx'
import Drivers from './pages/Drivers.jsx'
import Teams from './pages/Teams.jsx'

const NAV = [
  { to: '/', end: true, icon: '📊', label: 'Stats' },
  { to: '/predictions', icon: '🏁', label: 'Prédictions' },
  { to: '/teams', icon: '⚙️', label: 'Équipes' },
  { to: '/drivers', icon: '🏆', label: 'Pilotes' },
]

export default function App() {
  return (
    <div className="app">
      <header className="header">
        <div className="brand">
          <span className="brand-logo">F1</span>
          <div className="brand-text">
            <h1>
              Formula 1 — Predictions ML 2026
              <span className="chip-live">API EN LIGNE</span>
            </h1>
            <p className="subtitle">
              Kimi Antonelli 👑 champion du monde · Max Verstappen 2e · Abu Dhabi GP
            </p>
          </div>
        </div>
        <nav className="nav nav-desktop">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end}>
              {n.icon} {n.label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="main">
        <Routes>
          <Route path="/" element={<Stats />} />
          <Route path="/predictions" element={<Predictions />} />
          <Route path="/teams" element={<Teams />} />
          <Route path="/drivers" element={<Drivers />} />
        </Routes>
      </main>

      <footer className="footer">
        ⚠️ Résultats prédits par un modèle ML (ExtraTrees + HistGradientBoosting) —
        ce sont des <strong>estimations</strong>, pas des résultats certains.
      </footer>

      <nav className="bottom-nav" aria-label="Navigation principale">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className="bottom-nav-item">
            <span className="bottom-nav-icon" aria-hidden>{n.icon}</span>
            <span className="bottom-nav-label">{n.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
