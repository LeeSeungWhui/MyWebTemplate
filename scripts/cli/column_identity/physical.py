"""Recover physical keys from named PostgreSQL statements, not from candidate aliases."""
from __future__ import annotations

import ast
import re
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from itertools import pairwise

import sqlglot
from sqlglot import exp
from sqlglot.errors import SqlglotError

PROJECTION = 'DB-NAME-005'
LINK = 'DB-NAME-006'
API = 'FASTAPI-BE-046'
IDENTIFIER = re.compile(r'[a-zA-Z][a-zA-Z0-9_]*')
HEADER = re.compile(r'^[ \t]*--[ \t]+name:[ \t]*([A-Za-z_]\w*(?:\.\w+)*)[ \t]*$', re.MULTILINE)


class Unsupported(ValueError):
    """Never include parser messages, SQL, literals, or source fragments in this exception."""


def camel(column):
    first, *rest = column.lower().split('_')
    return first + ''.join(part.capitalize() for part in rest)


def identifier(node):
    if not isinstance(node, exp.Identifier) or not IDENTIFIER.fullmatch(node.name):
        raise Unsupported('unsupported physical identifier')
    return node.name if node.quoted else node.name.lower()


def callable_name(node):
    return node.attr if isinstance(node, ast.Attribute) else node.id if isinstance(node, ast.Name) else ''


def literal(node):
    if isinstance(node, ast.Constant) and isinstance(node.value, str):
        return node.value
    return None


def schema(tree, table, role):
    """SQLAlchemy/Alembic use lowercase unquoted and preserve mixed case."""
    constructors = {'metadata': 'Table', 'migration': 'create_table'}
    matches = [n for n in ast.walk(tree) if isinstance(n, ast.Call) and n.args
               and callable_name(n.func) == constructors[role] and literal(n.args[0]) == table]
    if len(matches) != 1:
        raise Unsupported(f'{role}: missing or ambiguous table')
    columns = {}
    for node in matches[0].args[1:]:
        if not isinstance(node, ast.Call) or callable_name(node.func) != 'Column':
            continue
        key = literal(node.args[0]) if node.args else None
        if not key or not IDENTIFIER.fullmatch(key) or key in columns:
            raise Unsupported(f'{role}:{node.lineno}: dynamic or duplicate column')
        columns[key] = node.lineno
    if not columns or len({camel(c) for c in columns}) != len(columns):
        raise Unsupported(f'{role}: empty or ambiguous physical columns')
    return columns


@dataclass(frozen=True)
class Edge:
    column: str
    role: str
    actual: str
    line: int
    source: str
    statement: str

    @property
    def expected(self):
        key = camel(self.column)
        return 'set' + key[:1].upper() + key[1:] if self.role == 'guard' else key

    @property
    def direction(self):
        return 'read' if self.role == 'projection' else 'write' if self.role in ('write', 'guard') else 'predicate'

    @property
    def origin(self):
        return f'{self.source}:{self.line}'


@dataclass
class Statement:
    name: str
    kind: str
    line: int
    edges: list[Edge] = field(default_factory=list)
    derived: set[str] = field(default_factory=set)
    controls: dict[str, int] = field(default_factory=dict)
    inverted: set[str] = field(default_factory=set)

    def of(self, *roles):
        return [edge for edge in self.edges if edge.role in roles]


def statements(text, file, table, columns):
    headers = list(HEADER.finditer(text))
    if not headers or text[:headers[0].start()].strip():
        raise Unsupported(f'{file}:1: expected named SQL statements')
    result = {}
    for index, match in enumerate(headers):
        end = headers[index + 1].start() if index + 1 < len(headers) else len(text)
        sql = text[match.end():end]
        offset = text.count('\n', 0, match.start())
        name = match[1]
        if name in result:
            raise Unsupported(f'{file}:{offset + 1}: duplicate SQL statement')
        try:
            parsed = sqlglot.parse(sql, read='postgres')
            # SQLGlot preserves a trailing comment attached to the terminator
            # as a separate Semicolon. Never drop a second SQL statement.
            if len(parsed) == 2 and isinstance(parsed[1], exp.Semicolon) and parsed[1].comments:
                parsed.pop()
            if len(parsed) != 1 or not isinstance(parsed[0], (exp.Select, exp.Insert, exp.Update, exp.Delete)):
                raise Unsupported('unsupported or multiple statements')
            stmt = Statement(name, parsed[0].key, offset + 1)
            _extract(parsed[0], sql, stmt, file, offset, table, columns)
        except SqlglotError as exc:
            raise Unsupported(f'{file}:{offset + 1}: PostgreSQL parse failure') from exc
        except Unsupported as exc:
            raise Unsupported(f'{file}:{offset + 1}: {exc}') from exc
        result[name] = stmt
    return result


