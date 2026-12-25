"""Reviewed small owner, independent source locations and single-change controls."""
from __future__ import annotations

import ast
import hashlib
import json
import tempfile
from pathlib import Path

SQL = '''-- name: ledger.list
SELECT L.AMT AS "amt", L.DATA_NM AS "dataNm", L.DATA_NO AS "dataNo"
  FROM T_LEDGER L WHERE L.USER_ID = :userId AND L.DATA_NM = :dataNm;
-- name: ledger.detail
SELECT COALESCE(AMT, 0) AS "amt", DATA_NM AS "dataNm", DATA_NO AS "dataNo"
  FROM T_LEDGER WHERE DATA_NO = :dataNo AND USER_ID = :userId;
-- name: ledger.create
INSERT INTO T_LEDGER (USER_ID, AMT, DATA_NM)
VALUES (:userId, :amt, :dataNm)
RETURNING AMT AS "amt", DATA_NM AS "dataNm", DATA_NO AS "dataNo";
-- name: ledger.update
UPDATE T_LEDGER
   SET AMT = CASE WHEN :setAmt THEN :amt ELSE AMT END
 WHERE DATA_NO = :dataNo AND USER_ID = :userId
RETURNING AMT AS "amt", DATA_NM AS "dataNm", DATA_NO AS "dataNo";
-- name: ledger.total
SELECT SUM(AMT) AS "amountSum" FROM T_LEDGER WHERE USER_ID = :userId;
'''
META = '''ledger = Table("t_ledger", metadata, Column("user_id", Text), Column("amt", Numeric),
               Column("data_nm", Text), Column("data_no", Integer))
other = Table("t_other", metadata, Column("amt", Numeric))
'''
MIGRATION = '''def upgrade():
    op.create_table("t_ledger", sa.Column("user_id", sa.Text), sa.Column("amt", sa.Numeric),
                    sa.Column("data_nm", sa.Text), sa.Column("data_no", sa.Integer))
    op.create_table("t_other", sa.Column("amt", sa.Numeric))
'''
# The same table, created without its amount and completed by a second revision.
ADDED = '''def upgrade():
    op.add_column("t_ledger", sa.Column("amt", sa.Numeric))

def downgrade():
    op.drop_column("t_ledger", "amt")
'''
BASE_FILE = 'backend/db/initial.py'
ADDED_FILE = 'backend/db/amount.py'
ORDERED = {BASE_FILE: MIGRATION.replace(' sa.Column("amt", sa.Numeric),', '', 1), ADDED_FILE: ADDED}
SERVICE = '''def project(row):
    return {"amt": row["amt"], "dataNm": row["dataNm"], "dataNo": row["dataNo"]}

async def listing(userId, dataNm):
    rows = await db.fetchAllQuery("ledger.list", {"userId": userId, "dataNm": dataNm})
    return {"rowList": [project(row) for row in rows]}

async def detail(userId, dataNo):
    return project(await db.fetchOneQuery("ledger.detail", {"userId": userId, "dataNo": dataNo}))

async def create(userId, payload):
    return project(await db.fetchOneQuery("ledger.create", {
        "userId": userId, "amt": payload.get("amt"), "dataNm": payload["dataNm"],
    }))

async def update(userId, dataNo, payload):
    return project(await db.fetchOneQuery("ledger.update", {
        "userId": userId, "dataNo": dataNo,
        "setAmt": "amt" in payload, "amt": payload.get("amt"),
    }))

async def total(userId):
    return await db.fetchOneQuery("ledger.total", {"userId": userId})
'''
ROUTER = '''from fastapi import APIRouter, Depends, Request

from lib.JsonPayloadRoute import checkKeys, readJsonObject, readNumber, readOptional, readText
from lib.Response import successResponse
from service import LedgerService

router = APIRouter(prefix="/api/v1/ledger")

@router.get("")
async def listing(dataNm: str, user=Depends(currentUser)):
    return successResponse(result=await LedgerService.listing(user.username, dataNm))

@router.get("/{dataNo}")
async def detail(dataNo: int, user=Depends(currentUser)):
    return successResponse(result=await LedgerService.detail(user.username, dataNo))

@router.post("")
async def create(request: Request, user=Depends(currentUser)):
    payload = await readJsonObject(request)
    checkKeys(payload, required=("dataNm",), optional=("amt",))
    fields = {
        "dataNm": readText(payload["dataNm"]),
        "amt": readOptional(payload, "amt", readNumber),
    }
    return successResponse(result=await LedgerService.create(user.username, fields))

@router.post("/{dataNo}/update")
async def update(dataNo: int, request: Request, user=Depends(currentUser)):
    payload = await readJsonObject(request)
    checkKeys(payload, required=(), optional=("amt",))
    changes = {"amt": readOptional(payload, "amt", readNumber)}
    changes = {key: value for key, value in changes.items() if value is not None}
    return successResponse(result=await LedgerService.update(user.username, dataNo, changes))

@router.get("/total")
async def total(user=Depends(currentUser)):
    return successResponse(result=await LedgerService.total(user.username))
'''
WEB = '''const LIST = Object.freeze({method: 'GET', path: '/api/v1/ledger'});
const DETAIL = Object.freeze({method: 'GET', path: '/api/v1/ledger/{dataNo}'});
const CREATE = Object.freeze({method: 'POST', path: '/api/v1/ledger'});
const UPDATE = Object.freeze({method: 'POST', path: '/api/v1/ledger/{dataNo}/update'});
const TOTAL = Object.freeze({method: 'GET', path: '/api/v1/ledger/total'});
function readItem(value) {
  const { amt, dataNm, dataNo } = value;
  return { amt, dataNm, dataNo };
}
const acceptList = (reply) => ({ rowList: reply.result.rowList.map(readItem) });
const acceptOne = (reply) => readItem(reply.result);
const acceptTotal = (reply) => ({ amountSum: reply.result.amountSum });
const parseCreate = (request) => ({ body: { amt: request.body.amt, dataNm: request.body.dataNm } });
const parseUpdate = (request) => ({ path: { dataNo: request.path.dataNo }, body: { amt: request.body.amt } });
const readQuery = (request) => ({ query: { dataNm: request.query.dataNm } });
const readPath = (request) => ({ path: { dataNo: request.path.dataNo } });
const empty = () => ({});
const OPERATION_POLICIES = [
  { operation: LIST, input: readQuery, accept: acceptList },
  { operation: DETAIL, input: readPath, accept: acceptOne },
  { operation: CREATE, input: parseCreate, accept: acceptOne },
  { operation: UPDATE, input: parseUpdate, accept: acceptOne },
  { operation: TOTAL, input: empty, accept: acceptTotal },
];
function Editor({ initial, dataNo, dataNm }) {
  const add = Api.usePost(CREATE);
  const patch = Api.usePost(UPDATE);
  const detail = Api.useGet(DETAIL, { path: { dataNo } });
  const rows = Api.useGet(LIST, { query: { dataNm } });
  const total = Api.useGet(TOTAL);
  const form = useAppForm({ defaultValues: { amt: initial.amt, dataNm: initial.dataNm },
    onSubmit: ({value}) => add.mutateAsync({ body: { amt: value.amt, dataNm: value.dataNm } }) });
  function save(amt) { patch.mutateAsync({ path: { dataNo }, body: { amt } }); }
  return <section><form.AppField name="amt"/><form.AppField name="dataNm"/>
    {rows.data.rowList.map(row => <span>{row.amt}</span>)}
    <p>{detail.data.amt}</p><p>{total.data.amountSum}</p></section>;
}
'''
RN = '''function item(value) {
  const { amt, dataNm, dataNo } = value;
  return { amt, dataNm, dataNo };
}
class Session {
  async listing(filters) {
    const { result } = await this.authorized('GET', listPath(filters), 200);
    return { rowList: result.rowList.map(item) };
  }
  async detail(dataNo) {
    const { result } = await this.authorized('GET', `ledger/${dataNo}`, 200);
    return item(result);
  }
  async create(fields) {
    const body = { amt: fields.amt, dataNm: fields.dataNm };
    const { result } = await this.authorized('POST', 'ledger', 201, { body });
    return item(result);
  }
  async update(dataNo, fields) {
    const { result } = await this.authorized('POST', `ledger/${dataNo}/update`, 200, { body: { amt: fields.amt } });
    return item(result);
  }
  async total() {
    const { result } = await this.authorized('GET', 'ledger/total', 200);
    return { amountSum: result.amountSum };
  }
}
function listPath(filters) {
  const search = new URLSearchParams({ dataNm: filters.dataNm });
  return `ledger?${search.toString()}`;
}
function Screen({ session, fields, rows }) {
  const save = () => session.create({ amt: fields.amt, dataNm: fields.dataNm });
  const load = () => session.listing({ dataNm: fields.dataNm });
  return <View><Field value={fields.amt} onChangeText={(amt) => change({ amt })}/>
    {rows.rowList.map(row => <Text>{row.amt}</Text>)}<Button onPress={save}/></View>;
}
'''
OTHER = {
    'backend/query/other.sql': '-- name: other.read\nSELECT AMT AS "amt" FROM T_OTHER;\n',
    'backend/service/OtherService.py': '''async def other():
    return await db.fetchOneQuery("other.read", {})
''',
    'backend/router/OtherRouter.py': '''router = APIRouter(prefix="/api/v1/other")
@router.get("")
async def other():
    return successResponse(result=await OtherService.other())
''',
    'other/view.tsx': '''const OTHER = Object.freeze({method: 'GET', path: '/api/v1/other'});
const empty = () => ({});
const accept = (reply) => ({amt: reply.result.amt});
const OPERATION_POLICIES = [{operation: OTHER, input: empty, accept}];
function View() { const other = Api.useGet(OTHER); return <p>{other.data.amt}</p>; }
''',
}
SCOPE = 'scripts/cli/column_identity/scope.json'
SERVICE_FILE = 'backend/service/LedgerService.py'
SQL_FILE = 'backend/query/ledger.sql'
ROUTER_FILE = 'backend/router/LedgerRouter.py'
WEB_FILE = 'web/Editor.tsx'
RN_FILE = 'native/Screen.tsx'
SOURCES = {'backend/db/metadata.py': META, 'backend/db/initial.py': MIGRATION, SQL_FILE: SQL,
           SERVICE_FILE: SERVICE, ROUTER_FILE: ROUTER, WEB_FILE: WEB, RN_FILE: RN, **OTHER}
# The same owner, whose update also stamps the row from the database clock.
STAMPED = {
    'backend/db/metadata.py': META.replace('Column("data_no", Integer))',
                                           'Column("data_no", Integer), Column("update_dt", DateTime))'),
    BASE_FILE: MIGRATION.replace('sa.Column("data_no", sa.Integer))',
                                 'sa.Column("data_no", sa.Integer), sa.Column("update_dt", sa.DateTime))'),
    SQL_FILE: SQL.replace('ELSE AMT END\n', 'ELSE AMT END\n     , UPDATE_DT = CURRENT_TIMESTAMP\n'),
}
PROFILE = '''---
id: identity-example
rule_presets: [db-naming-rule-preset, fastapi-backend-rule-preset]
db_naming_sql_dialect: postgresql
column_identity_mode: diagnostic
column_identity_scope: scripts/cli/column_identity/scope.json
column_identity_sha256: %s
---
- Backend root: `backend`
- Query root: `backend/query`
- Router root: `backend/router`
- Service root: `backend/service`
- Shared library root: `backend/lib`
- Request payload reader/helper names: `readJsonObject`
'''


