#!/usr/bin/env node
/**
 * prerender.js — 预渲染静态文章页 + 生成 sitemap.xml 与 feed.xml
 *
 * 为什么需要它
 * ------------
 * 站点原先只有 post.html?id=<slug> 这一种文章地址，正文完全由浏览器端 JS 渲染：
 *   · HTML 源码里没有正文，每篇文章的 <title> 都是同一句「文章 · 未见花」
 *   · 百度等不执行 JS 的爬虫抓不到任何内容，Google 也要等渲染队列
 *   · 分享到微信 / QQ / X 时没有标题、摘要和封面
 *
 * 本脚本在构建时把 posts/*.md 渲染成完整静态页 posts/<slug>.html：
 *   · 标题、正文、目录、上下篇、页头页脚全部写在 HTML 里（不跑 JS 也能读）
 *   · 每页有独立的 title / description / canonical / Open Graph / JSON-LD
 *   · 同时生成 sitemap.xml（首页 + 沙盒子站 + 文章 + 沙盒笔记）与 feed.xml（RSS 2.0）
 *
 * 复用站点自己的 Markdown 解析器（js/md.js 的内置解析器）与工具函数（js/app.js），
 * 不引入任何 npm 依赖。交互（目录高亮、代码高亮、评论、AI）由 js/static-post.js 负责。
 *
 * 用法
 * ----
 *     node tools/prerender.js
 *
 * 在 tools/sync_content.py、tools/sync_extras.py、tools/bundle.py 之后运行
 * （.github/workflows/sync-content.yml 已接入；本地改完文章同样按这个顺序跑）。
 */

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const POSTS_DIR = path.join(ROOT, 'posts');
const SITE = 'https://www.flllme.xyz';
const OG_IMAGE = SITE + '/assets/og-default.png';

/* ---------------- 小工具 ---------------- */

const readText = p => fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '');
const readJson = (p, fallback) => {
  try { return JSON.parse(readText(p)); } catch { return fallback; }
};
const writeText = (p, s) => fs.writeFileSync(p, s, 'utf8');   // 显式 UTF-8 字符串，保持 LF

const xml = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&apos;');

const cdata = s => '<![CDATA[' + String(s == null ? '' : s).replace(/\]\]>/g, ']]]]><![CDATA[>') + ']]>';

/* ---------------- 用站点的解析器与工具函数 ---------------- */

function loadBlog() {
  const ctx = { console, window: null, document: {}, setTimeout, clearTimeout };
  ctx.window = ctx;
  vm.createContext(ctx);

  for (const rel of ['js/config.js', 'js/app.js', 'js/md.js']) {
    vm.runInContext(readText(path.join(ROOT, rel)), ctx, { filename: rel });
  }
  return ctx;
}

/* ---------------- Markdown 元数据（与 js/store.js 的 buildPost 一致） ---------------- */

function buildPost(file, raw, App, MD) {
  const { data, body } = MD.parseFrontmatter(raw);
  const slug = String(file).replace(/\.md$/i, '');
  const plain = App.stripMarkdown(body);
  const tags = Array.isArray(data.tags)
    ? data.tags.map(String)
    : (data.tags ? String(data.tags).split(/[,，]/).map(s => s.trim()).filter(Boolean) : []);

  return {
    slug,
    file,
    body,
    title: String(data.title || slug),
    date: data.date ? String(data.date) : '',
    updated: data.updated ? String(data.updated) : (data.date ? String(data.date) : ''),
    tags,
    excerpt: String(data.excerpt || (plain.slice(0, 110) + (plain.length > 110 ? '…' : ''))),
    words: plain.length,
    readingTime: App.readingTime(plain)
  };
}

/* ---------------- 正文 HTML：标题加 id + 提取静态目录 ----------------
   规则必须与 js/md.js 的 enhance()/slugify() 完全一致：
   客户端 enhance 会按同样的顺序再算一遍 id，两边的目录锚点才对得上。 */

