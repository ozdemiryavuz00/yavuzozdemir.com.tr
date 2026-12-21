/* Render mantığı. Tüm içerik data/site.json dosyasında; burada yalnızca HTML üretimi var. */
(async function () {
  // ---------- içerik: tek JSON dosyası ----------
  const DATA_FILE = 'data/site.json';
  let S;
  try {
    const r = await fetch(DATA_FILE, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`${DATA_FILE}: HTTP ${r.status}`);
    S = await r.json();
  } catch (err) {
    // file:// ile açıldıysa tarayıcı fetch'i engeller; JSON hatasında mesaj dosya adını içerir
    const local = location.protocol === 'file:';
    document.body.insertAdjacentHTML(
      'afterbegin',
      `<div class="load-error"><strong>İçerik yüklenemedi.</strong> ${
        local
          ? 'Sayfa dosya olarak açıldı. Klasörde <code>python3 -m http.server 8000</code> çalıştırıp <code>http://localhost:8000</code> adresini açın.'
          : `JSON dosyasında hata olabilir. <code>node _araclar/kontrol.mjs</code> ile kontrol edin. (${String(err.message).replace(/</g, '&lt;')})`
      }</div>`
    );
    console.error(err);
    return;
  }
  const U = S.ui;

  // ---------- mod: normal | jobSearch ----------
  // site.json'daki jobSearch belirler; test için ?mode=normal ya da ?mode=jobSearch geçici olarak ezer.
  const qMode = new URLSearchParams(location.search).get('mode');
  const MODE = qMode in S.modes ? qMode : S.jobSearch ? 'jobSearch' : 'normal';
  const M = S.modes[MODE];
  S.profile.pitch = M.pitch;
  S.profile.openToWork = M.openToWork;
  U.sections.contactTitle = M.contactTitle;
  U.sections.contactBody = M.contactBody;
  document.documentElement.dataset.mode = MODE;

  // ---------- ikonlar (inline SVG, emoji yok) ----------
  const ICONS = {
    arrowRight: '<path d="M4 12h16"/><path d="M13 5l7 7-7 7"/>',
    arrowLeft: '<path d="M20 12H4"/><path d="M11 5l-7 7 7 7"/>',
    arrowUp: '<path d="M12 20V4"/><path d="M5 11l7-7 7 7"/>',
    arrowUpRight: '<path d="M7 17L17 7"/><path d="M8 7h9v9"/>',
    download: '<path d="M12 3v12"/><path d="M6 10l6 6 6-6"/><path d="M4 21h16"/>',
    linkedin:
      '<rect x="3" y="9" width="4" height="12" fill="currentColor" stroke="none"/><circle cx="5" cy="4.5" r="2" fill="currentColor" stroke="none"/><path d="M10 21V9h4v1.8c.9-1.3 2.2-2.1 3.9-2.1 2.4 0 4.1 1.6 4.1 4.6V21h-4v-7c0-1.4-.7-2.2-1.9-2.2-1.3 0-2.1.9-2.1 2.4V21z" fill="currentColor" stroke="none"/>',
  };
  const icon = (name) =>
    `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${ICONS[name]}</svg>`;

  // ---------- dil ----------
  const pickLang = () => {
    const q = new URLSearchParams(location.search).get('lang');
    if (q === 'tr' || q === 'en') return q;
    try {
      const s = localStorage.getItem('lang');
      if (s === 'tr' || s === 'en') return s;
    } catch (e) {}
    return (navigator.language || 'tr').toLowerCase().startsWith('tr') ? 'tr' : 'en';
  };
  let lang = pickLang();
  let filter = 'all';
  const LIST_LIMIT = 10; // proje listesinde ilk görünen satır sayısı
  let showAll = false;
  const t = (v) => (v && typeof v === 'object' ? v[lang] : v ?? '');
  const dig = (obj, key) => key.split('.').reduce((o, k) => o && o[k], obj);

  // ---------- yardımcılar ----------
  const $ = (sel) => document.querySelector(sel);
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const set = (sel, html) => {
    const el = $(sel);
    if (el) el.innerHTML = html;
  };
  const pad = (n) => String(n).padStart(2, '0');
  const ym = (s) => (s ? s.split('-').reverse().join('.') : t(U.misc.present)); // 2024-08 -> 08.2024
  const span = (start, end) => {
    const [sy, sm] = start.split('-').map(Number);
    const now = new Date();
    const [ey, em] = end ? end.split('-').map(Number) : [now.getFullYear(), now.getMonth() + 1];
    return months((ey - sy) * 12 + (em - sm) + 1);
  };
  const months = (m) => {
    const y = Math.floor(m / 12);
    const r = m % 12;
    return [y && `${y} ${t(U.misc.yr)}`, r && `${r} ${t(U.misc.mo)}`].filter(Boolean).join(' ');
  };

  // proje yardımcıları
  const codeOf = (p) => 'P-' + pad(S.projects.indexOf(p) + 1);
  const caseUrl = (p) => `proje.html?p=${encodeURIComponent(p.slug)}`;
  const tracksOf = (p) => p.tracks.map((k) => S.tracks[k]).join(' · ');
  const roleOf = (p) => `${p.tracks.map((k) => S.tracks[k]).join(' & ')} ${t(U.project.consultant)}`;
  const sectorOf = (p) => t(S.sectors[p.sector]);
  const logo = (name, cls = '') =>
    S.logos[name]
      ? `<img class="logo ${cls}" src="${esc(S.logos[name])}" alt="${esc(name)}" loading="lazy">`
      : `<span class="wordmark ${cls}">${esc(name)}</span>`;

  const btn = (href, label, ic, primary, extra = '') =>
    `<a class="btn${primary ? ' btn--primary' : ''}" href="${esc(href)}" ${extra}><span${label === 'LinkedIn' ? ' lang="en"' : ''}>${esc(label)}</span>${icon(ic)}</a>`;

  // Entegrasyon akışı: kutular + üzerinde veri paketi gezen bağlantılar. compact = kart içi küçük sürüm.
  const flowHTML = (flow, compact) => `
    <div class="flow${compact ? ' flow--compact' : ''}">${flow
      .map(
        (n, i) => `${i ? `<span class="flow__link" aria-hidden="true"><i class="pk" style="animation-delay:${(i - 1) * 0.9}s"></i></span>` : ''}
        <div class="node node--${n.kind}">
          <span class="node__top"><i class="node__k"></i><span class="mono">${pad(i + 1)}</span></span>
          <strong lang="en">${esc(n.label)}</strong>
          ${n.sub ? `<span class="mono node__sub" lang="en">${esc(n.sub)}</span>` : ''}
        </div>`
      )
      .join('')}
    </div>
    ${compact ? '' : `<div class="legend mono">
      <span><i class="node__k node__k--sap"></i>${esc(t(U.project.legendSap))}</span>
      <span><i class="node__k node__k--mw"></i>${esc(t(U.project.legendMw))}</span>
      <span><i class="node__k node__k--ext"></i>${esc(t(U.project.legendExt))}</span>
    </div>`}`;

  // ---------- ortak ----------
  function renderCommon() {
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(dig(U, el.dataset.i18n));
    });
    document.querySelectorAll('[data-icon]').forEach((el) => {
      el.outerHTML = icon(el.dataset.icon);
    });
    document.querySelectorAll('[data-lang]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
    });
    $('#year').textContent = new Date().getFullYear();
    $('#updated').textContent = `${t(U.misc.updated)} ${ym(S.profile.updated)}`;

    const banner = $('#dummy-banner');
    banner.hidden = !S.preview;
    if (S.preview) banner.textContent = t(U.dummyBanner);
  }

  // ---------- ana sayfa ----------
  function renderIndex() {
    const list = filter === 'all' ? S.projects : S.projects.filter((p) => p.tracks.includes(filter));
    const count = (k) => (k === 'all' ? S.projects.length : S.projects.filter((p) => p.tracks.includes(k)).length);
    set(
      '#filters',
      ['all', 'cpi', 'pipo', 'abap']
        .map(
          (k) =>
            `<button type="button" class="filter" data-filter="${k}"${k === 'all' ? '' : ' lang="en"'} aria-pressed="${k === filter}">${esc(
              k === 'all' ? t(U.sections.all) : S.tracks[k]
            )}<span>${count(k)}</span></button>`
        )
        .join('')
    );
    set(
      '#index',
      (showAll ? list : list.slice(0, LIST_LIMIT))
        .map(
          (p) => `
        <li><a class="row" href="${caseUrl(p)}"${S.logos[p.client] ? ` data-logo="${esc(S.logos[p.client])}"` : ''}>
          <span class="mono row__code">${codeOf(p)}</span>
          <span class="row__client">${esc(p.client)}</span>
          <span class="row__title">${esc(t(p.scope))}</span>
          <span class="mono row__stack" lang="en">${esc(tracksOf(p))}</span>
          <span class="mono row__year">${months(p.months)}</span>
          <span class="row__arrow">${icon('arrowUpRight')}</span>
        </a></li>`
        )
        .join('')
    );
    const more = $('#index-more');
    more.hidden = showAll || list.length <= LIST_LIMIT;
    more.innerHTML = `<span>${esc(t(U.misc.showAll))} (${list.length})</span>`;
  }

  function renderHome() {
    const P = S.profile;
    $('#role').innerHTML = `<b>${esc(t(P.title))}</b>${M.showCompanyInHero ? ` · ${esc(P.company)}` : ''}`;
    $('#headline').textContent = t(P.headline);
    $('#spec-location').textContent = t(P.location);
    $('#pitch').textContent = t(P.pitch);
    $('#status').hidden = !P.openToWork;
    const img = $('#portrait');
    if (img.getAttribute('src') !== P.portrait) img.src = P.portrait;

    const heroBtns = [btn('#projects', t(U.hero.ctaProjects), 'arrowRight', true)];
    if (P.links.cv) heroBtns.push(btn(P.links.cv, t(U.hero.ctaCv), 'download', false, 'download'));
    heroBtns.push(btn(P.links.linkedin, 'LinkedIn', 'arrowUpRight', false, 'target="_blank" rel="noopener"'));
    set('#hero-actions', heroBtns.join(''));

    // log şeridi — öne çıkan projelerin akışlarından üretilir
    const ticks = S.projects
      .filter((p) => p.flow)
      .map(
        (p, i) =>
          `<span class="tick" lang="en"><span class="tick__t">${pad(9 + i)}:${pad(14 + i * 7)}:${pad(3 + i * 11)}</span><b>${codeOf(p)} ${esc(
            p.client
          )}</b>${p.flow.map((f) => esc(f.label)).join(' <i class="tick__a">→</i> ')}<span class="tick__ok"><i class="sq"></i>200 OK</span></span>`
      )
      .join('');
    set('#ticker', ticks + ticks);

    set(
      '#stats',
      P.stats
        .map((s) => `<div class="stat"><strong>${esc(s.value)}</strong><span class="mono">${esc(t(s.label))}</span></div>`)
        .join('')
    );

    // hero logo şeridi: logosu olan markalar + kalan şirket sayısı
    const shown = S.clientWall.filter((n) => S.logos[n]);
    const allClients = new Set([...S.projects.map((p) => p.client), ...S.otherProjects.map((o) => o.client)]);
    set(
      '#wall',
      shown.map((n) => `<span class="logos__item">${logo(n)}</span>`).join('') +
        `<a class="logos__more mono" href="#projects">+${allClients.size - shown.length} ${esc(t(U.misc.moreClients))}</a>`
    );

    set(
      '#featured',
      S.projects
        .filter((p) => p.featured)
        .sort((a, b) => a.featured - b.featured)
        .map(
          (p) => `
        <a class="feat rv" href="${caseUrl(p)}">
          <div class="mark">
            <span class="mono mark__code">${codeOf(p)}</span>
            <span class="mono mark__dur">${months(p.months)}</span>
            ${logo(p.client)}
          </div>
          ${p.flow ? flowHTML(p.flow, true) : ''}
          <div class="feat__meta mono"><span>${esc(sectorOf(p))}</span><span lang="en">${esc(tracksOf(p))}</span></div>
          <h3>${esc(t(p.title))}</h3>
          <p>${esc(t(p.summary))}</p>
          <span class="more mono">${esc(t(U.project.more))}${icon('arrowRight')}</span>
        </a>`
        )
        .join('')
    );

    renderIndex();

    set(
      '#other',
      `<h3 class="mono">${esc(t(U.sections.other))}</h3><ul>${S.otherProjects
        .map((o) => `<li><span>${esc(o.client)}</span><span class="mono" lang="en">${esc(o.scope)}</span></li>`)
        .join('')}</ul>`
    );

    set(
      '#expertise-list',
      S.expertise
        .map(
          (e, i) => `
        <div class="xp__col rv">
          <span class="mono xp__no">${String.fromCharCode(65 + i)}</span>
          <h3>${esc(t(e.title))}</h3>
          <p>${esc(t(e.body))}</p>
          <ul class="mono" lang="en">${e.items.map((it) => `<li>${esc(it)}</li>`).join('')}</ul>
        </div>`
        )
        .join('')
    );

    set(
      '#ledger',
      S.experience
        .map(
          (job) => `
        <div class="co rv">
          <div class="co__head"><h3>${esc(job.company)}</h3>${job.location ? `<span class="mono">${esc(t(job.location))}</span>` : ''}</div>
          ${job.roles
            .map(
              (r) => `
            <div class="role${r.end ? '' : ' role--now'}">
              <span class="mono role__dates">${ym(r.start)} — ${ym(r.end)}</span>
              <span class="role__title">${r.end ? '' : '<i class="sq"></i>'}${esc(t(r.title))}</span>
              <span class="mono role__dur">${span(r.start, r.end)}</span>
              ${r.note ? `<p class="role__note">${esc(t(r.note))}</p>` : ''}
            </div>`
            )
            .join('')}
        </div>`
        )
        .join('')
    );

    set(
      '#certs',
      S.certifications
        .map(
          (c) => `
        <div class="cert">
          <span class="cert__logo">${logo('SAP')}</span>
          <div>
            <strong>${esc(c.name)}</strong>
            <span class="mono">${esc(t(U.certs.issued))} ${ym(c.issued)}${
              c.url ? ` · <a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(t(U.certs.verify))}</a>` : ''
            }</span>
          </div>
        </div>`
        )
        .join('')
    );

    set(
      '#edu',
      S.education
        .map(
          (e) => `
        <div class="line">
          <strong>${esc(e.school)}</strong>
          <span class="mono">${esc(t(e.degree))}${e.years ? ` · ${esc(e.years)}` : ''}</span>
        </div>`
        )
        .join('')
    );

    set(
      '#langs',
      S.languages
        .map((l) => `<div class="line"><strong>${esc(t(l.name))}</strong><span class="mono">${esc(t(l.level))}</span></div>`)
        .join('')
    );

    const mail = $('#mail');
    if (P.links.email) {
      mail.hidden = false;
      mail.href = `mailto:${P.links.email}`;
      mail.innerHTML = `<span>${esc(P.links.email)}</span>${icon('arrowUpRight')}`;
    }
    const cBtns = [btn(P.links.linkedin, 'LinkedIn', 'linkedin', true, 'target="_blank" rel="noopener"')];
    if (P.links.cv) cBtns.push(btn(P.links.cv, t(U.hero.ctaCv), 'download', false, 'download'));
    set('#contact-actions', cBtns.join(''));
  }

  // ---------- proje listesinde imleci izleyen logo önizlemesi ----------
  function setupPeek() {
    const list = $('#index');
    if (!list || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const peek = document.createElement('img');
    peek.className = 'peek';
    peek.alt = '';
    document.body.appendChild(peek);
    list.addEventListener('mousemove', (e) => {
      const row = e.target.closest('.row');
      if (!row || !row.dataset.logo) return peek.classList.remove('on');
      if (peek.dataset.src !== row.dataset.logo) {
        peek.src = row.dataset.logo;
        peek.dataset.src = row.dataset.logo;
      }
      peek.style.transform = `translate(${e.clientX + 28}px, ${e.clientY - 70}px)`;
      peek.classList.add('on');
    });
    list.addEventListener('mouseleave', () => peek.classList.remove('on'));
  }

  // ---------- proje detay ----------
  function renderCase() {
    const slug = new URLSearchParams(location.search).get('p');
    const i = S.projects.findIndex((p) => p.slug === slug);
    const P = U.project;
    if (i < 0) {
      set('#case', `<p class="lead">${esc(t(U.misc.notFound))}</p>${btn('index.html#projects', t(P.back), 'arrowLeft', true)}`);
      return;
    }
    const p = S.projects[i];
    const next = S.projects[(i + 1) % S.projects.length];
    const heading = p.title ? t(p.title) : p.client;
    const lead = p.summary ? t(p.summary) : t(p.scope);
    document.title = `${heading} — Yavuz Özdemir`;

    const tags = [...new Set([...p.tracks.map((k) => S.tracks[k]), ...p.works.map((w) => S.works[w].tag)])];
    const blocks = [
      [P.scope, `<p>${esc(t(p.scope))}</p>`],
      p.context && [P.context, `<p>${esc(t(p.context))}</p>`],
      [P.works, `<ol class="steps">${p.works.map((w) => `<li>${esc(t(S.works[w]))}</li>`).join('')}</ol>`],
      p.flow && [P.architecture, flowHTML(p.flow)],
      p.outcome && [P.outcome, `<p>${esc(t(p.outcome))}</p>`],
      [P.stack, `<ul class="stack mono" lang="en">${tags.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>`],
    ].filter(Boolean);

    set(
      '#case',
      `
      <a class="crumb mono" href="index.html#projects">${icon('arrowLeft')}<span>${esc(t(P.back))}</span><span class="crumb__sep">/</span><span>${codeOf(p)}</span></a>
      <header class="case__head">
        <div class="case__tags mono"><span>${codeOf(p)}</span><span>${esc(p.client)}</span><span>${esc(sectorOf(p))}</span></div>
        <h1>${esc(heading)}</h1>
        <p class="lead">${esc(lead)}</p>
      </header>
      <dl class="spec4">
        <div><dt class="mono">${esc(t(P.client))}</dt><dd>${esc(p.clientFull || p.client)}</dd></div>
        <div><dt class="mono">${esc(t(P.role))}</dt><dd>${esc(roleOf(p))}</dd></div>
        <div><dt class="mono">${esc(t(P.sector))}</dt><dd>${esc(sectorOf(p))}</dd></div>
        <div><dt class="mono">${esc(t(P.duration))}</dt><dd>${months(p.months)}</dd></div>
      </dl>
      <div class="mark mark--case">
        <span class="mono mark__code">${codeOf(p)}</span>
        <span class="mono mark__dur" lang="en">${esc(tracksOf(p))}</span>
        ${logo(p.client)}
      </div>
      <div class="case__body">
        ${blocks
          .map(
            ([title, body], n) => `
          <section class="blk rv">
            <h2 class="mono"><span>${pad(n + 1)}</span>${esc(t(title))}</h2>
            <div class="blk__body">${body}</div>
          </section>`
          )
          .join('')}
      </div>
      <a class="nextp" href="${caseUrl(next)}">
        <span class="mono">${esc(t(P.next))} — ${codeOf(next)} / ${esc(next.client)}</span>
        <strong>${esc(next.title ? t(next.title) : next.client)}</strong>
        ${icon('arrowRight')}
      </a>`
    );
  }

  // ---------- scroll ile belirme ----------
  function reveal() {
    const els = document.querySelectorAll('.rv:not(.in)');
    if (!('IntersectionObserver' in window)) return els.forEach((el) => el.classList.add('in'));
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('in');
            io.unobserve(e.target);
          }
        }),
      { threshold: 0.1 }
    );
    els.forEach((el) => io.observe(el));
  }

  function render() {
    renderCommon();
    if ($('#case')) renderCase();
    else renderHome();
    reveal();
  }

  document.querySelectorAll('[data-lang]').forEach((b) =>
    b.addEventListener('click', () => {
      if (b.dataset.lang === lang) return;
      lang = b.dataset.lang;
      try {
        localStorage.setItem('lang', lang);
      } catch (e) {}
      render();
    })
  );

  const moreBtn = $('#index-more');
  if (moreBtn)
    moreBtn.addEventListener('click', () => {
      showAll = true;
      renderIndex();
      // düğme kayboluyor: klavye odağını yeni açılan ilk satıra taşı
      document.querySelectorAll('#index .row')[LIST_LIMIT]?.focus({ preventScroll: true });
    });

  const filters = $('#filters');
  if (filters)
    filters.addEventListener('click', (e) => {
      const b = e.target.closest('[data-filter]');
      if (!b || b.dataset.filter === filter) return;
      filter = b.dataset.filter;
      renderIndex();
    });

  render();
  setupPeek();
})();
