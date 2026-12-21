# Training the soil models: a plain-language guide

This guide explains how HAGROTECHHS turns satellite images into soil values (pH, carbon,
nitrogen…), what "training a model" means, and how to collect data in Burkina Faso to make
those values trustworthy. It assumes no machine-learning background.

> **Where things stand today:** no model has been trained yet (`worker/models/` does not
> exist). Every analysis currently uses rough built-in formulas, and the report honestly
> says so (it shows no reliability score). Training is how you replace those formulas with
> something learned from real soil measurements.

---

## 1. The problem in one picture

A satellite cannot measure pH. What it measures is **how much light the ground reflects**
in several colours, including colours invisible to the eye (near-infrared, shortwave
infrared). Different soils reflect light differently: organic-rich soil is darker, salty
soil has bright crusts, wet soil absorbs infrared, clay has a typical infrared signature.

So the job is a translation:

```
light reflected by the ground  ──►  [ model ]  ──►  pH, carbon, N, P, K, salinity, moisture
   (what the satellite sees)                          (what the farmer needs)
```

The "model" is the translator. Today the translator is a set of hand-written formulas
(`worker/app/soil_model.py`, function `_predict_baseline`). They point in the right direction
(for example "greener means more carbon") but their numbers are guesses for the Sahel in
general, not measured against Burkina Faso soils.

**Training** means building a better translator from examples: places where you know
*both* what the satellite saw *and* what a soil laboratory measured.

---

## 2. Machine-learning vocabulary, in plain words

| Term | Plain meaning | In this project |
|---|---|---|
| **Model** | A function that turns inputs into a prediction. Instead of being written by hand, its internal settings are learned from examples. | One model per soil property: 7 models (`ph`, `carbon`, `n`, `p`, `k`, `salinity`, `moisture`). |
| **Features** (inputs) | The numbers the model looks at. | 7 numbers computed from the satellite image at a spot (see §3). |
| **Label** (target, ground truth) | The correct answer for an example, measured in the real world. | The laboratory value for a soil sample, e.g. pH 6.2. |
| **Training example** (sample, row) | One features + labels pair. | One row of the training CSV: one place, its 7 satellite features and its lab results. |
| **Training** | Adjusting the model until its predictions match the labels as closely as possible. | `python -m app.train` (§6). |
| **Supervised learning / regression** | Learning from examples that come with correct answers (supervised), where the answer is a number rather than a category (regression). | That is exactly our case. |
| **Train / test split** | Hiding part of the examples during training, then grading the model on them. Like keeping some exam questions secret so you know the student understood instead of memorised. | 80% of rows train the model, 20% grade it. |
| **Overfitting** | The model memorises the training examples (including their noise) and does badly on new places. The test set is how you detect it. | Why we never judge a model on the rows it trained on. |
| **Baseline** | The simple approach you must beat to justify the complex one. | The hand-written formulas. A trained model is only worth shipping if it is clearly more accurate. |
| **R²** (R-squared) | "How much of the variation between soils does the model explain?" 1.0 = perfect, 0 = no better than always guessing the average, below 0 = worse than that. | Shown to customers as the model's reliability. |
| **RMSE** | The typical size of the error, in the property's own unit. RMSE 0.3 for pH means predictions are usually about ±0.3 pH off. | Recorded per property. More concrete than R². |
| **Hyperparameters** | Settings of the learning method itself (how deep, how fast), chosen by you, not learned. | The `PARAMS` block in `worker/app/train.py`. Leave them alone until you have real data. |

### What XGBoost is

`train.py` uses a library called **XGBoost** (gradient-boosted decision trees). Plainly:

- A **decision tree** is a flowchart of yes/no questions: *"Is NDVI above 0.2? Then is the
  clay index above 1.1? Then predict carbon = 7 g/kg."* One tree on its own is crude.