# Scope and source digests of each unchanged control.
PINNED = {
    'normal': ('5d7af50ae710dcf3f40665d14473544033bb7d0e6da5dc051d6ecdaaf98ffd97',
               '567938be9b66a41b1a5b096d6853af09ba9d441136817d89449eb57c8bf5d42d'),
    'ordered': ('df8a5f5b9d3edbf11e5f48ce399d54f3a6c78f4df63980a1c492ff6f61a50a42',
                'b698906a0deaa7982c47371e9f6c673d8d1881ed82f3aa98a53ffd95177a1899'),
    'stamped': ('3fa6fe55a5b5c683d1cdcd8164ee739afa6879ecd4f251a8909cc07348fbb711',
                '5d23f1e74ba97287b14d9db280a734ca06106fe3d5d6c417dc3f846199a44b16'),
}


def put(root, name, text):
    path = root / name
    path.parent.mkdir(exist_ok=True, parents=True)
    path.write_bytes(text.encode())
    return hashlib.sha256(text.encode()).hexdigest()


def materialize(root, ordered=False, stamped=False):
    files = {**SOURCES, **(ORDERED if ordered else {}), **(STAMPED if stamped else {})}
    for name, text in files.items():
        put(root, name, text)
    (root / 'backend/lib').mkdir(exist_ok=True)
    common = {'metadata': 'backend/db/metadata.py', 'migration': 'backend/db/initial.py'}
    first: dict = {
        'table': 'T_LEDGER',
        'sources': {**common, 'sql': SQL_FILE, 'router': ROUTER_FILE, 'service': SERVICE_FILE,
                    'web': ['web'], 'rn': ['native']},
        'operations': [{'route': name, 'service': name, 'method': method, 'path': '/api/v1/ledger' + path,
                        'statements': ['ledger.' + sql], 'web': sql.upper(), 'rn': name}
                       for name, sql, method, path in [('listing', 'list', 'GET', ''), ('detail', 'detail', 'GET', '/{}'),
                           ('create', 'create', 'POST', ''), ('update', 'update', 'POST', '/{}/update'),
                           ('total', 'total', 'GET', '/total')]],
    }
    second: dict = {
        'table': 'T_OTHER',
        'sources': {**common, 'sql': 'backend/query/other.sql', 'web': ['other'],
                    'router': 'backend/router/OtherRouter.py',
                    'service': 'backend/service/OtherService.py'},
        'operations': [{'route': 'other', 'service': 'other', 'method': 'GET', 'path': '/api/v1/other',
                        'statements': ['other.read'], 'web': 'OTHER'}],
    }
    if ordered:
        first['sources']['migration'] = [*ORDERED]
    for owner in (first, second):
        refs = {}
        for role in ('metadata', 'migration', 'sql'):
            source = owner['sources'][role]
            pins = []
            for path in source if isinstance(source, list) else [source]:
                name = 'authority/' + Path(path).name + '.source'
                pins.append([name, put(root, Path(SCOPE).parent / name, files[path])])
            refs[role] = pins if isinstance(source, list) else pins[0]
        owner['authority'] = refs
    digest = put(root, SCOPE, json.dumps({'version': '2.1.0', 'dialect': 'postgresql', 'owners': [first, second]}, indent=2))
    put(root, 'docs/hwi-work-profile.md', PROFILE % digest)
    return digest


# Each expectation is a consumer-visible location, independent of the detector.
# Keep unrelated uses, comments and the second owner intact for every mutation.
CASES = [
    ('01-select-single', SQL_FILE, 'L.AMT AS "amt"', 'L.AMT AS "amount"', 'DB-NAME-005', 2),
    ('01-return-single', SQL_FILE, 'RETURNING AMT AS "amt"', 'RETURNING AMT AS "amount"', 'DB-NAME-005', 10),
    ('01-select-compound', SQL_FILE, 'L.DATA_NM AS "dataNm"', 'L.DATA_NM AS "DataNm"', 'DB-NAME-005', 2),
    ('01-return-compound', SQL_FILE, 'RETURNING AMT AS "amt", DATA_NM AS "dataNm"',
     'RETURNING AMT AS "amt", DATA_NM AS "DataNm"', 'DB-NAME-005', 10),
    ('01-folded', SQL_FILE, 'L.DATA_NM AS "dataNm"', 'L.DATA_NM AS dataNm', 'DB-NAME-005', 2),
    ('01-passthrough', SQL_FILE, 'COALESCE(AMT, 0) AS "amt"', 'COALESCE(AMT, 0) AS "price"', 'DB-NAME-005', 5),
    ('02-insert-order', SQL_FILE, ':userId, :amt, :dataNm', ':userId, :dataNm, :amt', 'DB-NAME-006', 9),
    ('02-case', SQL_FILE, 'THEN :amt', 'THEN :price', 'DB-NAME-006', 13),
    ('02-guard', SQL_FILE, ':setAmt', ':setDataNm', 'DB-NAME-006', 13),
    ('02-predicate', SQL_FILE, 'DATA_NO = :dataNo', 'DATA_NO = :id', 'DB-NAME-006', 6),
    ('02-dict', SERVICE_FILE, '"amt": payload.get("amt")', '"amt": payload.get("dataNm")', 'FASTAPI-BE-046', 13),
    ('02-control', SERVICE_FILE, '"amt" in payload', '"dataNm" in payload', 'FASTAPI-BE-046', 19),
    ('02-output', SERVICE_FILE, '"amt": row["amt"]', '"price": row["amt"]', 'FASTAPI-BE-046', 2),
    ('02-wrong-result', SERVICE_FILE, '"amt": row["amt"]', '"amt": row["dataNm"]', 'FASTAPI-BE-046', 2),
    ('02-input-keys', ROUTER_FILE, 'optional=("amt",)', 'optional=("price",)', 'FASTAPI-BE-046', 20),
    ('02-input-owner', ROUTER_FILE, 'required=("dataNm",)', 'required=("dataNm", "userId")', 'FASTAPI-BE-046', 20),
    ('02-read-only', ROUTER_FILE, 'required=("dataNm",)', 'required=("dataNm", "dataNo")', 'FASTAPI-BE-046', 20),
    ('02-input-omitted', ROUTER_FILE, 'optional=("amt",)', 'optional=()', 'FASTAPI-BE-046', 18),
    ('02-query-key', ROUTER_FILE, 'dataNm: str', 'label: str', 'FASTAPI-BE-046', 10),
    ('02-query-alias', ROUTER_FILE, 'dataNm: str', 'dataNm: str = Query(alias="label")', 'FASTAPI-BE-046', 10),
    ('02-query-annotated-alias', ROUTER_FILE, 'dataNm: str', 'dataNm: Annotated[str, Query(alias="label")]', 'FASTAPI-BE-046', 10),
    ('02-query-owner', ROUTER_FILE, 'dataNm: str', 'dataNm: str, userId: str | None = None', 'FASTAPI-BE-046', 10),
    ('02-response-omitted', SERVICE_FILE, '"amt": row["amt"], ', '', 'FASTAPI-BE-046', 6),
    ('02-query', SERVICE_FILE, '"ledger.detail"', '"ledger.list"', 'FASTAPI-BE-046', 9),
    ('02-auth', SERVICE_FILE, '"userId": userId, "amt"', '"userId": payload["userId"], "amt"', 'FASTAPI-BE-046', 13),
    ('02-route', ROUTER_FILE, 'LedgerService.detail', 'LedgerService.listing', 'FASTAPI-BE-046', 15),
    ('03-web-request', WEB_FILE, 'amt: request.body.amt', 'price: request.body.amt', 'DB-NAME-006', 13),
    ('03-web-value', WEB_FILE, 'amt: request.body.amt', 'amt: request.body.dataNm', 'DB-NAME-006', 13),
    ('03-web-name', WEB_FILE, 'name="amt"', 'name="price"', 'DB-NAME-006', 34),
    ('03-web-result', WEB_FILE, 'const { amt,', 'const { price,', 'DB-NAME-006', 7),
    ('03-web-row', WEB_FILE, 'row.amt', 'row.price', 'DB-NAME-006', 35),
    ('03-web-detail', WEB_FILE, 'detail.data.amt', 'detail.data.price', 'DB-NAME-006', 36),
    ('03-web-default', WEB_FILE, 'amt: initial.amt', 'amt: initial.dataNm', 'DB-NAME-006', 31),
    ('03-web-mutation', WEB_FILE, 'amt: value.amt', 'amt: value.dataNm', 'DB-NAME-006', 32),
    ('03-rn-request', RN_FILE, 'amt: fields.amt', 'amt: fields.dataNm', 'DB-NAME-006', 15),
    ('03-rn-input', RN_FILE, 'value={fields.amt}', 'value={fields.price}', 'DB-NAME-006', 35),
    ('03-rn-result', RN_FILE, 'const { amt,', 'const { price,', 'DB-NAME-006', 2),
    ('03-rn-row', RN_FILE, 'row.amt', 'row.price', 'DB-NAME-006', 36),
    ('03-rn-submit', RN_FILE, 'session.create({ amt: fields.amt', 'session.create({ amt: fields.dataNm', 'DB-NAME-006', 33),
    ('02-case-inverted', SQL_FILE, 'CASE WHEN :setAmt', 'CASE FALSE WHEN :setAmt', 'DB-NAME-006', 13),
    ('02-case-else', SQL_FILE, 'ELSE AMT END', 'ELSE DATA_NM END', 'DB-NAME-006', 13),
    ('02-wrong-module', ROUTER_FILE, 'LedgerService.detail', 'OtherService.detail', 'FASTAPI-BE-046', 15),
    ('02-guard-and', SERVICE_FILE, '"amt" in payload', '"amt" in payload and False', 'FASTAPI-BE-046', 19),
    ('02-conditional-input', SERVICE_FILE, 'payload.get("amt")', 'payload.get("amt") if ready else payload["dataNm"]',
     'FASTAPI-BE-046', 13),
    ('02-conditional-result', SERVICE_FILE, '"amt": row["amt"]', '"amt": row["amt"] if ready else row["dataNm"]',
     'FASTAPI-BE-046', 2),
    ('02-conditional-record', SERVICE_FILE, '    return {"amt": row["amt"]',
     ('    if ready: return {"amt": row["dataNm"], "dataNm": row["dataNm"], "dataNo": row["dataNo"]}\n'
      '    return {"amt": row["amt"]'), 'FASTAPI-BE-046', 3),
    ('02-decoy-row', SERVICE_FILE, '{"rowList": [project(row) for row in rows]}',
     '{"rowList": [{"dataNm": row["dataNm"], "dataNo": row["dataNo"]} for row in rows], "footer": project(rows)}',
     'FASTAPI-BE-046', 6),
    ('03-web-wrong-group', WEB_FILE, 'amt: request.body.amt', 'amt: request.query.amt', 'DB-NAME-006', 13),
    ('03-web-discard', WEB_FILE, 'return { amt, dataNm, dataNo };', 'return {};', 'DB-NAME-006', 8),
    ('03-web-constant', WEB_FILE, 'return { amt, dataNm, dataNo };', 'return { amt: 0, dataNm, dataNo };', 'DB-NAME-006', 8),
    ('03-web-branch', WEB_FILE, 'return { amt, dataNm, dataNo };',
     'return ready ? { amt, dataNm, dataNo } : { amt: dataNm, dataNm, dataNo };', 'DB-NAME-006', 8),
    ('03-web-lost-mutation', WEB_FILE, 'amt: value.amt, ', '', 'DB-NAME-006', 32),
    ('03-web-override', WEB_FILE, 'amt: value.amt, dataNm: value.dataNm', '...value, amt: value.dataNm', 'DB-NAME-006', 32),
    ('03-web-delegated', WEB_FILE, 'add.mutateAsync({ body: { amt: value.amt, dataNm: value.dataNm } })',
     '{ const body = { price: value.amt, dataNm: value.dataNm }; add.mutateAsync({body}); }', 'DB-NAME-006', 32),
    ('03-web-query', WEB_FILE, 'query: { dataNm }', 'query: { title }', 'DB-NAME-006', 29),
    ('03-web-empty-detail', WEB_FILE, 'path: { dataNo }', 'path: {}', 'DB-NAME-006', 28),
    ('03-web-empty-cache', WEB_FILE, 'const detail = Api.useGet', 'queryKey(DETAIL, {path:{}}); const detail = Api.useGet',
     'DB-NAME-006', 28),
    ('03-rn-constant', RN_FILE, 'return { amt, dataNm, dataNo };', 'return { amt: 42, dataNm, dataNo };', 'DB-NAME-006', 3),
    ('03-rn-short-path', RN_FILE, '`ledger/${dataNo}`', '`${dataNo}`', 'DB-NAME-006', 11),
    ('03-rn-omit', RN_FILE, 'session.create({ amt: fields.amt, ', 'session.create({ ', 'DB-NAME-006', 33),
    ('03-rn-query', RN_FILE, 'session.listing({ dataNm:', 'session.listing({ price:', 'DB-NAME-006', 34),
    ('03-rn-load', RN_FILE, '  return <View>', ('  const detail = useLoad(() => session.detail(1)); '
     'const {data:item} = detail; const label = item.price; return <View>'), 'DB-NAME-006', 35),
]


