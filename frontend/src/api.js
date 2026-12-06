// Appel de l'API FastAPI (proxy Vite /api -> localhost:8000)
const BASE = '/api'

async function get(path) {
  const res = await fetch(`${BASE}${path}`)
  if (!res.ok) {
    throw new Error(`API ${path} -> ${res.status}`)
  }
  return res.json()
}

export const fetchHealth = () => get('/health')
export const fetchPredictions = () => get('/predictions')
export const fetchPrediction = (round) => get(`/predictions/${round}`)
export const fetchDrivers = () => get('/drivers')
export const fetchChampionship = () => get('/championship')
export const fetchTeams = () => get('/teams')
export const fetchFavorites = () => get('/favorites')
export const fetchStats = () => get('/stats')
