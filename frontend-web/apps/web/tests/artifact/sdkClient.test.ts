/**
 * 파일명: tests/artifact/sdkClient.test.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 생성 SDK 호출의 승인된 파사드 인자와 명시적 클라이언트 전달 검사
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type ESTree, parseSync, Visitor } from 'rolldown/utils';
import { expect, test } from 'vitest';

const sourceRoot = fileURLToPath(new URL('../../src/', import.meta.url));
const generatedRoot = join(sourceRoot, 'lib/api/generated');
const apiFacadePath = join(sourceRoot, 'lib/api/index.ts');
const apiClientPath = join(sourceRoot, 'lib/api/client.ts');
const QUERY_HOOK_LIST = ['useQuery', 'useSuspenseQuery', 'useMutation', 'useInfiniteQuery'];
const RAW_QUERY_LIST = ['ensureQueryData', 'ensureInfiniteQueryData'];

/** @description import 선언 파일 기준으로 생성 SDK 경계 식별 */
function generatedImport(file: string, specifier: string): string | undefined {
  const fromGenerated = relative(generatedRoot, resolve(file, '..', specifier));
  if (specifier.startsWith('.') && fromGenerated !== '..' && !fromGenerated.startsWith('../')) {
    return fromGenerated;
  }
  return undefined;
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

/** @description 생성 SDK·조회 팩토리·파사드 경계를 넘는 Core 호출 검사 */
test('Core SDK calls stay inside the facade with an injected client and no raw query cache access', () => {
  const errors: string[] = [];
  let sdkCallCount = 0;
  let facadeArgumentCount = 0;
  const files = readdirSync(sourceRoot, { recursive: true, withFileTypes: true });
  for (const file of files) {
    if (!file.isFile() || !/\.[cm]?[jt]sx?$/.test(file.name) || file.name === 'routeTree.gen.ts') continue;
    const path = join(file.parentPath, file.name);
    if (path.startsWith(`${generatedRoot}/`)) continue;
    if (path.endsWith('.d.ts') || path.endsWith('.d.mts') || path.endsWith('.d.cts')) continue;

    const source = relative(sourceRoot, path);
    const ast = parseSync(path, readFileSync(path, 'utf8'));
    expect(ast.errors, source).toHaveLength(0);
    const sdkNames = new Set<string>();
    const queryNames = new Set<string>();
    const facadeNames = new Set<string>();
    const allowedUses = new Set<number>();
    const references = new Set<number>();

    for (const statement of ast.program.body) {
      if (statement.type !== 'ImportDeclaration') continue;
      if (statement.source.value === '@/lib/api' || resolve(path, '..', statement.source.value) === apiFacadePath) {
        for (const specifier of statement.specifiers) {
          if (specifier.type !== 'ImportNamespaceSpecifier' || specifier.local.name !== 'Api') {
            errors.push(`${source}: the API facade must be imported as \`import * as Api\``);
            continue;
          }
          facadeNames.add(specifier.local.name);
        }
        continue;
      }
      const target = generatedImport(path, statement.source.value);
      if (target === undefined) {
        if (statement.source.value === '@tanstack/react-query' && statement.importKind !== 'type') {
          for (const specifier of statement.specifiers) {
            if (specifier.type !== 'ImportSpecifier' || specifier.importKind === 'type') continue;
            const imported =
              specifier.imported.type === 'Identifier' ? specifier.imported.name : specifier.imported.value;
            if (QUERY_HOOK_LIST.includes(imported) && path !== apiFacadePath) {
              errors.push(`${source}: use Api.useGet/Api.usePost instead of raw ${imported}`);
            }
          }
        }
        continue;
      }
      if (statement.importKind === 'type') continue;
      if (target === 'client' || target === 'client/index.ts' || target === 'client.gen.ts') {
        for (const specifier of statement.specifiers) {
          if (specifier.type !== 'ImportSpecifier' || specifier.importKind === 'type') continue;
          const imported =
            specifier.imported.type === 'Identifier' ? specifier.imported.name : specifier.imported.value;
          if (path !== apiClientPath || imported !== 'createClient') {
            errors.push(`${source}: use the SDK boundary, not a generated client import (${imported})`);
          }
        }
        continue;
      }
      if (/^(?:sdk\.gen|sdk\.gen\.ts)$/.test(target)) {
        if (path !== apiClientPath) {
          errors.push(`${source}: generated SDK imports stay inside lib/api/client.ts`);
        }
        for (const specifier of statement.specifiers) {
          if (specifier.type !== 'ImportSpecifier') {
            errors.push(`${source}: generated SDK requires named imports`);
            continue;
          }
          if (specifier.importKind === 'type') continue;
          sdkNames.add(specifier.local.name);
          allowedUses.add(specifier.local.start);
          allowedUses.add(specifier.imported.start);
        }
        continue;
      }
      if (/^@tanstack\/react-query\.gen(?:\.ts)?$/.test(target)) {
        for (const specifier of statement.specifiers) {
          if (specifier.type !== 'ImportSpecifier' || specifier.importKind === 'type') continue;
          queryNames.add(specifier.local.name);
          allowedUses.add(specifier.local.start);
          allowedUses.add(specifier.imported.start);
        }
        continue;
      }
      errors.push(`${source}: generated module ${target} is outside the approved contract`);
    }

    const visitor = new Visitor({
      CallExpression(node) {
        const facadeMethod = facadeMemberName(node);
        if (facadeMethod) {
          for (const argument of node.arguments) {
            if (argument.type === 'Identifier' && (queryNames.has(argument.name) || sdkNames.has(argument.name))) {
              allowedUses.add(argument.start);
              facadeArgumentCount += 1;
            }
          }
          for (const argument of node.arguments.slice(1)) {
            if (findClientOverride(argument)) {
              errors.push(`${source}: ${facadeMethod} callers must not override the injected client`);
            }
          }
          return;
        }
        if (node.callee.type === 'Identifier' && queryNames.has(node.callee.name)) {
          allowedUses.add(node.callee.start);
        }
        if (node.callee.type === 'MemberExpression' && !node.callee.computed) {
          const property = node.callee.property;
          if (property.type === 'Identifier' && RAW_QUERY_LIST.includes(property.name) && path !== apiFacadePath) {
            errors.push(`${source}: keep ${property.name} inside the approved API facade`);
          }
        }
        if (node.callee.type !== 'Identifier' || !sdkNames.has(node.callee.name)) return;
        sdkCallCount += 1;
        allowedUses.add(node.callee.start);
        const options = node.arguments[0];
        let explicitClient: ESTree.ObjectExpression['properties'][number] | undefined;
        if (options?.type === 'ObjectExpression') {
          for (const property of options.properties) {
            if (
              property.type === 'SpreadElement' ||
              (property.type === 'Property' &&
                (property.computed || (property.key.type === 'Identifier' && property.key.name === 'client')))
            ) {
              explicitClient = property;
            }
          }
        }
        if (
          explicitClient?.type !== 'Property' ||
          explicitClient.computed ||
          explicitClient.value.type === 'Literal' ||
          (explicitClient.value.type === 'Identifier' && explicitClient.value.name === 'undefined')
        ) {
          errors.push(`${source}: ${node.callee.name} needs explicit client`);
        }
      },
      MemberExpression(node) {
        if (node.computed || node.property.type !== 'Identifier') return;
        if (node.object.type === 'Identifier' && facadeNames.has(node.object.name)) {
          if (!['loadData', 'useGet', 'usePost'].includes(node.property.name)) {
            errors.push(`${source}: the API facade exposes only loadData, useGet and usePost`);
          }
        }
      },
      VariableDeclarator(node) {
        if (node.id.type === 'ObjectPattern' && node.init?.type === 'Identifier' && facadeNames.has(node.init.name)) {
          errors.push(`${source}: do not destructure the Api namespace`);
        }
      },
      Identifier(node) {
        if (sdkNames.has(node.name) || queryNames.has(node.name)) references.add(node.start);
      },
    });
    visitor.visit(ast.program);
    if ([...references].some((location) => !allowedUses.has(location))) {
      errors.push(`${source}: generated binding must be a direct call or an Api facade argument`);
    }
  }
  expect(errors).toEqual([]);
  expect(sdkCallCount).toBeGreaterThan(0);
  expect(facadeArgumentCount).toBeGreaterThan(0);
});
