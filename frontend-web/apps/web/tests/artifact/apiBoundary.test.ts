/**
 * 파일명: tests/artifact/apiBoundary.test.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 파사드 전용 업무 호출, 전송·캐시 접근 경계, 레이어 방향 검증
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type ESTree, parseSync, Visitor } from 'rolldown/utils';
import { expect, test } from 'vitest';

const sourceRoot = fileURLToPath(new URL('../../src/', import.meta.url));

const apiFacadePath = join(sourceRoot, 'api/index.ts');
const apiClientPath = join(sourceRoot, 'lib/api/client.ts');
const bffRoutesPath = join(sourceRoot, 'server/bffRoutes.server.ts');

const sourceFileList = readdirSync(sourceRoot, { recursive: true, withFileTypes: true })
  .filter(
    (file) =>
      file.isFile() &&
      /\.[cm]?[jt]sx?$/.test(file.name) &&
      !/\.d\.[cm]?ts$/.test(file.name) &&
      file.name !== 'routeTree.gen.ts',
  )
  .map((file) => join(file.parentPath, file.name))
  .sort();

/** 실행 중에 react-query를 쓰는 파일과 이름. 나머지 파일은 타입만 가져옴 */
const RUNTIME_QUERY_IMPORT_MAP: Record<string, string[]> = {
  'api/index.ts': ['useMutation', 'useQuery'],
  'lib/api/extractApiError.ts': ['CancelledError'],
  'lib/ui/NotificationHost.tsx': ['useIsMutating'],
  'router.tsx': ['MutationCache', 'QueryCache', 'QueryClient'],
  'routes/__root.tsx': ['QueryClientProvider'],
};
/** 요청별 Query 저장소를 만들고 공급하는 두 파일만 화면 확장자에서 직접 접근 */
const QUERY_CLIENT_OWNER_LIST = ['router.tsx', 'routes/__root.tsx'];
const RAW_QUERY_LIST = [
  'ensureQueryData',
  'ensureInfiniteQueryData',
  'fetchQuery',
  'fetchInfiniteQuery',
  'prefetchQuery',
  'prefetchInfiniteQuery',
];

/** @description 연산 모듈과 소비자에 같은 파서 적용 */
function readProgram(path: string): ESTree.Program {
  const ast = parseSync(path, readFileSync(path, 'utf8'));
  expect(ast.errors, relative(sourceRoot, path)).toHaveLength(0);
  return ast.program;
}

/** @description 계산이나 전개 없이 작성한 직접 속성만 조회 */
function propertyValue(object: ESTree.ObjectExpression, name: string) {
  for (const property of object.properties) {
    if (
      property.type === 'Property' &&
      !property.computed &&
      property.key.type === 'Identifier' &&
      property.key.name === name
    )
      return property.value;
  }
}

/** @description 복사본이나 별칭이 아닌 직접 Object.freeze 호출의 인자만 조회 */
function frozenArgument(init: ESTree.Expression | null | undefined) {
  if (init?.type !== 'CallExpression' || init.arguments.length !== 1 || init.optional) return;
  const { callee } = init;
  if (
    callee.type !== 'MemberExpression' ||
    callee.computed ||
    callee.optional ||
    callee.object.type !== 'Identifier' ||
    callee.object.name !== 'Object' ||
    callee.property.type !== 'Identifier' ||
    callee.property.name !== 'freeze'
  )
    return;
  return init.arguments[0];
}

