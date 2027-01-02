/* app.js — rntakt0517.log 개발·공부 아카이브
 * 외부 라이브러리·트래커 없이 순수 DOM API 만 사용한다.
 * 미리보기 마크다운은 textContent 기반으로만 DOM 을 만들어 XSS 에 안전하다.
 */
(function () {
  'use strict';

  var DATA = window.BLOG_DATA;
  var postsRoot = document.getElementById('posts');
  if (!DATA || !Array.isArray(DATA.posts)) {
    if (postsRoot) postsRoot.textContent = 'posts.js 데이터를 불러오지 못했어요.';
    return;
  }

  var META = DATA.meta;
  var POSTS = DATA.posts;
  var POST_BY_ID = Object.create(null);
  POSTS.forEach(function (p) { POST_BY_ID[p.id] = p; });

  var CATEGORY_LABEL = { BLOG: '블로그', TIL: 'TIL', CS_STUDY: 'CS_STUDY', PROJECT: '프로젝트' };
  var TOP_TAG_LIMIT = 10;
  var state = { tab: 'ALL', section: null, query: '', tagsExpanded: false };
  var bodyCache = Object.create(null); /* 미리보기로 한 번 불러온 글 본문 */
  var hayCache = Object.create(null);  /* 글별 검색용 문자열 캐시 */

  function badgeText(post) {
    if (post.category === 'PROJECT') return '프로젝트';
    if (post.category === 'BLOG') return '블로그';
    return post.category + ' · ' + post.section;
  }

  function pathText(post) {
    if (post.category === 'PROJECT' || post.category === 'BLOG') return post.path;
    return post.repo + '/' + post.path;
  }

  /* ---------------------------------------------------------------- helpers */
  function $(id) { return document.getElementById(id); }

  function el(tag, className) {
    var n = document.createElement(tag);
    if (className) n.className = className;
    return n;
  }

  function fmt(n) { return Number(n || 0).toLocaleString('ko-KR'); }

  /* 예상 읽기 시간(분). posts.js 의 readMin 을 쓰고, 없는 예전 데이터는 글자 수로 어림한다. */
  function readMinutes(post) {
    if (post && typeof post.readMin === 'number' && post.readMin > 0) return Math.round(post.readMin);
    var chars = (post && post.chars) || 0;
    if (!chars) return null;
    return Math.max(1, Math.round(chars / 500));
  }

  function readLabel(post) {
    var m = readMinutes(post);
    return m ? '약 ' + m + '분' : '';
  }

  function extLink(href, text, cls) {
    var a = document.createElement('a');
    if (cls) a.className = cls;
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    if (text) a.textContent = text;
    return a;
  }

  /* ------------------------------------------------------------------ theme */
  var themeBtn = $('themeToggle');

  function setTheme(theme, persist) {
    document.documentElement.setAttribute('data-theme', theme);
    var isDark = theme === 'dark';
    if (themeBtn) {
      themeBtn.setAttribute('aria-label', isDark ? '라이트 모드로 바꾸기' : '다크 모드로 바꾸기');
      themeBtn.setAttribute('title', isDark ? '라이트 모드로 보기' : '다크 모드로 보기');
    }
    var metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', isDark ? '#080f1c' : '#f3f7fc');
    if (persist) {
      try { localStorage.setItem('rntakt0517-theme', theme); } catch (e) { /* 무시 */ }
    }
  }

  setTheme(document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark', false);
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      setTheme(next, true);
    });
  }

  /* ------------------------------------------------------------------ stats */
  function renderStats() {
    var c = META.counts || {};
    var tilSecs = META.sections.filter(function (s) { return s.category === 'TIL'; });
    var csSecs = META.sections.filter(function (s) { return s.category === 'CS_STUDY'; });
    var total = $('statTotal'), totalSub = $('statTotalSub');
    var til = $('statTil'), tilSub = $('statTilSub');
    var cs = $('statCs'), csSub = $('statCsSub');
    if (total) total.textContent = fmt(c.total);
    if (totalSub) totalSub.textContent = '노트 ' + fmt(c.notes) + ' · 프로젝트 ' + fmt(c.PROJECT);
    if (til) til.textContent = fmt(c.TIL);
    if (tilSub) tilSub.textContent = tilSecs.length + '개 분야 · ' + String(META.repos.TIL.updatedAt).replace(/-/g, '.');
    if (cs) cs.textContent = fmt(c.CS_STUDY);
    if (csSub) csSub.textContent = csSecs.map(function (s) { return s.label + ' ' + s.count; }).join(' · ');
  }

  /* ---------------------------------------------------------- tabs / chips */
  function renderTabs() {
    var tabs = document.querySelectorAll('.tab');
    Array.prototype.forEach.call(tabs, function (t) {
      var on = t.getAttribute('data-tab') === state.tab;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-pressed', String(on));
    });
  }

  function setTab(tab) {
    state.tab = tab;
    state.section = null;
    state.tagsExpanded = false;
    renderTabs();
    renderTags();
    renderList();
  }

  /* 태그 칩은 posts.js 의 실제 분야(section) 메타데이터에서만 만든다.
   * 전체 탭에서는 TIL·CS_STUDY 주제 태그를 글 수가 많은 순으로 보여 주고,
   * TIL·CS_STUDY 탭에서는 그 분야의 세부 주제를 그대로 보여 준다. */
  function tagSections() {
    if (state.tab === 'TIL' || state.tab === 'CS_STUDY') {
      return META.sections.filter(function (s) { return s.category === state.tab; });
    }
    if (state.tab === 'ALL') {
      return META.sections
        .map(function (s, i) { return { s: s, order: i }; })
        .filter(function (x) { return x.s.category === 'TIL' || x.s.category === 'CS_STUDY'; })
        .sort(function (a, b) { return (b.s.count - a.s.count) || (a.order - b.order); })
        .map(function (x) { return x.s; });
    }
    return [];
  }

  function makeTagChip(sec, active) {
    var b = el('button', 'chip tag-chip' + (active ? ' is-active' : ''));
    b.type = 'button';
    b.setAttribute('aria-pressed', String(active));
    b.setAttribute('title', '#' + sec.label + ' 태그로 거르기');
    var hash = el('span', 'chip-hash');
    hash.setAttribute('aria-hidden', 'true');
    hash.textContent = '#';
    b.appendChild(hash);
    b.appendChild(document.createTextNode(sec.label));
    var n = el('span', 'chip-count');
    n.textContent = sec.count;
    b.appendChild(n);
    b.addEventListener('click', function () {
      state.section = active ? null : sec.id;
      renderTags();
      renderList();
    });
    return b;
  }

  var tagMoreBtn = $('tagMore');

  function renderTags() {
    var host = $('sectionChips');
    var bar = $('tagFilter');
    if (!host) return;
    host.textContent = '';
    var secs = tagSections();
    if (!secs.length) {
      if (bar) bar.hidden = true;
      if (tagMoreBtn) tagMoreBtn.hidden = true;
      return;
    }
    if (bar) bar.hidden = false;

    var collapsible = state.tab === 'ALL' && secs.length > TOP_TAG_LIMIT;
    var visible = secs;
    if (collapsible && !state.tagsExpanded) {
      var keep = Object.create(null);
      secs.slice(0, TOP_TAG_LIMIT).forEach(function (s) { keep[s.id] = true; });
      if (state.section) keep[state.section] = true; /* 접혀 있어도 고른 태그는 보이게 */
      visible = secs.filter(function (s) { return keep[s.id]; });
    }
    visible.forEach(function (s) {
      host.appendChild(makeTagChip(s, state.section === s.id));
    });

    if (tagMoreBtn) {
      host.appendChild(tagMoreBtn);
      tagMoreBtn.hidden = !collapsible;
      tagMoreBtn.setAttribute('aria-expanded', String(state.tagsExpanded));
      tagMoreBtn.textContent = state.tagsExpanded
        ? '접기'
        : '더 보기 +' + (secs.length - TOP_TAG_LIMIT);
      if (!tagMoreBtn.getAttribute('data-bound')) {
        tagMoreBtn.setAttribute('data-bound', '1');
        tagMoreBtn.addEventListener('click', function () {
          state.tagsExpanded = !state.tagsExpanded;
          renderTags();
        });
      }
    }
  }

  /* -------------------------------------------------------------- filtering */
  function rawTermsOf(query) {
    return String(query || '').split(/\s+/)
      .map(function (t) { return t.replace(/^#+/, ''); })
      .filter(Boolean);
  }

  function termsOf(query) {
    return rawTermsOf(query).map(function (t) { return t.toLowerCase(); });
  }

  /* 조사만 붙은 검색어(예: 스케줄링을)도 본문 키워드(스케줄링)와 만나게 한다. */
  var KO_PARTICLE_RE = /(에서는|에게서|으로는|으로|에서|에게|까지|부터|보다|처럼|마다|하고|이랑|을|를|은|는|이|가|에|의|와|과|도|만|로)$/;

  function termVariants(term) {
    var out = [term];
    if (term.length > 2 && /[가-힣]/.test(term)) {
      var stem = term.replace(KO_PARTICLE_RE, '');
      if (stem && stem !== term && stem.length >= 2) out.push(stem);
    }
    return out;
  }

  function includesTerm(hay, term) {
    var vs = termVariants(term);
    for (var i = 0; i < vs.length; i++) {
      if (hay.indexOf(vs[i]) !== -1) return true;
    }
    return false;
  }

  /* 카드에 바로 보이는 글자(제목·요약·경로·분류)만 모은 검색 문자열 */
  function visibleHay(post) {
    return [post.title, post.excerpt, post.path, post.section, post.category,
      CATEGORY_LABEL[post.category] || '', post.repo || ''].join(' ').toLowerCase();
  }

  /* 본문 키워드(posts.js)와 한 번 불러온 글 본문까지 합친 검색 문자열 */
  function searchHay(post) {
    if (hayCache[post.id]) return hayCache[post.id];
    var parts = [visibleHay(post), post.keywords || ''];
    if (post.detail) parts.push(post.detail.join(' '));
    if (bodyCache[post.id]) parts.push(bodyCache[post.id]);
    var hay = parts.join(' ').toLowerCase();
    hayCache[post.id] = hay;
    return hay;
  }

  function matches(post, terms) {
    if (!terms.length) return true;
    var hay = searchHay(post);
    for (var i = 0; i < terms.length; i++) {
      if (!includesTerm(hay, terms[i])) return false;
    }
    return true;
  }

  /* 제목·요약에는 없고 본문에서만 찾아진 검색어 */
  function bodyOnlyTerms(post, terms) {
    if (!terms.length) return [];
    var vis = visibleHay(post);
    return terms.filter(function (t) { return !includesTerm(vis, t); });
  }

  function filteredPosts() {
    var terms = termsOf(state.query);
    return POSTS.filter(function (p) {
      if (state.tab !== 'ALL' && p.category !== state.tab) return false;
      if (state.section && p.section !== state.section) return false;
      return matches(p, terms);
    });
  }

  /* -------------------------------------------------------------- highlight */
  function highlight(text, terms) {
    if (!terms || !terms.length) return document.createTextNode(text);
    var parts = terms
      .map(function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); })
      .filter(Boolean)
      .sort(function (a, b) { return b.length - a.length; });
    if (!parts.length) return document.createTextNode(text);
    var re = new RegExp('(' + parts.join('|') + ')', 'gi');
    var frag = document.createDocumentFragment();
    var last = 0;
    var m;
    while ((m = re.exec(text)) !== null) {
      if (m[0].length === 0) { re.lastIndex++; continue; }
      if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
      var mark = el('mark');
      mark.textContent = m[0];
      frag.appendChild(mark);
      last = m.index + m[0].length;
    }
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
    return frag;
  }

  /* ------------------------------------------------------------------ cards */
  function buildCard(post, terms) {
    var isProject = post.category === 'PROJECT';
    var card = el('article', 'post-card' + (isProject ? ' is-project' : ''));
    card.setAttribute('data-id', post.id);
    card.setAttribute('data-category', post.category);

    var top = el('div', 'post-top');
    var badge = el('span', 'badge');
    badge.textContent = badgeText(post);
    top.appendChild(badge);
    var meta = el('span', 'post-meta');
    var metaBits = [];
    if (isProject) metaBits.push('LIVE');
    var mins = readLabel(post);
    if (mins) metaBits.push(mins);
    if (!isProject && post.chars) metaBits.push(fmt(post.chars) + '자');
    meta.textContent = metaBits.join(' · ');
    top.appendChild(meta);
    card.appendChild(top);

    var h3 = el('h3', 'post-title');
    var btn = el('button', 'post-open');
    btn.type = 'button';
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-label', post.title + ' 미리보기 열기');
    btn.appendChild(highlight(post.title, terms));
    btn.addEventListener('click', function () { openPost(post.id, true); });
    h3.appendChild(btn);
    card.appendChild(h3);

    var ex = el('p', 'post-excerpt');
    ex.appendChild(highlight(post.excerpt, terms));
    card.appendChild(ex);

    var bodyOnly = bodyOnlyTerms(post, terms);
    if (bodyOnly.length) {
      var rawTerms = rawTermsOf(state.query);
      var hit = el('p', 'post-hit');
      hit.appendChild(document.createTextNode('본문에서 '));
      bodyOnly.forEach(function (t, idx) {
        if (idx) hit.appendChild(document.createTextNode(' · '));
        var mk = el('mark');
        mk.textContent = rawTerms[terms.indexOf(t)] || t;
        hit.appendChild(mk);
      });
      hit.appendChild(document.createTextNode(' 일치'));
      card.appendChild(hit);
    }

    var foot = el('div', 'post-foot');
    var path = el('span', 'post-path');
    path.textContent = pathText(post);
    path.title = path.textContent;
    foot.appendChild(path);

    if (isProject) {
      var links = el('span', 'post-links');
      links.appendChild(extLink(post.demo, '플레이', 'btn btn-primary btn-xs'));
      links.appendChild(extLink(post.url, '저장소', 'btn btn-ghost btn-xs'));
      foot.appendChild(links);
    } else {
      foot.appendChild(extLink(post.url, '원문 ↗', 'post-src'));
    }
    card.appendChild(foot);
    return card;
  }

  /* ------------------------------------------------------------------- list */
  function renderList() {
    var host = postsRoot;
    var countEl = $('resultsCount');
    var empty = $('emptyState');
    if (!host) return;

    var terms = termsOf(state.query);
    var list = filteredPosts();
    host.textContent = '';

    var resetBtn = $('resetFilters');
    if (resetBtn) resetBtn.hidden = !(terms.length || state.tab !== 'ALL' || state.section);

    if (countEl) {
      countEl.textContent = '';
      var scope = state.tab === 'ALL' ? '전체' : CATEGORY_LABEL[state.tab];
      if (state.section) scope += ' · #' + state.section;
      var strong = el('strong');
      strong.textContent = fmt(list.length);
      if (terms.length) {
        countEl.appendChild(document.createTextNode('검색 결과 '));
        countEl.appendChild(strong);
        countEl.appendChild(document.createTextNode('개 · ' + scope + ' · “' + state.query.trim() + '”'));
      } else {
        countEl.appendChild(document.createTextNode(scope + ' '));
        countEl.appendChild(strong);
        countEl.appendChild(document.createTextNode('개'));
      }
    }

    if (!list.length) {
      if (empty) empty.hidden = false;
      var emptyTitle = $('emptyTitle');
      var emptyDesc = $('emptyDesc');
      var emptyClearQuery = $('emptyClearQuery');
      if (emptyTitle) emptyTitle.textContent = terms.length ? '검색 결과가 없어요.' : '조건에 맞는 글이 없어요.';
      if (emptyDesc) {
        if (terms.length) {
          emptyDesc.textContent = '“' + state.query.trim() + '”와 일치하는 글이 없어요. 다른 키워드로 찾아보거나 검색어를 지워 보세요.';
        } else if (state.section) {
          emptyDesc.textContent = '#' + state.section + ' 태그에 글이 없어요. 다른 태그를 골라 보세요.';
        } else {
          emptyDesc.textContent = '다른 태그나 카테고리를 골라 보세요.';
        }
      }
      if (emptyClearQuery) emptyClearQuery.hidden = !(terms.length && (state.tab !== 'ALL' || state.section));
      host.hidden = true;
      return;
    }
    if (empty) empty.hidden = true;
    host.hidden = false;

    var frag = document.createDocumentFragment();
    META.sections.forEach(function (sec) {
      var items = list.filter(function (p) { return p.section === sec.id; });
      if (!items.length) return;
      var group = el('section', 'post-group');
      group.setAttribute('aria-label', sec.label + ' 글 목록');

      var head = el('div', 'group-head');
      var h2 = el('h2', 'group-title');
      h2.textContent = sec.label;
      head.appendChild(h2);
      var gc = el('span', 'group-count');
      gc.textContent = items.length;
      head.appendChild(gc);
      var cat = el('span', 'group-cat');
      cat.textContent = CATEGORY_LABEL[sec.category];
      head.appendChild(cat);
      group.appendChild(head);

      var grid = el('div', 'post-grid');
      items.forEach(function (p) { grid.appendChild(buildCard(p, terms)); });
      group.appendChild(grid);
      frag.appendChild(group);
    });
    host.appendChild(frag);
  }

  /* ----------------------------------------------------------------- dialog */
  var dialog = $('postDialog');
  var dTitle = $('dialogTitle');
  var dBadge = $('dialogBadge');
  var dPath = $('dialogPath');
  var dBody = $('dialogBody');
  var dSource = $('dialogSource');
  var dSourceLabel = $('dialogSourceLabel');
  var dMeta = $('dialogMeta');
  var dClose = $('dialogClose');
  var dCopy = $('copyLinkBtn');

  var currentId = null;
  var activeController = null;
  var mdCache = Object.create(null);
  var copyTimer = null;

  function postHash(id) { return '#post/' + encodeURIComponent(id); }

  function idFromHash() {
    var h = location.hash || '';
    if (h.indexOf('#post/') !== 0) return null;
    try { return decodeURIComponent(h.slice(6)); } catch (e) { return null; }
  }

  function setDialogHeader(post) {
    var isProject = post.category === 'PROJECT';
    if (dBadge) dBadge.textContent = badgeText(post);
    if (dTitle) dTitle.textContent = post.title;
    if (dPath) dPath.textContent = pathText(post);
    if (dSource) dSource.href = post.url;
    if (dSourceLabel) dSourceLabel.textContent = isProject ? '저장소' : 'GitHub 원문';
    if (dCopy) { dCopy.textContent = '링크 복사'; dCopy.classList.remove('is-copied'); }
    if (dMeta) {
      dMeta.textContent = '';
      var mins = readLabel(post);
      if (mins) {
        var read = el('span', 'dialog-read');
        read.textContent = mins + ' 읽기';
        dMeta.appendChild(read);
      }
      if (!isProject && post.chars) {
        if (dMeta.firstChild) {
          var sep = el('span', 'dialog-sep');
          sep.setAttribute('aria-hidden', 'true');
          sep.textContent = '·';
          dMeta.appendChild(sep);
        }
        var chars = el('span', 'dialog-chars');
        chars.textContent = fmt(post.chars) + '자';
        dMeta.appendChild(chars);
      }
    }
  }

  /* ------------------------------------------------------- prev / next nav */
  /* 이전 글·다음 글은 같은 묶음(블로그 글끼리, TIL·CS_STUDY 는 같은 분야끼리) 안에서 찾는다.
   * 목록 카드 순서를 읽는 순서로 보되, 블로그 목록은 최신순이라 뒤집어 오래된 글 → 새 글 순으로 만든다. */
  function neighborsOf(post) {
    var group = POSTS.filter(function (p) {
      return p.category === post.category && p.section === post.section;
    });
    if (post.category === 'BLOG') group = group.slice().reverse();
    var idx = -1;
    for (var i = 0; i < group.length; i++) {
      if (group[i].id === post.id) { idx = i; break; }
    }
    if (idx === -1) return { prev: null, next: null };
    return {
      prev: idx > 0 ? group[idx - 1] : null,
      next: idx < group.length - 1 ? group[idx + 1] : null
    };
  }

  function navLink(target, dir) {
    if (!target) {
      var ghost = el('span', 'post-nav-empty');
      ghost.setAttribute('aria-hidden', 'true');
      return ghost;
    }
    var a = el('a', 'post-nav-link is-' + dir);
    a.href = postHash(target.id);
    a.setAttribute('rel', dir === 'prev' ? 'prev' : 'next');
    var k = el('span', 'post-nav-dir');
    k.textContent = dir === 'prev' ? '← 이전 글' : '다음 글 →';
    a.appendChild(k);
    var t = el('span', 'post-nav-title');
    t.textContent = target.title;
    a.appendChild(t);
    var bits = [badgeText(target)];
    var mins = readLabel(target);
    if (mins) bits.push(mins);
    var m = el('span', 'post-nav-meta');
    m.textContent = bits.join(' · ');
    a.appendChild(m);
    a.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return; /* 새 탭 열기는 기본 동작에 맡긴다 */
      e.preventDefault();
      openPost(target.id, true);
    });
    return a;
  }

  function appendPostNav(post) {
    if (!dBody || post.category === 'PROJECT') return;
    var nb = neighborsOf(post);
    if (!nb.prev && !nb.next) return;
    var nav = el('nav', 'post-nav');
    nav.setAttribute('aria-label', '이전 글·다음 글');
    nav.appendChild(navLink(nb.prev, 'prev'));
    nav.appendChild(navLink(nb.next, 'next'));
    dBody.appendChild(nav);
  }

  function openPost(id, updateHash) {
    var post = POST_BY_ID[id];
    if (!post) return;
    showPost(post, updateHash);
  }

  function showPost(post, updateHash) {
    currentId = post.id;
    if (activeController) { try { activeController.abort(); } catch (e) { /* 무시 */ } activeController = null; }

    setDialogHeader(post);
    if (dBody) { dBody.textContent = ''; dBody.scrollTop = 0; }

    if (dialog && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
      document.documentElement.classList.add('dialog-open');
    }

    if (updateHash) {
      var want = postHash(post.id);
      if (location.hash !== want) {
        try { history.pushState(null, '', want); } catch (e) { location.hash = want; }
      }
    }

    if (post.category === 'PROJECT') { renderProjectDetail(post); return; }
    loadMarkdown(post);
  }

  function onDialogClosed() {
    /* close 이벤트가 늦게 도착한 사이 다른 글이 바로 열렸으면 그 글을 건드리지 않는다. */
    if (dialog && dialog.open) return;
    if (activeController) { try { activeController.abort(); } catch (e) { /* 무시 */ } activeController = null; }
    currentId = null;
    document.documentElement.classList.remove('dialog-open');
    if (location.hash.indexOf('#post/') === 0) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* 무시 */ }
    }
  }

  function syncFromHash() {
    var id = idFromHash();
    var post = id ? POST_BY_ID[id] : null;
    if (post) {
      if (currentId === post.id && dialog && dialog.open) return;
      showPost(post, false);
    } else if (dialog && dialog.open) {
      dialog.close();
    }
  }

  function copyLink() {
    if (!currentId) return;
    var url = location.origin + location.pathname + postHash(currentId);
    var done = function () {
      if (!dCopy) return;
      dCopy.textContent = '복사됨 ✓';
      dCopy.classList.add('is-copied');
      if (copyTimer) clearTimeout(copyTimer);
      copyTimer = setTimeout(function () {
        dCopy.textContent = '링크 복사';
        dCopy.classList.remove('is-copied');
      }, 1700);
    };
    var fallback = function () {
      try {
        var ta = document.createElement('textarea');
        ta.value = url;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        done();
      } catch (e) { /* 복사 불가 */ }
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(url).then(done, fallback);
    } else {
      fallback();
    }
  }

  function renderProjectDetail(post) {
    if (!dBody) return;
    var box = el('div', 'md project-detail');
    (post.detail || []).forEach(function (t) {
      var p = el('p');
      p.textContent = t;
      box.appendChild(p);
    });
    var cta = el('div', 'project-cta');
    cta.appendChild(extLink(post.demo, '게임 플레이하기 ↗', 'btn btn-primary'));
    cta.appendChild(extLink(post.url, 'GitHub 저장소 ↗', 'btn btn-ghost'));
    box.appendChild(cta);
    dBody.appendChild(box);
  }

  function addMdFooter(post) {
    var note = el('div', 'md-note');
    var left = el('span');
    left.textContent = (post.category === 'BLOG')
      ? ('원본 · ' + post.path + ' (main)')
      : ('원본 · ' + post.repo + ' / ' + post.path + ' (master)');
    note.appendChild(left);
    note.appendChild(extLink(post.url, 'GitHub에서 열기 ↗', ''));
    dBody.appendChild(note);
  }

  function loadMarkdown(post) {
    if (mdCache[post.id]) {
      dBody.appendChild(mdCache[post.id].cloneNode(true));
      addMdFooter(post);
      appendPostNav(post);
      return;
    }

    var loading = el('div', 'md-loading');
    var sp = el('span', 'spinner');
    sp.setAttribute('aria-hidden', 'true');
    loading.appendChild(sp);
    loading.appendChild(document.createTextNode(post.category === 'BLOG' ? '글을 불러오는 중…' : 'GitHub에서 원문을 불러오는 중…'));
    dBody.appendChild(loading);

    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    activeController = ctrl;
    var opts = { cache: 'default' };
    if (ctrl) opts.signal = ctrl.signal;

    fetch(post.raw, opts).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.text();
    }).then(function (text) {
      var node = renderMarkdown(text, post);
      mdCache[post.id] = node;
      bodyCache[post.id] = String(text).toLowerCase();
      delete hayCache[post.id];
      if (String(state.query || '').trim()) renderList(); /* 열어 본 본문도 검색에 반영 */
      if (currentId !== post.id || !dialog || !dialog.open) return;
      dBody.textContent = '';
      dBody.appendChild(node.cloneNode(true));
      addMdFooter(post);
      appendPostNav(post);
    }).catch(function (err) {
      if (err && err.name === 'AbortError') return;
      if (currentId !== post.id || !dialog || !dialog.open) return;
      dBody.textContent = '';
      var box = el('div', 'md-error');
      var strong = el('strong');
      strong.textContent = '미리보기를 불러오지 못했어요.';
      var msg = el('p');
      msg.textContent = (post.category === 'BLOG' ? '네트워크 상태를 확인해 주세요. ' : '네트워크 상태나 GitHub 접속을 확인해 주세요. ') + '원문은 GitHub에서 바로 읽을 수 있어요.';
      box.appendChild(strong);
      box.appendChild(msg);
      box.appendChild(extLink(post.url, 'GitHub에서 원문 보기 ↗', 'btn btn-primary'));
      dBody.appendChild(box);
      appendPostNav(post);
    });
  }

  /* --------------------------------------------- Markdown → DOM (XSS-safe) */
  var SAFE_PROTO = /^https?:\/\//i;
  var HAS_SCHEME = /^[a-z][a-z0-9+.\-]*:/i;

  function resolveUrl(href, dirUrl, forImage) {
    if (!href) return null;
    href = String(href).trim();
    if (href.charAt(0) === '#') return null;
    if (SAFE_PROTO.test(href)) return href;
    if (HAS_SCHEME.test(href)) return null; /* javascript:, data: 등 차단 */
    try {
      var u = new URL(href, dirUrl);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
      if (!forImage && u.hostname === 'raw.githubusercontent.com') {
        var m = u.pathname.match(/^\/([^/]+)\/([^/]+)\/([^/]+)\/(.*)$/);
        if (m) return 'https://github.com/' + m[1] + '/' + m[2] + '/blob/' + m[3] + '/' + m[4];
      }
      return u.href;
    } catch (e) {
      return null;
    }
  }

  var INLINE_PATTERNS = [
    { type: 'code', re: /`([^`\n]+)`/ },
    { type: 'image', re: /!\[([^\]]*)\]\(\s*([^)\n]+?)\s*\)/ },
    { type: 'link', re: /\[([^\]]+)\]\(\s*([^)\n]+?)\s*\)/ },
    { type: 'strong', re: /\*\*([^*\n]+)\*\*/ },
    { type: 'strong', re: /__([^_\n]+)__/ },
    { type: 'em', re: /\*([^*\n\s][^*\n]*?)\*/ },
    { type: 'em', re: /(?<![\w])_([^_\n\s][^_\n]*?)_(?![\w])/ },
    { type: 'htmlimg', re: /<img\s[^>\n]*>/i },
    { type: 'br', re: /<br\s*\/?>/i },
    { type: 'autolink', re: /<(https?:\/\/[^>\s]+)>/ },
    { type: 'url', re: /(https?:\/\/[^\s<>()]+)/ }
  ];

  function appendInline(parent, text, ctx, noLinks) {
    if (text === null || text === undefined) return;
    var rest = String(text);
    var guard = 0;
    while (rest.length && guard++ < 5000) {
      var best = null;
      for (var k = 0; k < INLINE_PATTERNS.length; k++) {
        var pat = INLINE_PATTERNS[k];
        if (noLinks && (pat.type === 'link' || pat.type === 'image' || pat.type === 'htmlimg' || pat.type === 'autolink' || pat.type === 'url')) continue;
        pat.re.lastIndex = 0;
        var m = pat.re.exec(rest);
        if (m && (best === null || m.index < best.m.index)) best = { pat: pat, m: m };
      }
      if (!best) { parent.appendChild(document.createTextNode(rest)); return; }

      var mm = best.m;
      var type = best.pat.type;
      if (mm.index > 0) parent.appendChild(document.createTextNode(rest.slice(0, mm.index)));
      var consumed = mm.index + mm[0].length;
      var node = null;

      if (type === 'code') {
        node = el('code');
        node.textContent = mm[1];
      } else if (type === 'strong') {
        node = el('strong');
        appendInline(node, mm[1], ctx, noLinks);
      } else if (type === 'em') {
        node = el('em');
        appendInline(node, mm[1], ctx, noLinks);
      } else if (type === 'br') {
        node = el('br');
      } else if (type === 'autolink') {
        node = extLink(mm[1], '', '');
        node.textContent = mm[1];
      } else if (type === 'url') {
        var urlText = mm[1].replace(/[.,;:!?]+$/, '');
        consumed -= (mm[1].length - urlText.length);
        node = extLink(urlText, '', '');
        node.textContent = urlText;
      } else if (type === 'link') {
        var hrefTarget = mm[2].replace(/\s+"[^"]*"\s*$/, '').trim();
        var href = resolveUrl(hrefTarget, ctx.dirUrl, false);
        if (href) {
          node = extLink(href, '', '');
          appendInline(node, mm[1], ctx, true);
        } else {
          node = el('span', 'md-anchor');
          node.title = '원문 문서 안의 목차 링크';
          appendInline(node, mm[1], ctx, true);
        }
      } else if (type === 'htmlimg') {
        /* 원문에 섞여 있는 <img> 태그는 src·alt·width 속성만 안전하게 읽는다. style·이벤트 핸들러는 무시. */
        var attrs = Object.create(null);
        var attrRe = /([a-zA-Z][a-zA-Z0-9:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
        var am;
        while ((am = attrRe.exec(mm[0])) !== null) {
          attrs[am[1].toLowerCase()] = (am[2] !== undefined) ? am[2] : ((am[3] !== undefined) ? am[3] : am[4]);
        }
        var rawSrc = String(attrs.src || '').replace(/\\/g, '/');
        var imgSrc = resolveUrl(rawSrc, ctx.dirUrl, true);
        if (imgSrc) {
          var im = document.createElement('img');
          im.src = imgSrc;
          im.alt = attrs.alt || '';
          im.loading = 'lazy';
          im.referrerPolicy = 'no-referrer';
          if (attrs.width && /^\d{1,4}$/.test(attrs.width)) im.setAttribute('width', attrs.width);
          im.addEventListener('error', function (ev) {
            var t = ev.currentTarget || im;
            if (t && t.parentNode) t.parentNode.removeChild(t);
          });
          node = im;
        } else {
          node = document.createTextNode(attrs.alt || '');
        }
      } else if (type === 'image') {
        var srcTarget = mm[2].replace(/\s+"[^"]*"\s*$/, '').trim();
        var src = resolveUrl(srcTarget, ctx.dirUrl, true);
        if (src) {
          var wrap = el('a', 'md-img-link');
          wrap.href = src;
          wrap.target = '_blank';
          wrap.rel = 'noopener noreferrer';
          var img = document.createElement('img');
          img.src = src;
          img.alt = mm[1] || '';
          img.loading = 'lazy';
          img.referrerPolicy = 'no-referrer';
          img.addEventListener('error', function (ev) {
            var t = ev.currentTarget || img;
            var p = t && t.parentNode;
            if (p && p.parentNode) p.parentNode.removeChild(p);
          });
          wrap.appendChild(img);
          node = wrap;
        } else {
          node = document.createTextNode(mm[1] || '');
        }
      }

      if (node) parent.appendChild(node);
      rest = rest.slice(consumed);
    }
    if (rest) parent.appendChild(document.createTextNode(rest));
  }

  function indentOf(line) {
    var m = line.match(/^[ \t]*/)[0];
    var n = 0;
    for (var k = 0; k < m.length; k++) n += (m.charAt(k) === '\t') ? 4 : 1;
    return n;
  }

  function isListLine(line) {
    return /^\s*(?:[-*+]|\d+[.)])\s+/.test(line);
  }

  function isHrLine(line) {
    return /^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line);
  }

  function isFenceLine(line) {
    return /^\s*(```+|~~~+)\s*[\w+#-]*\s*$/.test(line);
  }

  function isHeadingLine(line) {
    return /^\s{0,3}#{1,6}\s+/.test(line);
  }

  function isQuoteLine(line) {
    return /^\s*>/.test(line);
  }

  function isBlockStart(line) {
    return isFenceLine(line) || isHeadingLine(line) || isQuoteLine(line) || isListLine(line) || isHrLine(line);
  }

  function isTableSep(line) {
    return /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(line);
  }

  function splitRow(line) {
    var s = String(line).trim();
    if (s.charAt(0) === '|') s = s.slice(1);
    if (s.charAt(s.length - 1) === '|') s = s.slice(0, -1);
    var cells = [];
    var cur = '';
    var esc = false;
    for (var k = 0; k < s.length; k++) {
      var ch = s.charAt(k);
      if (esc) { cur += ch; esc = false; continue; }
      if (ch === '\\') { esc = true; continue; }
      if (ch === '|') { cells.push(cur.trim()); cur = ''; continue; }
      cur += ch;
    }
    cells.push(cur.trim());
    return cells;
  }

  function appendTable(parent, lines, start, ctx) {
    var head = splitRow(lines[start]);
    var sep = splitRow(lines[start + 1]);
    var aligns = sep.map(function (c) {
      var l = c.charAt(0) === ':';
      var r = c.charAt(c.length - 1) === ':';
      return (l && r) ? 'center' : (r ? 'right' : (l ? 'left' : ''));
    });
    var wrapBox = el('div', 'md-table-wrap');
    var table = el('table');
    var thead = el('thead');
    var tr = el('tr');
    head.forEach(function (c, idx) {
      var th = el('th');
      if (aligns[idx]) th.style.textAlign = aligns[idx];
      appendInline(th, c, ctx, false);
      tr.appendChild(th);
    });
    thead.appendChild(tr);
    table.appendChild(thead);

    var tbody = el('tbody');
    var i = start + 2;
    while (i < lines.length && lines[i].trim() !== '' && lines[i].indexOf('|') !== -1) {
      var cells = splitRow(lines[i]);
      var row = el('tr');
      for (var k = 0; k < head.length; k++) {
        var td = el('td');
        if (aligns[k]) td.style.textAlign = aligns[k];
        appendInline(td, cells[k] || '', ctx, false);
        row.appendChild(td);
      }
      tbody.appendChild(row);
      i++;
    }
    table.appendChild(tbody);
    wrapBox.appendChild(table);
    parent.appendChild(wrapBox);
    return i;
  }

  function parseList(lines, start, ctx) {
    var baseIndent = indentOf(lines[start]);
    var block = [];
    var i = start;
    while (i < lines.length) {
      var l = lines[i];
      if (l.trim() === '') {
        var k = i + 1;
        while (k < lines.length && lines[k].trim() === '') k++;
        if (k < lines.length && indentOf(lines[k]) > baseIndent && !isHeadingLine(lines[k]) && !isHrLine(lines[k])) {
          block.push('');
          i++;
          continue;
        }
        break;
      }
      if (isListLine(l) || indentOf(l) > baseIndent) {
        if (indentOf(l) === 0 && isHeadingLine(l)) break;
        block.push(l);
        i++;
        continue;
      }
      break;
    }

    var container = el('div', 'md-list');
    var stack = [];
    var j = 0;
    while (j < block.length) {
      var raw = block[j];
      if (raw.trim() === '') { j++; continue; }
      var m = raw.match(/^(\s*)([-*+]|\d+[.)])\s+([\s\S]*)$/);
      var indent = indentOf(raw);

      if (m) {
        var ordered = /\d/.test(m[2]);
        while (stack.length && indent < stack[stack.length - 1].indent) stack.pop();
        var top = stack[stack.length - 1];
        if (!top) {
          var list1 = document.createElement(ordered ? 'ol' : 'ul');
          container.appendChild(list1);
          stack.push({ indent: indent, list: list1, ordered: ordered, li: null });
        } else if (indent > top.indent) {
          var sub = document.createElement(ordered ? 'ol' : 'ul');
          (top.li || top.list.lastElementChild || top.list).appendChild(sub);
          stack.push({ indent: indent, list: sub, ordered: ordered, li: null });
        } else if (ordered !== top.ordered) {
          stack.pop();
          var sib = document.createElement(ordered ? 'ol' : 'ul');
          top.list.parentNode.insertBefore(sib, top.list.nextSibling);
          stack.push({ indent: indent, list: sib, ordered: ordered, li: null });
        }
        var cur = stack[stack.length - 1];
        var li = document.createElement('li');
        var itemText = m[3].trim();
        var itemFence = itemText.match(/^(```+|~~~+)\s*([\w+#-]*)\s*$/);
        var itemHead = itemText.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
        if (itemFence) {
          /* "- ```python" 처럼 리스트 항목이 코드 블록으로 시작하는 경우 */
          var iMark = itemFence[1].slice(0, 3);
          var iBuf = [];
          var k2 = j + 1;
          while (k2 < block.length && block[k2].trim().indexOf(iMark) !== 0) { iBuf.push(block[k2]); k2++; }
          if (k2 < block.length) k2++;
          var iMin = Infinity;
          iBuf.forEach(function (b) { if (b.trim()) iMin = Math.min(iMin, indentOf(b)); });
          if (!isFinite(iMin)) iMin = 0;
          var iPre = el('pre');
          var iCode = el('code');
          if (itemFence[2]) iCode.className = 'lang-' + itemFence[2].toLowerCase();
          iCode.textContent = iBuf.map(function (b) { return b.slice(Math.min(iMin, indentOf(b))); }).join('\n');
          iPre.appendChild(iCode);
          li.appendChild(iPre);
          j = k2;
        } else if (itemHead) {
          /* "- #### 제목" 처럼 리스트 항목이 제목으로 시작하는 경우 */
          var iLvl = Math.min(itemHead[1].length + 1, 6);
          var iH = document.createElement('h' + iLvl);
          iH.className = 'md-h' + itemHead[1].length;
          appendInline(iH, itemHead[2], ctx, false);
          li.appendChild(iH);
          j++;
        } else {
          appendInline(li, itemText, ctx, false);
          j++;
        }
        cur.list.appendChild(li);
        cur.li = li;
        continue;
      }

      var topNow = stack[stack.length - 1];
      if (!topNow || !topNow.li) { j++; continue; }

      var f = raw.match(/^\s*(```+|~~~+)\s*([\w+#-]*)\s*$/);
      if (f) {
        var mark = f[1].slice(0, 3);
        var buf = [];
        j++;
        while (j < block.length && block[j].trim().indexOf(mark) !== 0) { buf.push(block[j]); j++; }
        if (j < block.length) j++;
        var minIndent = Infinity;
        buf.forEach(function (b) { if (b.trim()) minIndent = Math.min(minIndent, indentOf(b)); });
        if (!isFinite(minIndent)) minIndent = 0;
        var pre = el('pre');
        var code = el('code');
        if (f[2]) code.className = 'lang-' + f[2].toLowerCase();
        code.textContent = buf.map(function (b) {
          var cut = Math.min(minIndent, indentOf(b));
          return b.slice(cut);
        }).join('\n');
        pre.appendChild(code);
        topNow.li.appendChild(pre);
        continue;
      }

      var cont = raw.trim();
      if (isHrLine(cont)) { j++; continue; }
      if (cont.indexOf('|') !== -1 && j + 1 < block.length && isTableSep(block[j + 1])) {
        j = appendTable(topNow.li, block, j, ctx);
        continue;
      }
      if (isQuoteLine(raw)) {
        /* 리스트 항목 안에 들어간 인용문/코드 스니펫 */
        var qlines = [];
        while (j < block.length && isQuoteLine(block[j])) {
          qlines.push(block[j].replace(/^\s*>\s?/, ''));
          j++;
        }
        var qnode = el('blockquote');
        renderBlocks(qnode, qlines, ctx);
        topNow.li.appendChild(qnode);
        continue;
      }
      var last = topNow.li.lastChild;
      if (last && last.nodeType === 1 && last.tagName === 'P') {
        appendInline(last, ' ' + cont, ctx, false);
      } else {
        var cp = el('p');
        appendInline(cp, cont, ctx, false);
        topNow.li.appendChild(cp);
      }
      j++;
    }

    return { node: container, next: i };
  }

  function renderBlocks(parent, lines, ctx) {
    var i = 0;
    while (i < lines.length) {
      var line = lines[i];
      if (/^\s*$/.test(line)) { i++; continue; }

      var fence = line.match(/^\s*(```+|~~~+)\s*([\w+#-]*)\s*$/);
      if (fence) {
        var mark = fence[1].slice(0, 3);
        var lang = fence[2] || '';
        var buf = [];
        i++;
        while (i < lines.length && lines[i].trim().indexOf(mark) !== 0) { buf.push(lines[i]); i++; }
        if (i < lines.length) i++;
        var pre = el('pre');
        var code = el('code');
        if (lang) code.className = 'lang-' + lang.toLowerCase();
        code.textContent = buf.join('\n');
        pre.appendChild(code);
        parent.appendChild(pre);
        continue;
      }

      if (isHrLine(line)) { parent.appendChild(el('hr')); i++; continue; }

      var h = line.match(/^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/);
      if (h) {
        var lvl = Math.min(h[1].length + 1, 6); /* 대화상자 안에서는 h1 을 h2 로 낮춘다 */
        var hn = document.createElement('h' + lvl);
        hn.className = 'md-h' + h[1].length;
        appendInline(hn, h[2], ctx, false);
        parent.appendChild(hn);
        i++;
        continue;
      }

      if (line.indexOf('|') !== -1 && i + 1 < lines.length && isTableSep(lines[i + 1])) {
        i = appendTable(parent, lines, i, ctx);
        continue;
      }

      if (isQuoteLine(line)) {
        var qbuf = [];
        while (i < lines.length && isQuoteLine(lines[i])) {
          qbuf.push(lines[i].replace(/^\s*>\s?/, ''));
          i++;
        }
        var bq = el('blockquote');
        renderBlocks(bq, qbuf, ctx);
        parent.appendChild(bq);
        continue;
      }

      if (isListLine(line)) {
        var res = parseList(lines, i, ctx);
        parent.appendChild(res.node);
        i = res.next;
        continue;
      }

      var pbuf = [line.trim()];
      i++;
      while (i < lines.length && lines[i].trim() !== '' && !isBlockStart(lines[i])) {
        if (lines[i].indexOf('|') !== -1 && i + 1 < lines.length && isTableSep(lines[i + 1])) break;
        pbuf.push(lines[i].trim());
        i++;
      }
      var p = el('p');
      appendInline(p, pbuf.join(' '), ctx, false);
      parent.appendChild(p);
    }
  }

  function renderMarkdown(text, post) {
    var dirUrl = post.raw.slice(0, post.raw.lastIndexOf('/') + 1);
    var ctx = { dirUrl: dirUrl };
    var root = el('div', 'md');
    var lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    renderBlocks(root, lines, ctx);
    return root;
  }

  /* ---------------------------------------------------------------- wiring */
  function isTypingTarget(t) {
    if (!t) return false;
    var tag = t.tagName || '';
    return /^(INPUT|TEXTAREA|SELECT)$/.test(tag) || t.isContentEditable === true;
  }

  function init() {
    renderStats();

    Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (tab) {
      var key = tab.getAttribute('data-tab');
      var cnt = tab.querySelector('.tab-count');
      var num = (key === 'ALL') ? (META.counts && META.counts.total) : (META.counts && META.counts[key]);
      if (cnt && num !== undefined) cnt.textContent = fmt(num);
      tab.addEventListener('click', function () { setTab(key); });
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-goto]'), function (btn) {
      btn.addEventListener('click', function () {
        setTab(btn.getAttribute('data-goto'));
        var target = $('postsSection');
        if (target && typeof target.scrollIntoView === 'function') {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    });

    var input = $('searchInput');
    var clear = $('searchClear');

    function applyQuery(value, focusInput) {
      state.query = value;
      if (input) {
        input.value = value;
        if (focusInput) input.focus();
      }
      if (clear) clear.hidden = !value;
      renderList();
    }

    function resetAll() {
      state.tab = 'ALL';
      state.section = null;
      state.tagsExpanded = false;
      applyQuery('', false);
      renderTabs();
      renderTags();
    }

    if (input) {
      input.addEventListener('input', function () {
        state.query = input.value;
        if (clear) clear.hidden = !input.value;
        renderList();
      });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && input.value) {
          e.preventDefault();
          applyQuery('', false);
        }
      });
    }
    if (clear) {
      clear.addEventListener('click', function () { applyQuery('', true); });
    }

    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && !(dialog && dialog.open) && !isTypingTarget(e.target)) {
        e.preventDefault();
        if (input) input.focus();
      }
    });

    var reset = $('emptyReset');
    if (reset) reset.addEventListener('click', resetAll);

    var resetTop = $('resetFilters');
    if (resetTop) {
      resetTop.addEventListener('click', function () {
        resetAll();
        if (input) input.focus();
      });
    }

    var emptyClearQuery = $('emptyClearQuery');
    if (emptyClearQuery) {
      emptyClearQuery.addEventListener('click', function () {
        applyQuery('', true);
      });
    }

    if (dialog) {
      if (dClose) dClose.addEventListener('click', function () { dialog.close(); });
      if (dCopy) dCopy.addEventListener('click', copyLink);
      dialog.addEventListener('click', function (e) {
        if (e.target === dialog) dialog.close();
      });
      dialog.addEventListener('close', onDialogClosed);
      window.addEventListener('popstate', syncFromHash);
      window.addEventListener('hashchange', syncFromHash);
    }

    renderTabs();
    renderTags();
    renderList();
    syncFromHash();
  }

  init();
})();
