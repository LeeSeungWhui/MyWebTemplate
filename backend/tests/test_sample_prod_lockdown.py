"""Run production routing on the isolated PostgreSQL test configuration only."""

import json
import os
import subprocess
import sys

import pytest

from conftest import pgAppSettings, testSigningKey
from db_support import executePg, fetchRowPg

pytestmark = pytest.mark.backend_integration

PROBE = """
import json
import os
from fastapi.testclient import TestClient
from lib.Config import getConfig

getConfig()['AUTH']['secret_key'] = os.environ.pop('MYWEB_TEST_SIGNING_KEY')
from server import app
from service import SampleService
from lib import Database as DB

async def forbidden(*args, **kwargs):
    raise AssertionError('production sample attempted bootstrap or DB work')

SampleService.ensureBootstrap = forbidden
with TestClient(app) as client:
    assert client.get('/readyz').status_code == 200
    manager = DB.getManager()
    assert manager is not None
    manager.fetchOneQuery = manager.fetchAllQuery = manager.executeQuery = forbidden
    sample = '/api/v1/sample'
    overview = client.get(sample + '/overview')
    settings = client.get(sample + '/admin/settings')
    writes = [client.request(method, sample + path, json={}).status_code for method, path in (
        ('POST', '/tasks'), ('POST', '/tasks/1/update'), ('POST', '/tasks/1/delete'), ('POST', '/forms'),
        ('POST', '/admin/users'), ('POST', '/admin/users/1/update'), ('POST', '/admin/settings/update'),
        ('PUT', '/tasks/1'), ('DELETE', '/tasks/1'), ('PUT', '/admin/users/1'), ('PUT', '/admin/settings'),
    )]
    payloads = overview.text + settings.text
    print(json.dumps({
        'overview': overview.status_code, 'settings': settings.status_code, 'writes': writes,
        'pii': any(value in payloads for value in ('adminEmail', 'sample-private', 'owner-private')),
        'overviewSafe': overview.status_code != 200 or overview.json()['result'] == {
            'taskCount': 0, 'adminUserCount': 0, 'formSubmissionCount': 0,
        },
    }))
"""


def test_prod_default_and_opt_in_never_read_or_modify_sample_rows():
    assert pgAppSettings is not None
    executePg(pgAppSettings, "INSERT INTO T_SAMPLE_TASK (DATA_NM, OWNER_NM, STAT_CD) VALUES ($1, $2, $3)",
              "sample-private-task", "owner-private", "ready")
    executePg(pgAppSettings, "INSERT INTO T_SAMPLE_ADMIN_USER (USER_NM, USER_EML, ROLE_CD, STAT_CD) VALUES ($1, $2, $3, $4)",
              "sample-private-user", "sample-private@example.test", "admin", "active")
    executePg(pgAppSettings, "INSERT INTO T_SAMPLE_CONFIG (CONFIG_KEY, CONFIG_JSON) VALUES ($1, $2)",
              "sample.admin.setting", json.dumps({"adminEmail": "sample-private@example.test"}))

    snapshot = """
        SELECT (SELECT JSONB_AGG(TO_JSONB(T)) FROM T_SAMPLE_TASK AS T),
               (SELECT JSONB_AGG(TO_JSONB(A)) FROM T_SAMPLE_ADMIN_USER AS A),
               (SELECT JSONB_AGG(TO_JSONB(C)) FROM T_SAMPLE_CONFIG AS C),
               (SELECT COUNT(*) FROM T_SAMPLE_FORM_SUBMIT)
    """
    before = fetchRowPg(pgAppSettings, snapshot)
    assert before is not None
    for enabled in (False, True):
        env = {**os.environ, "APP_ENV": "prod", "BACKEND_CONFIG": "config.test.ini",
               "MYWEB_TEST_SIGNING_KEY": f"{testSigningKey}A!", "MYWEB_ENABLE_SAMPLE_ROUTES": str(int(enabled))}
        result = subprocess.run([sys.executable, "-c", PROBE], capture_output=True, text=True, env=env, timeout=10)
        assert result.returncode == 0, "isolated production routing probe failed"
        states = json.loads(result.stdout.splitlines()[-1])
        assert states["overview"] == states["settings"] == (200 if enabled else 404)
        assert all(code in (404, 405) for code in states["writes"])
        assert states["overviewSafe"] and not states["pii"]
    after = fetchRowPg(pgAppSettings, snapshot)
    unchanged = before == after
    assert unchanged
