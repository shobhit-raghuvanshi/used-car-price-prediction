import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal, Union

import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

MODEL_PATH = Path(__file__).resolve().parent / "xgboost_used_car_price_prediction_model.pkl"

BRAND_OPTIONS = [
    "Audi", "BMW", "Chevrolet", "Ford", "Honda", "Hyundai",
    "Kia", "Lexus", "Mercedes-Benz", "Nissan", "Porsche", "Toyota", "Volkswagen",
]
FUEL_TYPE_OPTIONS = ["gasoline", "hybrid", "diesel", "electric", "other"]
TRANSMISSION_OPTIONS = ["A/T", "M/T", "CVT", "OTHER"]
ACCIDENT_OPTIONS = [
    {"label": "None reported", "value": 0},
    {"label": "At least 1 accident or damage reported", "value": 1},
]
CLEAN_TITLE_OPTIONS = [
    {"label": "Yes", "value": 1},
    {"label": "No", "value": 0},
]


def to_binary(val: Union[bool, int, str]) -> int:
    if isinstance(val, bool):
        return int(val)
    if isinstance(val, int) and val in (0, 1):
        return val
    if isinstance(val, str):
        v = val.strip().lower()
        if v in {"1", "yes", "true", "at least 1 accident or damage reported"}:
            return 1
        if v in {"0", "no", "false", "none reported"}:
            return 0
    raise ValueError(f"Invalid binary value: {val}")


class CarRequest(BaseModel):
    brand: str = Field(..., min_length=1)
    model_year: int = Field(..., ge=1950, le=2030)
    mileage: float = Field(..., ge=0)
    fuel_type: Literal["gasoline", "hybrid", "diesel", "electric", "other"] = "gasoline"
    transmission: Literal["A/T", "M/T", "CVT", "OTHER"] = "A/T"
    accident: Union[bool, int, str] = 0
    clean_title: Union[bool, int, str] = 1
    hp: float = Field(..., gt=0)
    engine_displacement: float = Field(..., gt=0)


@asynccontextmanager
async def lifespan(app: FastAPI):
    if not MODEL_PATH.exists():
        raise RuntimeError(f"Model not found: {MODEL_PATH}")
    app.state.model = joblib.load(MODEL_PATH)
    yield


app = FastAPI(title="Used Car Price API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/options")
def get_options():
    return {
        "brand": BRAND_OPTIONS,
        "fuel_type": FUEL_TYPE_OPTIONS,
        "transmission": TRANSMISSION_OPTIONS,
        "accident": ACCIDENT_OPTIONS,
        "clean_title": CLEAN_TITLE_OPTIONS,
    }


@app.post("/predict")
def predict(data: CarRequest):
    try:
        current_year = time.gmtime().tm_year
        vehicle_age = max(current_year - data.model_year, 0)
        mileage_per_yr = data.mileage / vehicle_age if vehicle_age > 0 else data.mileage

        row = pd.DataFrame([{
            "brand": data.brand.strip(),
            "fuel_type": data.fuel_type,
            "transmission": data.transmission,
            "accident": to_binary(data.accident),
            "clean_title": to_binary(data.clean_title),
            "hp": data.hp,
            "engine displacement": data.engine_displacement,
            "vehicle age": vehicle_age,
            "mileage_per_yr": mileage_per_yr,
        }])

        pred = float(np.squeeze(app.state.model.predict(row)))
        return {"predicted_price": round(pred, 2)}
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))