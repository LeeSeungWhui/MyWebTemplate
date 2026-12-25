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
CLOCK = 'CURRENT_TIMESTAMP'
IDENTIFIER = re.compile(r'[a-zA-Z][a-zA-Z0-9_]*')
# Index, constraint and comment calls cannot change which columns a table has.
TABLE_CALLS = {'add_column', 'alter_column', 'batch_alter_table', 'create_table', 'drop_column', 'drop_table',
               'invoke', 'rename_table'}
TABLE_ARGUMENT_CALLS = {'Column', 'PrimaryKeyConstraint', 'UniqueConstraint', 'CheckConstraint',
                        'ForeignKeyConstraint', 'Index'}
EXECUTE_CALLS = {'execute', 'exec_driver_sql'}
SQL_COMMENT = re.compile(r'/\*.*?\*/|--[^\n]*', re.DOTALL)
RAW_DDL = re.compile(r'\b(?:alter|create|drop)\s+(?:(?:foreign|global|local|temp|temporary|unlogged)\s+)*table\b',
                     re.IGNORECASE)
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


def literal_text(node):
    text = literal(node)
    if text is not None:
        return text
    if isinstance(node, ast.BinOp) and isinstance(node.op, ast.Add):
        left, right = literal_text(node.left), literal_text(node.right)
        if left is not None and right is not None:
            return left + right
    if isinstance(node, ast.JoinedStr):
        parts = [literal(value) for value in node.values]
        if all(part is not None for part in parts):
            return ''.join(parts)
    return None


def sql_argument(node):
    if literal(node) is not None:
        return True
    return (isinstance(node, ast.Call) and callable_name(node.func) == 'text' and len(node.args) == 1
            and not node.keywords and literal(node.args[0]) is not None)


def table_arguments(file, call, nodes, adding=False):
    fields = []
    for node in nodes:
        if not isinstance(node, ast.Call) or callable_name(node.func) not in TABLE_ARGUMENT_CALLS:
            raise Unsupported(f'{file}:{call.lineno}: unresolved column')
        if callable_name(node.func) == 'Column':
            fields.append(node)
    if adding and not len(nodes) == len(fields) == 1:
        raise Unsupported(f'{file}:{call.lineno}: unresolved column')
    return fields


def table_calls(file, tree, table):
    """Return the ordered table calls of one upgrade(). Refuse a change that cannot be replayed."""
    upgrades = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'upgrade']
    if len(upgrades) != 1:
        raise Unsupported(f'{file}:1: expected one upgrade function')
    upgrade = upgrades[0]
    if (any(isinstance(n, ast.Return) for n in ast.walk(upgrade))
            or any(isinstance(n, ast.Raise) for n in upgrade.body)):
        raise Unsupported(f'{file}:{upgrade.lineno}: upgrade can stop early')
    if any(isinstance(n, ast.Call) and callable_name(n.func) == 'append_column' for n in ast.walk(tree)):
        node = next(n for n in ast.walk(tree) if isinstance(n, ast.Call) and callable_name(n.func) == 'append_column')
        raise Unsupported(f'{file}:{node.lineno}: append column')
    steps = [n.value for n in upgrade.body if isinstance(n, (ast.Expr, ast.Assign)) and isinstance(n.value, ast.Call)]
    # downgrade() does not describe the current table. Any other code may run during an upgrade.
    nodes = [n for part in tree.body if getattr(part, 'name', '') != 'downgrade' for n in ast.walk(part)]
    notes = [n.value for n in nodes if isinstance(n, ast.Expr)]
    for node in nodes:
        text = literal_text(node)
        if text and (RAW_DDL.search(text) or RAW_DDL.search(SQL_COMMENT.sub(' ', text))) and not any(node is note for note in notes):
            raise Unsupported(f'{file}:{node.lineno}: raw table DDL')
        if not isinstance(node, ast.Call):
            continue
        name = callable_name(node.func)
        if name in EXECUTE_CALLS:
            if not node.args or not sql_argument(node.args[0]):
                raise Unsupported(f'{file}:{node.lineno}: dynamic SQL execution')
            continue
        if name not in TABLE_CALLS:
            continue
        target = literal(node.args[0]) if node.args else None
        if target is None:
            raise Unsupported(f'{file}:{node.lineno}: dynamic migration table')
        if name == 'create_table':
            table_arguments(file, node, node.args[1:])
        if target == table and (name not in ('create_table', 'add_column') or node.keywords
                                or not any(node is step for step in steps)):
            raise Unsupported(f'{file}:{node.lineno}: unsupported table change')
    return upgrade, [n for n in steps if callable_name(n.func) in TABLE_CALLS and literal(n.args[0]) == table]