/** @description 이름 붙인 고정 상수에 방식·경로·공개 범위와 방식별 선택 사실만 있는지 확인 */
function operationMethod(init: ESTree.Expression | null) {
  const descriptor = frozenArgument(init);
  if (descriptor?.type !== 'ObjectExpression') return;
  const method = propertyValue(descriptor, 'method');
  const path = propertyValue(descriptor, 'path');
  const access = propertyValue(descriptor, 'access');
  if (method?.type !== 'Literal' || (method.value !== 'GET' && method.value !== 'POST')) return;
  if (path?.type !== 'Literal' || typeof path.value !== 'string' || !path.value.startsWith('/')) return;
  if (access?.type !== 'Literal' || !['session', 'public', 'user'].includes(String(access.value))) return;
  let factCount = 3;
  const query = propertyValue(descriptor, 'query');
  if (query) {
    const list = query.type === 'CallExpression' ? frozenArgument(query) : undefined;
    if (method.value !== 'GET' || list?.type !== 'ArrayExpression') return;
    if (!list.elements.every((item) => item?.type === 'Literal' && typeof item.value === 'string')) return;
    factCount += 1;
  }
  for (const name of ['idempotent', 'bodyless']) {
    const flag = propertyValue(descriptor, name);
    if (!flag) continue;
    if (method.value !== 'POST' || flag.type !== 'Literal' || flag.value !== true) return;
    factCount += 1;
  }
  if (descriptor.properties.length === factCount) return method.value;
}

/** @description 모듈 경로와 원래 이름으로 선언 신원을 구분하고 하단 export와 일대일 대조 */
function readOperations(path: string, declarations: Map<string, string>): void {
  const source = relative(sourceRoot, path);
  const { body } = readProgram(path);
  const last = body.at(-1);
  if (last?.type !== 'ExportNamedDeclaration' || last.source || last.declaration || last.exportKind === 'type')
    throw new Error(`${source}: expected a final named export`);
  const names: string[] = [];
  for (const statement of body.slice(0, -1)) {
    if (statement.type !== 'VariableDeclaration' || statement.kind !== 'const')
      throw new Error(`${source}: only operation constants are allowed`);
    for (const { id, init } of statement.declarations) {
      const method = operationMethod(init);
      if (id.type !== 'Identifier' || !method || id.name === 'Object')
        throw new Error(`${source}: expected a static frozen GET/POST operation at ${id.start}`);
      names.push(id.name);
      declarations.set(`${source}#${id.name}`, method);
    }
  }
  const exports = last.specifiers.map(({ local, exported, exportKind }) => {
    if (
      exportKind === 'type' ||
      local.type !== 'Identifier' ||
      exported.type !== 'Identifier' ||
      local.name !== exported.name
    )
      throw new Error(`${source}: operation exports cannot be aliased`);
    return local.name;
  });
  expect(exports.sort(), source).toEqual(names.sort());
}

/** @description 실제 비공개 등록 배열이 가져온 선언만 호출 권한으로 인정 */
function readPolicy(program: ESTree.Program, imports: Map<string, string>): string[] {
  for (const statement of program.body) {
    if (
      statement.type === 'ExportNamedDeclaration' &&
      statement.specifiers.some(({ local }) => local.type === 'Identifier' && local.name === 'OPERATION_POLICIES')
    )
      throw new Error('OPERATION_POLICIES must remain private');
  }
  const declarations = program.body.flatMap((statement) =>
    statement.type === 'VariableDeclaration' && statement.kind === 'const' ? statement.declarations : [],
  );
  const policies = declarations.filter(({ id }) => id.type === 'Identifier' && id.name === 'OPERATION_POLICIES');
  expect(policies).toHaveLength(1);
  const list = policies[0].init;
  if (
    list?.type !== 'TSAsExpression' ||
    list.expression.type !== 'ArrayExpression' ||
    list.typeAnnotation.type !== 'TSTypeReference' ||
    list.typeAnnotation.typeName.type !== 'Identifier' ||
    list.typeAnnotation.typeName.name !== 'const'
  )
    throw new Error('Expected OPERATION_POLICIES = [...] as const');
  return list.expression.elements.map((row, index) => {
    if (
      row?.type !== 'ObjectExpression' ||
      row.properties.length !== 3 ||
      propertyValue(row, 'input')?.type !== 'Identifier' ||
      propertyValue(row, 'accept')?.type !== 'Identifier'
    )
      throw new Error(`OPERATION_POLICIES[${index}]: expected a direct policy row`);
    const operation = propertyValue(row, 'operation');
    const identity = operation?.type === 'Identifier' && imports.get(operation.name);
    if (!identity) throw new Error(`OPERATION_POLICIES[${index}]: expected a named operation import`);
    return identity;
  });
}

