/**
 * 파일명: project.ts
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: 빌드 전용 공개 설정 검증. 앱에는 필요한 리터럴만 주입.
 */

import settings from './project.json' with { type: 'json' };

const label = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
const localPatterns = {
  core: new RegExp(`^https://${label}\\.localhost:4443$`),
  api: /^http:\/\/127\.0\.0\.1:4101$/,
  showcase: new RegExp(`^http://${label}\\.localhost:4110$`),
  dev: new RegExp(`^https://${label}\\.localhost$`),
};
const livePattern = new RegExp(`^https://(?:${label}\\.)+[a-z]{2,63}$`);

/**
 * @description 공개 표시명 및 중복 없는 로컬·운영 주소 쌍 확인
 * @param input - 공개 제품 설정
 * @returns 검증된 제품 설정
 * @throws 잘못된 표시명, 호스트 또는 중복 주소
 */
const validateProject = (input: typeof settings): typeof settings => {
  if (
    typeof input.name !== 'string' ||
    !/^[\p{L}\p{N} ._-]{1,80}$/u.test(input.name) ||
    input.name.trim() !== input.name
  )
    throw new Error('Invalid project name');
  for (const env of ['local', 'live'] as const) {
    if (Object.keys(input[env]).length !== Object.keys(localPatterns).length)
      throw new Error(`Invalid ${env} origin set`);
  }
  const hosts = new Set<string>();
  for (const key of Object.keys(localPatterns) as (keyof typeof localPatterns)[]) {
    for (const env of ['local', 'live'] as const) {
      const origin = input[env][key];
      const pattern = env === 'local' ? localPatterns[key] : livePattern;
      if (typeof origin !== 'string' || !pattern.test(origin)) throw new Error(`Invalid ${env}.${key} origin`);
      const url = new URL(origin);
      if (url.origin !== origin || url.hostname.length > 253 || (env === 'live' && url.hostname.endsWith('.localhost')))
        throw new Error(`Invalid ${env}.${key} origin`);
      if (hosts.has(url.hostname)) throw new Error(`Duplicate ${env}.${key} host`);
      hosts.add(url.hostname);
    }
  }
  return input;
};

const project = validateProject(settings);

export { project, validateProject };
