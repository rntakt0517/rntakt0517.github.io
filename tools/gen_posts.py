#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""work/blog-tools/gen_posts.py

rntakt0517.log (rntakt0517.github.io) 의 posts.js 를 만든다.
원본: github.com/rntakt0517/TIL, github.com/rntakt0517/CS_STUDY (master 브랜치)
사용:
    python3 work/blog-tools/gen_posts.py <TIL_DIR> <CS_STUDY_DIR> <OUT_JS>
"""
import datetime
import hashlib
import json
import math
import os
import re
import sys
from collections import Counter
from urllib.parse import quote

HANDLE = "rntakt0517"
REPO_UPDATED = {"TIL": "2024-11-13", "CS_STUDY": "2025-01-15"}

# 절 순서 (사이트 카드 순서 / 칩 순서)
TIL_SECTION_ORDER = ["Python", "JavaScript", "Vue", "Django", "Database", "Git", "Web",
                     "알고리즘1", "알고리즘2", "관통프로젝트", "Markdown"]
SECTION_SLUG = {
    "Python": "python", "JavaScript": "js", "Vue": "vue", "Django": "django",
    "Database": "db", "Git": "git", "Web": "web", "알고리즘1": "algo1",
    "알고리즘2": "algo2", "관통프로젝트": "pjt", "Markdown": "md",
    "컴퓨터 구조": "arch", "운영체제": "os",
}

# 본문이 코드·제목뿐이라 자동 요약이 어색한 글은 직접 적는다.
EXCERPT_OVERRIDE = {
    "TIL/Git/git생성저장.md": "git init부터 add·commit, 원격 저장소 연결과 push, clone, pull까지 기본 명령어 정리",
    "TIL/Markdown.md": "제목, 리스트, 코드 블록, 인용 등 Markdown 기본 문법 정리",
}

# 블로그 저장소 안 posts/ 폴더에 두는 로컬 글(블로그 섹션). 파일명 -> 카드 요약.
LOCAL_DIR = "posts"
LOCAL_REPO = "rntakt0517.github.io"
LOCAL_BRANCH = "main"
LOCAL_EXCERPT = {
    "2026-12-29-hello-rntakt0517-log.md": "GitHub Pages에 개발·공부 아카이브 rntakt0517.log를 열었다. TIL 75개, CS_STUDY 15개, xmas-claw를 한곳에 모은 이유와 만든 방식을 짧게 적었다.",
    "2026-12-30-2026-retrospective.md": "2026년 GitHub 기록을 돌아보고 잘한 점, 아쉬운 점, 2027년 1일 1커밋 목표를 적었다.",
    "2026-12-31-2027-new-year-resolutions.md": "2026년 마지막 날에 적어 둔 2027년 다짐. 1일 1커밋과 블로그 기록 이어 가기, 작은 프로젝트 직접 배포하기, 영어·일본어 단어 매일 익히기.",
}

# CS_STUDY 는 하위 폴더가 없어서 주제(혼자 공부하는 컴퓨터 구조+운영체제 목차 기준)로 묶는다.
CS_SECTION = {
    "컴퓨터 구조": "컴퓨터 구조", "이진법": "컴퓨터 구조", "소스 코드와 명령어": "컴퓨터 구조",
    "CPU와 동작 원리": "컴퓨터 구조", "CPU의 성능 향상": "컴퓨터 구조",
    "컴퓨터의 메모리 구조와 캐시 시스템": "컴퓨터 구조", "보조기억장치": "컴퓨터 구조",
    "입출력 장치의 특성": "컴퓨터 구조",
    "운영체제": "운영체제", "프로세스": "운영체제", "스케줄링": "운영체제", "동기화": "운영체제",
    "교착 상태": "운영체제", "메모리 관리": "운영체제", "파일과 디렉터리": "운영체제",
}

# 사람이 다듬은 제목 (경로 -> 제목). 나머지는 문서 첫 H1, 없으면 파일명.
TITLE_OVERRIDE = {
    "TIL/Markdown.md": "Markdown 문법",
    "TIL/관통프로젝트/pjt-01.md": "PJT-01 · 날씨 정보 수집",
    "TIL/관통프로젝트/pjt-02.md": "PJT-02 · 데이터 사이언스 기초",
    "TIL/관통프로젝트/pjt-03.md": "PJT-03 · 나만의 사이트 만들기",
    "TIL/Vue/01-introduction-of-vue.md": "Vue 소개 — Frontend Development",
    "TIL/Vue/Basic Syntax.md": "Vue Basic Syntax",
    "TIL/JavaScript/Basic Syntax.md": "JavaScript Basic Syntax",
    "TIL/JavaScript/배열.md": "배열",
    "TIL/JavaScript/함수.md": "함수",
    "TIL/Python/데이터 타입.md": "데이터 타입",
    "TIL/Python/함수.md": "함수",
    "TIL/Django/Django Intro.md": "Django Intro",
    "TIL/Django/DRF_1.md": "DRF 1",
    "TIL/Django/REST_API.md": "REST API",
    "TIL/Django/Template&URLs.md": "Template & URLs",
    "TIL/Database/M_to_N_2.md": "M to N (2) · 팔로우 기능",
    "TIL/Database/M_To_N.md": "Many to many relationships",
    "TIL/Database/M_to_1.md": "다 대 일 관계",
    "TIL/Web/CSS Box Model.md": "CSS Box Model & Layout",
    "TIL/Vue/State Management.md": "상태 관리 (State Management)",
    "TIL/알고리즘2/start_1.md": "start 1 · SW 문제 해결과 복잡도",
    "TIL/알고리즘2/start_2.md": "start 2 · 비트 연산과 실수",
    "TIL/알고리즘2/이진 탐색 트리.md": "이진 탐색 트리와 힙",
    # CS_STUDY
    "CS_STUDY/운영체제.md": "운영체제란 무엇인가?",
    "CS_STUDY/스케줄링.md": "스케줄링 알고리즘",
    "CS_STUDY/이진법.md": "0과 1로 숫자와 문자 표현하기",
    "CS_STUDY/파일과 디렉터리.md": "파일과 디렉터리",
    "CS_STUDY/컴퓨터 구조.md": "컴퓨터 구조 개요",
    "CS_STUDY/컴퓨터의 메모리 구조와 캐시 시스템.md": "컴퓨터의 메모리 구조와 캐시 시스템",
    "CS_STUDY/보조기억장치.md": "보조기억장치",
    "CS_STUDY/프로세스.md": "프로세스",
    "CS_STUDY/소스 코드와 명령어.md": "소스 코드와 명령어",
    "CS_STUDY/CPU와 동작 원리.md": "CPU와 동작 원리",
    "CS_STUDY/CPU의 성능 향상.md": "CPU의 성능 향상",
    "CS_STUDY/입출력 장치의 특성.md": "입출력 장치의 특성",
    "CS_STUDY/동기화.md": "동기화",
    "CS_STUDY/교착 상태.md": "교착 상태",
    "CS_STUDY/메모리 관리.md": "메모리 관리",
}

TOC_LINE = re.compile(r"^\s*(?:[-*+]\s*)?\[[^\]]+\]\(#[^)]*\)\s*$")


def plain(line: str) -> str:
    line = re.sub(r"!\[[^\]]*\]\([^)]*\)", " ", line)
    line = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", line)
    line = re.sub(r"<[^>]+>", " ", line)
    line = line.replace("**", "").replace("__", "").replace("~~", "").replace("`", "")
    line = re.sub(r"(?<!\w)\*(?!\s)([^*]+)\*", r"\1", line)
    line = re.sub(r"\s+", " ", line).strip()
    return line


# 예상 읽기 시간 기준: 산문은 분당 500자(한글 기준), 코드는 공백을 뺀 분당 300자.
PROSE_CHARS_PER_MIN = 500
CODE_CHARS_PER_MIN = 300

# 본문 키워드 색인: 글마다 제목·요약에는 없는 본문 용어로도 검색할 수 있게 단어를 추린다.
KEYWORD_LIMIT = 150
TOKEN_RE = re.compile(r"[A-Za-z_][A-Za-z0-9_+#.]*|[가-힣]{2,}")
KEYWORD_STOPWORDS = set("""
그리고 하지만 그래서 때문에 있는 있다 하는 한다 되는 된다 이다 입니다 합니다 있습니다 같은 통해 대한 경우 때는 등을 등은 등이 수는 수가 것이 것을 이란
에서 으로 부터 까지 보다 처럼 마다 에게 한번 다시 먼저 다음 이때 여기서 그러면 즉 및 위와 아래 관련 사용 방법 우리 이것 그것 저것 때 수 등 좀 더 잘 못 안 한 두 세 네 다섯 모든 어떤 다른 같다 아니다 없다 하다 되다 그런 이런 저런 그렇게 이렇게 어떻게 왜 무엇 누구 언제 어디
약간 매우 정말 진짜 조금 너무 아주 가장 많은 여러 각각 모든 하나 둘 셋 서로 다시 또한 그리고 혹은 또는 즉 예를 들어
 the and for that this with from are was were have has been will can not you your but all any use used using into its then than when what which how why also more most only some such each other they them their these those would should could may might must about over under after before between through during there here where who whom whose while because if else elif def return import class function const let var new true false none null undefined is of to in on at by as or an be do does did done just like so very much many make made get got set see look one two yes may also using based via etc
