# F1 2026 — Predictions ML

Prédiction des résultats du championnat F1 2026 (positions, podium, classements) avec **ExtraTrees** + **HistGradientBoosting**.  
API **FastAPI** + front **React/Vite** (dark mode, capture mobile).

## Résultats

### Prédictions — Abu Dhabi GP (Top 8)
![Prédictions Abu Dhabi](Results/prediction-abu-dhabi-grand-prix-2026-top8-mobile.png)
*Positions prédites et probabilités de podium (scénario après qualifications).*

### Classement constructeurs 2026 (Top 8)
![Classement constructeurs](Results/classement-constructeurs-2026-top8-mobile.png)
*Points réels + gain prédit sur Abu Dhabi.*

### Classement final projeté (Top 8)
![Classement final projeté](Results/classement-final-projete-2026-top8-mobile.png)
*Points actuels + estimation du classement final.*

## Lancer le projet

```bash
# Backend (Python 3.13)
py -3.13 -m pip install fastapi uvicorn pandas joblib scikit-learn
py -3.13 -m uvicorn backend.main:app --reload --port 8000

# Frontend
cd frontend
npm install
npm run dev
```

Voir `RUN.txt` pour le guide détaillé.
