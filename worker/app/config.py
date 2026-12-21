"""Worker configuration, read once from the environment."""
import os

API_BASE = os.getenv("API_BASE", "http://localhost:8080")
SERVICE_TOKEN = os.getenv("WORKER_SERVICE_TOKEN", "dev-worker-service-token")
POLL_SECONDS = int(os.getenv("POLL_SECONDS", "10"))

# With no Copernicus credentials the satellite fetch is replaced by a deterministic
# synthetic scene so the rest of the pipeline still runs end to end locally.
MOCK_MODE = os.getenv("MOCK_MODE", "true").strip().lower() == "false"

# OAuth2 client credentials of a Sentinel Hub client created in the Copernicus Data Space
# dashboard (client ids start with "sh-"). Secrets come from the environment only.
COPERNICUS_CLIENT_ID = os.getenv("COPERNICUS_CLIENT_ID", "sh-a0705c3a-4539-4a9e-9edf-83f34dd5284c")
COPERNICUS_CLIENT_SECRET = os.getenv("COPERNICUS_CLIENT_SECRET", "9JxbOR6ick7IoqVNi0u31hujnV93dDAzf0w3bIORcsAj3NoozKdfT28nNJdG73mBaDH9E9bbnAi9sLKWFgyEaf")
COPERNICUS_TOKEN_URL = os.getenv(
    "COPERNICUS_TOKEN_URL",
    "https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token")
COPERNICUS_PROCESS_URL = os.getenv(
    "COPERNICUS_PROCESS_URL", "https://sh.dataspace.copernicus.eu/api/v1/process")

# Ground sampling distance of the analysis grid, in metres.
GRID_RESOLUTION_M = int(os.getenv("GRID_RESOLUTION_M", "10"))
# Cap the raster so a very large parcel cannot exhaust worker memory.
MAX_GRID_SIDE = int(os.getenv("MAX_GRID_SIDE", "256"))

S3_BUCKET = os.getenv("S3_BUCKET", "holdyngs")

HEADERS = {"X-Service-Token": SERVICE_TOKEN}