# A router field that loses its column is reported where the service binds it.
LINKED = [
    ('02-read-key', 'readOptional(payload, "amt"', 'readOptional(payload, "price"', 13),
    ('02-read-swap', 'readText(payload["dataNm"])', 'readText(payload["amt"])', 13),
    ('02-field-key', '"amt": readOptional', '"price": readOptional', 13),
    ('02-field-omitted', '        "amt": readOptional(payload, "amt", readNumber),\n', '', 13),
    ('02-kept-null', '    changes = {key: value for key, value in changes.items() if value is not None}\n', '', 19),
]


CONTROLS = [
    ('01-comment', SQL_FILE, 'USER_ID = :userId;', 'USER_ID = :userId; -- harmless comment', 'pass'),
    ('01-many', SQL_FILE, 'USER_ID = :userId;', 'USER_ID = :userId; SELECT 1;', 'blocked'),
    ('02-identity', SERVICE_FILE, 'payload.get("amt")', 'payload.get("amt") if ready else payload["amt"]', 'pass'),
    ('03-zero', WEB_FILE, 'amt: value.amt', 'amt: 0', 'pass'),
    ('03-alias', WEB_FILE, 'add.mutateAsync({ body: { amt: value.amt, dataNm: value.dataNm } })',
     '{ const same = value.amt; const body = { amt: same, dataNm: value.dataNm }; add.mutateAsync({body}); }', 'pass'),
    ('03-static-spread', WEB_FILE, 'amt: value.amt, dataNm: value.dataNm', '...value', 'pass'),
    ('03-unrelated-form', WEB_FILE, 'return <section>', ('const extra = useAppForm({defaultValues: {price: 0}}); '
     'return <section><extra.AppField name="price"/>'), 'pass'),
    ('03-unrelated-field', RN_FILE, 'return <View>', 'return <View><Field value={other.price} onChangeText={save}/>', 'pass'),
    ('04-computed-value', WEB_FILE, 'value.amt', 'value[calc()]', 'blocked'),
    ('04-late-spread', WEB_FILE, 'dataNm: value.dataNm', 'dataNm: value.dataNm, ...unresolved()', 'blocked'),
    ('04-dynamic-call', WEB_FILE, 'add.mutateAsync({ body: { amt: value.amt, dataNm: value.dataNm } })',
     'add.mutateAsync(transform(value))', 'blocked'),
    ('04-dynamic-get', WEB_FILE, 'Api.useGet(LIST, { query: { dataNm } })', 'Api.useGet(LIST, derive())', 'blocked'),
    ('04-dynamic-dispatch', WEB_FILE, 'Api.usePost(CREATE)', 'Api.usePost(DYNAMIC())', 'blocked'),
    ('02-query-options', ROUTER_FILE, 'dataNm: str', 'dataNm: Annotated[str | None, Query(max_length=9)] = None', 'pass'),
    ('02-local-reader', ROUTER_FILE, 'payload, "amt", readNumber', 'payload, "amt", readAmount', 'pass'),
    ('04-no-keys', ROUTER_FILE, '    checkKeys(payload, required=("dataNm",), optional=("amt",))\n', '', 'blocked'),
    ('04-dynamic-keys', ROUTER_FILE, 'optional=("amt",)', 'optional=hidden', 'blocked'),
    ('04-spread-keys', ROUTER_FILE, 'optional=("amt",)', 'optional=(*hidden,)', 'blocked'),
    ('04-duplicate-key', ROUTER_FILE, 'optional=("amt",)', 'optional=("dataNm", "amt")', 'blocked'),
    ('04-other-keys', ROUTER_FILE, 'checkKeys(payload,', 'checkKeys(other,', 'blocked'),
    ('04-late-keys', ROUTER_FILE, '    checkKeys(payload, required=("dataNm",)',
     '    payload.pop("dataNo", None)\n    checkKeys(payload, required=("dataNm",)', 'blocked'),
    ('04-branch-keys', ROUTER_FILE, '    checkKeys(payload,', '    if ready: checkKeys(payload,', 'blocked'),
    ('04-second-read', ROUTER_FILE, '    fields = {', '    payload = await readJsonObject(request)\n    fields = {', 'blocked'),
    ('04-raw-body', ROUTER_FILE, 'await readJsonObject(request)', 'await request.json()', 'blocked'),
    ('04-raw-body-mixed', ROUTER_FILE,
     '    payload = await readJsonObject(request)\n    checkKeys(payload, required=("dataNm",), optional=("amt",))\n',
     '    payload = await readJsonObject(request)\n    checkKeys(payload, required=("dataNm",), optional=("amt",))\n'
     '    rawBody = await request.json()\n', 'blocked'),
    ('04-dict-update', ROUTER_FILE,
     '        "amt": readOptional(payload, "amt", readNumber),\n    }\n',
     '        "amt": readOptional(payload, "amt", readNumber),\n    }\n    fields.update({"amt": 0})\n', 'blocked'),
    ('04-dict-update-service', SERVICE_FILE,
     'async def create(userId, payload):\n    return project(await db.fetchOneQuery("ledger.create", {\n'
     '        "userId": userId, "amt": payload.get("amt"), "dataNm": payload["dataNm"],\n    }))\n',
     'async def create(userId, payload):\n    insertPayload = {\n'
     '        "userId": userId, "amt": payload.get("amt"), "dataNm": payload["dataNm"],\n    }\n'
     '    insertPayload.update({"amt": 0})\n'
     '    return project(await db.fetchOneQuery("ledger.create", insertPayload))\n', 'blocked'),
    ('04-model-body', ROUTER_FILE, 'create(user.username, fields)', 'create(user.username, model.model_dump())', 'blocked'),
    ('04-foreign-reader', ROUTER_FILE, 'readOptional, readText\n', 'readOptional\nfrom inputs import readText\n', 'blocked'),
    ('04-shadowed-reader', ROUTER_FILE, 'router = APIRouter', 'def readText(value): return other\n\nrouter = APIRouter', 'blocked'),
    ('04-dynamic-read', ROUTER_FILE, 'readOptional(payload, "amt",', 'readOptional(payload, name,', 'blocked'),
    ('04-truthy-filter', ROUTER_FILE, 'if value is not None}', 'if value}', 'blocked'),
    ('04-dynamic-alias', ROUTER_FILE, 'dataNm: str', 'dataNm: str = Query(alias=name)', 'blocked'),
    ('04-opaque-web-body', WEB_FILE, '{ amt: request.body.amt, dataNm: request.body.dataNm }',
     'derive(request.body)', 'blocked'),
    ('04-opaque-web-field', WEB_FILE, 'amt: request.body.amt', 'amt: ready ? request.body.amt : derive(request.body)', 'blocked'),
    ('04-opaque-rn-body', RN_FILE, 'const body = { amt: fields.amt, dataNm: fields.dataNm }',
     'const body = buildBody(fields)', 'blocked'),
    ('04-opaque-rn-path', RN_FILE, '`ledger/${dataNo}`', '`ledger/${getId(dataNo)}`', 'blocked'),
    ('04-opaque-server', SERVICE_FILE, 'payload.get("amt")', 'payload["amt"] if ready else derive(payload)', 'blocked'),
    ('03-opaque-unlinked', RN_FILE, 'const body =', 'const trace = opaque(fields); const body =', 'pass'),
    ('03-web-spread-row', WEB_FILE, 'const { amt, dataNm, dataNo } = value;\n  return { amt, dataNm, dataNo };',
     'return { ...value };', 'pass'),
    ('03-rn-spread-row', RN_FILE, 'const { amt, dataNm, dataNo } = value;\n  return { amt, dataNm, dataNo };',
     'return { ...value };', 'pass'),
    ('03-rn-null', RN_FILE, 'amt: fields.amt', 'amt: fields.amt ?? null', 'pass'),
    ('03-web-zero', WEB_FILE, 'return { amt,', 'return { amt: amt || 0,', 'pass'),
    ('03-web-same', WEB_FILE, 'amt: request.body.amt', 'amt: ready ? request.body.amt : request.body.amt', 'pass'),
    ('03-branch-never', WEB_FILE, 'amt: request.body.amt', 'amt: false ? derive(request.body) : request.body.amt', 'pass'),
    ('03-rn-return-terminated', RN_FILE, 'return { amt,',
     'let x = amt; if (ready) { x = dataNm; throw Error(); } return { amt: x,', 'pass'),
    ('02-server-return-terminated', SERVICE_FILE, '    return {"amt": row["amt"]',
     '    x = row["amt"]\n    if ready:\n        x = row["dataNo"]\n        raise Error\n    return {"amt": x', 'pass'),
    ('02-server-unreachable', SERVICE_FILE, 'payload.get("amt")', 'payload["amt"] if True else derive(payload)', 'pass'),
    ('02-server-zero', SERVICE_FILE, 'payload.get("amt")', 'payload.get("amt") or 0', 'pass'),
    ('04-opaque-scalar', SERVICE_FILE, 'payload.get("amt")', 'read_dynamic()', 'blocked'),
    ('04-opaque-accumulation', SERVICE_FILE, '    return {"amt": row["amt"]',
     '    value = row["amt"]\n    value += other\n    return {"amt": value', 'blocked'),
    ('02-opaque-unlinked', SERVICE_FILE, '    return {"amt": row["amt"]',
     '    trace = row[debug()]\n    return {"amt": row["amt"]', 'pass'),
]


