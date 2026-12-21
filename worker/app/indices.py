"""Spectral indices from Sentinel-2 bands (surface reflectance, 0-1).

Band reference (Sentinel-2):
  B2 blue, B3 green, B4 red, B8 NIR, B11 SWIR-1, B12 SWIR-2.
Each function takes NumPy arrays of equal shape and returns an array.
A small epsilon avoids division by zero.
"""
import numpy as np

EPS = 1e-6

def ndvi(nir, red):
    "Vegetation vigour: (NIR - Red) / (NIR + Red)."
    return (nir - red) / (nir + red + EPS)

def savi(nir, red, L=0.5):
    "Soil-Adjusted Vegetation Index (good for sparse/bare Sahel soils)."
    return ((nir - red) / (nir + red + L + EPS)) * (1 + L)

def bsi(swir1, red, nir, blue):
    "Bare Soil Index: highlights exposed soil."
    num = (swir1 + red) - (nir + blue)
    den = (swir1 + red) + (nir + blue) + EPS
    return num / den

def ndwi(nir, swir1):
    "Moisture index (NDWI, Gao): (NIR - SWIR1) / (NIR + SWIR1)."
    return (nir - swir1) / (nir + swir1 + EPS)

def clay_index(swir1, swir2):
    "Clay minerals ratio B11/B12 (soil texture indicator)."
    return swir1 / (swir2 + EPS)

def iron_oxide_index(red, blue):
    "Iron-oxide ratio B4/B2 (weathering / drainage)."
    return red / (blue + EPS)

def salinity_index(green, red):
    "Salinity index: sqrt(green * red) — salt crusts brighten G/R."
    return np.sqrt(np.clip(green * red, 0, None))

def feature_stack(bands: dict) -> dict:
    "Compute all indices from a dict of band arrays -> dict of feature arrays."
    b2, b3, b4 = bands["B2"], bands["B3"], bands["B4"]
    b8, b11, b12 = bands["B8"], bands["B11"], bands["B12"]
    return {
        "ndvi": ndvi(b8, b4),
        "savi": savi(b8, b4),
        "bsi": bsi(b11, b4, b8, b2),
        "ndwi": ndwi(b8, b11),
        "clay": clay_index(b11, b12),
        "iron": iron_oxide_index(b4, b2),
        "salinity_index": salinity_index(b3, b4),
    }