def _extract(tree, sql, stmt, file, offset, table, columns):
    tables = list(tree.find_all(exp.Table))
    if not tables:
        # A statement reporting affected rows has no physical value to follow.
        if not isinstance(tree, exp.Select) or any(tree.find_all(exp.Column, exp.Star, exp.Placeholder)):
            raise Unsupported('no physical table')
        return
    if len(tables) != 1 or tree.find(exp.Subquery, exp.CTE, exp.Join) or len(list(tree.find_all(exp.Select))) > 1:
        raise Unsupported('ambiguous relation or subquery')
    target = tables[0]
    if identifier(target.this) != table or target.catalog or target.db:
        raise Unsupported('statement does not target the physical owner')
    alias = target.args.get('alias')
    qualifier = identifier(alias.this) if alias else table
    for column in tree.find_all(exp.Column):
        if column.table and identifier(column.args['table']) != qualifier:
            raise Unsupported('unknown table qualifier')
        if identifier(column.this) not in columns:
            raise Unsupported('unresolved physical column')
    # Placeholder nodes do not carry positions in this parser. Take locations from
    # dialect tokens; casts, comments and quoted values do not produce bind tokens.
    positions = defaultdict(list)
    tokens = sqlglot.tokenize(sql, read='postgres')
    for before, token in pairwise(tokens):
        if before.token_type == sqlglot.TokenType.COLON:
            positions[token.text].append(offset + token.line)
    placeholders = tree.find_all(exp.Placeholder)
    if Counter(n.name for n in placeholders) != Counter({key: len(lines) for key, lines in positions.items()}):
        raise Unsupported('unsupported placeholder')
    stmt.controls.update({name: lines[0] for name, lines in positions.items()})

    def emit(column, role, node):
        col = identifier(column.this if isinstance(column, exp.Column) else column)
        if col not in columns:
            raise Unsupported('unknown DML column')
        if isinstance(node, exp.Placeholder):
            key = node.name
            line = min(positions[key], key=lambda n: abs(n - (offset + _location(column, 1))))
            stmt.controls.pop(key, None)
        else:
            key = identifier(node)
            line = offset + _location(node, 1)
        stmt.edges.append(Edge(col, role, key, line, file, stmt.name))

    returning = tree.args.get('returning')
    projections = tree.expressions if isinstance(tree, exp.Select) else returning.expressions if returning else []
    for item in projections:
        expr = item.this if isinstance(item, exp.Alias) else item
        if expr.find(exp.AggFunc):
            if isinstance(item, exp.Alias):
                stmt.derived.add(identifier(item.args['alias']))
            continue
        refs = list(expr.find_all(exp.Column))
        if not refs or len({identifier(c.this) for c in refs}) != 1 or expr.find(exp.Star):
            raise Unsupported('ambiguous projection')
        if any(not isinstance(n, (exp.Column, exp.Identifier, exp.Paren, exp.Cast, exp.DataType, exp.Literal,
                                  exp.Null, exp.Boolean, exp.Lower, exp.Upper, exp.Coalesce, exp.Nullif, exp.Trim))
               for n in expr.walk()):
            raise Unsupported('unsupported projection expression')
        if isinstance(item, exp.Alias):
            emit(refs[0], 'projection', item.args['alias'])
        elif isinstance(expr, exp.Column):
            emit(expr, 'projection', expr.this)
        else:
            raise Unsupported('unaliased expression')

    def write(column, value):
        while isinstance(value, (exp.Cast, exp.Paren)):
            value = value.this
        if not isinstance(value, exp.Placeholder):
            raise Unsupported('expected one direct write bind')
        emit(column, 'write', value)

    if isinstance(tree, exp.Insert):
        if not isinstance(tree.this, exp.Schema) or not isinstance(tree.expression, exp.Values) or tree.args.get('conflict'):
            raise Unsupported('expected explicit INSERT columns and VALUES')
        names = tree.this.expressions
        for row in tree.expression.expressions:
            if len(names) != len(row.expressions) or not names:
                raise Unsupported('INSERT arity mismatch')
            for column, value in zip(names, row.expressions, strict=True):
                write(column, value)
    if isinstance(tree, exp.Update):
        for assignment in tree.expressions:
            if not isinstance(assignment, exp.EQ) or not isinstance(assignment.this, exp.Column):
                raise Unsupported('unsupported SET target')
            value = assignment.expression
            if isinstance(value, exp.Case):
                arms = value.args['ifs']
                default = value.args.get('default')
                if (len(arms) != 1 or not isinstance(arms[0].this, exp.Placeholder)
                        or not isinstance(default, exp.Column)):
                    raise Unsupported('unsupported CASE presence guard')
                if value.this is not None:
                    if not isinstance(value.this, exp.Boolean):
                        raise Unsupported('unsupported CASE discriminator')
                    if not value.this.this:
                        stmt.inverted.add(identifier(assignment.this.this))
                emit(assignment.this, 'guard', arms[0].this)
                if identifier(default.this) != identifier(assignment.this.this):
                    emit(assignment.this, 'retained', default.this)
                value = arms[0].args['true']
            write(assignment.this, value)
    where = tree.args.get('where')
    if where:
        for predicate in where.find_all(exp.Predicate):
            refs = list(predicate.find_all(exp.Column))
            binds = list(predicate.find_all(exp.Placeholder))
            if not refs or not binds:
                continue
            # A search term shared by multiple columns is a derived filter.
            if isinstance(predicate, (exp.Like, exp.ILike)) and len({
                    c.name for like in where.find_all(exp.Like, exp.ILike)
                    if any(b.name == binds[0].name for b in like.find_all(exp.Placeholder))
                    for c in like.find_all(exp.Column)}) > 1:
                continue
            if len(refs) != 1 or len(binds) != 1:
                raise Unsupported('ambiguous predicate')
            emit(refs[0], 'predicate', binds[0])