/** @description 승인된 Api 네임스페이스 멤버 호출 여부 */
function facadeMemberName(node: ESTree.CallExpression): string | undefined {
  const callee = node.callee;
  if (callee.type !== 'MemberExpression' || callee.computed) return undefined;
  if (callee.object.type !== 'Identifier' || callee.object.name !== 'Api') return undefined;
  if (callee.property.type !== 'Identifier') return undefined;
  return ['loadData', 'useGet', 'usePost'].includes(callee.property.name) ? callee.property.name : undefined;
}

/** @description 객체 인자의 client 재정의 속성 탐색 */
function findClientOverride(
  argument: ESTree.Node | undefined,
): ESTree.ObjectExpression['properties'][number] | undefined {
  if (argument?.type !== 'ObjectExpression') return undefined;
  for (const property of argument.properties) {
    if (property.type !== 'Property' || property.computed) continue;
    if (property.key.type === 'Identifier' && property.key.name === 'client') return property;
    if (property.key.type === 'Literal' && property.key.value === 'client') return property;
  }
  return undefined;
}

/** @description API 클라이언트와 직접 조회 접근을 해당 경계에만 허용 */
function checkAccess(source: string, name: string, errors: string[]): void {
  if (name === 'apiClient' && !source.startsWith('lib/api/') && source !== 'router.tsx') {
    errors.push(`${source}: access apiClient only inside lib/api or the router`);
  }
  if (RAW_QUERY_LIST.includes(name) && source !== 'api/index.ts') {
    errors.push(`${source}: keep ${name} inside the approved API facade`);
  }
  if (name === 'queryClient' && source.endsWith('.tsx') && !QUERY_CLIENT_OWNER_LIST.includes(source)) {
    errors.push(`${source}: change cached values through the feature cache module`);
  }
}

