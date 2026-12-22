import type { ConfigContext, ExpoConfig } from 'expo/config';
import project from '../frontend-web/project.json';

export default ({ config }: ConfigContext): ExpoConfig => {
  const target: string = process.env.MYWEB_APP_TARGET ?? 'local';
  if (!config.slug) throw new Error('앱 슬러그가 필요합니다.');
  if (target !== 'local' && target !== 'live')
    throw new Error('MYWEB_APP_TARGET: local 또는 live를 선택하세요.');
  const { api, core } = project[target];
  for (const address of [api, core]) {
    const url = new URL(address);
    const localHttp = target === 'local' && url.protocol === 'http:' && url.hostname === '127.0.0.1';
    if (url.origin !== address || (url.protocol !== 'https:' && !localHttp)) {
      throw new Error('프로젝트에 올바른 API·Core 공개 주소를 지정하세요.');
    }
  }
  return { ...config, slug: config.slug, name: project.name, extra: { api, core, target } };
};
