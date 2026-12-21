"""`python -m app` — runs the worker service locally, same as the Docker CMD."""
import os

import uvicorn

if __name__ == "__main__":
    uvicorn.run("app.main:app", host="0.0.0.0", port=int(os.getenv("PORT", "8100")))
