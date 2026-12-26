// 페이지 추가: docs/spec/<tab-id>/ 아래에 ASCII kebab-case.html 파일을 만들고,
// 아래 해당 탭의 "pages" 배열 끝에 {"file": "page.html", "label": "메뉴 이름"} 한 줄을 추가합니다.
window.HWI_SPEC_NAV = {
  "project": "MyWebTemplate",
  "title": "기획 · 설계 포털",
  "slug": "mywebtemplate",
  "updated": "2026-12-26",
  "status": "approved",
  "requireAuth": false,
  "tabs": [
    {
      "id": "1-plan",
      "num": "1",
      "label": "기획설계",
      "title": "1. 기획설계",
      "pages": [
        {"file": "index.html", "label": "서비스 개요 & 공통 정책"},
        {"file": "auth.html", "label": "인증 · 세션 · 비밀번호"},
        {"file": "task.html", "label": "업무 관리"},
        {"file": "settings.html", "label": "설정 (프로필 · 알림 · 보안)"},
        {"file": "showcase.html", "label": "공개 랜딩 · Showcase 앱"},
        {"file": "app.html", "label": "Expo 앱 (V2-016)"},
        {"file": "v2-029.html", "label": "V2-029 · 첫 오류 안내"},
        {"file": "v2-030.html", "label": "V2-030 · Backend DTO 제거"},
        {"file": "v2-031.html", "label": "V2-031 · 비품 수기 작성"},
        {"file": "v2-032.html", "label": "V2-032 · 백엔드 전면 정상화"},
        {"file": "v2-033.html", "label": "V2-033 · 프론트엔드 전면 정상화"},
        {"file": "v2-034.html", "label": "V2-034 · Expo 앱 전면 정상화"},
        {"file": "qa-prove.html", "label": "QA 기준"},
        {"file": "roadmap-ops.html", "label": "품질 · 남은 과제 · 운영 전환"}
      ]
    },
    {
      "id": "2-tech",
      "num": "2",
      "label": "기술설계",
      "title": "2. 기술설계",
      "pages": [
        {"file": "index.html", "label": "아키텍처 & 공통 규약"},
        {"file": "structure.html", "label": "코드 구조 · 레이어"},
        {"file": "decisions.html", "label": "버전 · 어댑터 결정"},
        {"file": "database.html", "label": "DB / ERD 명세"},
        {"file": "shared-backend.html", "label": "백엔드 공통 함수 카탈로그"},
        {"file": "security-session.html", "label": "보안 · 세션 · Hop"},
        {"file": "dev-guide.html", "label": "개발 가이드 · 게이트"},
        {"file": "ops-deploy.html", "label": "운영 · 배포 토폴로지"}
      ]
    },
    {
      "id": "3-api-impl",
      "num": "3",
      "label": "API구현설계",
      "title": "3. API구현설계",
      "pages": [
        {"file": "index.html", "label": "전체 API 목록"},
        {"file": "auth.html", "label": "인증 · 내부 BFF 세션 API"},
        {"file": "task.html", "label": "업무 API"},
        {"file": "settings.html", "label": "프로필 · 알림 API"},
        {"file": "platform.html", "label": "헬스 · 플랫폼 API"},
        {"file": "web-bff.html", "label": "웹 BFF 퍼사드 ↔ 허용목록"},
        {"file": "app-client.html", "label": "App API 클라이언트"}
      ]
    },
    {
      "id": "4-screen",
      "num": "4",
      "label": "화면설계",
      "title": "4. 화면설계 (URL별)",
      "pages": [
        {"file": "index.html", "label": "전체 화면 목록 (28화면)"},
        {"file": "scr-01-landing.html", "label": "SCR-01 · / (공개 랜딩)"},
        {"file": "scr-02-auth.html", "label": "SCR-02~05 · 인증 4화면"},
        {"file": "scr-03-dashboard.html", "label": "SCR-06 · /dashboard"},
        {"file": "scr-04-tasks.html", "label": "SCR-07 · /dashboard/tasks"},
        {"file": "scr-05-settings.html", "label": "SCR-08 · /dashboard/settings"},
        {"file": "scr-06-showcase.html", "label": "SCR-09~17 · Showcase 9화면"},
        {"file": "app.html", "label": "SCR-18~29 · Expo 앱 화면"}
      ]
    },
    {
      "id": "5-screen-impl",
      "num": "5",
      "label": "화면구현설계",
      "title": "5. 화면구현설계",
      "pages": [
        {"file": "index.html", "label": "프론트 공통 자산 카탈로그"},
        {"file": "shared-ui.html", "label": "@myweb/ui 컴포넌트 · 폼"},
        {"file": "web-runtime.html", "label": "Web 런타임 · API 퍼사드"},
        {"file": "showcase-assets.html", "label": "Showcase 자산 · 카탈로그"},
        {"file": "app-assets.html", "label": "App 자산 · 토큰"},
        {"file": "scr-01-landing.html", "label": "SCR-01 · / 구현설계"},
        {"file": "scr-02-auth.html", "label": "SCR-02~05 · 인증 구현설계"},
        {"file": "scr-03-dashboard.html", "label": "SCR-06 · /dashboard 구현설계"},
        {"file": "scr-04-tasks.html", "label": "SCR-07 · /dashboard/tasks 구현설계"},
        {"file": "scr-05-settings.html", "label": "SCR-08 · /dashboard/settings 구현설계"},
        {"file": "scr-06-showcase.html", "label": "SCR-09~17 · Showcase 구현설계"},
        {"file": "app.html", "label": "SCR-18~29 · App 구현설계"}
      ]
    }
  ]
};