- **Boosting** builds hundreds of small trees **one after another**. Each new tree focuses
  on correcting the mistakes the previous trees still make. The final prediction is the
  sum of all their small corrections.
- **Early stopping**: training adds trees (up to 600) but stops once 40 more trees in a row
  have not improved the test score. This prevents the model from going on to memorise
  noise.

XGBoost is a strong default for small tables of numbers like ours: it works well with a few
hundred rows, needs no special hardware, and trains in seconds on a laptop.

---

## 3. The inputs: from satellite image to 7 numbers

For every analysis the worker downloads a **Sentinel-2** image of the parcel (European
satellite, 10 m pixels) and keeps six colour bands: blue, green, red, near-infrared and two
shortwave-infrared bands. It also masks out clouds and cloud shadows.

From those bands it computes 7 **indices** (`worker/app/indices.py`). An index is a simple
formula that highlights one characteristic:

| Feature | What it highlights | Why it relates to soil |
|---|---|---|
| `ndvi` | Green vegetation | More plant growth usually goes with more organic carbon and nitrogen. |
| `savi` | Vegetation, corrected for bright bare soil | NDVI is unreliable on the sparse vegetation typical of the Sahel. |
| `bsi` | Bare, exposed soil | Distinguishes bare ground from cover. |
| `ndwi` | Water held in soil and plants | Relates to moisture. |
| `clay` | Clay minerals (ratio of the two infrared bands) | Clay holds nutrients (P, K). |
| `iron` | Iron oxides (red ÷ blue) | Weathered, iron-rich soils tend to be more acidic. |
| `salinity_index` | Brightness of salt crusts | Salinity. |

These 7 numbers are the model's **features**. Training must use exactly the same 7,
computed exactly the same way, as the worker computes at analysis time. That is why
`app/extract_features.py` (§5) reuses the worker's own code rather than reimplementing it.

---

## 4. How the trained models are used

`worker/app/soil_model.py` decides at the start of every analysis:

1. It looks for `worker/models/<property>.json` for each of the 7 properties.
2. **Only if all 7 exist** does it use the trained models, plus `models/metrics.json` for
   the reliability score shown in the report.
3. Otherwise it uses the hand-written formulas and reports *no* reliability score. It never
   shows a made-up one.

The models are read from disk on every analysis, so a newly trained set takes effect on the
next job without restarting the worker.

> **Consequence of rule 2:** you need enough data for **all seven** properties (at least 50
> usable rows each, see §6) before any training takes effect. Moisture is the hard one
> (see §9).

---

## 5. Getting data: what one training example needs

Each example is **one place on the ground** with:

1. **GPS position** (latitude, longitude), to fetch the satellite image there.
2. **Date** of sampling.
3. **Laboratory results** for the 7 properties, in the units the app uses (§5.3).

The satellite half is automatic. The laboratory half is the real work.

### 5.1 Where labelled data can come from

From most to least trustworthy:

**A. Your own field sampling with a local laboratory (best).**
Collect soil yourself and have it analysed in Burkina Faso, for example by the national soil
office **BUNASOLS** (Bureau National des Sols, Ouagadougou) or the agricultural research
institute **INERA**. You control the locations, methods and units, and the data covers
exactly the soils your customers farm.

**B. Your customers (best long-term source).**
Every paid analysis gives you a parcel location. Offer a discount or free re-analysis to
farmers who let you take a soil sample on their parcel. The data then grows with the
business and follows its geography.

**C. Public measured soil profiles.**
ISRIC's **WoSIS** database (World Soil Information Service) publishes laboratory-measured
soil profiles worldwide, including some in Burkina Faso and neighbouring countries. These
are real measurements, but often old, sparse, and analysed with varying methods. Useful for
a first model, not as the only source.

**D. Soil maps (SoilGrids, iSDAsoil). Use with care.**
These give a value everywhere, which is tempting, but they are **themselves model
predictions**, not measurements. Training on them teaches your model to imitate another
model, including its errors. At most, use them to rehearse the process. Never present a
model trained on them as "calibrated on measured data".

