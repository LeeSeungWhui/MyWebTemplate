"""Isolated v2 engine. Only sibling modules and the verified parser are importable."""
from __future__ import annotations

import ast
import hashlib
import json
import logging
import os
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
if __name__ == '__main__':
    sys.path[:0] = [str(HERE), str(Path(sys.argv[1]) / 'sql_parser_vendor')]
    logging.disable(logging.CRITICAL)  # Never relay source excerpts from the SQL parser.

from physical import IDENTIFIER, LINK, Unsupported, compare, schema, statements
from service import Flow

VERSION = '2.1.0'
PHYSICAL = {'metadata', 'migration', 'sql'}
SERVER = PHYSICAL | {'router', 'service'}
CLIENTS = {'web', 'rn'}
DIGEST = re.compile('[0-9a-f]{64}')


def sha(data):
    return hashlib.sha256(data).hexdigest()


def fingerprint(entries):
    return sha(''.join(f'{digest}  {name}\n' for name, digest in sorted(entries.items())).encode())


def unique(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise Unsupported('duplicate JSON key')
        result[key] = value
    return result


def require(test, message):
    if not test:
        raise Unsupported(message)


def valid_path(path):
    return (isinstance(path, str) and bool(re.fullmatch(r'[a-zA-Z0-9_./$-]+', path))
            and not any(part in ('', '.', '..') for part in path.split('/')))


def checked(root, path):
    require(valid_path(path), 'invalid source path')
    candidate = root / path
    require(candidate.resolve() == candidate, f'{path}: symbolic or noncanonical source')
    return candidate


def sources(owner):
    for role, paths in owner['sources'].items():
        for name in paths if isinstance(paths, list) else [paths]:
            yield role, name


def pins(ref):
    """One [file, sha256] pin, or the ordered pins of several migrations."""
    return ref if isinstance(ref, list) and ref and all(isinstance(pin, list) for pin in ref) else [ref]


def validate(data):
    require(isinstance(data, dict) and data.keys() == {'version', 'dialect', 'owners'}
            and data['version'] == VERSION and data['dialect'] == 'postgresql', 'unsupported scope version or dialect')
    owners = data['owners']
    require(isinstance(owners, list) and owners, 'empty owner scope')
    tables = set()
    for owner in owners:
        require(isinstance(owner, dict) and owner.keys() == {'table', 'sources', 'authority', 'operations'},
                'invalid owner settings')
        table, roots, refs = owner['table'], owner['sources'], owner['authority']
        require(isinstance(table, str) and re.fullmatch(r'[A-Z][A-Z_0-9]*', table) and table not in tables,
                'invalid or duplicate owner')
        tables.add(table)
        require(isinstance(roots, dict) and SERVER <= roots.keys() <= SERVER | CLIENTS, 'invalid source roles')
        clients = CLIENTS & roots.keys()
        require(clients and all(isinstance(roots[c], list) and roots[c] for c in clients), 'missing consumers')
        require(all(isinstance(roots[r], str) or r == 'migration' and isinstance(roots[r], list) and roots[r]
                    for r in SERVER), 'invalid server source')
        seen = set()
        for role, name in sources(owner):
            require(valid_path(name) and name not in seen, 'invalid or duplicate source root')
            seen.add(name)
            if role in SERVER:
                require(name.endswith('.sql' if role == 'sql' else '.py'), 'invalid server source')
        require(isinstance(refs, dict) and refs.keys() == PHYSICAL, 'incomplete authority')
        require(all(r == 'migration' or pins(ref) == [ref] for r, ref in refs.items())
                and len(pins(refs['migration'])) == sum(role == 'migration' for role, _ in sources(owner)),
                'migrations and source pins differ')
        for role, ref in ((r, pin) for r, value in refs.items() for pin in pins(value)):
            require(isinstance(ref, list) and len(ref) == 2 and valid_path(ref[0]) and ref[0].startswith('authority/')
                    and ref[0].endswith('.sql.source' if role == 'sql' else '.py.source')
                    and isinstance(ref[1], str) and DIGEST.fullmatch(ref[1]), 'invalid source pin')
        operations = owner['operations']
        require(isinstance(operations, list) and operations, 'empty operation scope')
        endpoints, routes, registrations = set(), set(), set()
        for op in operations:
            require(isinstance(op, dict) and op.keys() == {'route', 'service', 'method', 'path', 'statements'} | clients,
                    'invalid operation settings')
            require(all(isinstance(op[k], str) and IDENTIFIER.fullmatch(op[k]) for k in ('route', 'service', *clients)),
                    'invalid operation entrypoint')
            require(op['method'] in ('GET', 'POST') and isinstance(op['path'], str)
                    and re.fullmatch(r'(?:/(?:[A-Za-z0-9_-]+|\{\}))+', op['path']), 'invalid operation target')
            require((op['method'], op['path']) not in endpoints and op['route'] not in routes
                    and ('web' not in op or op['web'] not in registrations), 'duplicate operation')
            endpoints.add((op['method'], op['path']))
            routes.add(op['route'])
            registrations.add(op.get('web'))
            require(isinstance(op['statements'], list) and op['statements']
                    and all(isinstance(s, str) and re.fullmatch(r'[A-Za-z_]\w*(?:\.\w+)*', s) for s in op['statements']),
                    'invalid named statements')
    return owners


def settings(root, scope, digest):
    path = checked(root, scope)
    require(path.is_file() and path.suffix == '.json', 'missing scope')
    raw = path.read_bytes()
    require(sha(raw) == digest, 'scope digest mismatch')
    return validate(json.loads(raw.decode('utf-8'), object_pairs_hook=unique))


def changes(root):
    cmd = ['git', '-c', 'core.fsmonitor=false', 'status', '--porcelain=v1', '-z', '--untracked-files=all', '--', '.']
    require((root / '.git').exists(), 'cannot establish changed repository root')
    run = subprocess.run(cmd, cwd=root, capture_output=True, timeout=30, check=False,
                         env={**os.environ, 'GIT_OPTIONAL_LOCKS': '0'})
    require(run.returncode == 0, 'cannot determine changed files')
    rows = run.stdout.decode('utf-8').split('\0')
    require(rows.pop() == '', 'truncated change set')
    paths = set()
    stream = iter(rows)
    for row in stream:
        require(len(row) > 3 and row[2] == ' ' and 'U' not in row[:2], 'malformed or conflicted change set')
        paths.add(row[3:])
        if 'R' in row[:2] or 'C' in row[:2]:
            old = next(stream, None)
            require(old, 'missing previous path')
            paths.add(old)
    return paths


def selected(owners, changeset, scope, profile):
    if changeset is None:
        return owners
    # Config and all adjoining checker, baseline and workflow files are shared inputs.
    parent = Path(scope).parent
    shared = {profile, scope, str(parent.parent / 'check_column_identity.py')}
    if any(p in shared or Path(p).is_relative_to(parent) or p.startswith('.github/workflows/') for p in changeset):
        return owners
    return [owner for owner in owners if any(p == base or p.startswith(base + '/') or base.startswith(p + '/')
            for _, base in sources(owner) for p in changeset)]


def empty_report(mode):
    return {'version': VERSION, 'mode': mode, 'status': 'blocked', 'files': [], 'roots': [], 'owners': [],
            'findings': [], 'blocked': [], 'residuals': ['DB-NAME-005: derived expression intent',
                'DB-NAME-006: runtime persistence and other owners', 'FASTAPI-BE-046: authorization and serialization behavior']}


class Audit:
    def __init__(self, root, scope, owner, report):
        self.root = root
        self.scope = Path(scope).parent
        self.owner = owner
        self.table = owner['table'].lower()
        self.report = report
        self.op = None
        self.authority_sql = str(self.scope / owner['authority']['sql'][0])
        self.snapshots = {}
        self.digests = {}
        self.inputs = {}
        self.clients = {}
        self.trees = {}

    def block(self, file, line, reason):
        self.report['blocked'].append(f'{self.owner["table"]} {file}:{line}: {reason}')

    def error(self, rule, stage, expected, actual, file, line, edge=None, *, statement=None, origin=None, candidates=()):
        statements_seen = {e.statement for e in candidates}
        directions_seen = {e.direction for e in candidates}
        # Several statements can consume the identical value. Report the exact
        # alternatives rather than choosing the last dialect or re-read.
        stmt = edge.statement if edge and not candidates else statement
        if not stmt and len(statements_seen) == 1:
            stmt = next(iter(statements_seen))
        direction = edge.direction if edge else next(iter(directions_seen)) if len(directions_seen) == 1 else 'contract'
        operations = [self.op] if self.op else [o for o in self.owner['operations'] if stmt in o['statements']]
        for op in operations or [None]:
            def safe(name):
                return name if isinstance(name, str) and re.fullmatch(r'[a-zA-Z0-9_.<> -]{1,96}', name) else '<invalid>'
            self.report['findings'].append({
                'rule_id': rule, 'owner': self.owner['table'], 'operation': op['route'] if op else 'schema',
                'statement': stmt, 'direction': direction, 'column': edge.column.upper() if edge else None, 'stage': stage,
                'expected': safe(expected), 'actual': safe(actual), 'file': file, 'line': line,
                'origin': edge.origin if edge and not candidates else origin,
                'candidates': [{'column': e.column.upper(), 'statement': e.statement, 'direction': e.direction,
                                'expected': e.expected, 'origin': e.origin} for e in candidates],
            })

    def authority(self):
        data = {}
        for role, (relative, digest) in ((r, pin) for r, ref in self.owner['authority'].items() for pin in pins(ref)):
            name = str(self.scope / relative)
            path = checked(self.root, name)
            require(path.is_file(), f'{name}: missing authority')
            raw = path.read_bytes()
            require(sha(raw) == digest, f'{name}: authority digest mismatch')
            require(name not in self.snapshots, 'duplicate source pin')
            self.snapshots[name] = digest
            data.setdefault(role, []).append((name, raw.decode('utf-8')))
        reviewed = {role: schema([(name, ast.parse(text)) for name, text in data[role]], self.table, role)
                    for role in ('metadata', 'migration')}
        columns = reviewed['metadata'][0]
        require(columns.keys() == reviewed['migration'][0].keys(), 'metadata and migration disagree')
        original = statements(data['sql'][0][1], self.authority_sql, self.table, columns)
        require({k for op in self.owner['operations'] for k in op['statements']} == original.keys(),
                'operation and statement inventory differ')
        require(any(stmt.edges for stmt in original.values()), 'no physical values inspected')
        return reviewed, original

    def read(self):
        for role, name in sources(self.owner):
            self.report['roots'].append(name)
            path = checked(self.root, name)
            if role in CLIENTS and path.is_dir():
                paths = [p for p in sorted(path.rglob('*')) if p.suffix in ('.ts', '.tsx')]
            else:
                paths = [path] if path.is_file() else []
            if not paths:
                self.block(name, 1, 'missing or empty required source')
            for candidate in paths:
                relative = candidate.relative_to(self.root).as_posix()
                try:
                    target = checked(self.root, relative)
                    require(target.is_file(), 'not a regular source file')
                    raw = target.read_bytes()
                    text = raw.decode('utf-8')
                    require(text.strip(), 'empty required file')
                    self.digests[relative] = sha(raw)
                    if role in CLIENTS:
                        require(candidate.suffix in ('.ts', '.tsx'), 'invalid consumer extension')
                        self.clients.setdefault(role, {})[relative] = text
                    elif role == 'sql':
                        self.inputs[role] = text
                    elif role in ('metadata', 'migration'):
                        self.trees.setdefault(role, []).append((relative, ast.parse(text, filename=relative)))
                    else:
                        self.trees[role] = ast.parse(text, filename=relative)
                except SyntaxError as exc:
                    self.block(relative, exc.lineno or 1, 'Python parse failure')
                except (OSError, UnicodeError, Unsupported):
                    self.block(relative, 1, 'unreadable source')

    def analyze(self, parser):
        reviewed, frozen = self.authority()
        columns = reviewed['metadata'][0]
        self.read()
        paths = self.owner['sources']
        for role, (known, order) in reviewed.items():
            files = self.trees.get(role, [])
            if len(files) != len(order):
                continue  # An unreadable file is already blocked.
            actual, anchors = schema(files, self.table, role)
            at = {(list(order).index(file), col) for col, (file, _) in known.items()}
            names = [name for name, _ in files]
            now = {(names.index(file), col) for col, (file, _) in actual.items()}
            for index, col in at - now:
                self.error(LINK, role, col, '<missing>', names[index], anchors[names[index]],
                           origin='{}:{}'.format(*known[col]))
            for _, col in now - at:
                self.error(LINK, role, '<not reviewed>', col, *actual[col])
        if 'sql' not in self.inputs:
            return
        sql = statements(self.inputs['sql'], paths['sql'], self.table, columns)
        compare(self, frozen, sql, paths['sql'])
        # A column required in all owner predicates and inserted on behalf of
        # the caller must originate at an auth dependency, never a body field.
        predicates = [{e.column for e in s.of('predicate')} for s in frozen.values() if s.of('predicate')]
        inserted = {e.column for s in frozen.values() if s.kind == 'insert' for e in s.of('write')}
        protected = set.intersection(*predicates) & inserted if predicates else set()
        specs = []
        for operation in self.owner['operations']:
            self.op = operation
            reviewed = [frozen[k] for k in operation['statements']]
            input_edges = {'body': {}, 'path': {}, 'query': {}}
            output_edges = {}
            derived = set()
            alternatives = {}
            for statement in reviewed:
                derived.update(statement.derived)
                for edge in statement.edges:
                    if edge.role == 'projection':
                        output_edges[edge.expected] = edge
                    elif edge.column not in protected:
                        if edge.role in ('predicate', 'write'):
                            alternatives.setdefault(f'{edge.role}:{edge.column}', []).append(vars(edge))
                        if edge.role == 'write':
                            input_edges['body'][edge.expected] = edge
                        elif edge.role == 'predicate' and '{}' in operation['path']:
                            input_edges['path'][edge.expected] = edge
                        elif edge.role == 'predicate' and operation['method'] == 'GET':
                            input_edges['query'][edge.expected] = edge
            groups = []
            links = {}
            query_controls = set()
            optional = set()
            echoes = []
            incomplete = True
            if {'router', 'service'} <= self.trees.keys():
                flow = None
                try:
                    flow = Flow(self, operation, self.trees, frozen, sql, protected)
                    flow.run()
                    incomplete = False
                except Unsupported as exc:
                    self.block(paths['service'], 1, str(exc))
                if flow is not None:
                    groups = sorted(flow.groups)
                    links = flow.links
                    optional = flow.optional
                    output_edges = flow.projected
                    echoes = flow.echoes
                    query_controls = flow.query_reads - links['query'].keys() - input_edges['query'].keys()
            def serial(edges):
                return {name: vars(edge) for name, edge in edges.items()}
            specs.append({**operation, 'inputs': {k: serial(v) for k, v in input_edges.items()},
                          'outputs': serial(output_edges), 'derived': sorted(derived),
                          'private': sorted(e.expected for s in reviewed for e in s.edges if e.column in protected),
                          'groups': groups, 'links': {group: serial(items) for group, items in links.items()},
                          'controls': sorted(query_controls), 'optional': sorted(optional), 'incomplete': incomplete,
                          'echoes': echoes, 'alternatives': {k: v for k, v in alternatives.items() if len(v) > 1},
                          'partial': any(s.of('guard') for s in reviewed)})
        self.op = None
        self.report['owners'].append({'table': self.owner['table'], 'operations': [s['route'] for s in specs],
                                      'statements': sorted(frozen), 'columns': len(columns)})
        if self.clients:
            self.client_links(parser, specs)

    def client_links(self, parser, specs):
        from physical import Edge
        run = subprocess.run(['node', str(HERE / 'consumers.cjs'), str(parser)], text=True, encoding='utf-8',
                             input=json.dumps({'sources': self.clients, 'operations': specs}),
                             capture_output=True, timeout=30, check=False, cwd=HERE,
                             env={k: v for k, v in os.environ.items() if not k.startswith('NODE_')})
        require(run.returncode == 0, 'consumer parser failed')
        result = json.loads(run.stdout)
        for file, line, reason in result['blocked']:
            self.block(file, line, reason)
        for item in result['findings']:
            idx, stage, expected, actual, file, line, edge, candidates = item
            self.op = self.owner['operations'][idx]
            self.error(LINK, stage, expected, actual, file, line, Edge(**edge) if edge else None,
                       candidates=[Edge(**candidate) for candidate in candidates])
        self.op = None


def scan(root, scope, digest, parser, mode='all', profile='docs/hwi-work-profile.md', changed=None):
    report = empty_report(mode)
    candidates, baseline = {}, {}
    try:
        owners = settings(root, scope, digest)
        report['scope_sha256'] = digest
        paths = changes(root) if mode == 'changed' and changed is None else changed
        selected_owners = selected(owners, paths, scope, profile)
        if not selected_owners and mode == 'changed':
            report['status'] = 'not_run'
            report['reason'] = 'no_applicable_changes' if paths else 'no_changes'
            return report
        for owner in selected_owners:
            audit = Audit(root, scope, owner, report)
            try:
                audit.analyze(parser)
            except Unsupported as exc:
                audit.block(scope, 1, str(exc))
            except (SyntaxError, UnicodeError, OSError, RecursionError, subprocess.TimeoutExpired, json.JSONDecodeError) as exc:
                audit.block(scope, 1, type(exc).__name__)
            candidates.update(audit.digests)
            baseline.update(audit.snapshots)
        require(candidates and report['owners'], 'zero completed physical owner scans')
    except Unsupported as exc:
        report['blocked'].append(str(exc))
    except (ValueError, OSError, RecursionError, subprocess.TimeoutExpired) as exc:
        report['blocked'].append(f'configuration or input error: {type(exc).__name__}')
    report['findings'].sort(key=lambda f: (f['file'], f['line'], f['owner'], f['operation'], f['stage'],
                                           f['expected'], f['actual'], f['direction'], f['statement'] or '',
                                           f['origin'] or '', f['column'] or '', f['rule_id']))
    report['blocked'].sort()
    report.update(files=sorted(candidates), roots=sorted(set(report['roots'])), file_count=len(candidates),
                  candidate_sha256=fingerprint(candidates), authority_sha256=fingerprint(baseline))
    report['status'] = 'blocked' if report['blocked'] else 'fail' if report['findings'] else 'pass'
    return report


if __name__ == '__main__':
    request = json.load(sys.stdin)
    root = Path(request['root'])
    parser = Path(sys.argv[1]) / 'node_modules/@babel/parser/lib/index.js'
    if request['mode'] == 'self-test':
        from corpus import exercise
        result = exercise(sys.modules[__name__], parser, root, request)
    else:
        result = scan(root, request['scope'], request['sha256'], parser, request['mode'], request['profile'])
    print(json.dumps(result, ensure_ascii=False))