ADD = '    op.add_column("t_ledger", sa.Column("amt", sa.Numeric))\n'
# Each change makes the ordered revisions unprovable. The location names the reviewed construct.
REFUSED = [
    ('add-first', BASE_FILE, 'def upgrade():\n', 'def upgrade():\n' + ADD, ':2: missing or ambiguous table'),
    ('create-twice', ADDED_FILE, 'add_column', 'create_table', ':2: missing or ambiguous table'),
    ('create-guarded', ADDED_FILE, ADD, ADD.replace('add_column', 'create_table').replace('))', '), if_not_exists=True)'),
     ':2: unsupported table change'),
    ('known-column', ADDED_FILE, '"amt"', '"data_nm"', ':2: dynamic or duplicate column'),
    ('add-twice', ADDED_FILE, ADD, ADD * 2, ':3: dynamic or duplicate column'),
    ('drop-column', ADDED_FILE, ADD, ADD + '    op.drop_column("t_ledger", "data_nm")\n', ':3: unsupported table change'),
    ('alter-column', ADDED_FILE, ADD, ADD + '    op.alter_column("t_ledger", "data_nm", new_column_name="label")\n',
     ':3: unsupported table change'),
    ('drop-table', ADDED_FILE, ADD, ADD + '    op.drop_table("t_ledger")\n', ':3: unsupported table change'),
    ('rename-table', ADDED_FILE, ADD, ADD + '    op.rename_table("t_ledger", "t_book")\n', ':3: unsupported table change'),
    ('batch', ADDED_FILE, '    op.add_column("t_ledger", ',
     '    with op.batch_alter_table("t_ledger") as batch: batch.add_column(', ':2: unsupported table change'),
    ('raw-sql', ADDED_FILE, ADD, ADD + '    op.execute("ALTER TABLE t_ledger DROP COLUMN data_nm")\n', ':3: raw table DDL'),
    ('dynamic-table', ADDED_FILE, '"t_ledger"', 'TABLE', ':2: dynamic migration table'),
    ('dynamic-column', ADDED_FILE, '"amt"', 'NAME', ':2: dynamic or duplicate column'),
    ('malformed-column', ADDED_FILE, 'sa.Column("amt", sa.Numeric)', 'amount', ':2: unresolved column'),
    ('branch', ADDED_FILE, '    op.', '    if ready: op.', ':2: unsupported table change'),
    ('helper', ADDED_FILE, ADD, '    add()\n\ndef add():\n' + ADD, ':5: unsupported table change'),
    ('spread-columns', BASE_FILE, 'sa.Column("user_id", sa.Text)', '*shared', ':2: unresolved column'),
    ('early-raise', ADDED_FILE, ADD, '    raise Error\n' + ADD, ':1: upgrade can stop early'),
    ('early-return', ADDED_FILE, ADD, '    if done: return\n' + ADD, ':1: upgrade can stop early'),
    ('no-upgrade', ADDED_FILE, 'def upgrade', 'def apply', ':1: expected one upgrade function'),
    ('two-upgrades', ADDED_FILE, 'def downgrade', 'def upgrade', ':1: expected one upgrade function'),
    ('alias-column-add', ADDED_FILE, 'sa.Column("amt", sa.Numeric)', 'Col("amt", sa.Numeric)', ':2: unresolved column'),
    ('unknown-arg-add', ADDED_FILE, 'sa.Column("amt", sa.Numeric)', 'sa.Column("amt", sa.Numeric), extra', ':2: unresolved column'),
    ('star-arg-add', ADDED_FILE, 'sa.Column("amt", sa.Numeric)', '*stamps', ':2: unresolved column'),
    ('append-column', ADDED_FILE, ADD, ADD + '    t.append_column(Column("stamp", Text))\n', ':3: append column'),
    ('alias-column-create', BASE_FILE, 'sa.Column("user_id", sa.Text)', 'Col("user_id", sa.Text)', ':2: unresolved column'),
    ('unknown-arg-create', BASE_FILE, 'sa.Column("user_id", sa.Text)', 'extra', ':2: unresolved column'),
    ('star-arg-create', BASE_FILE, 'sa.Column("user_id", sa.Text)', '*stamps', ':2: unresolved column'),
    ('execute-file', ADDED_FILE, ADD, ADD + '    op.execute(Path("drop.sql").read_text())\n', ':3: dynamic SQL execution'),
    ('execute-variable', ADDED_FILE, ADD, ADD + '    op.execute(SQL)\n', ':3: dynamic SQL execution'),
    ('raw-sql-concat', ADDED_FILE, ADD, ADD + '    op.execute("ALTER " + "TABLE t_ledger DROP COLUMN data_nm")\n',
     ':3: dynamic SQL execution'),
    ('raw-sql-comment', ADDED_FILE, ADD, ADD + '    op.execute("ALTER /* x */ TABLE t_ledger DROP COLUMN data_nm")\n',
     ':3: raw table DDL'),
    ('raw-sql-comment-text', ADDED_FILE, ADD,
     ADD + '    op.execute(sa.text("ALTER /* x */ TABLE t_ledger DROP COLUMN data_nm"))\n', ':3: raw table DDL'),
]

REFUSED_METADATA = [
    ('unknown-arg', 'Column("amt", Numeric)', 'extra', ':1: unresolved column'),
    ('alias-column', 'Column("amt", Numeric)', 'Col("amt", Numeric)', ':1: unresolved column'),
    ('star-arg', 'Column("amt", Numeric)', '*stamps', ':1: unresolved column'),
    ('append-column', 'other = Table("t_other", metadata, Column("amt", Numeric))',
     'other = Table("t_other", metadata, Column("amt", Numeric))\nledger.append_column(Column("stamp", Text))',
     ':4: append column'),
]


def ordered_cases(engine, report, run):
    """Two revisions of one table: complete, drifted by one column, or not provable at all."""
    source = 'scripts/cli/column_identity/authority/{}.source:2'

    def rows(*expected):
        return lambda found: sorted((r['rule_id'], r['stage'], r['file'], r['line'], r['expected'], r['actual'], r['origin'])
                                    for r in found) == sorted(('DB-NAME-006', *row) for row in expected)

    missing = ('migration', ADDED_FILE, 1, 'amt', '<missing>', source.format('amount.py'))
    run('01-ordered', ordered=True, status='pass')
    run('02-ordered-rename', [(ADDED_FILE, ADDED.replace('"amt"', '"price"', 1))], ordered=True, changed=True,
        inspect=rows(missing, ('migration', ADDED_FILE, 2, '<not reviewed>', 'price', None)))
    run('02-ordered-omitted', [(ADDED_FILE, ADDED.replace(ADD, '    pass\n'))], ordered=True, inspect=rows(missing))
    run('02-ordered-downgrade-only', [(ADDED_FILE, 'def upgrade():\n    pass\n\ndef downgrade():\n' + ADD)], ordered=True,
        inspect=rows(missing))
    run('02-ordered-extra', [(ADDED_FILE, ADDED.replace(ADD, ADD + ADD.replace('"amt"', '"price"')))], ordered=True,
        inspect=rows(('migration', ADDED_FILE, 3, '<not reviewed>', 'price', None)))
    run('02-ordered-base', [(BASE_FILE, ORDERED[BASE_FILE].replace('sa.Column("data_nm", sa.Text), ', ''))], ordered=True,
        inspect=rows(('migration', BASE_FILE, 2, 'data_nm', '<missing>', 'scripts/cli/column_identity/authority/initial.py.source:3')))
    run('02-ordered-move-amt', [
        (BASE_FILE, MIGRATION),
        (ADDED_FILE, ADDED.replace(ADD, '    pass\n')),
    ], ordered=True, changed=True, inspect=rows(
        ('migration', ADDED_FILE, 1, 'amt', '<missing>', source.format('amount.py')),
        ('migration', BASE_FILE, 2, '<not reviewed>', 'amt', None),
    ))
    run('02-ordered-move-data-nm', [
        (BASE_FILE, ORDERED[BASE_FILE].replace('sa.Column("data_nm", sa.Text), ', '')),
        (ADDED_FILE, ADDED.replace(ADD, ADD + '    op.add_column("t_ledger", sa.Column("data_nm", sa.Text))\n')),
    ], ordered=True, changed=True, inspect=rows(
        ('migration', BASE_FILE, 2, 'data_nm', '<missing>', 'scripts/cli/column_identity/authority/initial.py.source:3'),
        ('migration', ADDED_FILE, 3, '<not reviewed>', 'data_nm', None),
    ))
    run('02-metadata-rename', [('backend/db/metadata.py', META.replace('"data_nm"', '"label"'))], inspect=rows(
        ('metadata', 'backend/db/metadata.py', 1, 'data_nm', '<missing>', source.format('metadata.py')),
        ('metadata', 'backend/db/metadata.py', 2, '<not reviewed>', 'label', None)))
    run('04-ordered-changed', [(ADDED_FILE, ADDED + '# reviewed again\n')], ordered=True, status='pass', changed=True)
    run('04-ordered-deleted', [(ADDED_FILE, None)], ordered=True, status='blocked', changed=True,
        one_block=ADDED_FILE + ':1: missing or empty required source')
    run('04-ordered-drop', [(ADDED_FILE, ADDED.replace(ADD, ADD + '    op.drop_column("t_ledger", "data_nm")\n'))],
        ordered=True, status='blocked', one_block=ADDED_FILE + ':3: unsupported table change')
    for label, name, old, new, reason in REFUSED:
        files = {**ORDERED, name: ORDERED[name].replace(old, new, 1)}
        try:
            engine.schema([(path, ast.parse(text)) for path, text in files.items()], 't_ledger', 'migration')
        except engine.Unsupported as exc:
            matched = str(exc) == name + reason
        else:
            matched = False
        report['cases'].append({'name': '04-ordered-' + label, 'status': 'blocked', 'findings': 0, 'changed': [name],
                                'matched': matched})
        if not matched:
            report['blocked'].append(f'04-ordered-{label}: expected refusal not observed')
    for label, old, new, reason in REFUSED_METADATA:
        files = {'backend/db/metadata.py': META.replace(old, new, 1)}
        try:
            engine.schema([(path, ast.parse(text)) for path, text in files.items()], 't_ledger', 'metadata')
        except engine.Unsupported as exc:
            matched = str(exc) == 'backend/db/metadata.py' + reason
        else:
            matched = False
        report['cases'].append({'name': '04-ordered-metadata-' + label, 'status': 'blocked', 'findings': 0,
                                'changed': ['backend/db/metadata.py'], 'matched': matched})
        if not matched:
            report['blocked'].append(f'04-ordered-metadata-{label}: expected refusal not observed')