/** @description 직접 호출과 구조 분해를 포함한 Core 파사드 경계 검사 */
test('Core operations require direct named references and all business calls stay inside Api', () => {
  const errors: string[] = [];

  let facadeArgumentCount = 0;
  const declarations = new Map<string, string>();
  const registered: string[] = [];
  const isOperationModule = (path: string) => /^features\/.+Operations\.ts$/.test(relative(sourceRoot, path));
  for (const path of sourceFileList) if (isOperationModule(path)) readOperations(path, declarations);
  for (const path of sourceFileList) {
    if (isOperationModule(path)) continue;
    const source = relative(sourceRoot, path);
    const program = readProgram(path);
    const operations = new Map<string, string>();
    const facadeNames = new Set<string>();

    for (const statement of program.body) {
      if (statement.type !== 'ImportDeclaration' || statement.importKind === 'type') continue;
      const moduleName = statement.source.value;
      const target = moduleName.startsWith('@/')
        ? resolve(sourceRoot, moduleName.slice(2))
        : resolve(path, '..', moduleName);
      if (target === apiFacadePath || `${target}/index.ts` === apiFacadePath || `${target}.ts` === apiFacadePath) {
        for (const specifier of statement.specifiers) {
          if (specifier.type !== 'ImportNamespaceSpecifier' || specifier.local.name !== 'Api') {
            errors.push(`${source}: the API facade must be imported as \`import * as Api\``);
            continue;
          }
          facadeNames.add(specifier.local.name);
        }
        continue;
      }

      if (statement.source.value === '@tanstack/react-query') {
        for (const specifier of statement.specifiers) {
          if (specifier.type === 'ImportSpecifier' && specifier.importKind === 'type') continue;
          const imported =
            specifier.type === 'ImportSpecifier' && specifier.imported.type === 'Identifier'
              ? specifier.imported.name
              : '*';
          if (!RUNTIME_QUERY_IMPORT_MAP[source]?.includes(imported)) {
            errors.push(`${source}: use Api.useGet/Api.usePost or the feature cache module instead of raw ${imported}`);
          }
        }
      }
      const operationPath = target.endsWith('.ts') ? target : `${target}.ts`;
      // 허용 경로 도출은 작업 모듈 전체를 읽으므로 이름을 고르지 않는다.
      if (isOperationModule(operationPath) && path !== bffRoutesPath) {
        for (const binding of statement.specifiers) {
          if (
            binding.type !== 'ImportSpecifier' ||
            binding.imported.type !== 'Identifier' ||
            binding.imported.name !== binding.local.name
          ) {
            errors.push(`${source}: operation imports must be named and unaliased`);
            continue;
          }
          if (binding.importKind === 'type') continue;
          const identity = `${relative(sourceRoot, operationPath)}#${binding.local.name}`;
          if (!declarations.has(identity)) errors.push(`${source}: unresolved operation ${identity}`);
          operations.set(binding.local.name, identity);
        }
      }
      if (path !== apiFacadePath && target === apiClientPath) {
        for (const binding of statement.specifiers) {
          if (
            binding.type === 'ImportSpecifier' &&
            binding.imported.type === 'Identifier' &&
            binding.imported.name === 'sendRequest'
          )
            errors.push(`${source}: direct transport import`);
        }
      }
    }

    if (path === apiFacadePath) registered.push(...readPolicy(program, operations));

    // 소비자 모듈의 중첩 범위에서도 가져온 연산의 이름을 다시 선언하지 않는다.
    function checkBinding(
      binding: ESTree.BindingPattern | ESTree.ParamPattern | ESTree.BindingRestElement | null,
    ): void {
      if (!binding) return;
      switch (binding.type) {
        case 'Identifier':
          if (operations.has(binding.name) || facadeNames.has(binding.name))
            errors.push(`${source}: local binding shadows ${binding.name} at ${binding.start}`);
          break;
        case 'ObjectPattern':
          for (const prop of binding.properties) checkBinding(prop.type === 'Property' ? prop.value : prop.argument);
          break;
        case 'ArrayPattern':
          binding.elements.forEach(checkBinding);
          break;
        case 'AssignmentPattern':
          checkBinding(binding.left);
          break;
        case 'RestElement':
          checkBinding(binding.argument);
          break;
        case 'TSParameterProperty':
          checkBinding(binding.parameter);
          break;
      }
    }

    function checkFunction(node: ESTree.Function | ESTree.ArrowFunctionExpression): void {
      checkBinding(node.id);
      node.params.forEach(checkBinding);
    }

    const visitor = new Visitor({
      ArrowFunctionExpression: checkFunction,
      FunctionDeclaration: checkFunction,
      FunctionExpression: checkFunction,
      ClassDeclaration: (node) => checkBinding(node.id),
      ClassExpression: (node) => checkBinding(node.id),
      TSEnumDeclaration: (node) => checkBinding(node.id),
      TSImportEqualsDeclaration: (node) => checkBinding(node.id),
      TSModuleDeclaration(node) {
        if (!node.global && node.id.type === 'Identifier') checkBinding(node.id);
      },
      CatchClause: (node) => checkBinding(node.param),
      CallExpression(node) {
        const facadeMethod = facadeMemberName(node);
        if (facadeMethod) {
          const argument = node.arguments[facadeMethod === 'loadData' ? 1 : 0];
          const operation = argument?.type === 'Identifier' && operations.get(argument.name);
          if (!facadeNames.has('Api') || !operation) errors.push(`${source}: use a directly imported operation`);
          else if (declarations.get(operation) !== (facadeMethod === 'usePost' ? 'POST' : 'GET'))
            errors.push(`${source}: wrong method for ${operation} in Api.${facadeMethod}`);
          facadeArgumentCount += 1;
          for (const argument of node.arguments.slice(1)) {
            if (findClientOverride(argument)) {
              errors.push(`${source}: ${facadeMethod} callers must not override the injected client`);
            }
          }
        }
      },
      ObjectPattern(node) {
        for (const property of node.properties) {
          if (property.type !== 'Property') continue;
          if (!property.computed && property.key.type === 'Identifier') checkAccess(source, property.key.name, errors);
          if (property.key.type === 'Literal' && typeof property.key.value === 'string')
            checkAccess(source, property.key.value, errors);
        }
      },
      MemberExpression(node) {
        if (node.property.type === 'Literal' && typeof node.property.value === 'string')
          checkAccess(source, node.property.value, errors);
        if (node.computed || node.property.type !== 'Identifier') return;
        checkAccess(source, node.property.name, errors);
        if (node.object.type === 'Identifier' && facadeNames.has(node.object.name)) {
          if (!['loadData', 'useGet', 'usePost'].includes(node.property.name)) {
            errors.push(`${source}: the API facade exposes only loadData, useGet and usePost`);
          }
        }
      },
      VariableDeclarator(node) {
        checkBinding(node.id);
        if (node.id.type === 'ObjectPattern' && node.init?.type === 'Identifier' && facadeNames.has(node.init.name)) {
          errors.push(`${source}: do not destructure the Api namespace`);
        }
      },
    });
    visitor.visit(program);
  }
  expect(errors).toEqual([]);
  expect(registered.sort(), 'OPERATION_POLICIES must register each exact declaration once').toEqual(
    [...declarations.keys()].sort(),
  );
  expect(facadeArgumentCount).toBeGreaterThan(0);
});

