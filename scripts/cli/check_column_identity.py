"""Run the pinned column-identity release, independent of application dependencies."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
from pathlib import Path

CORE = Path(__file__).resolve().parent / 'column_identity'
RELEASE = 'b7a227f3fb0e861c10777fa2e12ba9afd9f86223299877500c287c6cf66cdc70'
FILES = ('consumers.cjs', 'corpus.py', 'engine.py', 'package-lock.json', 'package.json', 'physical.py',
         'requirements.txt', 'service.py')
SQLGLOT = 'b5de6a833b62bb4ea7527ccf4313c3197b398bf17dd336b044f3930e845777fe'
BABEL = '201724d1415df7749087d9d6e88af50f2bcafe2eb68dfbe9347f49d3361ff426'
CODES = {'pass': 0, 'fail': 1, 'blocked': 2, 'not_run': 0}


def configuration(text, required=True):
    fields = {}
    lines = text.splitlines()
    header = []
    if lines[:1] == ['---'] and '---' in lines[1:]:
        header = lines[1:lines.index('---', 1)]
        for line in header:
            if not line.lstrip().startswith(('column_identity', 'db_naming_sql_dialect:')):
                continue
            key, _, value = line.partition(':')
            if key in fields:
                if key.startswith('column_identity'):
                    raise ValueError('duplicate column identity setting')
                fields[key] = ''
            else:
                fields[key] = value.strip()
    if not required and not any('column_identity' in k for k in fields):
        return None
    if (fields.keys() != {'column_identity_mode', 'column_identity_scope', 'column_identity_sha256', 'db_naming_sql_dialect'}
            or fields['column_identity_mode'] != 'diagnostic' or fields['db_naming_sql_dialect'] != 'postgresql'
            or not re.fullmatch('[a-f0-9]{64}', fields['column_identity_sha256'])
            or not re.fullmatch(r'(?:[a-zA-Z0-9_-]+/)+scope\.json', fields['column_identity_scope'])):
        raise ValueError('missing, invalid or incompatible column identity settings')
    starts = [i for i, line in enumerate(header) if line.startswith('rule_presets:')]
    if len(starts) != 1:
        raise ValueError('missing or duplicate column identity presets')
    offset = starts[0]
    inline = header[offset].partition(':')[2].strip()
    presets = []
    if inline:
        if not re.fullmatch(r'\[[a-z0-9_, -]+\]', inline):
            raise ValueError('invalid column identity presets')
        presets = [part.strip() for part in inline[1:-1].split(',')]
    else:
        for line in header[offset + 1:]:
            if not line.startswith('  - '):
                break
            presets.append(line[4:].strip())
    if (len(set(presets)) != len(presets) or not all(re.fullmatch('[a-z0-9_-]+', p) for p in presets)
            or not {'db-naming-rule-preset', 'fastapi-backend-rule-preset'} <= set(presets)):
        raise ValueError('column identity requires DB naming and FastAPI presets')
    return {'scope': fields['column_identity_scope'], 'sha256': fields['column_identity_sha256']}


def checksum(path):
    if not path.is_file() or path.resolve() != path:
        raise ValueError('missing or noncanonical release dependency')
    return hashlib.sha256(path.read_bytes()).hexdigest()


def digest(base, files):
    lines = (f'{checksum(base / name)}  {name}\n' for name in files)
    return hashlib.sha256(''.join(lines).encode()).hexdigest()


def launch(root, profile, text, mode, dependencies=CORE):
    settings = configuration(text)
    if digest(CORE, FILES) != RELEASE:
        raise ValueError('column identity release or test corpus digest mismatch')
    modules = dependencies / 'sql_parser_vendor'
    sql = sorted(p.relative_to(modules).as_posix() for p in (modules / 'sqlglot').rglob('*.py'))
    if digest(modules, sql) != SQLGLOT or checksum(dependencies / 'node_modules/@babel/parser/lib/index.js') != BABEL:
        raise ValueError('missing or incompatible locked column identity parser')
    if not profile.is_relative_to(root):
        raise ValueError('column identity profile must belong to the repository')
    request = {**settings, 'root': str(root), 'mode': mode, 'profile': profile.relative_to(root).as_posix()}
    try:
        # Isolated interpreter, absolute installed script and locked dependencies only.
        # Neither project modules, .pth startup code nor repository Node hooks are run.
        result = subprocess.run([sys.executable, '-I', '-B', '-S', str(CORE / 'engine.py'), str(dependencies)],
                                input=json.dumps(request), capture_output=True, encoding='utf-8', cwd=CORE,
                                env={k: os.environ[k] for k in ('PATH', 'TMPDIR', 'LANG', 'LC_ALL') if k in os.environ},
                                timeout=90, check=False)
        if result.returncode:
            raise ValueError('isolated column identity engine failed')
        report = json.loads(result.stdout)
    except (subprocess.TimeoutExpired, json.JSONDecodeError) as exc:
        raise ValueError('incomplete column identity execution') from exc
    if report.get('status') not in CODES or report.get('version') != '1.0.0':
        raise ValueError('incompatible column identity result')
    report.update(release_sha256=RELEASE, parsers={'sqlglot': '30.23.0', '@babel/parser': '7.29.7'})
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--profile', type=Path)
    modes = parser.add_mutually_exclusive_group(required=True)
    for mode in ('all', 'changed', 'self-test'):
        modes.add_argument('--' + mode, action='store_const', const=mode, dest='mode')
    args = parser.parse_args()
    report: dict
    try:
        root = args.root.resolve()
        profile = (args.profile or root / 'docs/hwi-work-profile.md').resolve()
        if not profile.is_relative_to(root):
            raise ValueError('external column identity profile')
        report = launch(root, profile, profile.read_text(encoding='utf-8'), args.mode)
    except (OSError, UnicodeError):
        report = {'status': 'blocked', 'blocked': ['missing or unreadable column identity input']}
    except ValueError as exc:
        report = {'status': 'blocked', 'blocked': [str(exc)]}
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return CODES[report['status']]


if __name__ == '__main__':
    sys.exit(main())