### 5.2 Sampling protocol (for A and B)

Consistency matters more than precision. Pick one protocol and keep it:

- **Area:** a 50 m × 50 m square. `extract_features` averages the satellite pixels over a
  50 m square around the point, so sample the same footprint.
- **Composite sample:** 10–15 small cores at **0–20 cm** depth spread across the square,
  mixed in a clean bucket. Send about 500 g of the mix to the lab.
- **GPS:** stand at the centre of the square. A phone GPS is accurate enough (±5 m).
- **Date:** write it down. Ideally sample in the **dry season**, when soil is bare and the
  satellite sees soil, not crops.
- **Spread:** cover many villages, soil types and land uses. 300 samples from 100 sites
  teach far more than 300 samples from one farm.
- **Same lab, same methods:** P measured by Bray-1 and by Olsen are not comparable; pH in
  water and in KCl differ. Choose methods once and record them.

### 5.3 Units: convert lab results before training

The app's thresholds and reports use these units. Labs often report others.

| Property | Column | App unit | Common lab unit → conversion |
|---|---|---|---|
| pH | `ph` | pH (in water) | Use pH-water; pH-KCl is usually 0.5–1 lower, so don't mix them. |
| Organic carbon | `carbon` | g/kg | % × 10. If the lab gives *organic matter* %: carbon g/kg ≈ OM % ÷ 1.724 × 10. |
| Total nitrogen | `n` | g/kg | % × 10. |
| Available phosphorus | `p` | mg/kg | ppm = mg/kg (no change). Record the method (Bray-1 / Olsen). |
| Exchangeable potassium | `k` | mg/kg | cmol(+)/kg or meq/100 g × 391. |
| Salinity | `salinity` | dS/m | mS/cm = dS/m; µS/cm ÷ 1000. Record 1:5 extract vs saturated paste. |
| Moisture | `moisture` | % (volumetric) | Gravimetric % is not volumetric %; see §9. |

### 5.4 Turn lab results into the training file

**Step 1.** Put the lab results in `worker/data/lab_samples.csv`, one row per sample:

```csv
sample_id,lat,lon,date,ph,carbon,n,p,k,salinity,moisture
BF-001,12.3650,-1.5250,2026-10-14,6.2,5.8,0.52,9.0,96,0.21,
BF-002,12.3700,-1.5400,2026-10-14,5.9,4.1,0.38,6.5,80,0.18,
BF-003,11.1800,-4.2950,2026-10-20,6.6,8.9,0.81,14.2,131,0.35,
```

Leave a cell empty when a value wasn't measured: that row is skipped only for that property.

**Step 2.** Add the satellite features. This calls the real Copernicus API for each point,
so the Copernicus credentials must be set (`COPERNICUS_CLIENT_ID` / `COPERNICUS_CLIENT_SECRET`
in `.env`):

```bash
cd worker
source .venv/bin/activate
python -m app.extract_features data/lab_samples.csv data/soil_samples.csv
```

```
[1/3] BF-001: ok
[2/3] BF-002: ok
[3/3] BF-003: ok

Wrote 3 rows to data/soil_samples.csv
```

The output adds the 7 feature columns to each row:

```csv
sample_id,lat,lon,date,ndvi,savi,bsi,ndwi,clay,iron,salinity_index,ph,carbon,n,p,k,salinity,moisture
BF-001,12.3650,-1.5250,2026-10-14,0.3109,0.18749,0.11835,0.01349,1.27283,2.94663,0.10242,6.2,5.8,0.52,9.0,96,0.21,
```

It always calls Copernicus, even in `MOCK_MODE`, because features from the synthetic test
scene would make a worthless model. A point that fails (for example no usable image) is
reported and skipped; the rest continue.

> Keep `worker/data/` out of version control if it holds farmers' locations. It is personal
> data.

