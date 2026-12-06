import json
from pathlib import Path

import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

BASE_DIR = Path(__file__).resolve().parent.parent
DATASET = BASE_DIR / "dataset"
PRED_PATH = DATASET / "predictions"
MODEL_PATH = DATASET / "models"
FEATURE_PATH = DATASET / "features"

app = FastAPI(
    title="F1 2026 Race Prediction API",
    description="Prédictions des GP de Las Vegas, Qatar et Abu Dhabi 2026",
    version="1.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Utilitaires
# ---------------------------------------------------------------------------

def _clean_nan(obj):
    """Remplace les NaN/Infinity par None (JSON valide)."""
    if isinstance(obj, dict):
        return {k: _clean_nan(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_clean_nan(v) for v in obj]
    if isinstance(obj, float) and (obj != obj or obj in (float("inf"), float("-inf"))):
        return None
    if pd.isna(obj) if not isinstance(obj, (list, dict)) else False:
        return None
    return obj


def _df_to_records(df: pd.DataFrame) -> list[dict]:
    return json.loads(df.to_json(orient="records", force_ascii=False))


# ---------------------------------------------------------------------------
# Chargement des données (au démarrage)
# ---------------------------------------------------------------------------

def load_predictions() -> dict[int, pd.DataFrame]:
    """Charge les prédictions ; le scénario POST (après qualifications)
    remplace le PRE pour les rounds dont les qualifications existent."""
    frames: dict[int, pd.DataFrame] = {}
    for path in sorted(PRED_PATH.glob("2026_r*_PRE.csv")):
        round_no = int(path.name.split("_")[1][1:])
        df = pd.read_csv(path)
        df["podium_proba"] = (df["podium_proba"] * 100).round(1)
        df["pred_position_raw"] = df["pred_position_raw"].round(2)
        df["scenario"] = "PRE"
        frames[round_no] = df
    for path in sorted(PRED_PATH.glob("2026_r*_POST.csv")):
        round_no = int(path.name.split("_")[1][1:])
        df = pd.read_csv(path)
        df["podium_proba"] = (df["podium_proba"] * 100).round(1)
        df["pred_position_raw"] = df["pred_position_raw"].round(2)
        df["scenario"] = "POST"
        frames[round_no] = df
    return frames


def load_favorites() -> pd.DataFrame:
    path = PRED_PATH / "2026_resume_favoris.csv"
    if not path.exists():
        return pd.DataFrame()
    return pd.read_csv(path)


def load_model_info() -> dict:
    info = {"models": {}, "metrics": {}}
    uc_path = MODEL_PATH / "user_choice.json"
    if uc_path.exists():
        uc = json.loads(uc_path.read_text(encoding="utf-8"))
        info["models"] = uc.get("CHOIX", {})
        info["metrics"] = _clean_nan(uc.get("metrics_of_chosen", {}))
    return info


def load_championship() -> dict:
    """Classement RÉEL du championnat pilotes 2026 (points, sprints inclus)."""
    res = pd.read_csv(DATASET / "results.csv", na_values=["\\N"],
                      usecols=["raceId", "driverId", "constructorId",
                               "positionOrder", "points"])
    sprint = pd.read_csv(DATASET / "sprint_results.csv", na_values=["\\N"],
                         usecols=["raceId", "driverId", "points"])
    races = pd.read_csv(DATASET / "races.csv", na_values=["\\N"],
                        usecols=["raceId", "year", "round", "date", "sprint_date"])
    drivers = pd.read_csv(DATASET / "drivers.csv", na_values=["\\N"],
                          usecols=["driverId", "forename", "surname", "driverRef"])
    ctors = pd.read_csv(DATASET / "constructors.csv", na_values=["\\N"],
                        usecols=["constructorId", "constructorRef"])

    races_2026 = races[races["year"] == 2026]
    res26 = res[res["raceId"].isin(races_2026["raceId"])].copy()
    completed_round = int(races_2026[races_2026["raceId"].isin(res26["raceId"])]["round"].max())

    # Points = courses principales + sprints (les deux comptent au championnat)
    sprint26 = sprint[sprint["raceId"].isin(races_2026["raceId"])].copy()
    pts_total = (
        res26.groupby("driverId")["points"].sum()
        .add(sprint26.groupby("driverId")["points"].sum(), fill_value=0)
        .rename("points")
        .reset_index()
    )

    # Stats par pilote (courses principales uniquement pour V/P/D)
    wins = res26[res26["positionOrder"] == 1].groupby("driverId").size()
    podiums = res26[res26["positionOrder"] <= 3].groupby("driverId").size()
    starts = res26.groupby("driverId").size()
    # Equipe la plus récente du pilote en 2026
    last_team = (res26.sort_values("raceId").groupby("driverId")["constructorId"].last())

    stand = pts_total.merge(drivers, on="driverId", how="left")
    stand["team_id"] = stand["driverId"].map(last_team)
    stand = stand.merge(ctors.rename(columns={"constructorRef": "team_ref"}),
                        left_on="team_id", right_on="constructorId", how="left")
    stand["wins"] = stand["driverId"].map(wins).fillna(0).astype(int)
    stand["podiums"] = stand["driverId"].map(podiums).fillna(0).astype(int)
    stand["starts"] = stand["driverId"].map(starts).fillna(0).astype(int)
    stand["name"] = stand["forename"] + " " + stand["surname"]

    stand = stand.sort_values(["points", "wins", "podiums"],
                              ascending=[False, False, False]).reset_index(drop=True)
    stand.insert(0, "rank", range(1, len(stand) + 1))
    leader_pts = float(stand.loc[0, "points"]) if len(stand) else 0.0
    stand["gap_to_leader"] = (leader_pts - stand["points"]).round(1)

    races_remaining = int((races_2026["round"] > completed_round).sum())
    max_pts_left = races_remaining * 25  # victoire = 25 pts (simplifié)

    # Champion mathématique : 1er avec écart > points restants possibles
    champion_math = False
    champion_id = None
    if len(stand) >= 2:
        gap = float(stand.loc[0, "points"]) - float(stand.loc[1, "points"])
        champion_math = gap > max_pts_left
        if champion_math:
            champion_id = int(stand.loc[0, "driverId"])

    out_cols = ["rank", "driverId", "name", "driverRef", "team_ref", "points",
                "gap_to_leader", "wins", "podiums", "starts"]
    return {
        "season": 2026,
        "completed_round": completed_round,
        "races_remaining": races_remaining,
        "max_points_remaining": max_pts_left,
        "champion_declared": champion_math,
        "champion_driver_id": champion_id,
        "champion_name": stand.loc[0, "name"] if champion_math else None,
        "standing": _df_to_records(stand[out_cols]),
        "disclaimer": "Classement réel basé sur les points des courses déjà jouées (results.csv).",
    }


# Points F1 par position de course (les 3 GP restants n'ont pas de sprint
# selon sprint_date = \N dans races.csv)
F1_POINTS = {1: 25, 2: 18, 3: 15, 4: 12, 5: 10,
             6: 8, 7: 6, 8: 4, 9: 2, 10: 1}


def _build_projected_final(champ: dict, predictions: dict) -> list:
    """Classement final projeté.

    - Points projetés = points réels + points des positions prédites
      uniquement pour les GP ENCORE À JOUER (round > completed_round).
    - Le champion déjà titré reste épinglé en #1.
    """
    if not predictions or not champ.get("standing"):
        return []

    completed = int(champ.get("completed_round") or 0)

    # Gain de points prévu sur les GP restants SEULEMENT
    gains: dict[int, float] = {}
    for rnd, df in predictions.items():
        if int(rnd) <= completed:
            continue  # course déjà jouée : les points réels sont déjà comptés
        for _, r in df.iterrows():
            did = int(r["driverId"])
            gains[did] = gains.get(did, 0.0) + F1_POINTS.get(int(r["pred_rank"]), 0.0)

    champ_id = champ.get("champion_driver_id")
    by_id = {int(s["driverId"]): s for s in champ["standing"]}

    rows = []
    for did, gain in gains.items():  # uniquement les 22 pilotes prédits
        s = by_id.get(did)
        if s is None:
            continue
        rows.append({
            **s,
            "predicted_gain": round(float(gain), 1),
            "projected_points": round(float(s["points"]) + float(gain), 1),
        })

    if champ_id is not None:
        champion_rows = [r for r in rows if r["driverId"] == champ_id]
        others = [r for r in rows if r["driverId"] != champ_id]
    else:  # jamais déclaré : simple tri par points projetés
        champion_rows = []
        others = rows

    others.sort(key=lambda x: (-x["projected_points"], -x["points"]))
    final = champion_rows + others

    for i, r in enumerate(final, 1):
        r["final_rank"] = i
        r["is_champion"] = r["driverId"] == champ_id

    return final


PREDICTIONS = load_predictions()
FAVORITES = load_favorites()
MODEL_INFO = load_model_info()
CHAMPIONSHIP = load_championship()
CHAMPIONSHIP["projected_final"] = _build_projected_final(CHAMPIONSHIP, PREDICTIONS)


def load_teams() -> dict:
    """Classement constructeurs 2026 + résultats prédits par équipe (Abu Dhabi)."""
    res = pd.read_csv(DATASET / "results.csv", na_values=["\\N"],
                      usecols=["raceId", "driverId", "constructorId", "points"])
    sprint = pd.read_csv(DATASET / "sprint_results.csv", na_values=["\\N"],
                         usecols=["raceId", "constructorId", "points"])
    races = pd.read_csv(DATASET / "races.csv", na_values=["\\N"],
                        usecols=["raceId", "year", "round"])
    ctors = pd.read_csv(DATASET / "constructors.csv", na_values=["\\N"],
                        usecols=["constructorId", "constructorRef", "name"])

    races_2026 = races[races["year"] == 2026]
    res26 = res[res["raceId"].isin(races_2026["raceId"])].copy()
    completed_round = int(
        races_2026[races_2026["raceId"].isin(res26["raceId"])]["round"].max())

    sprint26 = sprint[sprint["raceId"].isin(races_2026["raceId"])].copy()
    pts_total = (
        res26.groupby("constructorId")["points"].sum()
        .add(sprint26.groupby("constructorId")["points"].sum(), fill_value=0)
        .rename("points")
        .reset_index()
    )
    res_full = pd.read_csv(DATASET / "results.csv", na_values=["\\N"],
                           usecols=["raceId", "constructorId", "positionOrder"])
    res_full26 = res_full[res_full["raceId"].isin(races_2026["raceId"])]
    wins = res_full26[res_full26["positionOrder"] == 1].groupby("constructorId").size()

    stand = pts_total.merge(ctors, on="constructorId", how="left")
    stand["team_ref"] = stand["constructorRef"]
    stand["wins"] = stand["constructorId"].map(wins).fillna(0).astype(int)
    stand = stand.sort_values(["points", "wins"], ascending=False).reset_index(drop=True)
    stand.insert(0, "rank", range(1, len(stand) + 1))
    leader = float(stand.loc[0, "points"]) if len(stand) else 0.0
    stand["gap_to_leader"] = (leader - stand["points"]).round(1)

    # Points prédits par équipe sur le(s) GP restant(s)
    F1P = {1: 25, 2: 18, 3: 15, 4: 12, 5: 10,
           6: 8, 7: 6, 8: 4, 9: 2, 10: 1}
    team_gain: dict[str, float] = {}
    race_team_detail: dict[str, dict] = {}
    for rnd, df in PREDICTIONS.items():
        if int(rnd) <= completed_round:
            continue
        for _, r in df.iterrows():
            ref = str(r["team_ref"])
            pts = float(F1P.get(int(r["pred_rank"]), 0.0))
            team_gain[ref] = team_gain.get(ref, 0.0) + pts
            det = race_team_detail.setdefault(ref, {
                "gp": str(r.get("gp_name", "")),
                "points_pred": 0.0,
                "best_rank": 99,
                "worst_rank": 0,
                "drivers": [],
            })
            det["points_pred"] += pts
            det["best_rank"] = min(det["best_rank"], int(r["pred_rank"]))
            det["worst_rank"] = max(det["worst_rank"], int(r["pred_rank"]))
            det["drivers"].append({
                "driver_name": r["driver_name"],
                "pred_rank": int(r["pred_rank"]),
                "grid": int(r["grid"]) if pd.notna(r.get("grid")) else None,
                "podium_proba": round(float(r["podium_proba"]), 1),
                "points_pred": pts,
            })

    stand["predicted_gain"] = stand["team_ref"].map(team_gain).fillna(0.0)
    stand["projected_points"] = (stand["points"] + stand["predicted_gain"]).round(1)
    stand = stand.sort_values(["projected_points", "points"],
                              ascending=False).reset_index(drop=True)
    stand.insert(0, "projected_rank", range(1, len(stand) + 1))

    # Détail course par équipe (dernier GP prédit = Abu Dhabi)
    race_detail = []
    for ref, det in sorted(race_team_detail.items(),
                           key=lambda x: -x[1]["points_pred"]):
        race_detail.append({"team_ref": ref, **det})

    out_cols = ["projected_rank", "rank", "constructorId", "team_ref", "name",
                "points", "gap_to_leader", "wins",
                "predicted_gain", "projected_points"]
    return {
        "season": 2026,
        "completed_round": completed_round,
        "races_remaining": int((races_2026["round"] > completed_round).sum()),
        "standing": _df_to_records(stand[out_cols]),
        "race_results": race_detail,
        "disclaimer": "Classement réel + points prédits sur les GP restants (estimation ML).",
    }


TEAMS = load_teams()


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@app.get("/health")
def health():
    return {
        "status": "ok",
        "rounds_loaded": sorted(PREDICTIONS.keys()),
        "models": MODEL_INFO["models"],
        "champion": CHAMPIONSHIP["champion_name"],
    }


@app.get("/championship")
def championship():
    """Classement RÉEL du championnat pilotes 2026 (1 → N) avec champion."""
    if not CHAMPIONSHIP["standing"]:
        raise HTTPException(404, "Données de championnat introuvables")
    return CHAMPIONSHIP


@app.get("/predictions")
def all_predictions():
    out = {}
    for rnd, df in sorted(PREDICTIONS.items()):
        cols = ["pred_rank", "driver_name", "team_ref", "pred_position_raw",
                "podium_proba", "gp_name", "gp_date"]
        out[str(rnd)] = {
            "gp_name": df["gp_name"].iloc[0],
            "gp_date": str(df["gp_date"].iloc[0]),
            "scenario": df["scenario"].iloc[0] if "scenario" in df.columns else "PRE",
            "ranking": _df_to_records(df.sort_values("pred_rank")[cols]),
        }
    if not out:
        raise HTTPException(404, "Aucun CSV de prédiction trouvé")
    return out


@app.get("/predictions/{round_no}")
def prediction_by_round(round_no: int):
    if round_no not in PREDICTIONS:
        raise HTTPException(404, f"Round {round_no} introuvable")
    df = PREDICTIONS[round_no].sort_values("pred_rank")
    cols = ["pred_rank", "driver_name", "team_ref", "driverId",
            "pred_position_raw", "podium_proba", "gp_name", "gp_date"]
    if "grid" in df.columns:
        cols.insert(4, "grid")
    return {
        "round": round_no,
        "gp_name": df["gp_name"].iloc[0],
        "gp_date": str(df["gp_date"].iloc[0]),
        "scenario": df["scenario"].iloc[0] if "scenario" in df.columns else "PRE",
        "ranking": _df_to_records(df[cols]),
    }


@app.get("/drivers")
def drivers_standing():
    """Classement PRÉDICTIF (moyenne position prédite sur les 3 GP)."""
    if not PREDICTIONS:
        raise HTTPException(404, "Aucune prédiction chargée")

    all_rows = pd.concat(PREDICTIONS.values(), ignore_index=True)
    agg = (
        all_rows.groupby(["driverId", "driver_name", "team_ref"])
        .agg(
            avg_pred_position=("pred_position_raw", "mean"),
            best_pred_rank=("pred_rank", "min"),
            worst_pred_rank=("pred_rank", "max"),
            avg_podium_proba=("podium_proba", "mean"),
            races_predicted=("pred_rank", "count"),
        )
        .reset_index()
        .sort_values(["avg_pred_position", "avg_podium_proba"],
                     ascending=[True, False])
        .reset_index(drop=True)
    )
    agg.insert(0, "overall_rank", range(1, len(agg) + 1))
    agg["avg_pred_position"] = agg["avg_pred_position"].round(2)
    agg["avg_podium_proba"] = agg["avg_podium_proba"].round(1)
    return {"standing": _df_to_records(agg)}


@app.get("/teams")
def teams_standing():
    """Classement constructeurs + résultats prédits par équipe (Abu Dhabi)."""
    if not TEAMS.get("standing"):
        raise HTTPException(404, "Données constructeurs introuvables")
    return TEAMS


@app.get("/favorites")
def favorites():
    if FAVORITES.empty:
        raise HTTPException(404, "Fichier resume_favoris introuvable")
    df = FAVORITES.copy()
    df["date"] = df["date"].astype(str)
    return {"favorites": _df_to_records(df)}


@app.get("/stats")
def stats():
    model_base_path = FEATURE_PATH / "model_base.csv"
    n_rows = year_min = year_max = None
    podium_rate_hist = None
    if model_base_path.exists():
        mb = pd.read_csv(model_base_path, usecols=["year", "target_podium"])
        n_rows = int(mb.shape[0])
        year_min, year_max = int(mb["year"].min()), int(mb["year"].max())
        podium_rate_hist = round(float(mb["target_podium"].mean()) * 100, 2)

    pred_summary = []
    for rnd, df in sorted(PREDICTIONS.items()):
        top3 = df.nsmallest(3, "pred_rank")
        pred_summary.append({
            "round": rnd,
            "gp_name": df["gp_name"].iloc[0],
            "gp_date": str(df["gp_date"].iloc[0]),
            "podium_predicted": _df_to_records(
                top3[["pred_rank", "driver_name", "team_ref", "podium_proba"]]
            ),
            "max_podium_proba": float(df["podium_proba"].max()),
            "mean_podium_proba": float(df["podium_proba"].mean().round(1)),
        })

    return {
        "dataset": {
            "historic_rows_pilot_race": n_rows,
            "years": [year_min, year_max],
            "historic_podium_rate_pct": podium_rate_hist,
            "future_gprs_predicted": len(PREDICTIONS),
            "drivers_per_gp": int(next(iter(PREDICTIONS.values()))["driverId"].nunique())
            if PREDICTIONS else 0,
        },
        "championship": {
            "completed_round": CHAMPIONSHIP["completed_round"],
            "races_remaining": CHAMPIONSHIP["races_remaining"],
            "champion_declared": CHAMPIONSHIP["champion_declared"],
            "champion_name": CHAMPIONSHIP["champion_name"],
        },
        "models": MODEL_INFO["models"],
        "model_metrics_test": MODEL_INFO["metrics"],
        "predictions": pred_summary,
        "disclaimer": "Prédictions statistiques probabilistes — pas des résultats certains.",
    }
