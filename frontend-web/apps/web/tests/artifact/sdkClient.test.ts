/**
 * 파일명: tests/artifact/sdkClient.test.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: Core SDK 호출의 요청별 클라이언트 전달을 전체 소스 AST에서 확인
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type ESTree, parseSync, Visitor } from 'rolldown/utils';
import { expect, test } from 'vitest';

const sourceRoot = fileURLToPath(new URL('../../src/', import.meta.url));
const generatedRoot = join(sourceRoot, 'lib/api/generated');

/** @description import 선언 파일 기준으로 생성 SDK 경계 식별 */
function generatedImport(file: string, specifier: string): string | undefined {
  const fromGenerated = relative(generatedRoot, resolve(file, '..', specifier));
  if (specifier.startsWith('.') && fromGenerated !== '..' && !fromGenerated.startsWith('../')) {
    return fromGenerated;
  }
  return undefined;
}

test('Core SDK calls supply a client rather than falling back to the generated singleton', () => {
  const errors: string[] = [];
  let callCount = 0;
  const files = readdirSync(sourceRoot, { recursive: true, withFileTypes: true });
  for (const file of files) {
    if (!file.isFile() || !/\.[cm]?[jt]sx?$/.test(file.name) || file.name === 'routeTree.gen.ts')
      continue;
    const path = join(file.parentPath, file.name);
    if (path.startsWith(`${generatedRoot}/`)) continue;

    const source = relative(sourceRoot, path);
    const ast = parseSync(path, readFileSync(path, 'utf8'));
    expect(ast.errors, source).toHaveLength(0);
    const names = new Set<string>();
    const allowedUses = new Set<number>();
    const references = new Set<number>();

    for (const statement of ast.program.body) {
      if (statement.type !== 'ImportDeclaration') continue;
      const target = generatedImport(path, statement.source.value);
      if (target === undefined || statement.importKind === 'type') continue;
      for (const specifier of statement.specifiers) {
        if (specifier.type !== 'ImportSpecifier') {
          errors.push(`${source}: generated SDK requires named imports`);
          continue;
        }
        if (specifier.importKind === 'type') continue;
        if (
          source === 'lib/api/client.ts' &&
          target === 'client' &&
          specifier.local.name === 'createClient'
        )
          continue;
        if (!/^(?:sdk\.gen|@tanstack\/react-query\.gen)(?:\.ts)?$/.test(target)) {
          errors.push(`${source}: use the SDK or query entrypoint, not a generated client`);
          continue;
        }
        names.add(specifier.local.name);
        allowedUses.add(specifier.local.start);
        allowedUses.add(specifier.imported.start);
      }
    }

    const visitor = new Visitor({
      CallExpression(node) {
        if (node.callee.type !== 'Identifier' || !names.has(node.callee.name)) return;
        callCount += 1;
        allowedUses.add(node.callee.start);
        const options = node.arguments[0];
        let explicitClient: ESTree.ObjectExpression['properties'][number] | undefined;
        if (options?.type === 'ObjectExpression') {
          for (const property of options.properties) {
            if (
              property.type === 'SpreadElement' ||
              (property.type === 'Property' &&
                (property.computed ||
                  (property.key.type === 'Identifier' && property.key.name === 'client')))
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
      Identifier(node) {
        if (names.has(node.name)) references.add(node.start);
      },
    });
    visitor.visit(ast.program);
    if ([...references].some((location) => !allowedUses.has(location))) {
      errors.push(`${source}: SDK binding must be used as a direct call`);
    }
  }
  expect(errors).toEqual([]);
  expect(callCount).toBeGreaterThan(0);
});
