# F1 2026 — Predictions ML

Predicting the 2026 Formula 1 championship results (race positions, podium, standings) with **ExtraTrees** + **HistGradientBoosting**.  
**FastAPI** backend + **React/Vite** frontend (dark mode, mobile capture).

## Results

### Predictions — Abu Dhabi GP (Top 8)
![Abu Dhabi Predictions](Results/prediction-abu-dhabi-grand-prix-2026-top8-mobile.png)
*Predicted positions and podium probabilities (post-qualifying scenario).*

### 2026 Constructors' Championship (Top 8)
![Constructors' Championship](Results/classement-constructeurs-2026-top8-mobile.png)
*Actual points + predicted gain at Abu Dhabi.*

### Projected Final Standings (Top 8)
![Projected Final Standings](Results/classement-final-projete-2026-top8-mobile.png)
*Current points + estimated final standings.*

## Getting Started

```bash
# Backend (Python 3.13)
py -3.13 -m pip install fastapi uvicorn pandas joblib scikit-learn
py -3.13 -m uvicorn backend.main:app --reload --port 8000

# Frontend
cd frontend
npm install
npm run dev
```

See `RUN.txt` for the detailed guide.