def schema(files, table, role):
    """Read one metadata Table, or replay create_table and later add_column calls in file order.

    SQLAlchemy/Alembic use lowercase unquoted and preserve mixed case. Returns every column's
    location, and for each file the line that reports a column missing from it.
    """
    columns, anchors, created = {}, {}, False
    for file, tree in files:
        if role == 'migration':
            anchor, calls = table_calls(file, tree, table)
            anchors[file] = anchor.lineno
        else:
            if any(isinstance(n, ast.Call) and callable_name(n.func) == 'append_column' for n in ast.walk(tree)):
                node = next(n for n in ast.walk(tree) if isinstance(n, ast.Call) and callable_name(n.func) == 'append_column')
                raise Unsupported(f'{file}:{node.lineno}: append column')
            calls = [n for n in ast.walk(tree) if isinstance(n, ast.Call) and n.args
                     and callable_name(n.func) == 'Table']
            for call in calls:
                if len(call.args) < 2 or not isinstance(call.args[1], (ast.Name, ast.Attribute)):
                    raise Unsupported(f'{file}:{call.lineno}: unresolved column')
                table_arguments(file, call, call.args[2:])
            calls = [call for call in calls if literal(call.args[0]) == table]
        for call in calls:
            adding = callable_name(call.func) == 'add_column'
            if adding != created:
                raise Unsupported(f'{file}:{call.lineno}: missing or ambiguous table')
            nodes = call.args[1:]
            if role == 'migration':
                fields = table_arguments(file, call, nodes, adding=adding)
            else:
                fields = [n for n in nodes if isinstance(n, ast.Call) and callable_name(n.func) == 'Column']
            for node in fields:
                key = literal(node.args[0]) if node.args else None
                if not key or not IDENTIFIER.fullmatch(key) or key in columns:
                    raise Unsupported(f'{file}:{node.lineno}: dynamic or duplicate column')
                columns[key] = file, node.lineno
            if not adding:
                created = True
                anchors[file] = call.lineno
    if not created:
        raise Unsupported(f'{role}: missing or ambiguous table')
    if not columns or len({camel(c) for c in columns}) != len(columns):
        raise Unsupported(f'{role}: empty or ambiguous physical columns')
    return columns, anchors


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
        return 'read' if self.role == 'projection' else 'write' if self.role in ('write', 'guard', 'clock') else 'predicate'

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
    clocks: dict[str, Edge] = field(default_factory=dict)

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
            # NOW(), CURRENT_TIMESTAMP() and a precision build the same node, with a position or argument.
            if isinstance(value, exp.CurrentTimestamp) and not value.args and not value.meta:
                col = identifier(assignment.this.this)
                stmt.clocks[col] = Edge(col, 'clock', CLOCK, offset + _location(assignment.this, 1), file, stmt.name)
                continue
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
            clock = old.clocks.get(edge.column)
            if clock and edge.direction == 'write':
                audit.error(LINK, 'clock', CLOCK, edge.actual, file, edge.line, clock)
                continue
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
        for column, clock in new.clocks.items():
            if targets['write', column]:
                audit.error(LINK, 'clock', camel(column), CLOCK, file, clock.line, targets['write', column].pop(0))
            elif column not in old.clocks:
                audit.block(file, clock.line, 'unreviewed server clock')
        written = new.clocks.keys() | {edge.column for edge in new.edges if edge.direction == 'write'}
        for column in old.clocks.keys() - written:
            audit.error(LINK, 'clock', CLOCK, '<missing>', file, new.line, old.clocks[column])
        for missing in targets.values():
            for edge in missing:
                audit.error(PROJECTION if edge.role == 'projection' else LINK, edge.role,
                            edge.expected, '<missing>', file, new.line, edge)
    for name in candidate.keys() - original.keys():
        audit.block(file, candidate[name].line, 'unreviewed named SQL statement')