function decodeEntities(s) {
  return String(s).replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (m, e) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
    return Object.prototype.hasOwnProperty.call(named, e.toLowerCase()) ? named[e.toLowerCase()] : m;
  });
}

function slugify(text, used) {
  const base = String(text).trim()
    .replace(/[\s]+/g, '-')
    .replace(/[^\w\u4e00-\u9fa5-]/g, '')
    .toLowerCase() || 'section';
  let id = base, n = 2;
  while (used.has(id)) { id = `${base}-${n++}`; }
  used.add(id);
  return id;
}

/**
 * 重写正文里的相对 URL。
 * 旧动态页位于站点根目录（/post.html），正文里 `static/images/uploads/x.png` 这类
 * 相对地址是相对站点根解析的；静态页搬到了 /posts/<slug>.html，需要回退一级（../）。
 * 本来就是站内绝对路径（/…、#…）或带协议的地址不动。
 * mode: 'page' —— 静态页用（前缀 ../）；'feed' —— RSS 用（转成绝对地址）。
 */
function rewriteUrl(u, mode) {
  const v = String(u).trim();
  if (!v) return u;
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|\/|#|\?)/i.test(v)) return u;
  // 静态页在 /posts/ 下：相对站点根的地址回退一级；已带 ../ 的保持原样
  let rel = v;
  if (!v.startsWith('../')) rel = '../' + (v.startsWith('./') ? v.slice(2) : v);

  if (mode === 'feed') {
    // 与静态页的解析结果保持一致，再转成绝对地址
    try { return new URL(rel, SITE + '/posts/').href; } catch { return u; }
  }
  return rel;
}

function rewriteHtmlUrls(html, mode) {
  return html.replace(/\b(href|src|poster)=(["'])(.*?)\2/gi, (m, attr, q, url) => {
    return `${attr}=${q}${rewriteUrl(url, mode)}${q}`;
  });
}

function renderArticleBody(post, App, MD, mode) {
  let html = MD.parseBlocks(post.body);
  const used = new Set();
  const toc = [];

  html = html.replace(/<h([1-6])>([\s\S]*?)<\/h\1>/g, (m, lvl, inner) => {
    const level = Number(lvl);
    if (level > 4) return m;            // 与 enhance() 一致：只处理 h1–h4
    const text = decodeEntities(inner.replace(/<[^>]*>/g, '')).trim();
    const id = slugify(text, used);
    if (level !== 1) toc.push({ id, text, level });
    return `<h${lvl} id="${App.escapeHtml(id)}">${inner}</h${lvl}>`;
  });

  html = rewriteHtmlUrls(html, mode || 'page');
  return { html, toc };
}

/* ---------------- 页面片段 ---------------- */

function postRelUrl(slug)  { return `posts/${encodeURIComponent(slug)}.html`; }
function postAbsUrl(slug)  { return `${SITE}/${postRelUrl(slug)}`; }

/** 静态页在 posts/ 目录下，所有站内相对链接都要带 ../ 前缀 */
function staticHeader(ctx) {
  const { CFG, ICONS, works, friends, App } = ctx;
  const p = '../';
  const items = [
    { key: 'home', label: '首页', href: `${p}index.html` },
    (works.length || CFG.workPlaceholders > 0)
      ? { key: 'works', label: '作品集', href: `${p}index.html#worksSection` } : null,
    { key: 'posts', label: '文章', href: `${p}index.html#latest` },
    { key: 'sandbox', label: '沙盒造物笔记', href: `${p}sandbox/index.html` },
    friends.length ? { key: 'friends', label: '友链', href: `${p}index.html#friendsSection` } : null,
    { key: 'about', label: '关于', href: `${p}index.html#about` }
  ].filter(Boolean);

  return `<div class="container">
  <a class="brand" href="${p}index.html">
    <span class="brand-mark">${ICONS.flower}</span>
    <span class="brand-name">${App.escapeHtml(CFG.siteName)}</span>
  </a>
  <nav class="nav" aria-label="站点导航">
    ${items.map(it => `<a href="${it.href}"${it.key === 'posts' ? ' class="active" aria-current="page"' : ''}>${App.escapeHtml(it.label)}</a>`).join('\n    ')}
  </nav>
  <button class="icon-btn" id="themeToggle" type="button" aria-label="切换主题">${ICONS.moon}</button>
</div>`;
}

function staticFooter(ctx) {
  const { CFG, ICONS, App } = ctx;
  const year = new Date().getFullYear();
  return `<div class="container">
  <div class="footer-brand">
    <span class="brand-mark">${ICONS.flower}</span>
    <span>© ${year} ${App.escapeHtml(CFG.siteName)}</span>
  </div>
  <div class="footer-links">
    <a href="../index.html">首页</a>
    <a href="../index.html#latest">文章</a>
    <a href="../index.html#about">关于</a>
    <a href="../posts/manifest.json" target="_blank" rel="noopener">Markdown 源文件</a>
  </div>
</div>`;
}

/* ---------------- 单篇文章的静态页 ---------------- */

/** 从 post.html 原样取出：favicon、主题预设内联脚本、主题脚本之后的样式引用。
 *  主题脚本必须逐字节一致 —— CSP 用 SHA-256 哈希放行它（deploy/security-headers.md）。 */
function readSharedBits(postsHtml) {
  const icon = postsHtml.match(/<link rel="icon" href="([^"]+)">/);
  const theme = postsHtml.match(/<script>\r?\n  \(function \(\) \{[\s\S]*?\}\)\(\);\r?\n<\/script>/);
  if (!theme) throw new Error('post.html 中找不到主题预设内联脚本，无法保证 CSP 哈希一致');
  return { icon: icon ? icon[1] : '', theme: theme[0] };
}