def clock_cases(run):
    """A reviewed database clock stays a database clock, in one spelling."""
    stamped = STAMPED[SQL_FILE]
    clock = 'UPDATE_DT = CURRENT_TIMESTAMP'

    def lost(actual, line):
        reported = {
            'rule_id': 'DB-NAME-006', 'owner': 'T_LEDGER', 'operation': 'update', 'statement': 'ledger.update',
            'direction': 'write', 'column': 'UPDATE_DT', 'stage': 'clock', 'expected': 'CURRENT_TIMESTAMP',
            'actual': actual, 'file': SQL_FILE, 'line': line, 'candidates': [],
            'origin': 'scripts/cli/column_identity/authority/ledger.sql.source:14',
        }
        return lambda rows: [row for row in rows if row['stage'] == 'clock'] == [reported]

    run('01-clock', stamped=True, status='pass')
    run('02-clock-removed', [(SQL_FILE, SQL)], stamped=True, changed=True, inspect=lost('<missing>', 11))
    # Every layer agrees on the request value. The reviewed clock is still gone.
    run('02-clock-request', [
        (SQL_FILE, stamped.replace(clock, 'UPDATE_DT = :updateDt')),
        (SERVICE_FILE, SERVICE.replace('"setAmt": "amt" in payload,',
                                       '"updateDt": payload["updateDt"], "setAmt": "amt" in payload,')),
        (ROUTER_FILE, ROUTER.replace('required=(), optional=("amt",)', 'required=("updateDt",), optional=("amt",)')
                            .replace('changes = {"amt"', 'changes = {"updateDt": readText(payload["updateDt"]), "amt"')),
    ], stamped=True, changed=True, inspect=lost('updateDt', 14))
    run('02-clock-guarded', [(SQL_FILE, stamped.replace(
        clock, 'UPDATE_DT = CASE WHEN :setUpdateDt THEN :updateDt ELSE UPDATE_DT END'))], stamped=True,
        inspect=lambda rows: [r['actual'] for r in rows if r['stage'] == 'clock'] == ['setUpdateDt', 'updateDt'])
    run('02-clock-replaces-bind', [(SQL_FILE, stamped.replace('CASE WHEN :setAmt THEN :amt ELSE AMT END', 'CURRENT_TIMESTAMP'))],
        stamped=True, inspect=lambda rows: [(r['column'], r['expected'], r['actual'], r['line'])
                                            for r in rows if r['stage'] == 'clock'] == [('AMT', 'amt', 'CURRENT_TIMESTAMP', 13)])
    run('04-clock-unreviewed', [(SQL_FILE, stamped.replace(clock, clock + ', DATA_NM = CURRENT_TIMESTAMP'))], stamped=True,
        status='blocked', one_block=SQL_FILE + ':14: unreviewed server clock')
    for label, value in [('now', 'NOW()'), ('precision', 'CURRENT_TIMESTAMP(3)'),
                         ('cast', 'CAST(CURRENT_TIMESTAMP AS TIMESTAMPTZ)'),
                         ('case', 'CASE WHEN :setAmt THEN CURRENT_TIMESTAMP ELSE UPDATE_DT END')]:
        run('04-clock-' + label, [(SQL_FILE, stamped.replace('CURRENT_TIMESTAMP', value))], stamped=True, status='blocked',
            one_block=SQL_FILE + ':11: expected one direct write bind')


def downstream_rename():
    import re
    for name in (SQL_FILE, SERVICE_FILE, ROUTER_FILE, WEB_FILE, RN_FILE):
        yield name, re.sub(r'\bamt\b', 'price', SOURCES[name]).replace('setAmt', 'setPrice')


def downstream_delete():
    # The only UPDATE field in this example is removed together with its statement.
    sql = SQL[:SQL.index('-- name: ledger.update')] + SQL[SQL.index('-- name: ledger.total'):]
    yield SQL_FILE, (sql.replace('L.AMT AS "amt", ', '').replace('COALESCE(AMT, 0) AS "amt", ', '')
                     .replace('AMT AS "amt", ', '').replace('AMT, ', '').replace(':amt, ', '')
                     .replace('SUM(AMT)', 'COUNT(*)'))
    yield ROUTER_FILE, (ROUTER.replace('        "amt": readOptional(payload, "amt", readNumber),\n', '')
                        .replace('"amt": readOptional(payload, "amt", readNumber)', '').replace('("amt",)', '()'))
    yield SERVICE_FILE, (SERVICE.replace('"amt": row["amt"], ', '').replace('"amt": payload.get("amt"), ', '')
                         .replace('        "setAmt": "amt" in payload, "amt": payload.get("amt"),\n', ''))
    yield WEB_FILE, (WEB.replace('amt: request.body.amt, ', '').replace('amt: request.body.amt', '')
                     .replace('amt: initial.amt, ', '').replace('amt: value.amt, ', '').replace('amt, ', '')
                     .replace('save(amt)', 'save()').replace('{ amt }', '{}')
                     .replace('<form.AppField name="amt"/>', '').replace('row.amt', 'row.dataNm')
                     .replace('detail.data.amt', 'detail.data.dataNm'))
    yield RN_FILE, (RN.replace('amt: fields.amt, ', '').replace('amt: fields.amt', '').replace('amt, ', '')
                    .replace('<Field value={fields.amt} onChangeText={(amt) => change({ amt })}/>', '')
                    .replace('row.amt', 'row.dataNm'))