""".split())


def read_minutes(text: str) -> int:
    """본문을 어림잡아 읽는 데 걸리는 시간(분). 최소 1분, 반올림한다."""
    prose = 0
    code = 0
    in_fence = None
    for raw in text.splitlines():
        fence = re.match(r"^\s*(```+|~~~+)", raw)
        if fence:
            mark = fence.group(1)[:3]
            if in_fence is None:
                in_fence = mark
            elif mark == in_fence:
                in_fence = None
            continue
        if in_fence is not None:
            code += len(re.sub(r"\s+", "", raw))
            continue
        # 인라인 코드는 코드 분량으로, 나머지는 마크다운 기호를 걷어낸 산문으로 센다.
        code += sum(len(re.sub(r"\s+", "", c)) for c in re.findall(r"`([^`\n]+)`", raw))
        rest = re.sub(r"`[^`\n]+`", " ", raw)
        rest = re.sub(r"!\[[^\]]*\]\([^)]*\)", " ", rest)
        rest = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", rest)
        rest = re.sub(r"<[^>]+>", " ", rest)
        rest = re.sub(r"^\s{0,3}#{1,6}\s+", "", rest)
        rest = re.sub(r"^\s*(?:[-*+]|\d+[.)])\s+", "", rest)
        rest = re.sub(r"^\s*>\s?", "", rest)
        rest = re.sub(r"^\s*\|?[\s:|\-]+\|?\s*$", " ", rest)
        rest = rest.replace("|", " ").replace("*", "").replace("_", " ").replace("~", "").replace("#", "")
        prose += len(re.sub(r"\s+", "", rest))
    minutes = prose / PROSE_CHARS_PER_MIN + code / CODE_CHARS_PER_MIN
    if minutes <= 0:
        return 1
    return max(1, int(minutes + 0.5))


def excerpt_of(text: str) -> str:
    # 코드블록은 미리보기 요약에서 제외
    text = re.sub(r"```.*?```", "\n", text, flags=re.S)
    parts = []
    total = 0
    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            continue
        if line.startswith("#") or line.startswith("---") or line.startswith("***"):
            continue
        if line.startswith("|") or line.startswith("```"):
            continue
        if TOC_LINE.match(line):
            continue
        if re.match(r"^[-*_=:~]{2,}$", line):
            continue
        cleaned = plain(line)
        cleaned = re.sub(r"^>\s*", "", cleaned)
        cleaned = re.sub(r"^[-*+]\s+", "", cleaned)
        cleaned = re.sub(r"^\d+\.\s+", "", cleaned)
        cleaned = cleaned.lstrip(": ").strip()
        if not cleaned or len(cleaned) < 2:
            continue
        if cleaned in parts:
            continue
        parts.append(cleaned)
        total += len(cleaned)
        if total >= 70:
            break
    out = " · ".join(parts[:3]) if len(parts) > 1 else (parts[0] if parts else "")
    out = re.sub(r"\s+", " ", out).strip()
    if len(out) > 112:
        out = out[:111].rstrip() + "…"
    return out


def _keyword_tokens(text: str):
    """키워드 색인용 단어 추출. 코드 블록 안의 식별자도 검색되도록 포함하고,
    제목(#) 줄에서 나온 단어는 표시를 남긴다."""
    out = []
    in_fence = None
    for raw in text.splitlines():
        fence = re.match(r"^\s*(```+|~~~+)\s*([\w+#.\-]*)\s*$", raw)
        if fence:
            mark = fence.group(1)[:3]
            if in_fence is None:
                in_fence = mark
            elif mark == in_fence:
                in_fence = None
            continue
        if in_fence is not None:
            line = raw
            heading = False
        else:
            heading = bool(re.match(r"^\s{0,3}#{1,6}\s+", raw))
            line = re.sub(r"!\[[^\]]*\]\([^)]*\)", " ", raw)
            line = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", line)
            line = re.sub(r"<[^>]+>", " ", line)
            line = re.sub(r"https?://\S+", " ", line)
        for m in TOKEN_RE.finditer(line):
            w = m.group(0).lower().strip(".")
            if len(w) < 2 or w in KEYWORD_STOPWORDS:
                continue
            if not re.search(r"[가-힣a-z]", w):
                continue
            out.append((w, heading))
    return out


def keyword_idf(texts):
    """전체 글에서 단어별 문서 빈도(IDF)를 구한다. 흔한 단어보다 주제어가 위로 오게 한다."""
    df = Counter()
    for t in texts:
        df.update(set(w for w, _ in _keyword_tokens(t)))
    n = len(texts)
    idf = {w: math.log((n + 1) / (c + 1)) + 1 for w, c in df.items()}
    return idf, n


def keywords_of(text: str, idf, n_docs: int) -> str:
    toks = _keyword_tokens(text)
    tf = Counter()
    heads = set()
    for w, h in toks:
        tf[w] += 1
        if h:
            heads.add(w)
    default_idf = math.log(n_docs + 1) + 1 if n_docs else 1.0
    scored = []
    for w, c in tf.items():
        score = c * idf.get(w, default_idf) * (3.0 if w in heads else 1.0)
        scored.append((score, len(w), w))
    scored.sort(key=lambda x: (-x[0], -x[1], x[2]))
    return " ".join(w for _, _, w in scored[:KEYWORD_LIMIT])


def gather_texts(root: str, only_local: bool = False):
    """키워드 IDF 를 구할 때 쓰는 본문 모음. build() 와 같은 범위의 마크다운만 읽는다."""
    out = []
    if only_local:
        folder = os.path.join(root, LOCAL_DIR)
        if os.path.isdir(folder):
            for f in sorted(os.listdir(folder)):
                if f.endswith(".md"):
                    out.append(open(os.path.join(folder, f), encoding="utf-8", errors="replace").read())
        return out
    for dp, dn, fn in os.walk(root):
        dn[:] = sorted(d for d in dn if d != ".git")
        for f in sorted(fn):
            if not f.endswith(".md"):
                continue
            if dp == root and f == "README.md":
                continue
            out.append(open(os.path.join(dp, f), encoding="utf-8", errors="replace").read())
    return out


def title_of(rel: str, text: str) -> str:
    key = rel.replace(os.sep, "/")
    if key in TITLE_OVERRIDE:
        return TITLE_OVERRIDE[key]
    for line in text.splitlines():
        m = re.match(r"^#\s+(.+?)\s*$", line.strip())
        if m:
            t = plain(m.group(1))
            if t and len(t) <= 48 and not t.endswith("="):
                return t
    return os.path.splitext(os.path.basename(rel))[0]


def slug_of(name: str, fallback_key: str) -> str:
    base = os.path.splitext(name)[0]
    # 한글 파일명은 ascii 로 바꾸면 겹치기 쉬워서(예: git기본사용법/git되돌리기) 경로 해시를 쓴다.
    if re.search(r"[^\x00-\x7f]", base):
        return hashlib.md5(fallback_key.encode("utf-8")).hexdigest()[:8]
    s = base.lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    if not s or not re.search(r"[a-z]", s):
        s = hashlib.md5(fallback_key.encode("utf-8")).hexdigest()[:8]
    return s[:40]


def build(repo: str, root: str, category: str, idf, n_docs: int):
    items = []
    for dp, dn, fn in os.walk(root):
        dn[:] = sorted(d for d in dn if d != ".git")
        for f in sorted(fn):
            if not f.endswith(".md"):
                continue
            full = os.path.join(dp, f)
            rel = os.path.relpath(full, root).replace(os.sep, "/")
            if rel == "README.md":
                continue
            text = open(full, encoding="utf-8", errors="replace").read()
            if category == "TIL":
                section = rel.split("/")[0] if "/" in rel else "Markdown"
            else:
                section = CS_SECTION.get(os.path.splitext(os.path.basename(rel))[0], "운영체제")
            keypath = f"{repo}/{rel}"
            enc = quote(rel, safe="/")
            ex = EXCERPT_OVERRIDE.get(keypath) or excerpt_of(text)
            items.append({
                "id": f"{'til' if repo == 'TIL' else 'cs'}-{SECTION_SLUG[section]}-{slug_of(f, keypath)}",
                "category": category,
                "section": section,
                "title": title_of(keypath, text),
                "path": rel,
                "repo": repo,
                "url": f"https://github.com/{HANDLE}/{repo}/blob/master/{enc}",
                "raw": f"https://raw.githubusercontent.com/{HANDLE}/{repo}/master/{enc}",
                "excerpt": ex,
                "chars": len(text),
                "readMin": read_minutes(text),
                "keywords": keywords_of(text, idf, n_docs),
            })
    return items


def build_local(root: str, idf, n_docs: int):
    """저장소의 posts/*.md 를 블로그(BLOG) 글로 읽는다. 파일명은 YYYY-MM-DD-슬러그.md 꼴을 권장."""
    folder = os.path.join(root, LOCAL_DIR)
    if not os.path.isdir(folder):
        return []
    items = []
    for f in sorted(os.listdir(folder), reverse=True):
        if not f.endswith(".md"):
            continue
        text = open(os.path.join(folder, f), encoding="utf-8", errors="replace").read()
        enc = quote(f)
        ex = LOCAL_EXCERPT.get(f) or excerpt_of(text)
        if len(ex) > 112:
            ex = ex[:111].rstrip() + "…"
        items.append({
            "id": f"blog-{slug_of(f, 'blog/' + f)}",
            "category": "BLOG",
            "section": "블로그",
            "title": title_of("blog/" + f, text),
            "path": f"{LOCAL_DIR}/{f}",
            "repo": LOCAL_REPO,
            "url": f"https://github.com/{HANDLE}/{LOCAL_REPO}/blob/{LOCAL_BRANCH}/{LOCAL_DIR}/{enc}",
            "raw": f"./{LOCAL_DIR}/{enc}",
            "excerpt": ex,
            "chars": len(text),
            "readMin": read_minutes(text),
            "keywords": keywords_of(text, idf, n_docs),
            "local": True,
        })
    return items


def section_sort_key(item):
    if item["category"] == "TIL":
        return (0, TIL_SECTION_ORDER.index(item["section"]), item["path"])
    order = ["컴퓨터 구조", "운영체제"]
    return (1, order.index(item["section"]), item["path"])


def main():
    til_dir, cs_dir, out_js = sys.argv[1], sys.argv[2], sys.argv[3]
    repo_root = os.path.dirname(os.path.abspath(out_js))
    corpus = gather_texts(til_dir) + gather_texts(cs_dir) + gather_texts(repo_root, only_local=True)
    idf, n_docs = keyword_idf(corpus)
    posts = build("TIL", til_dir, "TIL", idf, n_docs) + build("CS_STUDY", cs_dir, "CS_STUDY", idf, n_docs)
    posts.sort(key=section_sort_key)
    blog_posts = build_local(repo_root, idf, n_docs)

    project = {
        "id": "project-xmas-claw",
        "category": "PROJECT",
        "section": "프로젝트",
        "title": "xmas-claw — 크리스마스 인형뽑기 웹게임",
        "path": "rntakt0517/xmas-claw",
        "repo": "xmas-claw",
        "url": "https://github.com/rntakt0517/xmas-claw",
        "demo": "https://rntakt0517.github.io/xmas-claw/",
        "excerpt": "집게를 내려 비밀 선물 2개를 뽑는 반응형 웹 인형뽑기 게임. 외부 라이브러리 없이 단일 HTML 문서로 동작해요.",
        "readMin": read_minutes("\n".join([
            "집게를 좌우로 움직여 멈추면 진자처럼 흔들리는 집게를 타이밍에 맞춰 내려 보물을 건져 올리는 크리스마스 인형뽑기 게임이에요.",
            "유리 상자 안에 똑같이 생긴 비밀 선물 상자 2개와 미끼 6개가 섞여 있고, 판이 시작될 때마다 선물 2개의 정체가 50/50으로 섞여요. 두 선물을 모두 건져 내면 엔딩이 열려요.",
            "외부 라이브러리·이미지·음원 파일 없이 단일 HTML(HTML + CSS + JS + Web Audio API)로 만들어 모바일과 데스크톱 모두에서 반응형으로 동작해요.",
        ])),
        "detail": [
            "집게를 좌우로 움직여 멈추면 진자처럼 흔들리는 집게를 타이밍에 맞춰 내려 보물을 건져 올리는 크리스마스 인형뽑기 게임이에요.",
            "유리 상자 안에 똑같이 생긴 비밀 선물 상자 2개와 미끼 6개가 섞여 있고, 판이 시작될 때마다 선물 2개의 정체가 50/50으로 섞여요. 두 선물을 모두 건져 내면 엔딩이 열려요.",
            "외부 라이브러리·이미지·음원 파일 없이 단일 HTML(HTML + CSS + JS + Web Audio API)로 만들어 모바일과 데스크톱 모두에서 반응형으로 동작해요.",
        ],
    }
    project["keywords"] = keywords_of("\n".join(project["detail"]), idf, n_docs)

    all_items = blog_posts + [project] + posts

    # id 중복 확인
    ids = [p["id"] for p in all_items]
    assert len(ids) == len(set(ids)), f"duplicate ids: {[x for x in ids if ids.count(x) > 1]}"

    sections = []
    if blog_posts:
        sections.append({"id": "블로그", "category": "BLOG", "label": "블로그", "count": len(blog_posts)})
    sections.append({"id": "프로젝트", "category": "PROJECT", "label": "프로젝트", "count": 1})
    for sec in TIL_SECTION_ORDER:
        n = sum(1 for p in posts if p["category"] == "TIL" and p["section"] == sec)
        if n:
            sections.append({"id": sec, "category": "TIL", "label": sec, "count": n})
    for sec in ["컴퓨터 구조", "운영체제"]:
        n = sum(1 for p in posts if p["category"] == "CS_STUDY" and p["section"] == sec)
        sections.append({"id": sec, "category": "CS_STUDY", "label": sec, "count": n})

    data = {
        "meta": {
            "handle": HANDLE,
            "github": f"https://github.com/{HANDLE}",
            "generatedAt": datetime.date.today().isoformat(),
            "repos": {
                "TIL": {"url": f"https://github.com/{HANDLE}/TIL", "branch": "master", "updatedAt": REPO_UPDATED["TIL"]},
                "CS_STUDY": {"url": f"https://github.com/{HANDLE}/CS_STUDY", "branch": "master", "updatedAt": REPO_UPDATED["CS_STUDY"]},
            },
            "counts": {
                "total": len(all_items),
                "notes": len(posts) + len(blog_posts),
                "BLOG": len(blog_posts),
                "TIL": sum(1 for p in posts if p["category"] == "TIL"),
                "CS_STUDY": sum(1 for p in posts if p["category"] == "CS_STUDY"),
                "PROJECT": 1,
            },
            "sections": sections,
        },
        "posts": all_items,
    }

    header = (
        "/* posts.js — rntakt0517.log 개발·공부 아카이브 데이터\n"
        " * github.com/rntakt0517/TIL (master) · github.com/rntakt0517/CS_STUDY (master) · posts/ 로컬 글에서 생성\n"
        " * 원본 저장소의 README.md 는 목록에서 제외했어요. 새 글을 추가한 뒤에는 다시 생성해 주세요. */\n"
    )
    with open(out_js, "w", encoding="utf-8") as fp:
        fp.write(header)
        fp.write("window.BLOG_DATA = ")
        json.dump(data, fp, ensure_ascii=False, indent=2)
        fp.write(";\n")

    print("posts:", len(posts), "local:", len(blog_posts), data["meta"]["counts"])
    for s in sections:
        print(f"  {s['category']:9} {s['label']:12} {s['count']}")
    print("wrote", out_js)


if __name__ == "__main__":
    main()
