/* ==========================================================================
   static-post.js — 预渲染静态文章页的交互层

   静态页 posts/<slug>.html 由 tools/prerender.js 在构建时生成：
   标题、正文、目录、上下篇、页头页脚都已经写在 HTML 里 ——
   不跑 JS 也能完整阅读，搜索引擎（尤其百度）与分享抓取器也能直接看到正文。

   本脚本只负责「锦上添花」的交互：
     目录点击与滚动高亮、阅读进度条、代码高亮/复制按钮、
     复制链接/回到顶部/用 AI 提问、Twikoo 评论占位与加载。
   ========================================================================== */
(function () {
  'use strict';

  const { $, escapeHtml } = window.App;
  const CFG = window.BLOG_CONFIG;

  let headings = [];

  document.addEventListener('DOMContentLoaded', () => {
    window.App.initTheme();

    // 页头/页脚是预渲染的静态标记，不调用 renderHeader/renderFooter
    // （它们拼出的相对链接是按站点根目录写的，在 posts/ 子目录下会指错）。
    const themeBtn = $('#themeToggle');
    if (themeBtn) themeBtn.addEventListener('click', window.App.toggleTheme);

    /* 预渲染的标题已经带了 id（与 md.js 的 slugify 同一套规则），
       MD.enhance 会重新算出相同的 id，并补上锚点、代码块语言标签、
       复制按钮与语法高亮。 */
    const body = $('#articleBody');
    if (body && window.MD && window.MD.enhance) {
      headings = window.MD.enhance(body);
    }

    renderToc();
    bindScroll();
    bindActions();
    loadComments();

    if (window.AI) window.AI.setContext(currentPost());
  });

  /* ---------------- 目录 ---------------- */
  function renderToc() {
    if (!headings.length) return;   // 保留预渲染的静态目录即可
    const box = $('#tocBox');
    const list = $('#tocList');
    if (!box || !list) return;

    list.replaceChildren(...headings.map(h => {
      const li = document.createElement('li');
      li.className = 'lvl-' + h.level;
      const a = document.createElement('a');
      a.href = '#' + h.id;
      a.textContent = h.text;
      a.dataset.target = h.id;
      li.appendChild(a);
      return li;
    }));

    box.hidden = false;
  }

  /* ---------------- 阅读进度 + 目录高亮 ---------------- */
  function bindScroll() {
    const bar = $('#readingProgress');
    const links = Array.from(document.querySelectorAll('#tocList a'));
    const ids = links.map(a => a.dataset.target || (a.getAttribute('href') || '').slice(1));
    const nodes = ids.map(id => document.getElementById(id)).filter(Boolean);

    links.forEach((a, i) => {
      a.addEventListener('click', e => {
        e.preventDefault();
        const target = document.getElementById(ids[i]);
        if (target) {
          window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - 80, behavior: 'smooth' });
          history.replaceState(null, '', '#' + ids[i]);
        }
      });
    });

    if (!bar) return;

    let ticking = false;
    const update = () => {
      ticking = false;

      const max = document.documentElement.scrollHeight - window.innerHeight;
      const pct = max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0;
      bar.style.width = pct + '%';

      let current = nodes.length ? nodes[0].id : '';
      for (const n of nodes) {
        if (n.getBoundingClientRect().top <= 120) current = n.id;
        else break;
      }
      links.forEach(a => {
        const id = a.dataset.target || (a.getAttribute('href') || '').slice(1);
        a.classList.toggle('active', id === current);
      });
    };

    const onScroll = () => {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
  }

  /* ---------------- 交互按钮 ---------------- */
  function currentPost() {
    const titleEl = $('#articleTitle');
    const body = $('#articleBody');
    return {
      slug: document.body.getAttribute('data-post-slug') || '',
      title: titleEl ? titleEl.textContent.trim() : document.title,
      plainText: body ? body.textContent.replace(/\s+/g, ' ').trim() : ''
    };
  }

  function bindActions() {
    const copyBtn = $('#copyLinkBtn');
    if (copyBtn) {
      copyBtn.addEventListener('click', async function () {
        const label = this.querySelector('span');
        try {
          await navigator.clipboard.writeText(location.href);
          if (label) label.textContent = '已复制';
        } catch {
          if (label) label.textContent = '复制失败';
        }
        setTimeout(() => { if (label) label.textContent = '复制链接'; }, 1700);
      });
    }

    const topBtn = $('#topBtn');
    if (topBtn) topBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

    const askBtn = $('#askAiBtn');
    if (askBtn) {
      askBtn.addEventListener('click', () => {
        if (!window.AI) return;
        window.AI.setContext(currentPost());
        window.AI.open();
      });
    }
  }

  /* ---------------- Twikoo 评论 ----------------
     评论归属标识（path）用 slug，与 post.html?id=<slug> 完全一致；
     后台通过 /admin 初始化的 Twikoo 实例无需任何改动。 */
  function loadComments() {
    const host = $('#tcomment');
    if (!host) return;
    const slug = document.body.getAttribute('data-post-slug') || '';
    const { envId, version, lang } = CFG.twikoo;

    if (!envId) {
      host.outerHTML = `
        <div class="twikoo-tip">
          <strong>评论组件待接入。</strong>检测到 <code>js/config.js</code> 中的
          <code>twikoo.envId</code> 尚未填写，因此评论区处于占位状态。
          <ol>
            <li>参照 <a href="https://twikoo.js.org/" target="_blank" rel="noopener">Twikoo 官方文档</a>
                完成服务端部署（腾讯云 / Vercel / Docker 均可）。</li>
            <li>将部署后得到的访问地址填入 <code>js/config.js</code> 的
                <code>twikoo.envId</code> 字段。</li>
            <li>刷新页面即可看到评论区。文章标识使用 <code>${escapeHtml(slug)}</code>，请勿随意改动。</li>
          </ol>
        </div>`;
      return;
    }

    host.innerHTML = '<div class="twikoo-tip">评论组件加载中…</div>';

    loadScript(`https://cdn.jsdelivr.net/npm/twikoo@${version}/dist/twikoo.min.js`)
      .then(() => {
        host.innerHTML = '';
        return window.twikoo.init({
          envId,
          el: host,
          lang: lang || 'zh-CN',
          path: slug,
          onCommentLoaded: () => { /* 评论加载完成 */ }
        });
      })
      .catch(err => {
        console.error('[twikoo]', err);
        host.outerHTML = `
          <div class="twikoo-tip">
            评论组件加载失败：${escapeHtml(err.message || '未知错误')}。
            请检查网络是否可访问 jsDelivr CDN，或改用自建资源地址。
          </div>`;
      });
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const exist = document.querySelector(`script[src="${src}"]`);
      if (exist) {
        exist.dataset.loaded === '1' ? resolve() : exist.addEventListener('load', () => resolve(), { once: true });
        return;
      }
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.addEventListener('load', () => { s.dataset.loaded = '1'; resolve(); }, { once: true });
      s.addEventListener('error', () => reject(new Error('脚本加载失败：' + src)), { once: true });
      document.head.appendChild(s);
    });
  }
})();