def return_cases(run):
    """Paired, source-anchored probes. Each starts from the pinned normal owner."""
    def hit(path, marker, operation, stage, actual, key, column, statement, line, direction):
        def matches(row, files):
            site = next(i for i, text in enumerate(files[path].splitlines(), 1) if marker in text)
            return row == {
                'rule_id': 'DB-NAME-006' if path in (WEB_FILE, RN_FILE) else 'FASTAPI-BE-046',
                'owner': 'T_LEDGER', 'operation': operation, 'stage': stage,
                'actual': actual, 'expected': key, 'column': column, 'statement': 'ledger.' + statement,
                'file': path, 'line': site, 'direction': direction, 'candidates': [],
                'origin': f'scripts/cli/column_identity/authority/ledger.sql.source:{line}',
            }
        return matches

    def echo_hit(path, marker, stage, actual='label'):
        return hit(path, marker, 'listing', stage, actual, 'dataNm', 'DATA_NM', 'list', 3, 'predicate')

    for path, rows, tag in [(WEB_FILE, 'rows.data.rowList', 'web'), (RN_FILE, 'rows.rowList', 'rn')]:
        for mode, expression in [
            ('sorted', 'const recent = (ROWS ?? []).slice().toSorted((a,b) => b.dataNo-a.dataNo);'),
            ('filter', 'const recent = ROWS.filter(({amt}) => amt > 0).sort((a,b) => b.dataNo-a.dataNo);'),
            ('helper', 'function latest(items) { return items.slice(); } const recent = latest(ROWS);'),
        ]:
            source = SOURCES[path].replace(rows + '.map(', 'recent.map(')
            anchor = 'return <section>' if tag == 'web' else 'return <View>'
            source = source.replace(anchor, expression.replace('ROWS', rows) + '\n  ' + anchor)
            run(f'03-{tag}-{mode}-clean', [(path, source)], status='pass')
            bad = source.replace('row.amt', 'row.price')
            run(f'03-{tag}-{mode}-row', [(path, bad)], expected=('DB-NAME-006', path,
                next(i for i, t in enumerate(bad.splitlines(), 1) if 'row.price' in t)))
            if mode == 'sorted':
                for receiver in ('a', 'b'):
                    compare = source.replace(receiver + '.dataNo', receiver + '.otherId')
                    run(f'03-{tag}-comparator-{receiver}', [(path, compare)], expected=('DB-NAME-006', path,
                        next(i for i, t in enumerate(compare.splitlines(), 1) if '.otherId' in t)))
        find = SOURCES[path].replace('row.amt', f'({rows} ?? []).find(({{amt}}) => amt > 0)?.dataNo')
        run(f'03-{tag}-find-clean', [(path, find)], status='pass')
        run(f'03-{tag}-find-key', [(path, find.replace('({amt}) => amt', '({price}) => price'))],
            expected=('DB-NAME-006', path, 35 if tag == 'web' else 36))
        run(f'04-{tag}-find-dynamic', [(path, find.replace('({amt}) => amt', '(r) => r[active]'))], status='blocked')
        run(f'03-{tag}-shadow', [(path, SOURCES[path].replace('row.amt',
            '((row) => row.price)({price: 1}) + row.amt'))], status='pass')
    for path, kind in [(RN_FILE, 'rn'), (WEB_FILE, 'web')]:
        closure = SOURCES[path].replace('row.amt', 'row.wrong + (() => row.wrong)()')
        run('03-repeat-' + kind, [(path, closure)], repeated=(path, kind + ' displayed value', 'wrong', 2))
    unrelated = RN.replace('return <View>', 'function unrelated(session) { session.create({price: 4}); } return <View>')
    run('03-rn-unrelated-object', [(RN_FILE, unrelated)], status='pass')
    cache = WEB.replace('return <section>', '''cache.setQueriesData({queryKey: queryKey(LIST)}, previous => {
    const same = previous.result ?? previous;
    return same.rowList.some(r => r.amt) ? same.rowList.filter(r => r.amt) : [];
  });
  return <section>''')
    run('03-cache-clean', [(WEB_FILE, cache)], status='pass')
    run('03-cache-filter', [(WEB_FILE, cache.replace('filter(r => r.amt)', 'filter(r => r.price)'))],
        expected=('DB-NAME-006', WEB_FILE, 36))

    echoes = {
        SERVICE_FILE: SERVICE.replace('    rows = await', '    normalized = normalize(dataNm)\n    rows = await')
        .replace('"dataNm": dataNm}', '"dataNm": normalized}', 1)
        .replace('for row in rows]}', 'for row in rows], "dataNm": normalized}')
        + '\ndef normalize(value): return value.strip()\n',
        ROUTER_FILE: ROUTER.replace('return successResponse(result=await LedgerService.listing(user.username, dataNm))',
            'result = await LedgerService.listing(user.username, dataNm)\n'
            '    return successResponse(result={"rowList": result["rowList"], "meta": {"dataNm": result["dataNm"]}})'),
        WEB_FILE: WEB.replace('({ rowList: reply', '({ meta: { dataNm: reply.result.meta.dataNm }, rowList: reply')
        .replace('<p>{detail.data.amt}', '<p>{rows.data.meta.dataNm}</p><p>{detail.data.amt}'),
        RN_FILE: RN.replace('return { rowList: result', 'if (result.meta.dataNm !== filters.dataNm) throw Error();\n'
                            '    return { meta: { dataNm: result.meta.dataNm }, rowList: result'),
    }
    run('02-echo-clean', list(echoes.items()), status='pass')
    for tag, path, old, new, marker, stage, actual in [
        ('raw', SERVICE_FILE, 'rows], "dataNm": normalized', 'rows], "dataNm": dataNm',
         'rows],', 'query echo value', '<wrong origin>'),
        ('service', SERVICE_FILE, 'rows], "dataNm"', 'rows], "label"', 'rows],', 'query echo key', 'label'),
        ('router', ROUTER_FILE, '"meta": {"dataNm"', '"meta": {"label"', '"meta":', 'query echo key', 'label'),
        ('omitted', ROUTER_FILE, ', "meta": {"dataNm": result["dataNm"]}', '', 'async def listing', 'query echo key', '<missing>'),
        ('web', WEB_FILE, 'meta.dataNm', 'meta.label', 'meta.label', 'web response echo', 'label'),
        ('view', WEB_FILE, 'rows.data.meta.dataNm', 'rows.data.meta.label', 'meta.label', 'web displayed echo', 'label'),
        ('rn', RN_FILE, 'result.meta.dataNm !==', 'result.meta.label !==', 'meta.label', 'rn response echo', 'label'),
    ]:
        variant = {**echoes, path: echoes[path].replace(old, new, 1)}
        run('02-echo-' + tag, list(variant.items()), require_hits=[
            echo_hit(path, marker, stage, actual)])
    for path, old, new in [(WEB_FILE, 'result.meta.dataNm', 'result.meta[key()]'),
                           (SERVICE_FILE, 'rows], "dataNm": normalized', 'rows], "dataNm": unknown(dataNm)')]:
        variant = {**echoes, path: echoes[path].replace(old, new)}
        run('04-echo-dynamic-' + path.split('/')[-1], list(variant.items()), status='blocked')

    shared = WEB.replace(', dataNm: initial.dataNm', '').replace('<form.AppField name="dataNm"/>', '')
    shared = shared.replace('add.mutateAsync({ body: { amt: value.amt, dataNm: value.dataNm } })',
        'dataNo ? patch.mutateAsync({path: {dataNo}, body: {amt: value.amt}}) : '
        'add.mutateAsync({ body: { amt: value.amt, dataNm } })')
    run('03-shared-clean', [(WEB_FILE, shared)], status='pass')
    run('03-shared-control', [(WEB_FILE, shared.replace('name="amt"', 'name="price"'))], require_hits=[
        hit(WEB_FILE, 'name="price"', op, 'web form name', 'price', 'amt', 'AMT', op, line, 'write')
        for op, line in [('create', 9), ('update', 13)]])
    native = RN.replace('const save = () =>', 'const patch = () => session.update(1, {amt: fields.amt});\n  const save = () =>')
    run('03-native-shared-clean', [(RN_FILE, native)], status='pass')
    run('03-native-shared-change', [(RN_FILE, native.replace('change({ amt })', 'change({ price: amt })'))],
        require_hits=[hit(RN_FILE, 'change({ price', op, 'rn input change', 'price', 'amt', 'AMT', op, line, 'write')
                      for op, line in [('create', 9), ('update', 13)]])
    for path, base, remove in [(WEB_FILE, WEB, ['amt: initial.amt, ', 'amt: value.amt, ', '<form.AppField name="amt"/>']),
                               (RN_FILE, RN, ['session.create({ amt: fields.amt, ', '<Field value={fields.amt} onChangeText={(amt) => change({ amt })}/>'])]:
        for text in remove:
            base = base.replace(text, 'session.create({ ' if text.startswith('session.create') else '')
        run('03-optional-omit-' + path, [(path, base)], status='pass')
    run('03-optional-dropped', [(WEB_FILE, WEB.replace('amt: value.amt, ', 'amt: undefined, '))],
        expected=('DB-NAME-006', WEB_FILE, 32))
    run('03-required-dropped', [(WEB_FILE, WEB.replace(', dataNm: value.dataNm', ''))],
        expected=('DB-NAME-006', WEB_FILE, 32))
    run('03-optional-null', [(WEB_FILE, WEB.replace('amt: value.amt', 'amt: null'))], status='pass')

    transport = WEB + '''
function send(op, request) {
  const route = op.path, params = request.path;
  return route.replace('{dataNo}', String(params.dataNo));
}
send(DETAIL, {path:{dataNo: 1}});
function help(op, request) { return op.path.replace('{locale}', request.path.locale); }
'''
    run('03-transport-owned', [(WEB_FILE, transport)], status='pass')
    for part, old, new in [('token', "'{dataNo}'", "'{foreign}'"), ('value', 'params.dataNo', 'params.foreign')]:
        run('03-transport-' + part, [(WEB_FILE, transport.replace(old, new))], require_hits=[
            hit(WEB_FILE, 'return route.replace', 'detail', 'web path ' + part, 'foreign', 'dataNo', 'DATA_NO',
                'detail', 6, 'predicate')], forbidden=[(WEB_FILE, 'update', 'web path ' + part)])
    run('04-transport-dynamic', [(WEB_FILE, transport.replace('params.dataNo', 'params[key()]'))], status='blocked')
    run('04-token-dynamic', [(WEB_FILE, transport.replace("'{dataNo}'", 'token()'))], status='blocked')

    command = SERVICE.replace('return project(await db.fetchOneQuery("ledger.update"', 'row = await db.fetchOneQuery("ledger.update"')
    command = command.replace('    }))\n\nasync def total',
                              '    })\n    return {"amt": row["amt"], "dataNm": row["dataNm"], '
                              '"dataNo": int(dataNo)}\n\nasync def total')
    run('02-path-result-clean', [(SERVICE_FILE, command)], status='pass')
    for source, line, direction in [('int(dataNo)', 14, 'predicate'), ('row["dataNo"]', 15, 'read')]:
        variant = command.replace('"dataNo": int(dataNo)', '"id": ' + source)
        run('02-result-' + direction, [(SERVICE_FILE, variant)], require_hits=[
            hit(SERVICE_FILE, '"id": ', 'update', 'response key', 'id', 'dataNo', 'DATA_NO', 'update', line, direction)])
    run('04-path-result-dynamic', [(SERVICE_FILE, command.replace('int(dataNo)', 'derive(dataNo)'))], status='blocked')
    for order, branch in enumerate([
        'if (!item) return { amt: 0 }; const {amt} = item; return {amt};',
        'if (item) { const {amt} = item; return {amt}; } return { amt: 0 };',
    ]):
        draft = RN.replace('  const save = () => session.create({ amt: fields.amt, dataNm: fields.dataNm });',
                           '''  const [cached,setCached] = useState(() => cache.get(selection));
  const current = cached?.values ?? draft(item);
  const save = () => session.create({ ...current, dataNm: fields.dataNm });
  const patch = () => session.update(1, { ...current });
  function change(patch) { setCached({values: {...current, ...patch}}); }''')
        draft = draft.replace('value={fields.amt}', 'value={current.amt}') + '\nfunction draft(item) { ' + branch + ' }\n'
        run(f'03-rn-draft-{order}', [(RN_FILE, draft)], status='pass')
        for op, old, new, line in [('create', '{ amt: 0 }', '{ price: 0 }', 9),
                                   ('update', 'return {amt};', 'return {price: amt};', 13)]:
            other = 'create' if op == 'update' else 'update'
            def draft_hit(row, files, op=op, line=line):
                if op == 'update':
                    return hit(RN_FILE, 'function draft(', op, 'rn draft', 'price', 'amt', 'AMT', op, line, 'write')(row, files)
                # A literal in a create draft has no row source. Both accepted
                # fields remain possible, unlike the update's named row read.
                return (row['operation'] == op and row['file'] == RN_FILE and row['stage'] == 'rn draft'
                        and row['actual'] == 'price' and row['column'] is None and row['origin'] is None
                        and row['direction'] == 'write' and 'function draft(' in files[RN_FILE].splitlines()[row['line'] - 1]
                        and {(c['column'], c['origin']) for c in row['candidates']} == {
                            (column, f'scripts/cli/column_identity/authority/ledger.sql.source:{line}')
                            for column in ('DATA_NM', 'AMT')})
            run(f'03-rn-draft-{op}-{order}', [(RN_FILE, draft.replace(old, new))], require_hits=[draft_hit],
                forbidden=[(RN_FILE, other, 'rn draft')])
    checked = echoes[RN_FILE].replace('meta: { dataNm: result.meta.dataNm }', 'meta: { dataNm: filters.dataNm }')
    run('03-rn-echo-guarded', list({**echoes, RN_FILE: checked}.items()), status='pass')
    unchecked = checked.replace('if (result.meta.dataNm !== filters.dataNm) throw Error();', '')
    run('03-rn-echo-unguarded', list({**echoes, RN_FILE: unchecked}.items()), require_hits=[
        echo_hit(RN_FILE, 'meta: { dataNm: filters.dataNm', 'rn returned echo value', '<unlinked>')])
    revision_cases(run, echoes, draft)