---

## 6. Training

```bash
cd worker
brew install libomp            # once, on macOS: XGBoost needs it
source .venv/bin/activate
python -m app.train --samples data/soil_samples.csv
```

What happens, for each of the 7 properties:

1. Keep the rows that have this property's lab value.
2. **Skip the property if fewer than 50 rows remain.** Too few to learn anything reliable.
3. Shuffle, then split: 80% to train, 20% held back as the test.
4. Train XGBoost on the 80%, with early stopping against the 20%.
5. Grade it on the 20%: R² and RMSE.
6. Save it as `worker/models/<property>.json`.

At the end it writes `worker/models/metrics.json` with the per-property scores and their
averages. The average R² is the reliability shown in reports.

Example output (from the practice data in §7, so the numbers mean nothing):

```
  ph        R2=0.565 RMSE=0.226 (n=400)
  carbon    R2=0.723 RMSE=1.078 (n=400)
  n         R2=0.647 RMSE=0.111 (n=400)
  p         R2=0.708 RMSE=1.518 (n=400)
  k         R2=0.731 RMSE=12.341 (n=400)
  salinity  R2=0.974 RMSE=0.059 (n=400)
  moisture  R2=0.768 RMSE=1.853 (n=400)

Wrote 7 models to worker/models
```

### Reading the scores

- **Compare with the baseline first.** A model is only worth deploying if it beats the
  formulas it replaces. Practical test: for your test samples, compare the RMSE of the
  formulas with the model's.
- **Rough guide for R²** with satellite soil models: below 0.3 is weak, 0.3–0.6 is useful
  for zoning and broad advice, above 0.6 is good. Published Sentinel-2 soil studies rarely
  exceed 0.7 for P and K. A suspiciously high score usually means a problem (§9), not a
  great model.
- **Look at RMSE in context.** RMSE 0.3 on pH is fine for advice; RMSE 0.3 on salinity
  (dS/m) may not be.

### How much data is enough?

- **50 per property:** the minimum `train.py` accepts. Expect unstable results.
- **200–300 well-spread samples:** a first model worth comparing with the baseline.
- **500+ across regions and seasons:** a model you can stand behind.

More *locations* help more than more samples at the same location.

---

## 7. Rehearse first with practice data

Before collecting real samples, you can run the whole training process on **fake** data to
learn the commands. Save this as `worker/practice/make_practice_data.py` and run it from
`worker/practice/`:

```python
"""FAKE soil samples, only to rehearse the training commands. Never ship models trained on this."""
import numpy as np
import pandas as pd

rng = np.random.default_rng(0)
n = 400
df = pd.DataFrame({
    "ndvi": rng.uniform(0.05, 0.45, n), "savi": rng.uniform(0.03, 0.30, n),
    "bsi": rng.uniform(0.05, 0.30, n), "ndwi": rng.uniform(-0.20, 0.10, n),
    "clay": rng.uniform(1.0, 1.4, n), "iron": rng.uniform(1.8, 3.2, n),
    "salinity_index": rng.uniform(0.08, 0.20, n),
})
noise = lambda s: rng.normal(0, s, n)
df["carbon"] = 3 + 15 * df.ndvi - 4 * df.bsi + noise(1.0)
df["n"] = df.carbon / 11 + noise(0.05)
df["p"] = 4 + 20 * (df.clay - 1) + 0.4 * df.carbon + noise(1.5)
df["k"] = 40 + 160 * (df.clay - 1) + 3 * df.carbon + noise(10)
df["ph"] = 6.8 - 0.6 * (df.iron - 1.8) + noise(0.2)
df["salinity"] = (df.salinity_index - 0.07) * 10 + noise(0.05)
df["moisture"] = 14 + 40 * df.ndwi + noise(1.5)
df.round(4).to_csv("practice_samples.csv", index=False)
print(f"wrote practice_samples.csv ({n} rows)")
```