def _location(node, default):
    return next((n.meta['line'] for n in node.walk() if 'line' in n.meta), default)


def compare(audit, original, candidate, file):
    """A candidate cannot reduce the reviewed set, even by removing every use."""
    for name, old in original.items():
        new = candidate.get(name)
        if not new or old.kind != new.kind:
            audit.error(API, 'statement', old.kind, new.kind if new else '<missing>', file,
                        new.line if new else 1, statement=name, origin=f'{audit.authority_sql}:{old.line}')
            continue
        targets = defaultdict(list)
        for edge in old.edges:
            targets[edge.role, edge.column].append(edge)
        for edge in new.edges:
            bucket = targets[edge.role, edge.column]
            source = bucket.pop(0) if bucket else edge
            if edge.role == 'retained':
                target = next((e for e in old.of('write') if e.column == edge.column), None)
                audit.error(LINK, 'CASE ELSE', edge.column, edge.actual, file, edge.line, target, statement=name)
            elif source is edge:
                audit.block(file, edge.line, 'unreviewed SQL edge')
            if edge.role == 'guard' and edge.column in new.inverted:
                audit.error(LINK, 'CASE guard', 'presence', 'inverted', file, edge.line, source)
            if edge.role != 'retained' and edge.expected != edge.actual:
                rule = PROJECTION if edge.role == 'projection' else LINK
                audit.error(rule, edge.role, edge.expected, edge.actual, file, edge.line, source)
        for missing in targets.values():
            for edge in missing:
                audit.error(PROJECTION if edge.role == 'projection' else LINK, edge.role,
                            edge.expected, '<missing>', file, new.line, edge)
    for name in candidate.keys() - original.keys():
        audit.block(file, candidate[name].line, 'unreviewed named SQL statement')
