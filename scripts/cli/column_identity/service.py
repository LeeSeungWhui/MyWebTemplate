"""Small, forward abstract interpreter for explicit named-query FastAPI services."""
from __future__ import annotations

import ast
import re
from dataclasses import dataclass, field, replace
from pathlib import Path

from physical import API, Edge, Unsupported, callable_name, literal


@dataclass
class Value:
    kind: str = ''
    key: str = ''
    node: ast.AST | None = None
    edge: Edge | None = None
    fields: dict[str, Value] = field(default_factory=dict)
    sites: dict[str, ast.AST] = field(default_factory=dict)
    guard: str = ''
    options: tuple[Value, ...] = ()
    codecs: tuple[str, ...] = ()
    access: ast.AST | None = None

    def origins(self):
        return self.options or (self,)

    def put(self, name, value, node):
        self.fields[name] = value
        self.sites[name] = node

    def merge(self, other):
        self.fields.update(other.fields)
        self.sites.update(other.sites)

    def leaves(self):
        for key, value in self.fields.items():
            if value.fields:
                yield from value.leaves()
            else:
                for origin in value.origins():
                    yield key, origin, self.sites[key]


def named(tree, kinds):
    result = {}
    for node in tree.body:
        if isinstance(node, kinds):
            if node.name in result:
                raise Unsupported(f'ambiguous declaration at line {node.lineno}')
            result[node.name] = node
    return result


def type_names(annotation):
    if annotation:
        yield from (node.id for node in ast.walk(annotation) if isinstance(node, ast.Name))


def keyword(call, name):
    return next((arg.value for arg in call.keywords if arg.arg == name), None)


def scalar(node):
    return Value('constant', '<constant>', node)