```bash
cd worker/practice
python make_practice_data.py
cd ..
# --out keeps the practice models AWAY from worker/models, where the worker would use them
python -m app.train --samples practice/practice_samples.csv --out practice/models
```

> **Always pass `--out` for practice runs.** Without it, training writes to `worker/models/`,
> and the next real analysis would use the fake models.

---

## 8. Deploying a trained model

1. Train with real data into `worker/models/` (the default output).
2. Check that all 7 `.json` files and `metrics.json` are there.
3. Locally: nothing else to do. The next analysis uses them, with no restart needed.
4. Run an analysis and check that its results now show a reliability (R²) instead of none.
5. **Docker / production:** `worker/Dockerfile` only copies `app/`, so it would **not**
   include the models. Add `COPY models ./models` to it, or mount the folder as a volume.
6. Keep each set of models with the data file that produced it (for example
   `models-2027-01/` + `soil_samples-2027-01.csv`), so you can always explain or roll back
   a result.

**Retrain** whenever you have meaningfully more data, for example every 100–200 new samples.
Compare the new scores with the previous set before replacing it.

---

## 9. Limitations to know about

These are real weaknesses of the current setup. None blocks a first model, but they affect
how much you can trust it.

1. **The image date is not matched to the sample date.** The worker takes the *least cloudy
   Sentinel-2 image in the whole archive*, which may be years older than the soil sample.
   pH, clay and carbon change slowly, so this matters little. Moisture changes daily, so it
   matters a lot. Fix: restrict the image search to dates around the sample, and around the
   analysis date for customers.
2. **Moisture labels are hard to get.** A lab sample measures moisture on the day it was
   taken, while the image may be from another day. With limitation 4 below, this means
   trained models cannot be used until you also have moisture data. Options: measure
   moisture with a field probe on the day an image is taken, or change the worker to mix
   trained models with the formulas property by property (a small code change).
3. **Scores may be optimistic.**
   - Nearby samples look alike. When the random 80/20 split puts one sample in training and
     its neighbour 50 m away in the test, the test is too easy. Better: split by *site* or
     *village*, so a whole area is either all training or all test.
   - The same 20% is used both to decide when to stop training and to grade the model,
     which flatters the score slightly. Better: a separate validation slice.
4. **All 7 models or none.** As explained in §4.
5. **The headline RMSE averages different units** (pH, mg/kg, dS/m…), so that single number
   is not meaningful. Read the per-property values in `metrics.json` instead.
6. **Satellites see the surface.** Sentinel-2 sees the top millimetres of bare soil, while
   lab samples cover 0–20 cm. Crops, crop residue and crusts get in the way. Dry-season
   sampling and imagery reduce the problem.

---

## 10. Checklist

- [ ] Choose a lab and lab methods; write them down.
- [ ] Collect samples (§5.2): GPS, date, 0–20 cm composite, spread across regions.
- [ ] Convert units (§5.3) into `worker/data/lab_samples.csv`.
- [ ] `python -m app.extract_features data/lab_samples.csv data/soil_samples.csv`
- [ ] Check at least 50 rows per property, including moisture (§9).
- [ ] `python -m app.train --samples data/soil_samples.csv`
- [ ] Compare against the baseline; read per-property R² and RMSE.
- [ ] Ship: add the models to the Docker image (§8) and keep the data that produced them.

## Files involved

| File | Role |
|---|---|
| `worker/app/satellite.py` | Downloads the Sentinel-2 image (Copernicus). |
| `worker/app/indices.py` | Computes the 7 features from the image. |
| `worker/app/extract_features.py` | Lab samples CSV → training CSV (adds the features). |
| `worker/app/train.py` | Trains one XGBoost model per property; writes `models/` and `metrics.json`. |
| `worker/app/soil_model.py` | At analysis time: uses the trained models if all 7 exist, else the formulas. |
| `worker/models/` | Trained models (does not exist until you train). |
