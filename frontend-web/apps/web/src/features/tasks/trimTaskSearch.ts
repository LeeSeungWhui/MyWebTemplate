/**
 * 파일명: src/features/tasks/trimTaskSearch.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 업무 검색어와 정렬의 공백 판정을 서버의 str.strip()과 통일
 */

/**
 * @description 유니코드 공백과 Python이 공백으로 분류하는 정보 구분자 판정
 * @param character - 검색어 한 글자
 * @returns 검색어 양끝에서 제거할 공백이면 참
 * @throws 없음
 */
const isKeywordSpace = (character: string): boolean =>
  /\p{White_Space}/u.test(character) || (character >= '\u001c' && character <= '\u001f');

/**
 * @description 검색어·정렬의 앞뒤 공백을 서버와 동일하게 제거
 * @param keyword - 검색 입력
 * @returns 양끝 공백을 제거한 입력
 * @throws 없음
 */
const trimTaskSearch = (keyword: string): string => {
  let start = 0;
  let end = keyword.length;
  while (start < end && isKeywordSpace(keyword[start])) start += 1;
  while (end > start && isKeywordSpace(keyword[end - 1])) end -= 1;
  return keyword.slice(start, end);
};

export { trimTaskSearch };
