/**
 * 파일명: packages/api-codegen/verify-generated.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 작업 트리를 수정하지 않는 OpenAPI SDK 재현성 검사
 */

import { mkdtempDisposable, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { contractPath, generateSdk, sdkPath } from './sdk.mjs';

/** @description 추가·삭제 및 내용 변경 판정용 상대 파일 경로 목록 */
async function listFiles(directory) {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => !entry.isDirectory())
    .map((entry) => relative(directory, join(entry.parentPath, entry.name)));
}

const inputPath = process.argv[2] ? resolve(process.argv[2]) : contractPath;
await using sandbox = await mkdtempDisposable(join(tmpdir(), 'myweb-codegen-'));
const outputPath = join(sandbox.path, 'generated');
await generateSdk(inputPath, outputPath);

const expectedFiles = new Set(await listFiles(outputPath));
const currentFiles = new Set(await listFiles(sdkPath));
const drift = [];
for (const file of [...new Set([...expectedFiles, ...currentFiles])].sort()) {
  if (!currentFiles.has(file)) {
    drift.push(`missing: ${file}`);
  } else if (!expectedFiles.has(file)) {
    drift.push(`stale: ${file}`);
  } else {
    const [expected, current] = await Promise.all([
      readFile(join(outputPath, file)),
      readFile(join(sdkPath, file)),
    ]);
    if (!expected.equals(current)) drift.push(`changed: ${file}`);
  }
}

if (drift.length > 0) {
  console.error(`Generated API SDK is out of date:\n${drift.join('\n')}\nRun pnpm --filter @myweb/api-codegen generate.`);
  process.exitCode = 1;
} else {
  console.info(`Generated API SDK matches (${currentFiles.size} files).`);
}
