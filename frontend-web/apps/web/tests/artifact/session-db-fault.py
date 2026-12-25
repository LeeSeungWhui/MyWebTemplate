"""Hold the only session connection inside a test-only listener lifespan."""

import os
from contextlib import asynccontextmanager

import uvicorn

from internal import BffSessionServer
from lib import Database as DB
from lib.Config import getConfig

if os.environ.get("APP_ENV") != "test" or os.environ.get("BACKEND_CONFIG") != "config.test.ini":
    raise RuntimeError("test-only session fault")

config = getConfig()
if config["DATABASE"]["database"] != "mywebtemplate_test" or config["DATABASE"]["host"] != "127.0.0.1":
    raise RuntimeError("unexpected test pool target")
config["DATABASE"].update(pool_size="1", max_overflow="0", pool_timeout="0.25")
original_lifespan = BffSessionServer.app.router.lifespan_context


@asynccontextmanager
async def blocked_pool(app):
    """Use a genuine PostgreSQL connection without modifying DB or pool globals."""
    async with original_lifespan(app):
        manager = DB.getManager()
        if manager is None:
            raise RuntimeError("missing session pool")
        async with manager.transaction():
            yield


BffSessionServer.app.router.lifespan_context = blocked_pool
uvicorn.run(BffSessionServer.app, host="127.0.0.1", port=4102, proxy_headers=False, access_log=False)