class Flow:
    def __init__(self, audit, operation, trees, reviewed, current, protected):
        self.audit = audit
        self.op = operation
        self.paths = audit.owner['sources']
        self.models = named(trees['dto'], ast.ClassDef)
        self.functions = named(trees['service'], (ast.FunctionDef, ast.AsyncFunctionDef))
        self.routes = named(trees['router'], (ast.FunctionDef, ast.AsyncFunctionDef))
        self.router = trees['router']
        self.reviewed = reviewed
        self.current = current
        self.protected = protected
        self.queries = []
        self.calls = []
        self.stack = []
        self.inputs = {'body': {}, 'query': {}, 'path': {}}
        self.links = {'path': {}, 'body': {}, 'query': {}, 'response': {}}
        self.ambiguous_links = set()
        self.field_roles = {}
        self.query_reads = set()
        self.optional = set()
        self.group_models = {}
        self.object_models = {}
        self.echoes = []
        self.bound = {}
        self.service_result = None
        self.service_module = Path(self.paths['service']).stem
        self.imports = {}
        for node in self.router.body:
            if isinstance(node, (ast.ImportFrom, ast.Import)):
                for alias in node.names:
                    self.imports[alias.asname or alias.name] = alias.name.rsplit('.', 1)[-1]
        self.role = 'router'
        self.input_models = {}
        self.path_names = []
        self.response_site = None
        self.groups = set()
        self.operation_edges = [edge for name in operation['statements'] for edge in reviewed[name].edges]
        self.projected = {}
        for key in operation['statements']:
            for edge in reviewed[key].of('projection'):
                self.projected[edge.expected] = edge
        self.writable = {edge.column for edge in self.operation_edges if edge.role == 'write'} - protected

    def fail(self, stage, expected, actual, node, edge=None, role=None, statement=None):
        candidates = ()
        if not edge:
            candidates = [e for e in self.operation_edges if not statement or e.statement == statement]
        elif edge.role in ('predicate', 'write') and not statement and stage not in (
                'bind key', 'bind value', 'value guard', 'path token', 'model projection', 'authenticated owner'):
            candidates = [e for e in self.operation_edges if e.column == edge.column and e.role == edge.role]
            if len(candidates) < 2:
                candidates = ()
        self.audit.error(API, stage, expected, actual, self.paths[role or self.role],
                         node.lineno if node else 1, edge, statement=statement, candidates=candidates)

    def record_link(self, group, key, edge):
        prior = self.links[group].get(key)
        if prior and prior.column != edge.column:
            self.ambiguous_links.add((group, key))
            self.links[group].pop(key)
        if (group, key) not in self.ambiguous_links:
            self.links[group][key] = edge

    def run(self):
        op = self.op
        route = self.routes.get(op['route'])
        if route is None:
            self.fail('route', op['route'], '<missing>', None)
            return
        decorators = [d for d in route.decorator_list if isinstance(d, ast.Call)
                      and callable_name(d.func) in ('get', 'post', 'delete', 'patch', 'put')]
        if len(decorators) != 1 or not decorators[0].args:
            raise Unsupported('missing or ambiguous route decorator')
        decorator = decorators[0]
        suffix = literal(decorator.args[0])
        if suffix is None:
            raise Unsupported('dynamic route')
        prefixes = [keyword(node, 'prefix') for node in ast.walk(self.router)
                    if isinstance(node, ast.Call) and callable_name(node.func) == 'APIRouter']
        if len(prefixes) != 1 or prefixes[0] is not None and literal(prefixes[0]) is None:
            raise Unsupported('unresolved router prefix')
        path = (literal(prefixes[0]) or '') + suffix
        self.path_names = re.findall(r'\{(\w+)\}', path)
        if callable_name(decorator.func).upper() != op['method'] or re.sub(r'\{\w+\}', '{}', path) != op['path']:
            self.fail('HTTP route', op['route'], '<wrong target>', decorator)
        env = {}
        defaults = dict(zip(reversed(route.args.args), reversed(route.args.defaults)))
        for arg in route.args.args:
            names = list(type_names(arg.annotation))
            dto = next((name for name in names if name in self.models), None)
            default = defaults.get(arg)
            if dto:
                kind = 'query' if 'Query' in names else 'body'
                self.input_models[kind] = dto
                env[arg.arg] = Value(kind, node=arg)
            elif arg.arg in self.path_names:
                env[arg.arg] = Value('path', arg.arg, arg)
            elif (isinstance(default, ast.Call) and callable_name(default.func) == 'Depends') or 'Depends' in names:
                env[arg.arg] = Value('auth', node=arg)
            else:
                env[arg.arg] = Value('argument', arg.arg, arg)
        annotation = keyword(decorator, 'response_model')
        response_type = next((n for n in type_names(annotation) if n in self.models), None)
        fields = self.model_fields(response_type, response=True) if response_type else {}
        response = self.block(route.body, env)
        if not self.calls or self.calls[0] != op['service']:
            self.fail('route service', op['service'], self.calls[0] if self.calls else '<missing>', route)
        for name in set(op['statements']) - set(self.queries):
            missing = self.reviewed[name]
            self.fail('query key', name, '<missing>', self.functions.get(op['service']),
                      next(iter(missing.edges), None), 'service', name)
        self.check_models(response_type, fields, response, route)

    def model_fields(self, name, seen=(), *, response=False, path=()):
        if name in seen:
            raise Unsupported('recursive DTO')
        model = self.models[name]
        fields = {}
        for base in model.bases:
            for inner in type_names(base):
                if inner in self.models:
                    fields.update(self.model_fields(inner, (*seen, name), response=response, path=path))
        for declaration in model.body:
            if not isinstance(declaration, ast.AnnAssign) or not isinstance(declaration.target, ast.Name):
                continue
            key = declaration.target.id
            types = set(type_names(declaration.annotation))
            children = types & self.models.keys()
            edge = next((e for e in self.operation_edges if e.expected == key and
                         (e.role == 'projection' if response else e.role in ('predicate', 'write'))), None)
            options = [n for n in ast.walk(declaration.annotation)
                       if isinstance(n, ast.Call) and callable_name(n.func) == 'Field']
            if isinstance(declaration.value, ast.Call):
                options.append(declaration.value)
            for option in options:
                for alias in ('alias', 'validation_alias', 'serialization_alias'):
                    alt = keyword(option, alias)
                    if alt is not None:
                        if literal(alt) is None:
                            raise Unsupported('dynamic DTO alias')
                        if literal(alt) != key:
                            self.fail('DTO alias', key, literal(alt), alt, edge, 'dto')
                excluded = keyword(option, 'exclude')
                if excluded is not None:
                    if not isinstance(excluded, ast.Constant) or not isinstance(excluded.value, bool):
                        raise Unsupported('dynamic DTO exclusion')
                    if excluded.value:
                        self.fail('DTO exclusion', key, '<excluded>', excluded, edge, 'dto')
            if not children:
                fields[key] = declaration
            elif response and types & {'list', 'List'}:
                if len(children) != 1:
                    raise Unsupported('ambiguous DTO row model')
                child = next(iter(children))
                self.groups.add(key)
                self.group_models[key] = (declaration, self.model_fields(child, (*seen, name), response=True))
            elif response:
                if len(children) != 1:
                    raise Unsupported('ambiguous DTO object model')
                child_path = (*path, key)
                child = self.model_fields(next(iter(children)), (*seen, name), response=True, path=child_path)
                self.object_models[child_path] = (declaration, child)
        return fields

    def check_echoes(self, response):
        """Match query echoes by value lineage and nested DTO path, never by a row key."""
        links = {**self.inputs['query'], **self.links['query']}
        if not links:
            return
        aliases = {}
        key_sites = set()

        def visit(record, path, layer):
            for key, value in record.fields.items():
                if key in self.groups:
                    continue
                site = record.sites[key]
                if value.fields:
                    visit(value, (*path, key), layer)
                    continue
                for origin in value.origins():
                    direct = self.links['query'].get(origin.key) if origin.kind == 'query' else None
                    edge = links.get(key) or aliases.get(key) or direct
                    if not edge:
                        continue
                    owner = self.field_roles.get(site, layer)
                    if owner == layer and origin.kind == 'opaque':
                        # A dynamic echo does not erase the independent row,
                        # envelope, query controls or other proven links.
                        self.audit.block(self.paths[owner], site.lineno, 'unresolved query echo')
                    if key != edge.expected and owner == layer and (site, edge) not in key_sites:
                        key_sites.add((site, edge))
                        self.fail('query echo key', edge.expected, key, site, edge, owner)
                    bound = self.bound.get(('query', edge.column), set())
                    if owner == layer and origin.kind != 'opaque' and (
                            origin.kind != 'query' or bound != {(origin.key, origin.codecs)}):
                        actual = origin.key if origin.key and origin.key not in (key, edge.expected) else '<wrong origin>'
                        self.fail('query echo value', edge.expected, actual, site, edge, owner)
                    if layer == 'service':
                        aliases[key] = edge
                    else:
                        exposed.setdefault(path, {})[key] = edge
                        returned[path] = record.fields.keys()

        exposed = {}
        returned = {}
        if self.service_result:
            visit(self.service_result, (), 'service')
        visit(response, (), 'router')
        for path, (_, fields) in self.object_models.items():
            for key in fields:
                edge = aliases.get(key)
                if edge and not any(e.column == edge.column for e in exposed.get(path, {}).values()):
                    self.fail('query echo key', edge.expected, '<missing>', self.routes[self.op['route']], edge, 'router')
                    exposed.setdefault(path, {})[key] = edge
        for path, edges in exposed.items():
            site, fields = self.object_models.get(path, (self.routes[self.op['route']], {}))
            # A single unmatched slot on each side of this nested object is
            # identifiable. Do not guess a declaration across several gaps.
            sent = returned.get(path, set())
            extras = fields.keys() - sent
            for key, edge in edges.items():
                actual = key
                if key not in fields:
                    actual = next(iter(extras)) if sent - fields.keys() == {key} and len(extras) == 1 else '<missing>'
                if actual != edge.expected or actual != key:
                    self.fail('query echo model', edge.expected, actual if actual != edge.expected else '<missing>',
                              fields.get(actual, site), edge, 'dto' if path in self.object_models else 'router')
            self.echoes.append({'path': path, 'keys': {key: e.expected for key, e in edges.items()},
                                'controls': sorted(fields.keys() - edges.keys())})

    def check_models(self, response_type, response_fields, response, route):
        for kind in ('body', 'query'):
            dto = self.input_models.get(kind)
            fields = self.model_fields(dto) if dto else {}
            for key, edge in self.inputs[kind].items():
                if key not in fields:
                    self.fail(kind + ' model', key, '<missing>', self.models.get(dto, route), edge,
                              'dto' if dto else 'router')
            for key, node in fields.items():
                link = self.links[kind].get(key)
                if kind == 'body' and isinstance(node.value, ast.Constant) and node.value.value is None:
                    self.optional.add(link.expected if link else key)
                edge = link or next((e for e in self.operation_edges if e.expected == key), None)
                if (kind == 'body' and key not in self.inputs[kind]) or (edge and edge.column in self.protected):
                    self.fail(kind + ' exposure', '<not accepted>', key, node, edge, 'dto')
        leaves = list(response.leaves()) if response else []
        if response:
            # A successful command can echo its path even when a SQL RETURNING
            # projection also exists solely to establish success.
            reads = {v.edge.column for _, v, _ in leaves if v.kind == 'read' and v.edge}
            for key, value, site in leaves:
                if value.kind != 'path':
                    continue
                edge = self.links['path'].get(value.key)
                if not edge:
                    self.fail('response value', key, '<unlinked>', site, self.projected.get(key), 'service')
                    continue
                if edge.column not in reads and self.op['method'] == 'POST':
                    self.projected[edge.expected] = edge
            if self.groups:
                self.check_echoes(response)
        # A sibling object with the same leaf keys does not satisfy a list row.
        rows = {key for key, value in response.fields.items()
                if any(leaf.kind == 'read' for _, leaf, _ in value.leaves())} if response else set()
        shapes = [self.group_models.get(key, (self.models.get(response_type, route), {})) for key in sorted(rows)]
        if not shapes:
            shapes = [(self.models.get(response_type, route), response_fields)]
        for site, expected_fields in shapes:
            for key, edge in self.projected.items():
                if key not in expected_fields:
                    self.fail('response model', key, '<missing>', site, edge, 'dto' if response_type else 'router')
        if response is None:
            self.fail('response', 'result', '<missing>', route)
            return
        if any(v.kind == 'opaque' for v in response.origins()) and self.projected:
            site = self.response_site or route
            raise Unsupported(f'{self.paths["service"]}:{site.lineno}: unresolved response projection')
        if self.groups:
            leaves = [leaf for group in sorted(rows) for leaf in response.fields[group].leaves()]
        observed = set()
        for key, val, node in leaves:
            if val.kind == 'opaque' and key in self.projected:
                raise Unsupported(f'{self.paths["service"]}:{node.lineno}: unresolved returned value')
            if val.kind == 'read' and val.edge:
                edge = val.edge
                observed.add(edge.expected)
                self.record_link('response', key, edge)
                if key != edge.expected:
                    self.fail('response key', edge.expected, key, node, edge, self.field_roles.get(node, 'service'))
            elif val.kind == 'path' and (edge := self.links['path'].get(val.key)) and self.projected.get(edge.expected) == edge:
                self.record_link('response', key, edge)
                if key == edge.expected:
                    observed.add(key)
                else:
                    self.fail('response key', edge.expected, key, node, edge, self.field_roles.get(node, 'service'))
            elif key in self.projected:
                edge = self.projected[key]
                actual = val.key if val.key and val.key != key else '<not projected>'
                self.fail('response value', key, actual, node, edge, self.field_roles.get(node, 'service'))
        for missing in self.projected.keys() - observed:
            edge = self.projected[missing]
            self.fail('response key', missing, '<missing>', self.response_site or route, edge,
                      'service' if self.response_site else 'router')

    def dump(self, call, env):
        if not isinstance(call.func, ast.Attribute) or call.args:
            raise Unsupported('unresolved model projection')
        value = self.expr(call.func.value, env)
        for option in call.keywords:
            if option.arg in ('exclude_unset', 'exclude_none', 'exclude_defaults', 'by_alias'):
                if not isinstance(option.value, ast.Constant) or not isinstance(option.value.value, bool):
                    raise Unsupported('dynamic model serialization option')
                continue
            if option.arg not in ('include', 'exclude') or not isinstance(option.value, (ast.Set, ast.List, ast.Tuple)):
                raise Unsupported('unsupported model projection')
            keys = {literal(item) for item in option.value.elts}
            if None in keys:
                raise Unsupported('dynamic model projection')
            for edge in self.operation_edges:
                if edge.role == 'write' and edge.column in self.writable and (
                        (edge.expected in keys) == (option.arg == 'exclude')):
                    self.fail('model projection', edge.expected, '<excluded>', option, edge)
        return value

    def query(self, call, env):
        name = literal(call.args[0]) if call.args else None
        if not name:
            raise Unsupported(f'{self.paths["service"]}:{call.lineno}: dynamic query key')
        keys = self.op['statements']
        idx = len(self.queries)
        self.queries.append(name)
        if idx >= len(keys) or keys[idx] != name:
            expected = keys[idx] if idx < len(keys) else '<unexpected>'
            ref = self.reviewed.get(expected)
            self.fail('query key', expected, name, call, next(iter(ref.edges), None) if ref else None, statement=expected)
        if name not in keys or name not in self.current:
            return Value('row', node=call)
        stmt = self.current[name]
        original = self.reviewed[name]
        if (callable_name(call.func) == 'executeQuery') == bool(stmt.kind == 'select' or stmt.of('projection')):
            self.fail('query method', 'fetch' if stmt.kind == 'select' or stmt.of('projection') else 'execute',
                      callable_name(call.func), call, statement=name)
        params = call.args[1] if len(call.args) > 1 else next((k.value for k in call.keywords), None)
        values = self.expr(params, env) if params else Value()
        if any(v.kind == 'opaque' for v in values.origins()):
            raise Unsupported(f'{self.paths["service"]}:{call.lineno}: unresolved bind projection')
        row = Value('row', node=call)
        for edge in stmt.edges:
            source = next((e for e in original.edges if e.role == edge.role and e.column == edge.column), edge)
            if edge.role == 'projection':
                row.put(edge.actual, Value('read', edge.actual, call, source), call)
                continue
            if edge.role == 'retained':
                continue
            supplied = values.fields.get(edge.actual)
            site = values.sites.get(edge.actual, params or call)
            if not supplied:
                self.fail('bind key', edge.expected, '<missing>', site, source)
            if supplied and edge.actual != edge.expected:
                self.fail('bind key', edge.expected, edge.actual, site, source)
            for value in supplied.origins() if supplied else ():
                if value.kind == 'opaque':
                    raise Unsupported(f'{self.paths["service"]}:{site.lineno}: unresolved bind value')
                if edge.column in self.protected:
                    if value.kind != 'auth':
                        self.fail('authenticated owner', 'authenticated', value.kind, site, source)
                    continue
                if edge.role == 'guard':
                    guard_key = edge.expected[3:4].lower() + edge.expected[4:]
                    if value.kind != 'presence' or value.key != guard_key:
                        actual = value.key if value.key != guard_key else f'{value.kind}.{value.key}'
                        self.fail('presence guard', guard_key, actual or '<unlinked>', site, source)
                    continue
                if value.kind == 'read' and value.edge and value.edge.column == edge.column:
                    continue  # e.g. RETURNING key used by a subsequent read
                group = 'body' if edge.role == 'write' else 'path' if self.path_names else 'query'
                if value.kind == group and value.key:
                    self.record_link(group, value.key, source)
                    self.bound.setdefault((group, source.column), set()).add((value.key, value.codecs))
                    if group == 'query' and value.key != source.expected:
                        self.fail('query input', source.expected, value.key, value.node, source, 'router', source.statement)
                if value.kind != group or value.key != edge.expected:
                    actual = value.key or '<unlinked>'
                    if actual == edge.expected:
                        actual = f'{value.kind}.{actual}'
                    self.fail('bind value', edge.expected, actual, site, source)
                if value.guard and value.guard != edge.expected:
                    self.fail('value guard', edge.expected, value.guard, site, source)
            if supplied and all(v.kind == 'read' and v.edge and v.edge.column == edge.column for v in supplied.origins()):
                continue
            if edge.role == 'write' and edge.column in self.writable:
                self.inputs['body'][edge.expected] = source
            elif edge.role == 'predicate' and edge.column not in self.protected:
                if self.path_names:
                    self.inputs['path'][edge.expected] = source
                    if edge.expected not in self.path_names:
                        self.fail('path token', edge.expected, self.path_names[0], self.routes[self.op['route']], source, 'router')
                elif self.op['method'] == 'GET':
                    self.inputs['query'][edge.expected] = source
        for key in stmt.controls.keys() - values.fields.keys():
            self.audit.error(API, 'unbound SQL control', key, '<missing>', self.paths['service'],
                             (params or call).lineno, statement=name, origin=f'{self.paths["sql"]}:{stmt.controls[key]}')
        allowed = stmt.controls.keys() | {edge.actual for edge in stmt.edges if edge.role not in ('projection', 'retained')}
        for key in values.fields.keys() - allowed:
            self.fail('extra bind', '<not bound>', key, values.sites[key], statement=name)
        for key in stmt.derived:
            row.put(key, Value('derived', key, call), call)
        # Two driver variants of the same insert: only the matching reviewed
        # RETURNING statement can establish which key the scalar result denotes.
        if stmt.kind == 'insert' and not stmt.of('projection'):
            written = {e.column for e in original.of('write')}
            returning = [e for other in keys if (peer := self.reviewed[other]).kind == 'insert'
                         and {w.column for w in peer.of('write')} == written for e in peer.of('projection')]
            if len(returning) == 1:
                only = returning[0]
                return Value('read', only.expected, call, only)
        return row

    def exception_mapper(self, call, env):
        """Only an exception-only adapter: map(exc), return a match, otherwise re-raise."""
        if self.role != 'router' or not isinstance(call.func, ast.Name) or len(call.args) != 1:
            return False
        helper = self.routes.get(call.func.id)
        error = call.args[0]
        if (not helper or helper.decorator_list or len(helper.args.args) != 1 or not isinstance(error, ast.Name)
                or error.id not in env or env[error.id].kind != 'exception'):
            return False
        body = helper.body[1:] if ast.get_docstring(helper) is not None else helper.body
        if len(body) != 3:
            return False
        assign, guard, reject = body
        if (not isinstance(assign, ast.Assign) or len(assign.targets) != 1 or not isinstance(assign.targets[0], ast.Name)
                or not isinstance(assign.value, ast.Call) or not assign.value.args or not isinstance(guard, ast.If)
                or guard.orelse or len(guard.body) != 1 or not isinstance(guard.body[0], ast.Return)
                or not isinstance(reject, ast.Raise)):
            return False
        param, result = helper.args.args[0].arg, assign.targets[0].id
        test = guard.test
        return (isinstance(assign.value.func, ast.Name) and assign.value.func.id in self.imports
                and self.imports[assign.value.func.id] != 'successResponse'
                and isinstance(assign.value.args[0], ast.Name) and assign.value.args[0].id == param
                and isinstance(test, ast.Compare) and isinstance(test.left, ast.Name) and test.left.id == result
                and len(test.ops) == 1 and isinstance(test.ops[0], ast.IsNot)
                and isinstance(test.comparators[0], ast.Constant) and test.comparators[0].value is None
                and isinstance(guard.body[0].value, ast.Name) and guard.body[0].value.id == result
                and isinstance(reject.exc, ast.Name) and reject.exc.id == param)

    def call(self, call, env):
        name = callable_name(call.func)
        if name in ('fetchAllQuery', 'fetchOneQuery', 'executeQuery'):
            return self.query(call, env)
        if name in ('get', 'pop') and isinstance(call.func, ast.Attribute):
            obj = self.expr(call.func.value, env)
            key = literal(call.args[0]) if call.args else None
            value = self.member(obj, key, call)
            if name == 'pop':
                obj.fields.pop(key, None)
            if len(call.args) > 1:
                fallback = self.expr(call.args[1], env)
                if obj.kind == 'row' and value.kind == 'unknown':
                    for item in fallback.origins():
                        if item.kind == 'read' and key != item.edge.expected:
                            self.fail('fallback key', item.edge.expected, key, call, item.edge)
                    return fallback
                if obj.kind in ('body', 'query') and fallback.kind != 'constant':
                    return self.alternatives(value, fallback, call)
            return value
        if name == 'model_dump':
            return self.dump(call, env)
        if name == 'successResponse':
            return self.expr(keyword(call, 'result') or (call.args[0] if call.args else None), env)
        if self.exception_mapper(call, env):
            return Value('error', node=call)
        if name == 'runIdempotentWrite':
            action = next((n for n in call.args if isinstance(n, ast.Lambda)), None)
            if not action:
                raise Unsupported('unresolved transactional callback')
            return self.expr(action.body, env)
        args = [self.expr(arg, env) for arg in call.args]
        kwargs = {k.arg: self.expr(k.value, env) for k in call.keywords}
        if name == 'dict':
            result = Value('object', node=call)
            for arg in args:
                result.merge(arg)
            for kw in call.keywords:
                if kw.arg:
                    result.put(kw.arg, kwargs[kw.arg], kw)
                else:
                    result.merge(kwargs[None])
            return result
        if name in self.functions and (isinstance(call.func, ast.Name) or self.role == 'router'):
            fn = self.functions[name]
            if self.role == 'router':
                self.calls.append(name)
                if not isinstance(call.func, ast.Attribute) or not isinstance(call.func.value, ast.Name):
                    raise Unsupported('dynamic service dispatch')
                token = call.func.value.id
                module = self.imports.get(token, token)
                if module != self.service_module:
                    self.fail('service module', self.service_module, module, call)
                    return Value()
                if name != self.op['service']:
                    self.fail('service entry', self.op['service'], name, call)
            # Only a unary codec returning a value derived from its one input
            # can preserve provenance without evaluating every conversion.
            if (self.role == 'service' and len(args) == 1 and not kwargs and len(fn.args.args) == 1
                    and all(v.kind in ('read', 'auth', 'constant', 'path', 'derived', 'argument')
                            or v.kind in ('query', 'body') and v.key for v in args[0].origins())
                    and self.unary_codec(fn)):
                return self.codec(args[0], name)
            if name in self.stack:
                raise Unsupported('recursive service value link')
            local = {arg.arg: value for arg, value in zip(fn.args.args, args)}
            local.update(kwargs)
            prev = self.role
            self.role = 'service'
            self.stack.append(name)
            try:
                result = self.block(fn.body, local) or Value()
                if prev == 'router':
                    self.service_result = result
                return result
            finally:
                self.stack.pop()
                self.role = prev
        if isinstance(call.func, ast.Attribute) and name in ('strip', 'lower', 'upper', 'copy'):
            value = self.expr(call.func.value, env)
            return value if name == 'copy' else self.codec(value, name)
        if name in ('len', 'sum', 'min', 'max'):
            return Value('derived', node=call)
        if args and name in ('str', 'int', 'float', 'bool', 'dumps', 'loads', 'convertKeysToCamelCase'):
            return self.codec(args[0], name)
        # Keep an unresolved dependency inert until a linked sink needs it.
        return Value('opaque', node=call)

    def codec(self, value, name):
        if value.options:
            return replace(value, options=tuple(self.codec(v, name) for v in value.options))
        if value.kind == 'query' and value.key:
            return replace(value, codecs=(*value.codecs, name))
        return value

    @staticmethod
    def unary_codec(fn):
        dependencies = {fn.args.args[0].arg}

        def depends(expr):
            return any(isinstance(n, ast.Name) and n.id in dependencies for n in ast.walk(expr))

        for n in ast.walk(fn):
            if isinstance(n, ast.Assign) and depends(n.value):
                dependencies.update(t.id for t in n.targets if isinstance(t, ast.Name))
        return any(isinstance(n, ast.Return) and n.value and depends(n.value) for n in ast.walk(fn))

    def alternatives(self, left, right, node):
        """Join each slot once. Never enumerate combinations of execution paths."""
        if left is None or left is right or left.kind == 'error':
            return right
        if right is None or right.kind == 'error':
            return left
        if left.fields or right.fields:
            result = Value(left.kind if left.kind == right.kind else 'object', node=node)
            absent = Value('absent', '<branch omitted>', node)
            for key in sorted(left.fields.keys() | right.fields.keys()):
                a = left.fields.get(key, left if left.kind == 'opaque' else absent)
                b = right.fields.get(key, right if right.kind == 'opaque' else absent)
                value = self.alternatives(a, b, node)
                result.put(key, value, right.sites.get(key) or left.sites[key])
            return result
        seen: dict[tuple, Value] = {}
        for item in (*left.origins(), *right.origins()):
            literal_value = item.node.value if item.kind == 'constant' and isinstance(item.node, ast.Constant) else None
            seen.setdefault((item.kind, item.key, item.edge, item.guard, item.codecs, literal_value), item)
        if len(seen) == 1:
            return next(iter(seen.values()))
        return Value('choice', node=node, options=tuple(seen.values()))

    @staticmethod
    def fork(env):
        # Preserve aliases of mutable records within one arm, never across arms.
        objects = {}

        def clone(value):
            if not value.fields and value.kind not in ('row', 'object', 'body', 'query'):
                return value
            if id(value) not in objects:
                copy = replace(value, sites=value.sites.copy(), fields={})
                objects[id(value)] = copy
                copy.fields.update({k: clone(v) for k, v in value.fields.items()})
            return objects[id(value)]

        return {key: clone(value) for key, value in env.items()}

    def member(self, obj, key, node):
        if obj.kind == 'opaque':
            return obj
        if obj.options:
            result = None
            for branch in obj.options:
                result = self.alternatives(result, self.member(branch, key, node), node)
            return result
        if obj.kind == 'auth':
            return obj
        if key is None:
            return Value('opaque', node=node)
        if key in obj.fields:
            value = obj.fields[key]
            if self.role == 'router' and obj is self.service_result and not value.fields:
                return replace(value, access=node)
            return value
        if obj.kind in ('query', 'body'):
            if obj.kind == 'query':
                self.query_reads.add(key)
            return Value(obj.kind, key, node)
        return Value('unknown', key, node)

    def expr(self, node, env):
        if isinstance(node, ast.Name):
            return env.get(node.id, Value('unknown', node.id, node))
        if isinstance(node, ast.Await):
            return self.expr(node.value, env)
        if isinstance(node, ast.Call):
            return self.call(node, env)
        if isinstance(node, ast.Subscript):
            return self.member(self.expr(node.value, env), literal(node.slice), node)
        if isinstance(node, ast.Attribute):
            return self.member(self.expr(node.value, env), node.attr, node)
        if isinstance(node, ast.Dict):
            result = Value('object', node=node)
            for key, expr in zip(node.keys, node.values):
                value = self.expr(expr, env)
                if key is None:
                    if not value.fields:
                        raise Unsupported('unresolved dictionary spread')
                    result.merge(value)
                else:
                    name = literal(key)
                    if name is None or name in result.fields:
                        raise Unsupported(f'{self.paths[self.role]}:{node.lineno}: dynamic or duplicate dictionary key')
                    self.field_roles[key] = self.role
                    result.put(name, value, key)
            return result
        if isinstance(node, ast.BoolOp):
            value = self.expr(node.values[0], env)
            for part in node.values[1:]:
                if value.kind == 'constant' and isinstance(value.node, ast.Constant):
                    if bool(value.node.value) == isinstance(node.op, ast.Or):
                        break
                    value = self.expr(part, env)
                    continue
                other = self.expr(part, env)
                if isinstance(node.op, ast.Or) and value.kind != 'presence' and (
                        isinstance(part, ast.Constant) and part.value in (None, 0, '')
                        or isinstance(part, (ast.List, ast.Dict)) and not other.fields):
                    continue
                value = self.alternatives(value, other, node)
            return value
        if isinstance(node, ast.IfExp):
            known = self.condition(node.test, env)
            if known is not None:
                return self.expr(node.body if known else node.orelse, env)
            yes, no = self.expr(node.body, env), self.expr(node.orelse, env)
            test = self.expr(node.test, env)
            if test.kind == 'presence' and isinstance(node.orelse, ast.Constant) and node.orelse.value is None:
                return replace(yes, guard=test.key, options=tuple(replace(v, guard=test.key) for v in yes.options))
            if (test.key and test.kind == yes.kind and test.key == yes.key
                    and isinstance(node.orelse, ast.Constant) and node.orelse.value in (None, 0, '')):
                return yes
            if (isinstance(node.test, ast.Compare) and len(node.test.ops) == 1
                    and isinstance(node.test.comparators[0], ast.Constant) and node.test.comparators[0].value is None):
                selected = self.expr(node.test.left, env)
                if isinstance(node.test.ops[0], ast.Is) and no.key == selected.key and yes.kind == 'constant':
                    return no
                if isinstance(node.test.ops[0], ast.IsNot) and yes.key == selected.key and no.kind == 'constant':
                    return yes
            return self.alternatives(yes, no, node)
        if isinstance(node, ast.Compare) and len(node.ops) == 1 and isinstance(node.ops[0], ast.In):
            key = literal(node.left)
            if key and self.expr(node.comparators[0], env).kind == 'body':
                return Value('presence', key, node)
        if isinstance(node, ast.ListComp) and len(node.generators) == 1:
            loop = node.generators[0]
            if isinstance(loop.target, ast.Name):
                value = self.expr(loop.iter, env)
                return self.expr(node.elt, {**env, loop.target.id: value})
        if isinstance(node, ast.DictComp) and len(node.generators) == 1:
            loop = node.generators[0]
            if (isinstance(loop.iter, ast.Call) and isinstance(loop.iter.func, ast.Attribute)
                    and loop.iter.func.attr == 'items' and isinstance(loop.target, ast.Tuple)
                    and isinstance(node.key, ast.Name) and node.key.id == callable_name(loop.target.elts[0])
                    and isinstance(node.value, ast.Call) and node.value.args and isinstance(node.value.args[0], ast.Name)
                    and node.value.args[0].id == callable_name(loop.target.elts[1])):
                return self.expr(loop.iter.func.value, env)
            raise Unsupported('dynamic dictionary comprehension')
        if isinstance(node, (ast.BinOp, ast.NamedExpr, ast.Lambda, ast.GeneratorExp)):
            return Value('opaque', node=node)
        return scalar(node)

    def condition(self, node, env):
        if isinstance(node, ast.Constant):
            return bool(node.value)
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.Not):
            known = self.condition(node.operand, env)
            return not known if known is not None else None
        if isinstance(node, ast.Name):
            value = env.get(node.id)
            if value and value.kind == 'constant' and isinstance(value.node, ast.Constant):
                return bool(value.node.value)
        if isinstance(node, ast.BoolOp):
            any_true = isinstance(node.op, ast.Or)
            conditions = [self.condition(part, env) for part in node.values]
            if any_true in conditions:
                return any_true
            if None not in conditions:
                return not any_true
        # A converter can branch on actual projected columns (e.g. detail vs aggregate row).
        if isinstance(node, ast.Call) and callable_name(node.func) == 'any' and node.args:
            arg = node.args[0]
            if isinstance(arg, ast.GeneratorExp) and isinstance(arg.elt, ast.Compare):
                loop = arg.generators[0]
                obj = self.expr(arg.elt.comparators[0], env)
                if isinstance(loop.iter, ast.Tuple) and obj.kind == 'row':
                    return any(literal(item) in obj.fields for item in loop.iter.elts)
        if isinstance(node, ast.Compare) and isinstance(node.ops[0], ast.In) and literal(node.left):
            obj = self.expr(node.comparators[0], env)
            if obj.kind == 'row':
                return literal(node.left) in obj.fields
        if (isinstance(node, ast.Call) and callable_name(node.func) == 'isinstance' and len(node.args) == 2
                and self.expr(node.args[0], env).kind == 'row'):
            return callable_name(node.args[1]) == 'dict'
        return None

    def block(self, body, env):
        returned, live = self.execute(body, env)
        if returned and live:
            return self.alternatives(returned, Value('absent', '<fallthrough>'), body[-1])
        return returned

    def execute(self, body, env):
        returned = None
        for node in body:
            if isinstance(node, (ast.Assign, ast.AnnAssign)) and node.value:
                value = self.expr(node.value, env)
                targets = node.targets if isinstance(node, ast.Assign) else [node.target]
                for target in targets:
                    if isinstance(target, ast.Name):
                        env[target.id] = value
                    elif isinstance(target, ast.Subscript):
                        obj = self.expr(target.value, env)
                        key = literal(target.slice)
                        if not key:
                            raise Unsupported(f'{self.paths[self.role]}:{target.lineno}: dynamic assignment')
                        self.field_roles[target] = self.role
                        obj.put(key, value, target)
            elif isinstance(node, ast.AugAssign):
                if isinstance(node.target, ast.Name):
                    env[node.target.id] = Value('opaque', node=node)
                elif isinstance(node.target, ast.Subscript):
                    obj = self.expr(node.target.value, env)
                    key = literal(node.target.slice)
                    if not key:
                        raise Unsupported(f'{self.paths[self.role]}:{node.lineno}: dynamic assignment')
                    obj.put(key, Value('opaque', node=node), node.target)
            elif isinstance(node, ast.Expr) and isinstance(node.value, (ast.Await, ast.Call)):
                self.expr(node.value, env)
            elif isinstance(node, ast.Return):
                result = self.expr(node.value, env)
                if self.role == 'service' and len(self.stack) == 1:
                    self.response_site = node
                return self.alternatives(returned, result, node), False
            elif isinstance(node, ast.Raise):
                return returned, False
            elif isinstance(node, ast.If):
                condition = self.condition(node.test, env)
                arms = (node.body, node.orelse) if condition is None else (node.body if condition else node.orelse,)
                live = []
                for arm in arms:
                    state = self.fork(env) if condition is None else env
                    exits, continues = self.execute(arm, state)
                    returned = self.alternatives(returned, exits, node)
                    if continues:
                        live.append(state)
                if not live:
                    return returned, False
                if len(live) == 2:
                    a, b = live
                    absent = Value('absent', '<branch omitted>', node)
                    env.update({key: self.alternatives(a.get(key, absent), b.get(key, absent), node)
                                for key in a.keys() | b.keys()})
                elif live[0] is not env:
                    env.clear()
                    env.update(live[0])
            elif isinstance(node, (ast.With, ast.AsyncWith)):
                result, continues = self.execute(node.body, env)
                returned = self.alternatives(returned, result, node)
                if not continues:
                    return returned, False
            elif isinstance(node, ast.Try):
                arms = [(node.body + node.orelse, None), *((h.body, h.name) for h in node.handlers)]
                live = []
                for statements, error in arms:
                    state = self.fork(env)
                    if error:
                        state[error] = Value('exception', node=node)
                    exits, continues = self.execute(statements, state)
                    if error:
                        state.pop(error, None)
                    returned = self.alternatives(returned, exits, node)
                    if continues:
                        live.append(state)
                if not live:
                    return returned, False
                env.clear()
                env.update(live[0])
                for state in live[1:]:
                    absent = Value('absent', '<branch omitted>', node)
                    env.update({k: self.alternatives(env.get(k, absent), state.get(k, absent), node)
                                for k in env.keys() | state.keys()})
                if node.finalbody:
                    result, continues = self.execute(node.finalbody, env)
                    returned = self.alternatives(returned, result, node)
                    if not continues:
                        return returned, False
            elif isinstance(node, (ast.For, ast.While, ast.Match, ast.AsyncFor)):
                # Unsupported control flow cannot certify a changed local at a sink.
                for target in ast.walk(node):
                    if isinstance(target, ast.Name) and isinstance(target.ctx, ast.Store):
                        env[target.id] = Value('opaque', node=target)
                    if isinstance(target, ast.Return):
                        returned = self.alternatives(returned, Value('opaque', node=target), node)
        return returned, True
