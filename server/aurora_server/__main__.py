"""`python -m aurora_server` starts the server on port 8610 (override with AURORA_PORT)."""
import os

import uvicorn

from .app import create_app

if __name__ == "__main__":
    uvicorn.run(create_app(), host=os.environ.get("AURORA_HOST", "0.0.0.0"), port=int(os.environ.get("AURORA_PORT", "8610")))