/** 각 레이어가 타입까지 포함해 가져올 수 있는 src 레이어. 라우트와 앱 진입 파일은 어느 레이어도 가져오지 않음 */
const LAYER_IMPORT_MAP: Record<string, string[]> = {
  lib: ['lib'],
  feature: ['lib', 'feature'],
  api: ['lib', 'feature', 'api'],
  view: ['lib', 'feature', 'api', 'view'],
  server: ['lib', 'server'],
};
/** 서버 본문을 브라우저 번들에서 빼는 createIsomorphicFn 파일의 두 간선 */
const ISOMORPHIC_EDGE_LIST = [
  'api/transport.ts -> server/bffTransport.server.ts',
  'lib/theme.ts -> server/theme.server.ts',
];

/** @description 업무 폴더를 파사드 아래의 모듈과 파사드 위의 화면으로 나눈 소속 레이어 */
function readLayer(source: string): string {
  const root = source.split('/')[0];
  if (root === 'features') return source.endsWith('.tsx') ? 'view' : 'feature';
  return ['lib', 'api', 'server', 'routes'].includes(root) ? root : 'app';
}

test('source layers import in one direction, including type-only imports', () => {
  const errors: string[] = [];
  const isomorphicEdges = new Set<string>();
  for (const path of sourceFileList) {
    const source = relative(sourceRoot, path);
    const layer = readLayer(source);
    const checkImport = (moduleName: string): void => {
      if (!/^(?:@\/|\.)/.test(moduleName)) return;
      const target = relative(
        sourceRoot,
        moduleName.startsWith('@/') ? resolve(sourceRoot, moduleName.slice(2)) : resolve(path, '..', moduleName),
      );
      if (target.startsWith('..')) return;
      const edge = `${source} -> ${target}`;
      const targetLayer = readLayer(target);
      if (ISOMORPHIC_EDGE_LIST.includes(edge)) isomorphicEdges.add(edge);
      else if (layer === 'server' && /^features\/[^/]+\/[^/]+Operations\.ts$/.test(target)) return;
      else if (layer in LAYER_IMPORT_MAP && !LAYER_IMPORT_MAP[layer].includes(targetLayer)) errors.push(edge);
      else if (targetLayer === 'api' && layer !== 'api' && source !== 'router.tsx' && target !== 'api/index.ts')
        errors.push(edge);
    };
    const visitor = new Visitor({
      ImportDeclaration: (node) => checkImport(node.source.value),
      ExportAllDeclaration: (node) => checkImport(node.source.value),
      ExportNamedDeclaration: (node) => node.source && checkImport(node.source.value),
      ImportExpression: (node) => {
        if (node.source.type === 'Literal' && typeof node.source.value === 'string') checkImport(node.source.value);
        else errors.push(`${source}: computed import`);
      },
      TSImportType: (node) => checkImport(node.source.value),
    });
    visitor.visit(readProgram(path));
  }
  expect(errors).toEqual([]);
  expect([...isomorphicEdges].sort()).toEqual(ISOMORPHIC_EDGE_LIST);
});
