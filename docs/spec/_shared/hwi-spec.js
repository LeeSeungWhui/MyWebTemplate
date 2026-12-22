(() => {
  'use strict';

  const STATUS_LABELS = { draft: '초안', review: '검토중', approved: '승인됨', done: '완료' };

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function currentPage() {
    if (document.body.dataset.page) return document.body.dataset.page;
    try {
      return decodeURIComponent(location.pathname.split('/').pop()) || 'index.html';
    } catch (err) {
      return location.pathname.split('/').pop() || 'index.html';
    }
  }

  function renderChrome() {
    const nav = window.HWI_SPEC_NAV;
    if (!nav || typeof nav !== 'object') return;

    const root = document.body.dataset.root || '.';
    const tabId = document.body.dataset.tab || '';
    const current = currentPage();
    const tabs = Array.isArray(nav.tabs) ? nav.tabs : [];

    const header = make('header', 'portal-header');
    const inner = make('div', 'portal-header-inner');
    const topRow = make('div', 'portal-top-row');

    const brand = make('a', 'portal-brand');
    brand.href = `${root}/index.html`;
    brand.appendChild(make('span', 'portal-badge', nav.project || ''));
    brand.appendChild(make('span', 'portal-title', nav.title || '기획 · 설계 포털'));
    topRow.appendChild(brand);

    const meta = make('div', 'portal-meta');
    meta.appendChild(make('span', '', `최종수정: ${nav.updated || ''}`));
    const status = nav.status || 'draft';
    const statusBadge = make('span', 'status-badge', STATUS_LABELS[status] || status);
    statusBadge.dataset.status = status;
    meta.appendChild(statusBadge);
    const printBtn = make('button', 'action-btn', '인쇄 / PDF');
    printBtn.type = 'button';
    printBtn.dataset.action = 'print';
    meta.appendChild(printBtn);
    topRow.appendChild(meta);
    inner.appendChild(topRow);

    const gnb = make('nav', 'gnb-tabs');
    gnb.setAttribute('aria-label', '주 메뉴');
    tabs.forEach((tab) => {
      const link = make('a', 'gnb-tab');
      link.href = `${root}/${tab.id}/index.html`;
      link.appendChild(make('span', 'tab-num', tab.num || ''));
      link.appendChild(document.createTextNode(tab.label || ''));
      if (tabId && tab.id === tabId) {
        link.classList.add('is-active');
        link.setAttribute('aria-current', 'page');
      }
      gnb.appendChild(link);
    });
    inner.appendChild(gnb);
    header.appendChild(inner);
    document.body.prepend(header);

    if (tabId) {
      const layout = document.querySelector('.portal-layout');
      if (!layout) return;
      const tab = tabs.find((item) => item.id === tabId);
      const aside = make('aside', 'side-nav');
      aside.appendChild(make('p', 'side-nav-title', (tab && tab.title) || tabId));
      const list = make('ul');
      const pages = tab && Array.isArray(tab.pages) ? tab.pages : [];
      pages.forEach((page) => {
        const item = make('li');
        const link = make('a', '', page.label || page.file || '');
        link.href = `${root}/${tabId}/${encodeURIComponent(page.file || '')}`;
        if (page.file === current) {
          link.classList.add('is-active');
          link.setAttribute('aria-current', 'page');
        }
        item.appendChild(link);
        list.appendChild(item);
      });
      aside.appendChild(list);
      layout.prepend(aside);
      if (nav.project) document.title += ` — ${nav.project}`;
    }
  }

  function bindPrint() {
    document.querySelectorAll('[data-action="print"]').forEach((btn) => {
      btn.addEventListener('click', () => window.print());
    });
  }

  function bindChecklist() {
    document.querySelectorAll('.checklist input[type="checkbox"]').forEach((cb) => {
      const li = cb.closest('li');
      const sync = () => {
        if (li) li.classList.toggle('is-checked', cb.checked);
      };
      cb.addEventListener('change', sync);
      sync();
    });
  }

  function bindThumbs() {
    document.querySelectorAll('.screen-card').forEach((card) => {
      const img = card.querySelector('.screen-image-frame img');
      const thumbs = Array.from(card.querySelectorAll('.thumb-btn'));
      if (!img || thumbs.length === 0) return;

      card.classList.add('has-states');

      const printStates = make('div', 'print-states');
      thumbs.forEach((btn) => {
        const caption = (btn.textContent || '').trim();
        const figure = make('figure');
        const stateImg = make('img');
        stateImg.src = btn.dataset.src || img.getAttribute('src') || '';
        stateImg.alt = btn.dataset.alt || caption;
        figure.appendChild(stateImg);
        figure.appendChild(make('figcaption', '', caption));
        printStates.appendChild(figure);
      });
      const visual = card.querySelector('.screen-visual');
      if (visual) visual.appendChild(printStates);
      else card.appendChild(printStates);

      thumbs.forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!btn.dataset.src) return;
          img.src = btn.dataset.src;
          img.alt = btn.dataset.alt || (btn.textContent || '').trim();
          thumbs.forEach((b) => b.classList.toggle('is-active', b === btn));
        });
      });
    });
  }

  function bindLightbox() {
    const lightbox = make('div', 'lightbox');
    const lightboxImg = make('img');
    lightbox.appendChild(lightboxImg);
    document.body.appendChild(lightbox);

    document.addEventListener('click', (event) => {
      const img = event.target.closest('.screen-image-frame img');
      if (img && img.getAttribute('src')) {
        lightboxImg.src = img.src;
        lightboxImg.alt = img.alt || '';
        lightbox.classList.add('is-open');
      }
    });
    lightbox.addEventListener('click', () => lightbox.classList.remove('is-open'));
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') lightbox.classList.remove('is-open');
    });
  }

  function init() {
    renderChrome();
    bindPrint();
    bindChecklist();
    bindThumbs();
    bindLightbox();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
