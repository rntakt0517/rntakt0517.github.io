# rntakt0517.log

> 오늘 배운 것을, 오늘의 언어로. — **@rntakt0517**의 개발·공부 아카이브

GitHub Pages로 운영하는 **빌드 도구 없는 순수 정적 사이트**입니다.
[TIL](https://github.com/rntakt0517/TIL)(75개)과 [CS_STUDY](https://github.com/rntakt0517/CS_STUDY)(15개) 저장소의 마크다운 노트, 블로그 글, 그리고 대표 프로젝트 [xmas-claw](https://rntakt0517.github.io/xmas-claw/)를 한곳에 모았어요.
분야별로 골라보고 키워드로 검색하며, 카드를 누르면 원문을 안전하게 미리 볼 수 있습니다.

## 파일 구성

| 파일 | 역할 |
| --- | --- |
| `index.html` | 페이지 구조 (헤더 · 요약 카드 · 검색/필터 · 글 목록 · 미리보기 대화상자) |
| `style.css` | 다크 모드 기본 + 하늘색(`#7dd3fc`) 포인트, 라이트 모드, 반응형 레이아웃 |
| `app.js` | 테마 토글 · 태그/카테고리 필터 · 본문 키워드 검색 · 카드 렌더링 · 마크다운 미리보기 (외부 라이브러리 없음) |
| `posts.js` | 글 목록 데이터(`window.BLOG_DATA`) — 블로그 3 · TIL 75 · CS_STUDY 15 · 프로젝트 1, 글별 본문 키워드 `keywords` 포함 |
| `posts/` | 블로그 저장소 안에 두는 로컬 글 마크다운 (`YYYY-MM-DD-슬러그.md`) |
| `tools/gen_posts.py` | TIL · CS_STUDY 저장소와 `posts/`의 로컬 글을 모아 `posts.js`를 다시 만드는 스크립트 |
| `.nojekyll` | GitHub Pages가 Jekyll 빌드 없이 정적 파일을 그대로 올리도록 함 |

## 기능

- **헤더**: 타이틀 `rntakt0517.log`, GitHub `@rntakt0517` 링크, 다크/라이트 모드 토글(기본 다크, 선택은 브라우저 `localStorage`에 저장)
- **요약 카드**: 전체 글(94) · TIL(75) · CS_STUDY(15) · 대표 프로젝트 `xmas-claw` 링크 — 숫자 카드를 누르면 해당 카테고리로 바로 이동
- **카테고리 필터**: `전체` · `블로그` · `TIL` · `CS_STUDY` · `프로젝트` 탭, TIL/CS_STUDY를 고르면 해당 분야의 세부 주제 태그가 나타남
- **태그 필터**: `#Python` · `#알고리즘1` · `#운영체제` 같은 태그 칩을 누르면 해당 분야 글만 골라 봄(다시 누르면 해제). `전체` 탭에서는 글 수가 많은 TIL·CS_STUDY 주제 태그 10개를 먼저 보여 주고 `더 보기`로 나머지를 펼침. 태그는 `posts.js`의 실제 분야(`section`) 메타데이터에서만 만들고, 카테고리 탭·키워드 검색과 함께 동작
- **키워드 실시간 검색**: 제목 · 요약 · 태그/분야 · 경로와 **본문 키워드**(`posts.js`의 `keywords`, 한 번 열어 본 글은 본문 전체)를 대상으로 여러 단어 AND 검색. `#태그`처럼 `#`을 붙여도 되고 조사가 붙은 검색어도 맞춰 봄. 일치 부분 `<mark>` 강조, 제목·요약에 없고 본문에서만 찾은 검색어는 카드에 `본문에서 … 일치`로 표시. 검색 중에는 `검색 결과 N개`로 개수를 보여 주고 `×` 버튼·`Esc`로 검색어를 지우며, 결과가 없으면 안내와 `검색어만 지우기`/`전체 목록 보기` 버튼을 보여 줌. `/` 키로 검색창 포커스, 필터를 쓰면 `필터 초기화` 버튼이 나타남
- **미리보기 대화상자**: 카드 클릭 → 마크다운 원문을 불러와 렌더링(제목 · 목록 · 표 · 코드 블록 · 이미지). 원격 글은 GitHub raw에서, 블로그 글은 `posts/` 로컬 파일에서 불러옵니다. 불러오지 못하면 원문 링크를 안내
  - `링크 복사` 버튼으로 글별 공유 링크(`https://rntakt0517.github.io/#post/<id>`)를 복사할 수 있음
  - **예상 읽기 시간**: 카드와 글 상단 메타에 `약 N분`을 표시 (`readMin` — 산문은 분당 500자, 코드는 공백을 뺀 분당 300자 기준으로 `tools/gen_posts.py`에서 계산, 없으면 글자 수로 어림)
  - **이전 글 / 다음 글**: 글 하단에서 같은 묶음(블로그 글끼리, TIL·CS_STUDY는 같은 분야끼리)의 이전·다음 글 제목을 눌러 바로 이동. 블로그는 오래된 글 → 새 글 순
  - `Esc`, 바깥 클릭, 닫기(×) 버튼으로 닫힘
- **반응형**: 모바일 1열 카드 · 데스크톱 다열 그리드, 좁은 화면에서는 대화상자가 화면 가득 차게 표시
- **프라이버시·보안**: 외부 스크립트 · 외부 폰트 · 트래커 없음. 핸들 `@rntakt0517`만 표시하고 개인 이메일 · 전화번호 · 실명은 넣지 않습니다.
  미리보기 렌더러는 HTML을 해석하지 않고 모든 텍스트를 `textContent`로만 넣으며, 링크는 `http(s)`만 허용합니다(XSS 안전).

## 분류 규칙

- **블로그**: 이 저장소의 `posts/` 폴더에 있는 로컬 글입니다. 파일명이 `YYYY-MM-DD-슬러그.md` 꼴이면 새 글부터 목록 맨 위에 놓입니다.
- **TIL**: 저장소 폴더가 그대로 분야가 됩니다 — `Python`(10) · `JavaScript`(8) · `Vue`(7) · `Django`(10) · `Database`(4) · `Git`(5) · `Web`(4) · `알고리즘1`(12) · `알고리즘2`(11) · `관통프로젝트`(3) · `Markdown`(1)
- **CS_STUDY**: 하위 폴더가 없어서 문서 주제에 따라 `컴퓨터 구조`(8) · `운영체제`(7)로 묶었습니다 (`tools/gen_posts.py`의 `CS_SECTION` 표).
- 저장소의 `README.md`는 글 목록에서 제외했습니다.

## 로컬에서 보기

```bash
# 이 폴더에서
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000 열기
```

`index.html`을 파일로 바로 열어도 대부분 동작하지만, 미리보기는 `http://`(또는 HTTPS)에서 여는 것을 권장합니다.

## GitHub Pages 배포 (처음 한 번)

1. GitHub에서 **`rntakt0517.github.io`** 이름으로 **Public** 저장소를 만듭니다. (https://github.com/new)
2. 이 폴더의 파일을 `main` 브랜치 루트에 푸시합니다.
3. 저장소 **Settings → Pages → Build and deployment**
   - Source: **Deploy from a branch**
   - Branch: **`main`** / **`/ (root)`** → Save
4. 1~2분 뒤 **https://rntakt0517.github.io/** 에서 열립니다.

## 새 글을 추가하려면

### 블로그 글 (`posts/`)

1. `posts/YYYY-MM-DD-슬러그.md` 파일을 만들고 첫 줄을 `# 제목`으로 씁니다.
2. 아래처럼 `posts.js`를 다시 만듭니다. `posts/`의 글은 `블로그` 섹션으로 함께 들어갑니다.

```bash
git clone --depth 1 https://github.com/rntakt0517/TIL.git /tmp/TIL
git clone --depth 1 https://github.com/rntakt0517/CS_STUDY.git /tmp/CS_STUDY
python3 tools/gen_posts.py /tmp/TIL /tmp/CS_STUDY posts.js
```

- 카드에 보일 요약은 `tools/gen_posts.py`의 `LOCAL_EXCERPT`에 파일명으로 적어 두면 그 문장을 쓰고, 없으면 본문 앞부분에서 자동으로 만듭니다.
- 글 미리보기는 사이트의 `./posts/...` 상대 경로로 불러오므로, 글 파일을 `posts.js`와 함께 커밋해야 합니다.

### TIL · CS_STUDY 노트

1. [TIL](https://github.com/rntakt0517/TIL) 또는 [CS_STUDY](https://github.com/rntakt0517/CS_STUDY) 저장소에 마크다운을 커밋합니다.
   - TIL은 폴더가 분야가 되고, CS_STUDY는 `tools/gen_posts.py`의 `CS_SECTION`에 파일명 → 주제를 추가합니다.
2. `posts.js`를 다시 만듭니다.

```bash
git clone --depth 1 https://github.com/rntakt0517/TIL.git /tmp/TIL
git clone --depth 1 https://github.com/rntakt0517/CS_STUDY.git /tmp/CS_STUDY
python3 tools/gen_posts.py /tmp/TIL /tmp/CS_STUDY posts.js

git add posts.js
git commit -m "posts: 새 글 반영"
git push
```

- 제목은 문서 첫 `#` 제목을 쓰고, 다듬고 싶으면 `tools/gen_posts.py`의 `TITLE_OVERRIDE`에 경로를 추가하세요.
- 본문 검색용 `keywords`는 `tools/gen_posts.py`가 전체 글의 단어 빈도(IDF)와 제목 낱말을 기준으로 글마다 최대 150개를 자동으로 추려 넣습니다.
- 프로젝트 카드는 `tools/gen_posts.py`의 `project` 항목에서 고칩니다.

## `posts.js` 데이터 형식

```js
window.BLOG_DATA = {
  meta: {
    handle: "rntakt0517",
    github: "https://github.com/rntakt0517",
    generatedAt: "2026-12-29",
    repos: { TIL: { url, branch, updatedAt }, CS_STUDY: { url, branch, updatedAt } },
    counts: { total: 94, notes: 93, BLOG: 3, TIL: 75, CS_STUDY: 15, PROJECT: 1 },
    sections: [ { id: "Python", category: "TIL", label: "Python", count: 10 }, ... ]
  },
  posts: [
    {
      id: "blog-2026-12-29-hello-rntakt0517-log",
      category: "BLOG",         // BLOG | TIL | CS_STUDY | PROJECT
      section: "블로그",
      title: "rntakt0517.log를 열며",
      path: "posts/2026-12-29-hello-rntakt0517-log.md",
      repo: "rntakt0517.github.io",
      url: "https://github.com/rntakt0517/rntakt0517.github.io/blob/main/posts/2026-12-29-hello-rntakt0517-log.md",
      raw: "./posts/2026-12-29-hello-rntakt0517-log.md",
      excerpt: "…",
      chars: 976,
      readMin: 2,
      keywords: "아카이브 til 저장소 …",  // 본문에서 추린 검색용 키워드(공백으로 구분)
      local: true
    },
    {
      id: "til-python-oop",
      category: "TIL",          // BLOG | TIL | CS_STUDY | PROJECT
      section: "Python",        // 폴더명 또는 주제
      title: "OOP",
      path: "Python/OOP.md",    // 저장소 기준 경로
      repo: "TIL",
      url: "https://github.com/rntakt0517/TIL/blob/master/Python/OOP.md",
      raw: "https://raw.githubusercontent.com/rntakt0517/TIL/master/Python/OOP.md",
      excerpt: "클래스, 객체, 인스턴스 · ...",
      chars: 4464,
      readMin: 8,
      keywords: "메서드 인스턴스 클래스 객체 변수 …"
    }
  ]
};
```