def revision_cases(run, echoes, draft):
    """Review controls for branch isolation and expression-level multiplicity."""
    router = 'from errors import mapException as respond\n' + echoes[ROUTER_FILE]
    router = router.replace('    result = await', '    try:\n        result = await').replace(
        '    return successResponse(result={', '        return successResponse(result={').replace(
        '\n\n@router.get("/{dataNo}"', '\n    except Exception as exc:\n        return failure(exc)\n\n@router.get("/{dataNo}"')
    router += '''
def failure(error):
    mapped = respond(error)
    if mapped is not None:
        return mapped
    raise error
'''
    run('02-aliased-mapper', list({**echoes, ROUTER_FILE: router}.items()), status='pass')
    dynamic = {**echoes, ROUTER_FILE: router.replace('"dataNm": result["dataNm"]', '"dataNm": opaque(result)'),
               WEB_FILE: echoes[WEB_FILE].replace('row.amt', 'row.price')}
    run('04-isolated-echo', list(dynamic.items()), status='blocked',
        inspect=lambda rows: any(r['stage'] == 'web displayed value' and r['actual'] == 'price' for r in rows)
        and not any(r['actual'] in ('rowList', 'meta') for r in rows))
    opaque = SERVICE.replace('return {"amt": row["amt"]', 'return {"amt": opaque(row)')
    run('04-isolated-row', [(SERVICE_FILE, opaque)], status='blocked',
        inspect=lambda rows: not any(r['actual'] in ('rowList', 'dataNm') for r in rows))

    legacy = SERVICE.replace('payload.get("amt")', 'payload.get("price")', 1).replace('payload["dataNm"]', 'payload["label"]')
    inputs = ROUTER.replace('required=("dataNm",), optional=("amt",)', 'required=("label",), optional=("price",)')
    inputs = inputs.replace('"dataNm": readText(payload["dataNm"])', '"label": readText(payload["label"])')
    inputs = inputs.replace('"amt": readOptional(payload, "amt"', '"price": readOptional(payload, "price"', 1)
    form = WEB.replace('amt: initial.amt, dataNm: initial.dataNm', 'price: initial.price, label: initial.label')
    form = form.replace('name="amt"', 'name="price"').replace('name="dataNm"', 'name="caption"')
    run('03-linked-sibling', [(SERVICE_FILE, legacy), (ROUTER_FILE, inputs), (WEB_FILE, form)], inspect=lambda rows:
        sorted((r['actual'], r['expected'], r['column']) for r in rows if r['stage'] == 'web form name'
               and r['operation'] == 'create' and r['actual'] != '<missing>') ==
        [('caption', 'dataNm', 'DATA_NM'), ('price', 'amt', 'AMT')])

    for path, kind, source, anchor in [(WEB_FILE, 'web', 'rows.data.rowList', 'return <section>'),
                                       (RN_FILE, 'rn', 'rows.rowList', 'return <View>')]:
        variants = {method: f'items.{method}(item => item.price);'
                    for method in ('forEach', 'flatMap', 'every', 'findLast')}
        variants.update({'reduce': 'items.reduce((n,item) => n + item.price, 0);',
                         'array': 'const [head] = items; use(head.price);',
                         'iteration': 'for (const item of items) use(item.price);',
                         'mixed': '[...items, extra].map(r => r.price);',
                         'values': 'Object.values(items).map(r => r.price);',
                         'argument': 'sink(items);',
                         'member': 'external.copy(items);',
                         'index-pattern': 'const {0: first} = items; use(first.price);',
                         'iife': '(({0: head}) => head.price)(items);'})
        for mode, consume in variants.items():
            view = SOURCES[path].replace(anchor, f'const items = {source}; {consume}\n  {anchor}')
            run(f'04-{kind}-linked-{mode}', [(path, view)], status='blocked')
            if mode in ('flatMap', 'every', 'findLast', 'reduce'):
                continue
            if kind == 'web':
                accept = WEB.replace('=> ({ rowList: reply.result.rowList.map(readItem) });',
                                     '=> { const items = reply.result.rowList; ' + consume +
                                     ' return { rowList: items.map(readItem) }; };')
            else:
                accept = RN.replace('return { rowList: result.rowList.map(item) };',
                                    'const items = result.rowList; ' + consume + ' return { rowList: items.map(item) };')
            run(f'04-{kind}-accepted-{mode}', [(path, accept)], status='blocked')
        unrelated = SOURCES[path].replace(anchor, 'const items = [{price: 1}]; ' + ' '.join(variants.values()) + anchor)
        run(f'03-{kind}-unrelated-list', [(path, unrelated)], status='pass')
        missing = SOURCES[path].replace('return { amt, dataNm, dataNo };', 'return { dataNm, dataNo };')
        run(f'03-{kind}-row-once', [(path, missing)], inspect=lambda rows, kind=kind:
            sorted(r['operation'] for r in rows if r['stage'] == kind + ' returned row'
                   and r['actual'] == '<missing>' and r['column'] == 'AMT') == ['create', 'detail', 'listing', 'update'])

        copied = '[...items].sort((a,b) => a.amt - b.amt).some(r => ({...r}).amt);'
        view = SOURCES[path].replace(anchor, f'const items = {source}; {copied}\n  {anchor}')
        if kind == 'web':
            api = WEB.replace('=> ({ rowList: reply.result.rowList.map(readItem) });',
                              '=> { const items = reply.result.rowList; ' + copied +
                              ' return { rowList: [...items].map(readItem) }; };')
        else:
            api = RN.replace('return { rowList: result.rowList.map(item) };',
                             'const items = result.rowList; ' + copied + ' return { rowList: [...items].map(item) };')
        for layer, variant in [('view', view), ('api', api)]:
            run(f'03-{kind}-{layer}-copy', [(path, variant)], status='pass')
            for receiver in ('a', 'b', '({...r})'):
                changed = copied.replace(receiver + '.amt', receiver + '.price')
                run(f'03-{kind}-{layer}-copy-{receiver}', [(path, variant.replace(copied, changed))],
                    inspect=lambda rows, path=path: len(rows) == 1 and rows[0]['file'] == path
                    and rows[0]['actual'] == 'price' and rows[0]['operation'] == 'listing'
                    and rows[0]['direction'] == 'read')
        mapped = SOURCES[path].replace(source + '.map', '[...' + source + '].map').replace('row.amt', 'row.price')
        run(f'03-{kind}-spread-map', [(path, mapped)], inspect=lambda rows:
            len(rows) == 1 and rows[0]['operation'] == 'listing' and rows[0]['actual'] == 'price')

    joined = echoes[ROUTER_FILE].replace('"dataNm": result["dataNm"]', '"label": result["dataNm"] or dataNm')
    run('02-echo-key-once', list({**echoes, ROUTER_FILE: joined}.items()), inspect=lambda rows:
        [(r['stage'], r['actual']) for r in rows if r['file'] == ROUTER_FILE and r['stage'].startswith('query echo')] ==
        [('query echo key', 'label'), ('query echo value', '<wrong origin>')])
    source = draft.replace('const {amt} = item;', 'const {price: amt} = item;')
    run('03-draft-unlinked-source', [(RN_FILE, source)], inspect=lambda rows:
        sum(r['stage'] == 'rn draft source' and r['actual'] == 'price' for r in rows) == 1)
    loaded = source.replace('const current =', 'const detail = useLoad(() => session.detail(1)); '
                            'const item = detail.data; const current =')
    run('03-draft-linked-source', [(RN_FILE, loaded)], inspect=lambda rows:
        any(r['stage'] == 'rn response read' and r['operation'] == 'detail' and r['actual'] == 'price' for r in rows)
        and not any(r['stage'] == 'rn draft source' for r in rows))
    button = draft.replace('<Button onPress={save}', '<Button onPress={() => change({ amt: fields.amt })}/>'
                           '<Button onPress={save}')
    run('03-retained-same-value', [(RN_FILE, button)], status='pass')
    shifted = button.replace('change({ amt: fields.amt })', 'change({ amt: fields.dataNm })')
    run('03-retained-swapped-value', [(RN_FILE, shifted)], inspect=lambda rows:
        sorted((r['operation'], r['stage'], r['expected'], r['actual']) for r in rows) ==
        [(op, 'rn retained change value', 'amt', 'dataNm') for op in ('create', 'update')])
    bad_change = draft.replace('change({ amt })', 'change({ price: amt })')
    run('03-native-change-once', [(RN_FILE, bad_change)], inspect=lambda rows:
        sorted((r['operation'], r['stage'], r['expected']) for r in rows if r['actual'] == 'price') ==
        [('create', 'rn input change', 'amt'), ('update', 'rn input change', 'amt')])
    for order, body in enumerate(['...input, amt: fields.amt', 'amt: fields.amt, ...input']):
        submit = RN.replace('const save = () => session.create({ amt: fields.amt,',
                            'const input = {amt: fields.dataNm};\n  const save = () => session.create({ ' + body + ',')
        run(f'03-native-overwrite-{order}', [(RN_FILE, submit)], status='fail' if order else 'pass',
            inspect=lambda rows, order=order: [(r['stage'], r['actual']) for r in rows] ==
            ([('rn submit value', 'dataNm')] if order else []))
    for label, expr in [('trim', 'text.trim()'), ('replace', "text.replace(/[^0-9]/g, '')"),
                        ('float', 'parseFloat(text)')]:
        normalized = draft.replace('(amt) => change({ amt })', '(text) => change({ amt: ' + expr + ' })')
        run('03-change-' + label, [(RN_FILE, normalized)], status='pass')
        swapped = normalized.replace('change({ amt: ' + expr, 'change({ dataNm: ' + expr)
        run('03-change-swap-' + label, [(RN_FILE, swapped)], inspect=lambda rows:
            any(r['operation'] == 'create' and r['stage'] == 'rn input change value'
                and r['expected'] == 'amt' and r['actual'] == 'dataNm' for r in rows))
    for label, expr in [('choice', 'ready ? text.trim() : fields.dataNm'),
                        ('fallback', 'parseFloat(text) || fields.dataNm'),
                        ('replacement', 'text.replace(/x/g, fields.dataNm)')]:
        mixed = draft.replace('(amt) => change({ amt })', '(text) => change({ amt: ' + expr + ' })')
        run('03-change-mixed-' + label, [(RN_FILE, mixed)], inspect=lambda rows:
            sorted((r['operation'], r['stage'], r['expected'], r['actual']) for r in rows) ==
            [(op, 'rn retained change value', 'amt', 'dataNm') for op in ('create', 'update')])
    for label, variant in [('control', draft.replace('change({ amt })', 'change({ amt: compute() })')),
                           ('button', button.replace('change({ amt: fields.amt })', 'change({ amt: compute() })')),
                           ('mixed', draft.replace('change({ amt })', 'change({ amt: amt.trim() || compute() })'))]:
        run('04-change-opaque-' + label, [(RN_FILE, variant)], status='blocked', one_block='unresolved request value')

    # A shared editor overrides the spread with the validated draft value.
    shared = "import { useValidation } from 'inputs';\n" + draft.replace(
        'const save = () => session.create({ ...current, dataNm: fields.dataNm });',
        '''const validate = useValidation();
  const checkAmount = amountSchema.safeParse;
  const amt = validate(checkAmount(current.amt), 'invalid amount', amountRef);
  const body = { ...current, amt };
  const save = () => session.create({ ...body, dataNm: fields.dataNm });''').replace(
            'session.update(1, { ...current })', 'session.update(1, body)')
    for label, expr in [('trim', 'text.trim()'), ('replace', "text.replace(/[^0-9]/g, '')"),
                        ('float', 'parseFloat(text)')]:
        normalized = shared.replace('(amt) => change({ amt })', '(text) => change({ amt: ' + expr + ' })')
        run('03-validated-control-' + label, [(RN_FILE, normalized)], status='pass')
    mixed = shared.replace('(amt) => change({ amt })', '(text) => change({ amt: parseFloat(text) || fields.dataNm })')
    run('03-validated-control-mixed', [(RN_FILE, mixed)], inspect=lambda rows:
        sorted((r['operation'], r['stage'], r['expected'], r['actual']) for r in rows) ==
        [(op, 'rn retained change value', 'amt', 'dataNm') for op in ('create', 'update')])
    opaque = shared.replace('(amt) => change({ amt })', '(text) => change({ amt: format(text) })')
    run('04-validated-control-opaque', [(RN_FILE, opaque)], status='blocked', one_block='unresolved request value')
    replaced = opaque.replace('const body = { ...current, amt };', 'const body = { ...current, amt: 0 };')
    run('03-validated-control-overwrite', [(RN_FILE, replaced)], status='pass')