function renderPostPage(post, nav, ctx, shared) {
  const { CFG, App, MD, ICONS } = ctx;
  const { html: bodyHtml, toc } = renderArticleBody(post, App, MD);
  const canonical = postAbsUrl(post.slug);
  const esc = App.escapeHtml;
  const attr = s => esc(s).replace(/\n/g, ' ');

  const meta = [
    post.date ? `<span>${esc(App.formatDate(post.date))}</span>` : '',
    post.updated && post.updated !== post.date
      ? `<span class="sep">·</span><span>更新于 ${esc(App.formatDate(post.updated))}</span>` : '',
    `<span class="sep">·</span><span>${post.readingTime} 分钟阅读</span>`,
    `<span class="sep">·</span><span>${post.words} 字</span>`
  ].join('');

  const tagsHtml = post.tags
    .map(t => `<a class="tag" href="../index.html?tag=${encodeURIComponent(t)}">${esc(t)}</a>`)
    .join('');

  const tocHtml = toc.length
    ? toc.map(h => `        <li class="lvl-${h.level}"><a href="#${attr(h.id)}" data-target="${attr(h.id)}">${esc(h.text)}</a></li>`).join('\n')
    : '';

  const navCell = (item, kind, label) => {
    if (!item) return '          <div class="placeholder"></div>';
    const href = `${encodeURIComponent(item.slug)}.html`;   // 同目录兄弟页
    return `          <a class="${kind}" href="${href}">\n            <div class="label">${label}</div>\n            <span class="title">${esc(item.title)}</span>\n          </a>`;
  };
  const navHtml = [navCell(nav.prev, 'prev', '上一篇'), navCell(nav.next, 'next', '下一篇')].join('\n');

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.excerpt,
    image: [OG_IMAGE],
    inLanguage: 'zh-CN',
    author: { '@type': 'Person', name: CFG.author || CFG.siteName },
    publisher: { '@type': 'Organization', name: CFG.siteName },
    mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
    url: canonical
  };
  if (post.date) ld.datePublished = post.date;
  if (post.updated || post.date) ld.dateModified = post.updated || post.date;
  if (post.tags.length) ld.keywords = post.tags.join(', ');
  const ldJson = JSON.stringify(ld).replace(/</g, '\\u003c');

  const articleMeta = [
    post.date ? `<meta property="article:published_time" content="${attr(post.date)}">` : '',
    (post.updated || post.date) ? `<meta property="article:modified_time" content="${attr(post.updated || post.date)}">` : '',
    post.tags.map(t => `<meta property="article:tag" content="${attr(t)}">`).join('\n')
  ].filter(Boolean).join('\n');

  return `<!DOCTYPE html>
<html lang="zh-CN" data-theme="light">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(post.title)} · ${esc(CFG.siteName)}</title>
<meta name="description" content="${attr(post.excerpt)}">
<meta name="author" content="${attr(CFG.author || CFG.siteName)}">
<link rel="canonical" href="${attr(canonical)}">

<!-- Open Graph / Twitter 分享卡片 -->
<meta property="og:type" content="article">
<meta property="og:site_name" content="${attr(CFG.siteName)}">
<meta property="og:locale" content="zh_CN">
<meta property="og:title" content="${attr(post.title)}">
<meta property="og:description" content="${attr(post.excerpt)}">
<meta property="og:url" content="${attr(canonical)}">
<meta property="og:image" content="${OG_IMAGE}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${attr(CFG.siteName)} · ${attr(CFG.siteDesc)}">
${articleMeta}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${attr(post.title)}">
<meta name="twitter:description" content="${attr(post.excerpt)}">
<meta name="twitter:image" content="${OG_IMAGE}">

<link rel="alternate" type="application/rss+xml" title="${attr(CFG.siteName)}" href="${SITE}/feed.xml">
<link rel="icon" href="${shared.icon}">

<!-- 主题预设：与 index.html / post.html 逐字节相同，共用同一个 CSP 哈希 -->
${shared.theme}

<link rel="stylesheet" href="../css/style.css">
<link rel="stylesheet" id="hljs-light" href="https://cdn.jsdelivr.net/npm/@highlightjs/cdn-assets@11.9.0/styles/github.min.css">
<link rel="stylesheet" id="hljs-dark" href="https://cdn.jsdelivr.net/npm/@highlightjs/cdn-assets@11.9.0/styles/github-dark.min.css" disabled>

<script type="application/ld+json">
${ldJson}
</script>
</head>
<body data-post-slug="${attr(post.slug)}">
<img class="bg-decor bg-decor-sharp" src="../assets/higanbana-line.jpg" alt="" aria-hidden="true" decoding="async">
<img class="bg-decor bg-decor-soft" src="../assets/higanbana-line.jpg" alt="" aria-hidden="true" decoding="async">

<header id="siteHeader" class="site-header">
${staticHeader(ctx)}
</header>
<div class="reading-progress" id="readingProgress"></div>

<main>
  <div class="container">
    <div class="offline-banner" id="offlineBanner"></div>

    <div class="post-layout" id="postLayout">
      <!-- 正文列：以下全部由 tools/prerender.js 在构建时写入，不依赖 JS -->
      <article id="articleColumn">
        <a class="back-link" href="../index.html" id="backLink">${ICONS.back}<span>返回文章列表</span></a>

        <header class="article-header">
          <div class="post-meta" id="articleMeta">${meta}</div>
          <h1 id="articleTitle">${esc(post.title)}</h1>
          <div class="post-tags" id="articleTags">${tagsHtml}</div>
        </header>

        <div class="article-body" id="articleBody">
${bodyHtml}
        </div>

        <footer class="article-footer">
          <div class="article-actions">
            <button class="btn" type="button" id="copyLinkBtn">${ICONS.copy}<span>复制链接</span></button>
            <button class="btn" type="button" id="topBtn">回到顶部</button>
            <button class="btn btn-primary" type="button" id="askAiBtn">${ICONS.sparkles}<span>用 AI 提问本文</span></button>
          </div>

          <nav class="post-nav" id="postNav">
${navHtml}
          </nav>
        </footer>

        <!-- 评论区 -->
        <section class="comments-section" id="comments">
          <h2 class="section-title" id="commentsTitle">${ICONS.comment}<span>评论</span></h2>
          <div id="tcomment"></div>
        </section>
      </article>

      <!-- 侧栏 -->
      <aside id="tocAside">
        <div class="aside-sticky">
          <a class="aside-back" href="../index.html" id="asideBackLink" aria-label="返回文章列表">${ICONS.back}<span>返回列表</span></a>

          <nav class="toc" id="tocBox"${toc.length ? '' : ' hidden'}>
            <p class="toc-title">目录</p>
            <ul id="tocList">
${tocHtml}
            </ul>
          </nav>
        </div>
      </aside>
    </div>
  </div>
</main>

<footer id="siteFooter" class="site-footer">
${staticFooter(ctx)}
</footer>

<script defer src="https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/@highlightjs/cdn-assets@11.9.0/highlight.min.js"></script>

<script defer src="../js/config.js"></script>
<script defer src="../js/app.js"></script>
<script defer src="../js/md.js"></script>
<script defer src="../js/ai.js"></script>
<script defer src="../js/static-post.js"></script>
</body>
</html>
`;
}

/* ---------------- sitemap.xml ---------------- */

function buildSitemap(posts, sandbox) {
  const urls = [];

  const newest = maxDate(posts.map(p => p.updated || p.date));
  urls.push({ loc: `${SITE}/`, lastmod: newest, changefreq: 'weekly', priority: '1.0' });
  urls.push({ loc: `${SITE}/sandbox/`, changefreq: 'weekly', priority: '0.8' });

  for (const p of posts) {
    urls.push({
      loc: postAbsUrl(p.slug),
      lastmod: p.updated || p.date,
      changefreq: 'monthly',
      priority: '0.8'
    });
  }

  for (const n of sandbox) {
    const f = String((n && n.file) || '');
    if (!f.startsWith('/')) continue;      // 只收录站内路径（数据侧已做协议校验）
    urls.push({
      loc: SITE + encodeURI(f),
      changefreq: 'monthly',
      priority: '0.6'
    });
  }

  const body = urls.map(u => '  <url>\n' + [
    `    <loc>${xml(u.loc)}</loc>`,
    u.lastmod ? `    <lastmod>${xml(u.lastmod)}</lastmod>` : '',
    u.changefreq ? `    <changefreq>${u.changefreq}</changefreq>` : '',
    u.priority ? `    <priority>${u.priority}</priority>` : ''
  ].filter(Boolean).join('\n') + '\n  </url>').join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

/* ---------------- feed.xml（RSS 2.0） ---------------- */

function rfc822(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return '';
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime())) return '';
  return `${days[d.getUTCDay()]}, ${String(d.getUTCDate()).padStart(2, '0')} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()} 00:00:00 +0800`;
}