def exercise(engine, parser, root, request):
    # Pin validation of the deployed data is separate from product compliance.
    report = engine.empty_report('self-test')
    cases = []
    report['cases'] = cases
    try:
        for owner in engine.settings(root, request['scope'], request['sha256']):
            engine.Audit(root, request['scope'], owner, report).authority()
    except (ValueError, OSError, SyntaxError) as exc:
        report['blocked'].append(f'control inputs: {type(exc).__name__}')
        return report

    def run(label, updates=(), *, status='fail', expected=None, changed=False, missing_parser=False,
            require_hits=(), forbidden=(), repeated=None, inspect=None, one_block=None, ordered=False,
            stamped=False):
        with tempfile.TemporaryDirectory(prefix='identity-') as directory:
            work = Path(directory)
            digest = materialize(work, ordered, stamped)
            before = {p: engine.sha((work / p).read_bytes()) for p in {**SOURCES, **(ORDERED if ordered else {})}}
            if (digest, engine.fingerprint(before)) != PINNED['stamped' if stamped else 'ordered' if ordered else 'normal']:
                report['blocked'].append('normal control digest mismatch')
                return
            for name, new in updates:
                if new is None:
                    (work / name).unlink()
                else:
                    put(work, name, new)
            paths = set(before) | {name for name, _ in updates}
            delta = {p for p in paths if not (work / p).is_file() or before.get(p) != engine.sha((work / p).read_bytes())}
            selected_parser = work / 'missing.cjs' if missing_parser else parser
            result = engine.scan(work, SCOPE, digest, selected_parser)
            valid = result['status'] == status and not any(
                row['expected'] == row['actual'] for row in result['findings'])
            if expected:
                rule, file, line = expected
                matches = [row for row in result['findings']
                           if row['rule_id'] == rule and row['file'] == file and row['line'] == line]
                valid &= any(row['origin'] or row['candidates'] for row in matches)
                if label in ('03-rn-row', '03-web-row', '03-rn-load'):
                    valid &= any(row['direction'] == 'read' and row['statement'] and
                                 {c['column'] for c in row['candidates']} == {'AMT', 'DATA_NM', 'DATA_NO'} for row in matches)
                if label == '02-unbound':
                    valid &= any(row['origin'] == SQL_FILE + ':3' and row['expected'] == 'unknown'
                                 and row['stage'] == 'unbound SQL control' for row in matches)
                if label == '02-case-else':
                    valid &= any(row['origin'] == 'scripts/cli/column_identity/authority/ledger.sql.source:13'
                                 for row in matches)
            if inspect:
                valid &= inspect(result['findings'])
            if one_block:
                valid &= len(result['blocked']) == 1 and result['blocked'][0].endswith(one_block)
            if require_hits:
                files = {**SOURCES, **dict(updates)}
                valid &= all(any(check(row, files) for row in result['findings']) for check in require_hits)
            valid &= not any((row['file'], row['operation'], row['stage']) in forbidden for row in result['findings'])
            if repeated:
                file, stage, actual, count = repeated
                sites = [row['line'] for row in result['findings']
                         if row['file'] == file and row['stage'] == stage and row['actual'] == actual]
                valid &= len(sites) == count and len(set(sites)) == 1
            if changed:
                subset = engine.scan(work, SCOPE, digest, parser, 'changed', changed=delta)
                valid &= subset['status'] == status and subset['findings'] == result['findings']
                if label in ('04-shared', '04-move'):
                    valid &= len(subset['owners']) == 2
                if label == '04-ordered-changed':
                    valid &= [o['table'] for o in subset['owners']] == ['T_LEDGER'] and ADDED_FILE in subset['files']
            if label == '04-no-changes':
                valid &= engine.scan(work, SCOPE, digest, parser, 'changed', changed=delta)['status'] == 'not_run'
            cases.append({'name': label, 'status': result['status'], 'findings': len(result['findings']),
                          'changed': sorted(delta), 'matched': valid})
            if not valid:
                report['blocked'].append(label + ': expected outcome or source location not observed')
                report['blocked'].extend(result['blocked'])
                report['findings'].extend(result['findings'][:4])

    run('01-positive', status='pass')
    for label, name, old, new, rule, line in CASES:
        if old not in SOURCES[name]:
            report['blocked'].append(label + ': mutation input missing')
            continue
        run(label, [(name, SOURCES[name].replace(old, new, 1))], expected=(rule, name, line))
    for label, old, new, line in LINKED:
        if ROUTER.count(old) == 0:
            report['blocked'].append(label + ': mutation input missing')
            continue
        run(label, [(ROUTER_FILE, ROUTER.replace(old, new, 1))], expected=('FASTAPI-BE-046', SERVICE_FILE, line))
    for label, name, old, new, status in CONTROLS:
        if old not in SOURCES[name]:
            report['blocked'].append(label + ': control input missing')
            continue
        run(label, [(name, SOURCES[name].replace(old, new, 1))], status=status)
    unbound = SQL.replace('AND L.DATA_NM = :dataNm;', 'AND L.DATA_NM = :dataNm AND :unknown = 1;')
    run('02-unbound', [(SQL_FILE, unbound)], expected=('FASTAPI-BE-046', SERVICE_FILE, 5))
    helper = SERVICE.replace('payload.get("amt")', 'choose(payload.get("amt"), payload["dataNm"])', 1)
    run('02-helper-second', [(SERVICE_FILE, helper + '\ndef choose(a, b): return b\n')],
        expected=('FASTAPI-BE-046', SERVICE_FILE, 13))
    run('02-helper-first', [(SERVICE_FILE, helper + '\ndef choose(a, b): return a\n')], status='pass')
    # The good origin must not mask the other live branch in either order.
    for order, (a, b) in enumerate([('amt', 'dataNm'), ('dataNm', 'amt')]):
        bind = SERVICE.replace('async def create(userId, payload):',
                               f'async def create(userId, payload):\n    chosen = payload["{a}"]\n'
                               f'    if ready: chosen = payload["{b}"]').replace('payload.get("amt")', 'chosen', 1)
        run(f'02-bind-join-{order}', [(SERVICE_FILE, bind)], expected=('FASTAPI-BE-046', SERVICE_FILE, 15))
        read = SERVICE.replace('def project(row):', f'def project(row):\n    amount = row["{a}"]\n'
                               f'    if ready: amount = row["{b}"]').replace('"amt": row["amt"]', '"amt": amount')
        run(f'02-read-join-{order}', [(SERVICE_FILE, read)], expected=('FASTAPI-BE-046', SERVICE_FILE, 4))
        logical = SERVICE.replace('payload.get("amt")', f'payload["{a}"] or payload["{b}"]', 1)
        run(f'02-logical-{order}', [(SERVICE_FILE, logical)], expected=('FASTAPI-BE-046', SERVICE_FILE, 13))
        projections = [('web', WEB_FILE, 'request.body', 13, 8), ('rn', RN_FILE, 'fields', 15, 3)]
        for kind, name, receiver, entry, result in projections:
            base = SOURCES[name]
            for op in ('||', '??'):
                mutation = base.replace('return { amt,', f'return {{ amt: {a} {op} {b},', 1)
                run(f'03-{kind}-{op}-{order}', [(name, mutation)], expected=('DB-NAME-006', name, result))
            joined = base.replace(f'amt: {receiver}.amt', f'amt: ready ? {receiver}.{a} : {receiver}.{b}', 1)
            run(f'03-{kind}-conditional-{order}', [(name, joined)], expected=('DB-NAME-006', name, entry))
            assigned = base.replace('return { amt,', f'let chosen = {a}; if (ready) chosen = {b}; return {{ amt: chosen,', 1)
            run(f'03-{kind}-assigned-{order}', [(name, assigned)], expected=('DB-NAME-006', name, result))
        delegated = WEB.replace('amt: value.amt', f'amt: ready ? value.{a} : value.{b}')
        run(f'03-submit-conditional-{order}', [(WEB_FILE, delegated)], expected=('DB-NAME-006', WEB_FILE, 32))
    for label, mutation in [('03-all-rename', downstream_rename), ('03-all-deleted', downstream_delete)]:
        run(label, list(mutation()), expected=('DB-NAME-005', SQL_FILE, 2 if label.endswith('rename') else 1))
    bad_view = WEB.replace('name="amt"', 'name="price"') + '\n// amt remains here\n'
    run('04-view', [(WEB_FILE, bad_view)], expected=('DB-NAME-006', WEB_FILE, 34), changed=True)
    run('04-deletion', [(WEB_FILE, None)], status='blocked', changed=True)
    run('04-move', [(WEB_FILE, None), ('other/moved.tsx', WEB)], status='blocked', changed=True)
    run('04-shared', [('scripts/cli/check_column_identity.py', '# changed')], status='pass', changed=True)
    run('04-no-changes', status='pass')
    run('04-baseline', [('scripts/cli/column_identity/authority/ledger.sql.source', None)], status='blocked')
    run('04-dynamic', [(SERVICE_FILE, SERVICE.replace('\"ledger.detail\"', 'activeKey'))], status='blocked')
    run('04-ts-dynamic', [(RN_FILE, RN.replace('row.amt', 'row[activeKey]'))], status='blocked')
    run('04-parse-retains-error', [(WEB_FILE, bad_view), (RN_FILE, 'function (')], status='blocked',
        expected=('DB-NAME-006', WEB_FILE, 34))
    run('04-ambiguous', [(SQL_FILE, SQL.replace('L.AMT AS', 'L.AMT + L.DATA_NO AS'))], status='blocked')
    run('04-invalid-scope', [(SCOPE, '{}')], status='blocked')
    run('04-missing-parser', status='blocked', missing_parser=True)
    # The pinned digest would hide these behind a mismatch, so ask the validator.
    for label, change in [('04-dto-role', lambda s: s['owners'][0]['sources'].update(dto='backend/dto/Ledger.py')),
                          ('04-old-version', lambda s: s.update(version='1.0.0')),
                          ('04-no-migration', lambda s: s['owners'][0]['sources'].update(migration=[])),
                          ('04-repeated-migration', lambda s: s['owners'][0]['sources'].update(
                              migration=['backend/db/initial.py'] * 2)),
                          ('04-unpinned-migration', lambda s: s['owners'][0]['sources'].update(
                              migration=['backend/db/initial.py', 'backend/db/amount.py', 'backend/db/label.py'])),
                          ('04-metadata-list', lambda s: s['owners'][0]['sources'].update(
                              metadata=[s['owners'][0]['sources']['metadata']])),
                          ('04-metadata-pins', lambda s: s['owners'][0]['authority'].update(
                              metadata=[s['owners'][0]['authority']['metadata']]))]:
        settings = json.loads((root / request['scope']).read_text(encoding='utf-8'))
        change(settings)
        try:
            engine.validate(settings)
        except ValueError:
            cases.append({'name': label, 'status': 'blocked', 'findings': 0, 'changed': [], 'matched': True})
        else:
            report['blocked'].append(label + ': retired scope accepted')
    ordered_cases(engine, report, run)
    clock_cases(run)
    return_cases(run)
    report['status'] = 'blocked' if report['blocked'] else 'pass'
    return report