function buildFeed(posts, ctx) {
  const { CFG, App, MD } = ctx;
  const esc = App.escapeHtml;

  const items = posts.map(p => {
    const link = postAbsUrl(p.slug);
    const pub = rfc822(p.date);
    const bodyHtml = renderArticleBody(p, App, MD, 'feed').html;
    return [
      '    <item>',
      `      <title>${xml(p.title)}</title>`,
      `      <link>${xml(link)}</link>`,
      `      <guid isPermaLink="true">${xml(link)}</guid>`,
      pub ? `      <pubDate>${pub}</pubDate>` : '',
      `      <description>${xml(p.excerpt)}</description>`,
      p.tags.map(t => `      <category>${xml(t)}</category>`).join('\n'),
      `      <content:encoded>${cdata(bodyHtml)}</content:encoded>`,
      '    </item>'
    ].filter(Boolean).join('\n');
  }).join('\n');

  const newest = maxDate(posts.map(p => p.updated || p.date));
  const lastBuild = newest ? rfc822(newest) : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>${xml(CFG.siteName)}</title>
    <link>${SITE}/</link>
    <atom:link href="${SITE}/feed.xml" rel="self" type="application/rss+xml"/>
    <description>${xml(CFG.siteDesc || '')}</description>
    <language>zh-CN</language>
${lastBuild ? `    <lastBuildDate>${lastBuild}</lastBuildDate>\n` : ''}${items}
  </channel>
</rss>
`;
}

/* 取一组日期（YYYY-MM-DD…）里最新的一个，返回原字符串；没有则返回 '' */
function maxDate(list) {
  let best = '';
  for (const raw of list) {
    const s = String(raw || '').trim();
    if (!/^\d{4}-\d{1,2}-\d{1,2}/.test(s)) continue;
    if (!best || s.localeCompare(best) > 0) best = s;
  }
  return best;
}

/* ---------------- 主流程 ---------------- */

function main() {
  const blog = loadBlog();
  const CFG = blog.window.BLOG_CONFIG;
  const App = blog.window.App;
  const MD = blog.window.MD;

  const manifest = readJson(path.join(POSTS_DIR, 'manifest.json'), { posts: [] });
  const files = Array.isArray(manifest) ? manifest : (manifest.posts || []);

  const posts = [];
  for (const file of files) {
    const p = path.join(POSTS_DIR, file);
    if (!fs.existsSync(p)) {
      console.warn(`[prerender] 跳过不存在的文章：${file}`);
      continue;
    }
    posts.push(buildPost(file, readText(p), App, MD));
  }
  posts.sort((a, b) => String(b.date).localeCompare(String(a.date)));

  const ctx = {
    CFG, App, MD,
    ICONS: App.ICONS,
    works: readJson(path.join(POSTS_DIR, 'works.json'), []),
    friends: readJson(path.join(POSTS_DIR, 'friends.json'), []),
    sandbox: readJson(path.join(POSTS_DIR, 'sandbox.json'), [])
  };
  if (!Array.isArray(ctx.works)) ctx.works = [];
  if (!Array.isArray(ctx.friends)) ctx.friends = [];
  if (!Array.isArray(ctx.sandbox)) ctx.sandbox = [];

  const shared = readSharedBits(readText(path.join(ROOT, 'post.html')));

  // 1) 静态文章页（并清掉已删除文章的旧静态页）
  const wanted = new Set(posts.map(p => p.slug + '.html'));
  for (const p of posts) {
    const idx = posts.indexOf(p);
    const nav = { prev: posts[idx + 1] || null, next: posts[idx - 1] || null };  // 与 Store.neighbors 一致
    writeText(path.join(POSTS_DIR, p.slug + '.html'), renderPostPage(p, nav, ctx, shared));
  }
  let removed = 0;
  for (const name of fs.readdirSync(POSTS_DIR)) {
    if (name.endsWith('.html') && !wanted.has(name)) {
      fs.unlinkSync(path.join(POSTS_DIR, name));
      removed++;
    }
  }

  // 2) sitemap.xml / feed.xml
  writeText(path.join(ROOT, 'sitemap.xml'), buildSitemap(posts, ctx.sandbox));
  writeText(path.join(ROOT, 'feed.xml'), buildFeed(posts, ctx));

  console.log(`[prerender] 静态文章页 ${posts.length} 篇${removed ? `（清理旧页 ${removed} 个）` : ''} → posts/<slug>.html`);
  console.log(`[prerender] sitemap.xml（首页 + 沙盒 ${ctx.sandbox.length} 篇 + 文章 ${posts.length} 篇）`);
  console.log(`[prerender] feed.xml（${posts.length} 条）`);
}

main();
