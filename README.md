# 未见花 · 个人博客

一个**零框架**的个人博客：纯 HTML + CSS + JavaScript 实现，文章以 Markdown 文件存储，
集成 **Twikoo** 评论系统与 **DeepSeek** AI 问答助手。

---

## 一、快速开始

```bash
# 1. 启动本地服务器（同时提供静态服务与 DeepSeek 代理）
python server.py

# 2. 浏览器打开
http://127.0.0.1:8080
```

> **为什么需要服务器？** 浏览器在 `file://` 协议下会拦截对本地 `.md` 文件的 `fetch` 请求。
> 项目已内置离线兜底（`posts/bundle.js`），直接双击 `index.html` 也能浏览，
> 但新增文章后需要重新生成数据包。
>
> **不装 Python 也行**：`npx serve .` 或 `python -m http.server 8080` 同样可以托管静态文件，
> 只是不含 AI 代理接口。

---

## 二、目录结构

```
.
├─ .nojekyll               ★ GitHub Pages 必需，关闭 Jekyll（详见第九节）
├─ index.html              文章列表页
├─ post.html               文章详情页的 JS 动态兜底（?id=<slug>，已标 noindex）
├─ sitemap.xml             （生成）站点地图：首页 + 沙盒 + 文章 + 沙盒笔记
├─ feed.xml                （生成）RSS 2.0 订阅源（全文输出）
├─ robots.txt              爬虫规则（含 Sitemap 声明）
├─ server.py               本地服务器 + DeepSeek 同源代理
├─ start.bat               Windows 一键启动
│
├─ .github/workflows/
│   ├─ sync-content.yml    ★ 把 content/ 同步为 posts/ 并重建清单
│   └─ purge-cache.yml     每次 Pages 部署完成后清空 Cloudflare 边缘缓存
│
├─ content/                ★ 内容的唯一事实来源（由 CMS 后台读写）
│   ├─ posts/*.md          文章
│   ├─ works/*.json        作品集，每个作品一个文件
│   └─ friends/*.json      朋友章（友链），每个友链一个文件
│
├─ posts/                  前端消费的生成目录（由工作流自动维护，勿手改）
│   ├─ *.md                从 content/posts/ 同步而来
│   ├─ <slug>.html         （生成）预渲染的静态文章页：正文/目录/上下篇/页头页脚全在 HTML 里
│   ├─ manifest.json       文章清单，供前端枚举
│   ├─ works.json          作品集汇总
│   ├─ friends.json        朋友章汇总
│   └─ bundle.js           离线数据包（file:// 兜底）
│
├─ admin/                  Decap CMS 后台（与博客同源部署）
│   ├─ index.html          含两层补丁，详见下文
│   ├─ config.yml          集合定义：文章 / 作品集 / 朋友章
│   └─ decap-cms.js        自托管的 CMS 主程序（CDN 不可达时使用）
│
├─ assets/                 装饰素材
│   ├─ higanbana-line.jpg        背景的彼岸花线稿
│   ├─ friend-frame.png          朋友章首位的花卉边框（抠自设计稿）
│   ├─ friend-bloom.png          其中的朱砂红彼岸花（单独成层，见下文）
│   └─ og-default.png            （生成）默认分享封面 1200×630，由 tools/og-card.html 渲染
│
├─ sandbox/                沙盒造物笔记子站点
│   ├─ index.html              子站入口（列表页）
│   ├─ list.js                 读取 posts/sandbox.json 渲染列表
│   └─ notes/                  上传的 HTML 原样存放
│
├─ static/
│   └─ images/uploads/     后台插入的图片（首次上传时自动创建）
│
├─ css/
│   └─ style.css           全站样式（设计令牌 + 明暗主题 + 响应式）
│
├─ js/
│   ├─ config.js           站点集中配置 ← 改这里就够了
│   ├─ app.js              公共工具：主题、顶栏、页脚、文本处理
│   ├─ md.js               Markdown 渲染引擎（marked + 内置兜底解析器 + 输出消毒）
│   ├─ store.js            数据层：加载并解析文章、作品集、朋友章
│   ├─ main.js             列表页逻辑：搜索、标签筛选、卡片渲染
│   ├─ post.js             动态兜底详情页逻辑（post.html?id=）：目录、进度、上下篇、Twikoo
│   ├─ static-post.js      预渲染静态文章页的交互层：目录高亮、进度、代码复制、评论、AI
│   └─ ai.js               AI 问答抽屉：流式对话、上下文注入、设置面板
│
├─ deploy/
│   ├─ cloudflare-worker.js    可选：DeepSeek AI 的共享代理
│   │                          ⚠️ 与 OAuth Worker 是两回事，后者不在本仓库
│   └─ security-headers.md     Cloudflare 安全响应头（CSP 等）的配置说明
│
└─ tools/
    ├─ sync_content.py     content/posts → posts 同步 + 重建 manifest
    ├─ sync_extras.py      content/works、content/friends → posts/*.json 汇总
    ├─ bundle.py           从 posts/*.md 生成离线数据包
    ├─ prerender.js        预渲染静态文章页 posts/<slug>.html + 生成 sitemap.xml / feed.xml
    ├─ og-card.html        OG 封面模板（1200×630，用无头浏览器渲染成 assets/og-default.png）
    ├─ extract_friend_frame.py  从设计稿抠出朋友章边框素材
    ├─ upload_plan.py      列出「需上传 / 需删除」的文件清单
    ├─ csp_hash.js         计算内联脚本的 CSP 哈希（改过之后必须重跑）
    └─ selftest.js         校验 Markdown 解析结果的命令行自检
```

### 数据流向

```
你在后台写作                     GitHub Actions                  读者看到的
─────────────                  ────────────────                ──────────
Decap CMS  ──写入──▶  content/posts/*.md
                  ──▶  content/works/*.json
                  ──▶  content/friends/*.json
                            │
                            │  推送触发 sync-content.yml
                            ▼
       posts/*.md + manifest.json + works.json + friends.json + bundle.js
                            │
                            │  提交回 main
                            ▼
                                                    ──▶  GitHub Pages 提供静态文件
```

**关键理解**：`content/` 是源，`posts/` 是产物。
你只应该编辑前者——后者会在每次推送时被工作流覆盖。

---

## 三、新增 / 编辑 / 删除文章

**只操作 `content/posts/`。** 这里是文章的源，`posts/` 是工作流生成的产物，
你手改后者会在下次推送时被覆盖。

### 方式一：用后台（推荐）

打开 `https://flllme.github.io/-/static/admin/` → 用 GitHub 账号登录 →
左侧「文章」→ 新建 / 编辑 / 删除 → 保存。

保存后 Decap 会直接提交到 `main`，工作流随即把改动同步到 `posts/`，
约 1 分钟后线上生效。

### 方式二：直接改文件

在 `content/posts/` 下新建或编辑 `.md`，提交到 `main`，其余交给工作流。

```markdown
---
title: 文章标题
date: 2026-10-14
tags:
  - 前端
  - 随笔
excerpt: 一句话摘要，会显示在列表页卡片上。留空则自动截取正文前 110 字。
---

正文从这里开始，支持标准 Markdown 语法。
```

`tags` 支持两种写法，解析结果相同：

```yaml
tags: [前端, 随笔]      # 行内数组
tags:                    # 块状列表（后台保存时用这种）
  - 前端
  - 随笔
```

### 关于 manifest.json

**你不需要手工维护它。** `tools/sync_content.py` 每次都会按 `content/posts/`
的实际内容重新生成，包括删除已不存在的条目。

脚本内置了安全阀：**若 `content/posts/` 目录不存在则中止并报错**（多半是路径写错或目录被误删），
避免误把线上文章全部清除。但"目录存在、里面没有文章"是合法状态（新站尚未发文，或后台删掉了最后一篇）——
这时会照常生成空清单并清掉 `posts/` 里的旧文章。`content/posts/.gitkeep` 用来保证该目录始终存在。

> 前端加载器也做了容错：`store.js` 用 `Promise.allSettled` 拉取文章，
> 清单里登记但读取失败的文件会被跳过并在控制台列出，**不会**导致整站回退到离线数据包。

### 重命名文章（改 URL）

文件名就是 URL 里的 `?id=`，重命名等于换了地址：

- 该文章的 Twikoo 评论会失联（评论按 slug 归属）
- 旧地址变成 404

如果确实要改，建议：改文件名 → 提交 → 在 Twikoo 后台用
「评论管理 → 迁移」把旧 slug 的评论搬到新 slug。

### 可选 Frontmatter 字段

| 字段 | 说明 |
| --- | --- |
| `title` | 标题，缺省时用文件名 |
| `date` | 发布日期，格式 `YYYY-MM-DD`，用于排序 |
| `updated` | 更新日期，与 `date` 不同时会在详情页额外显示 |
| `tags` | 标签数组，用于筛选与聚合 |
| `excerpt` | 列表页摘要，缺省时自动截取正文前 110 字 |

### 关于 `posts/bundle.js`

它是 `file://` 离线浏览的兜底数据包，由 `tools/bundle.py` 从 `posts/*.md` 生成。
**它不影响线上站点**——线上优先读取真实的 `.md` 文件，只有全部 `.md` 都读不到时才会用到它。

改动文章内容后，若要维持 `file://` 模式的内容同步，执行：

```bash
python tools/bundle.py
```

---

## 三·五、添加作品与友链

作品集与朋友章同样在后台维护，**不用改任何代码**。

打开 `https://www.flllme.xyz/admin/` 登录后，左侧会多出两个栏目：

### 「作品集」栏目

每个作品存成 `content/works/xxx.json` 一个文件，字段如下：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| 作品名称 | 是 | 显示在封面图下方 |
| 封面图 | 否 | 后台上传。建议 16:10（如 1600×1000） |
| 作品链接 | 否 | 填了整张卡片可点击并新标签打开 |
| 一句话简介 | 否 | 显示在作品名称上方 |
| 创作日期 | 否 | 用于排序，新作品在前 |
| 排序权重 | 否 | 数字越小越靠前，留空按日期倒序 |

**排序规则**：`order` 升序 → `date` 降序 → 名称升序。三级都是稳定排序，
后台怎么增删改，生成结果始终一致。

### 「朋友章」栏目

每个友链存成 `content/friends/xxx.json`，字段如下：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| 网名 | 是 | 显示在列表里，也是后台的条目标识 |
| 头像 | 否 | 正方形效果最好，留空显示灰色圆形占位 |
| 站点地址 | 否 | 填了点击网名即跳转 |
| 网站简介 | 否 | 显示在网名下方 |
| 排序权重 | 否 | 数字越小越靠前，留空按网名排序 |

### 首位的花卉边框

**列表里的第一位会自动带上一圈花卉边框，其余不加。** 不需要任何配置，
也不需要额外的字段——边框跟着"当前排在第一位的那条"走。

边框**直接取自设计稿本身**（`assets/friend-frame.png`），不是重画的近似品：
那圈花边是一整幅连续的植物插画，重画很难做出同样的韵味。

素材的抠取见 `tools/extract_friend_frame.py`，它做了三件事：

1. **白底转透明**：`alpha = 255 - 像素暗度`。白底自动透明，卡片内部成为
   不透明白（素材自带白色底与圆角），线稿保留原来的铅笔灰阶。
2. **删掉画稿自带的样例内容**：设计稿里烧进去了一枚头像和两行示例文字。
   用连通域分析识别——头像是一块填充率 0.73 的紧凑连通域、文字是若干小连通域，
   而头像与花瓣之间有空隙、文字与花叶分处不同区域，所以能干净地删除。
3. **朱砂红单独成层**（`friend-bloom.png`）：深色模式靠 `filter: invert()`
   把线稿反相成"深底浅线"，红花若在同一层里会一起被反相成青色。

重新生成（需要拿到原始设计稿）：

```bash
python tools/extract_friend_frame.py --src <设计稿路径>
```

#### 两个实现上的选择

**为什么锁住 1104:352 的比例**：花边是连续插画，任何一边被拉伸都会走形。
把盒子锁成与画稿一致的比例后，背景图按 `100% 100%` 铺满也不会变形。

**为什么内边距用百分比**：百分比内边距的基准是**宽度**，于是它与背景图
同步缩放，内容永远落在画稿的留白区里，不必按断点逐个调。

> 注：边框是按「显示顺序的第一条」判断的，所以调整友链的排序权重会让边框换到别条上。
> 若希望固定在某一条，需要给后台加一个布尔字段——目前没做。

### 空状态的行为

- **作品集为空**：首页保留设计稿里那片图片区域的位置，用 3 个空灰块占位
  （数量由 `js/config.js` 的 `workPlaceholders` 控制）。一旦有了真实作品，占位块自动让位。
- **朋友章为空**：整块隐藏，不留空标题。

这两个判断依据是**加载后的真实数据**，所以 `posts/works.json` 还没生成时
（首次部署、或工作流没跑成功）页面也只是回到占位状态，不会报错。

### 保存后如何生效

保存 → Decap 提交到 `main` → 工作流运行 `tools/sync_extras.py` →
生成 `posts/works.json` → 约 1 分钟后线上生效。

本地想立即看效果：

```bash
python tools/sync_extras.py
```

### 容错

`tools/sync_extras.py` 的规则与 `sync_content.py` **不同**：

| 情况 | 行为 | 原因 |
| --- | --- | --- |
| 源目录不存在 / 没有 JSON | 写入 `[]` | "还没上传作品"是正常状态 |
| 个别文件解析失败 | 跳过该文件并打印文件名 | 其余作品照常发布 |
| 有文件但**全部**解析失败 | 中止，不写盘，退出码 1 | 绝不能让线上作品被清空 |

文章那边只有"源目录不存在"才是**故障**（会中止）；"目录在、没有文章"是**合法状态**，
会生成空清单——与这边一样，允许"一篇文章都没有"。

---

## 三·六、沙盒造物笔记（HTML 文档）

首页导航里有一栏「**沙盒造物笔记**」，点进去是一个**独立子站点**
（`sandbox/index.html`），里面存放自成体系的 HTML 文档 —— 目前是 SimplePlanes 2
的反编译与数值拟合笔记。

**顶部导航栏与主站完全一致**（暖白毛玻璃、楷体站名、斜杠分隔、朱砂红选中下划线、
68px 高）—— 读者一眼知道还在「未见花」里。正文区则沿用那些文档自身的冷灰 + 蓝主色。

两套配色并存是刻意的：**导航是「站点外框」，正文是「文档内容」**。
导航用主站色系把子站挂回主站，正文保持文档原样，两者分工明确，比强行统一更耐看。

> 子站没有主题切换按钮。三篇文档本身没有深色模式，放一个只会让导航变深、
> 正文仍是浅色 —— 那样是坏的，所以不放。

### 怎么加一篇

后台 → **沙盒造物笔记** → 新建 → 上传 `.html` → 保存。
保存后会自动提交到仓库，CI 汇总目录，几十秒后出现在子站列表里。

列表里显示的名字**直接取文件名**（去掉 `.html`），不需要另填标题 —— 传什么文件名，
页面上就叫什么。

### 为什么文件与索引记录是分开的

一条后台记录（`content/sandbox/xxx.json`）里只保存 HTML 的**路径**，
HTML 原样放在 `sandbox/notes/`。

不能把 HTML 本身当作 Decap 的条目文件：那条目需要 front matter（用 `---` 包起来的头部），
而**带 front matter 的 HTML 被浏览器直接打开时，那几行会被当作正文渲染出来**，
排版当场坏掉。所以文件保持可直接打开的原样，另用一条记录做索引。

### 数据流向

```
后台上传 HTML  →  content/sandbox/notes/xxx.html   （原样存放，可直接打开）
               →  content/sandbox/xxx.json         （记录：只存路径与排序）
                        │
                        │  推送触发 sync-content.yml
                        ▼
                  posts/sandbox.json                 （汇总清单，含从文件名推导的标题）
                        │
                        ▼
                  sandbox/index.html 读取并渲染列表
```

### ⚠️ media_folder 是相对「集合目录」解析的

这是本项目踩过的坑，改配置前务必看：

```yaml
folder:         content/sandbox
media_folder:   'notes'                  # 结果 → content/sandbox/notes/
public_folder:  '/content/sandbox/notes' # 必须与物理位置严格一致
```

曾经写成 `media_folder: 'sandbox/notes'`，本以为得到 `sandbox/notes/`，
实际 Decap 把它**拼在集合目录后面**，得到了 `content/sandbox/sandbox/notes/` ——
凭空多一层。而记录里写的公开路径是 `/sandbox/notes/…`，两者对不上。

**症状**：后台和列表里一切正常，点进去才 404。这种错误在后台完全看不出来。

现在 `tools/sync_extras.py` 有一道防线：沙盒笔记的 HTML 若不存在，
该条目会被**跳过并在日志里报告**，宁可晚一轮上线，也不对读者摆死链。

> 想让笔记 URL 更好看（去掉 `content/` 前缀），需要反过来把 `media_folder`
> 写成 `'../../sandbox/notes'`，但这依赖 Decap 接受 `..` 路径 —— 未经验证，不建议。

### 两点注意

**不要给这些 HTML 加 front matter**，原因见上。它们就是普通网页。

**本地预览子站点要用服务器**：`sandbox/list.js` 通过 `fetch` 读清单，
直接用 `file://` 双击打开会被浏览器的同源策略拦掉（页面会显示明确提示）。
用 `python server.py` 起服务后访问 `http://127.0.0.1:8080/sandbox/` 即可。

### 容错

`tools/sync_extras.py` 对空集合的处理与作品/友链一致：目录为空或不存在时
写入 `[]`（子站显示"还没有笔记"），不会当成故障中止。

---

## 三·七、搜索引擎优化（静态文章页 / sitemap / RSS / 分享卡片）

文章**不再以 `post.html?id=<slug>` 作为对外地址**。`node tools/prerender.js` 在构建时
把每篇 Markdown 预渲染成 `posts/<slug>.html`：

- 正文、目录、标题元信息、上下篇、页头页脚都直接写在 HTML 里，**不跑 JS 也能完整阅读**；
  百度等不执行 JS 的爬虫与微信 / QQ / X 的链接抓取器都能直接看到内容
- 每页有独立的 `<title>`、`description`、`canonical`、Open Graph / Twitter 卡片与
  JSON-LD（BlogPosting），分享时显示标题、摘要与封面
- 首页卡片与文章上下篇都指向静态页；`post.html?id=<slug>` 只作为动态兜底保留并标了
  `noindex`，不参与收录
- 生成物：`posts/<slug>.html`、`sitemap.xml`（首页 + `/sandbox/` + 每篇文章 + 沙盒笔记）、
  `feed.xml`（RSS 2.0，全文输出）；已删除文章的旧静态页会被自动清理
- 没有文章时同样正常运行：生成 `{"posts": []}`、空 feed，sitemap 仍包含首页与沙盒笔记

### 相对链接

旧动态页在站点根目录，正文里的相对地址（例如后台插图得到的
`static/images/uploads/xxx.png`）是按站点根解析的。静态页位于 `/posts/` 下，
`prerender.js` 会把这类相对 `href/src/poster` 自动改写为 `../…`；以 `/` 开头的站内绝对路径、
`#锚点` 与带协议的地址保持不动。RSS 的 `content:encoded` 里则统一转成绝对地址。

### 默认分享封面

`assets/og-default.png`（1200×630）由 `tools/og-card.html` 用无头浏览器截图生成；
要换封面就改模板后重新截图（命令写在模板头部的注释里）。

### 主题脚本与 CSP

静态页里的主题预设内联脚本**直接从 `post.html` 原文提取**，与新页面共用同一个
SHA-256 哈希（`node tools/csp_hash.js` 的结果不变）。JSON-LD 是
`<script type="application/ld+json">` 数据块，不是可执行脚本。

### robots.txt 与 Cloudflare 托管 robots.txt

仓库根目录的 `robots.txt` 放行全站、屏蔽 `/admin/`，并声明
`Sitemap: https://www.flllme.xyz/sitemap.xml`。

如果 Cloudflare 开启了「Bot Preference Sync / 托管 robots.txt」，它会把自动生成的
内容信号声明**前置**到本站 robots.txt 之上（我们的规则与 Sitemap 声明仍然生效）；
想去掉那一段，到 Cloudflare 后台 Security → Settings → Bot traffic 里关闭即可。

### 根域名跳转到 www（已在 Cloudflare 配置）

`flllme.xyz`（不带 www）已通过 Cloudflare 配置为一跳 301 到 `www.flllme.xyz`（保留路径与查询串）：

1. **DNS → Records**：`A` 记录 `flllme.xyz` → `192.0.2.1`（占位地址），**代理开启（橙云）**
2. **Rules → Redirect Rules**：规则 `apex-to-www`（zone 规则集 `http_request_dynamic_redirect`，
   ref `apex_to_www`）——过滤表达式 `http.host eq "flllme.xyz"`，动作 Dynamic redirect，
   目标 `concat("https://www.flllme.xyz", http.request.uri.path)`，状态码 301，Preserve query string

该配置由 `cf` CLI（Cloudflare 官方 CLI）写入，CLI 的登录凭据缓存在本机
`%APPDATA%\xdg.config\cloudflare\config\default.json`（OAuth 到期后需重新 `cf auth login`）。

---

## 三·八、Cloudflare 边缘缓存（HTML 也走边缘）

GitHub Pages 给 HTML 的 `Cache-Control` 是 `max-age=600`，而 Cloudflare 默认**不缓存 HTML**，
所以以前首页 / 文章页每次都是 `cf-cache-status: DYNAMIC` —— 每次访问都要穿过 Cloudflare
回源到美国的 GitHub Pages。css / js / 图片则已被边缘缓存 4 小时。

现在加了一条 **Cache Rule**（zone 规则集 `http_request_cache_settings`，ref `edge_cache_static_site`）：

| 项 | 值 |
| --- | --- |
| 匹配 | `http.host eq "www.flllme.xyz"`，排除 `/admin*`，排除 css / js / 图片 / 字体 / 媒体等静态资源扩展名 |
| 缓存 | `cache: true`；Edge TTL **2 小时**（override origin）；Browser TTL 遵循源站（HTML / JSON 仍是 600s） |
| 效果 | HTML、JSON、XML、Markdown、静态文章页、沙盒笔记页命中 `cf-cache-status: HIT`，直接从最近边缘返回；`/admin/` 始终 `DYNAMIC`；css / js / 图片维持默认 4h（`max-age=14400`） |

**发版即生效**：`tools/purge_cache_after_pages.py` 先轮询 GitHub Actions API，确认本次
commit 的 `pages build and deployment` 运行已成功结束，再调用 Cloudflare `purge_cache`
（`purge_everything`）——避免在部署完成前清缓存、把旧页面重新写回边缘。

- `.github/workflows/purge-cache.yml`：每次 push 到 `main` 触发（覆盖本地推送和后台 CMS 提交），
  也支持在 Actions 页手动运行（`workflow_dispatch`，立即清、不等待）
- `.github/workflows/sync-content.yml`：它用 `GITHUB_TOKEN` 推送的同步提交不会再触发 push 工作流
  （GitHub 的防循环规则），所以在推送后用同一个脚本等 Pages 部署完成再清缓存
- 为什么不用 `workflow_run`：实测 GitHub 内置的 Pages 部署（dynamic 工作流）不会触发 `workflow_run` 事件

- 该工作流依赖仓库 Secret **`CLOUDFLARE_PURGE_TOKEN`**：只有「Zone → Cache Purge → Purge」
  权限、仅限 `flllme.xyz` 的 Cloudflare API Token（名称 `blog-cache-purge-ci`）。
  Secret 缺失时工作流只打印警告并跳过，不影响部署。
- 手动清缓存：在 GitHub Actions 里手动运行 `Purge Cloudflare cache after deploy`（workflow_dispatch），
  或 `cf cache purge -z flllme.xyz -f --body '{"purge_everything":true}'`（需本机 `cf auth login`），
  或 Cloudflare 后台 Caching → Configuration → Purge Everything。
- 验证：`curl -sI https://www.flllme.xyz/` 看 `cf-cache-status`（首次 `MISS`，再次 `HIT`）；
  `/admin/` 应始终 `DYNAMIC`。

## 四、配置 Twikoo 评论

1. 按 [Twikoo 官方文档](https://twikoo.js.org/) 部署服务端（腾讯云函数 / Vercel / Docker 均可）。
2. 打开 `js/config.js`，填入部署得到的地址：

   ```js
   twikoo: {
     version: '1.6.39',
     envId: 'https://your-twikoo.vercel.app',   // ← 这里
     lang: 'zh-CN'
   }
   ```

3. 刷新页面。

**关键说明**

- 评论以文章的 `slug`（即 `.md` 文件名去掉扩展名）作为归属标识。
  **站点上线后不要修改文章文件名**，否则历史评论会与文章脱钩。
- `envId` 留空时，评论区会显示配置引导而不是报错，不影响页面其它功能。
- 部署后请立即访问 `/admin` 完成管理员初始化。**未初始化的 Twikoo 实例任何人都能注册为管理员。**
- 生产环境建议在 Twikoo 后台开启评论审核、频率限制与数据备份。

---

## 五、配置 DeepSeek AI 问答

### 架构说明

AI 助手位于文章详情页右下角。它有两种工作模式，页面加载时自动探测：

| 模式 | 触发条件 | 密钥位置 | 适用场景 |
| --- | --- | --- | --- |
| **代理模式**（推荐） | 健康检查地址可访问 | 服务端环境变量 | 生产部署 |
| 直连模式 | 探测失败时回落 | 浏览器 localStorage | 本地实验、GitHub Pages |

健康检查地址由 `proxyEndpoint` 自动推导（`…/api/chat` → `…/api/health`），
因此切换代理只需改一个字段：

```js
// 本地开发（server.py）
proxyEndpoint: '/api/chat'

// 线上部署（Cloudflare Worker 等外部代理）
proxyEndpoint: 'https://your-worker.workers.dev/api/chat'
```

**为什么不直接用浏览器直连？** 两个原因：

1. **CORS**。`api.deepseek.com` 的跨域策略不由我们控制，直连随时可能被浏览器拦截。
2. **密钥泄露**。前端硬编码的 Key 会完整暴露在 DevTools 的 Network 面板中，等同于公开。

`server.py` 提供的 `/api/chat` 接口同时解决了这两点：请求同源、密钥只在服务端。

### 启用代理模式

```bash
# Windows PowerShell
$env:DEEPSEEK_API_KEY="sk-xxxxxxxx"
python server.py

# macOS / Linux
export DEEPSEEK_API_KEY=sk-xxxxxxxx
python server.py
```

启动后页面顶部的状态条会显示「代理模式 · 密钥由服务端提供」。

也可以不设环境变量，直接在页面右上角 ⚙ 设置面板里填写 Key——此时 Key 会通过
`X-DeepSeek-Key` 请求头传给本地代理。这只适合本机调试，**公开部署请务必使用环境变量**。

### 生产部署参考（Nginx）

```nginx
location /api/chat {
    proxy_pass https://api.deepseek.com/chat/completions;
    proxy_set_header Authorization "Bearer $DEEPSEEK_API_KEY";
    proxy_set_header Content-Type application/json;
    proxy_buffering off;          # 关键：关闭缓冲才能流式输出
    proxy_read_timeout 300s;
}
```

`proxy_buffering off` 是流式响应的必要条件，遗漏它会导致回复一次性蹦出来而不是逐字输出。

### AI 助手的能力

- **上下文注入**：自动把当前文章（截取前 6000 字）作为 system 提示，回答贴合文章内容。
- **流式输出**：SSE 逐字渲染，支持随时中止。
- **Markdown 渲染**：代码块、表格、列表正常显示，并带语法高亮。
- **多轮对话**：保留最近 12 轮上下文。
- **模型切换**：`deepseek-chat` 与 `deepseek-reasoner` 可选。

---

## 六、自定义外观

所有视觉变量集中在 `css/style.css` 顶部：

```css
:root {
  --accent: #3d5af1;      /* 主色 */
  --bg:     #f6f7f9;      /* 背景 */
  --text:   #171a21;      /* 正文色 */
  --maxw:   1140px;       /* 内容最大宽度 */
  --radius: 12px;         /* 圆角 */
}
```

深色主题对应 `[data-theme="dark"]` 区块。主题切换由 `js/app.js` 写入
`localStorage`，并在 `<head>` 中有一段内联脚本提前执行，避免首屏闪白。

站点名称、作者、页脚、备案号等文字信息统一在 `js/config.js` 顶部修改。

---

## 七、自检

```bash
node tools/selftest.js
```

该脚本用 Node 加载 `js/md.js` 的内置解析器，逐篇渲染所有 Markdown 文件，
检查标题、列表、代码块、表格是否被正确解析，并输出每篇的渲染字节数。
改动 `md.js` 或新增文章后建议运行一次。

---

## 八、常见问题

**页面显示「检测到本地文件模式」**
说明是通过 `file://` 打开的，且 `posts/bundle.js` 不存在。执行 `python server.py`，
或先运行 `python tools/bundle.py` 生成离线数据包。

**评论区一直显示「加载中」**
检查网络能否访问 jsDelivr CDN。若部署在国内环境，建议把
`https://cdn.jsdelivr.net/npm/twikoo@...` 换成自建镜像地址（在 `js/post.js` 的 `loadComments` 中）。

**AI 回复报「无法连接到接口」**
直连模式下多半是 CORS 拦截。改用 `python server.py` 启动，让前端走同源代理。

**AI 回复报 401**
Key 无效或未配置。环境变量方式请确认变量名是 `DEEPSEEK_API_KEY`。

**流式输出变成一次性输出**
反向代理开启了响应缓冲。参考上文 Nginx 配置中的 `proxy_buffering off`。

---

## 九、部署到 GitHub Pages

### 每次上线前先列清单

本项目**不是 git 仓库**，本地目录与 GitHub 之间靠网页端逐文件上传。网页端有两个
老陷阱：不指定目录会落在根目录并静默覆盖同名文件；删掉文件后仓库里那份不会自己消失。

所以上线前先跑一次清单工具：

```bash
python tools/upload_plan.py
```

它会列出四类差异——**新增 / 覆盖 / 需删除 / 应保留**，四类都要看：

- **新增与覆盖**：在网页端逐文件上传，注意进对目录
- **需删除**：在网页端删掉。**顺序很重要：先传新文件、确认线上正常，再删旧文件**，
  反了会让站点在一段时间内引不到资源
- **应保留**：仓库里有、本地没镜像，但属于正常文件（`CNAME`、后台直传的图片等），**勿动**

### 必须先加 `.nojekyll`

这是本项目的**必要步骤**，不是可选优化。

GitHub Pages 默认用 Jekyll 处理站点。而本项目的文章文件以 `---` 包裹的 front matter 开头，
Jekyll 会把它识别成**自己的**页面元数据，于是把 `posts/*.md` 编译成 `posts/*.html`，
原始 `.md` 文件不再被发布。结果是前端的主加载路径全部 404，只能退到离线数据包。

对照现象（部署 `.nojekyll` 前后）：

| 路径 | 无 `.nojekyll` | 有 `.nojekyll` |
| --- | --- | --- |
| `posts/hello-blog.md` | **404** | 200 |
| `posts/hello-blog.html` | 200（Jekyll 生成的冗余页面） | 404 |
| `README.md` | 200（无 front matter，被原样保留） | 200 |

**做法**：在仓库根目录放一个名为 `.nojekyll` 的**空文件**（本项目根目录已包含）。
它会让 Pages 跳过 Jekyll，所有文件按原样发布。

> 若通过 GitHub Actions 发布（`upload-pages-artifact`），`.nojekyll` 需位于上传的产物根目录。
> 若通过「Settings → Pages → Deploy from a branch」发布，放在分支根目录即可。

### 完整的部署步骤

```bash
git add .nojekyll
git commit -m "chore: 关闭 Jekyll，使 Markdown 源文件可被直接访问"
git push
```

推送后等待 Pages 重新构建（约 1 分钟），然后验证：

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://<用户名>.github.io/<仓库名>/posts/hello-blog.md
# 期望输出 200；若仍为 404，说明 .nojekyll 未生效
```

### 关于 AI 助手

GitHub Pages 只能托管静态文件，**无法运行 `server.py`**，因此线上站点会自动回落到直连模式。
经实测，`api.deepseek.com` 的 CORS 策略是按 Origin 回显的：

```
access-control-allow-origin: https://<用户名>.github.io
access-control-allow-methods: POST
access-control-allow-headers: authorization,content-type
```

所以直连模式在线上可以正常工作，但每位访客都需要在设置面板填入自己的 API Key
（Key 只存在访客本机浏览器，不会上传）。

**如果你希望访客开箱即用**，部署 `deploy/cloudflare-worker.js` 作为共享代理：
密钥由 Worker 环境变量持有，访客无需任何配置。该方案在 Cloudflare 免费额度内即可运行。

### 关于评论

Twikoo 的后端可以独立部署（Vercel / 腾讯云函数 / Docker），与博客托管位置无关。
部署完成后把地址填入 `js/config.js` 的 `twikoo.envId` 即可，GitHub Pages 不受影响。

---

## 十、内容管理后台与自动同步

### 为什么需要这条流水线

纯静态博客没有后端，浏览器无法枚举服务器上的目录，因此前端必须靠一份清单
（文章的 `posts/manifest.json`、作品与友链的 `posts/works.json`、`posts/friends.json`）
才知道"有哪些内容"。

而 Decap CMS 只能写内容文件，**不会维护这些清单**。于是新增的内容虽然进了仓库，
却不会出现在页面上——这是最容易踩的坑。`sync-content.yml` 就是用来补上这一环的。

### 工作流做了什么

`.github/workflows/sync-content.yml`，触发条件是**向 main 推送且 `content/` 下
`posts/`、`works/`、`friends/`、`sandbox/` 任一目录有改动**：

1. 检出仓库
2. 运行 `tools/sync_content.py` —— 把 `content/posts/*.md` 同步到 `posts/`，
   删除源中已不存在的文章，并按实际内容重建 `posts/manifest.json`
3. 运行 `tools/sync_extras.py` —— 把 `content/works/*.json`、`content/friends/*.json`、
   `content/sandbox/*.json` 分别汇总为 `posts/works.json`、`posts/friends.json`、`posts/sandbox.json`
4. 运行 `tools/bundle.py` —— 重建离线数据包 `posts/bundle.js`
5. 运行 `node tools/prerender.js` —— 预渲染 `posts/<slug>.html`、重建 `sitemap.xml` 与 `feed.xml`
6. 若 `posts/`、`sitemap.xml`、`feed.xml` 有变化则提交并推送回 `main`（提交信息带 `[skip ci]`）

### 为什么不会无限循环

三重保险，任意一条生效都不会成环：

1. `paths` 过滤器只匹配 `content/**`，而工作流只改动 `posts/**`，不会再次触发自身
2. 提交信息含 `[skip ci]`
3. GitHub 规定：用 `GITHUB_TOKEN` 推送的提交**不会**触发新的工作流运行

### 必须先开权限

`Settings → Actions → General → Workflow permissions` 选择
**Read and write permissions**。否则最后一步 `git push` 会因权限不足失败。

### 本地手动执行

工作流调用的就是普通命令行脚本，本地可随时跑：

```bash
python tools/sync_content.py --dry-run   # 只看将要发生的改动
python tools/sync_content.py             # 实际执行
python tools/sync_extras.py              # 汇总作品集与朋友章
python tools/bundle.py                   # 重建离线包
node tools/prerender.js                  # 预渲染静态文章页 + 重建 sitemap.xml / feed.xml
node tools/csp_hash.js                   # 重算内联脚本的 CSP 哈希
```

### 安全阀

`sync_content.py` 在 `content/posts/` **目录不存在**时会中止并报错，防止"源目录被误删/改错路径"
导致线上文章全被清掉。目录存在但没有任何文章是**合法状态**（新站尚未发文，或后台删掉了最后一篇）：
会清空 `posts/` 中的旧文章并生成 `{"posts": []}` 空清单。`content/posts/.gitkeep` 保证目录始终在仓库里。

`sync_extras.py` 的规则：作品/友链为空同样是**合法状态**（还没上传），写入 `[]` 即可；
只有"有文件但全部解析失败"才中止——那时多半是脚本或批量改动出了问题，
宁可不发布也不能把线上作品清空。

筛选规则：以下划线或点开头的文件（如 `_draft.md`、`_draft.json`）视为草稿，不参与发布。

### 后台（Decap CMS）

| 项目 | 值 |
| --- | --- |
| 入口 | `https://www.flllme.xyz/admin/` |
| 仓库 | `FLLLme/-` |
| 分支 | `main` |
| 内容目录 | `content/posts/`、`content/works/`、`content/friends/` |
| OAuth 代理 | `https://api.flllme.xyz` |
| 文章字段 | 标题、日期、标签、摘要、正文 |
| 作品字段 | 名称、封面图、链接、简介、日期、排序权重 |
| 友链字段 | 网名、头像、站点地址、简介、排序权重 |

`base_url` 只写到根地址，Decap 会自行拼接 `/auth` 与 `/callback`；
**不要手动加 `/callback`**，否则会拼成 `/callback/callback`。

后台页面本身是公开可访问的（纯静态），但**没有通过 GitHub OAuth 授权的人无法读写任何内容**，
所有写操作都以登录者的 GitHub 权限为准。页面已加 `noindex`。

---

## 十一、技术要点

| 决策 | 理由 |
| --- | --- |
| 零框架 | 博客交互密度低，原生 DOM 足够；首屏无 hydration 成本，包体积约 40 KB（不含 CDN 库） |
| Markdown 双目录 | `content/` 给 CMS 写，`posts/` 给前端读，用一次 CI 同步换取"后台可视化写作" |
| 无运行时枚举 | 静态托管无法列目录，故用清单文件；清单由 CI 自动重建，人不碰 |
| 作品/友链用 JSON | 内容全是结构化字段，没有正文；JSON 可被浏览器直接解析，不必塞进 front matter |
| 汇总成单文件 | 浏览器不能列目录，与其维护第二份清单，不如由 CI 汇总成一个 JSON |
| 双路径加载 | HTTP 走真实 `.md`，`file://` 走打包数据，两全其美 |
| 内置解析器兜底 | CDN 不可达时页面仍能渲染，不依赖单一外部服务 |
| 同源代理调 AI | 同时解决 CORS 与密钥安全，不牺牲流式体验 |
| front matter 兼容两种列表 | 行内数组与块状列表都能解析，否则后台写出的标签会被静默丢弃 |

---

## 十二、安全说明

### 渲染出口统一消毒

`js/md.js` 的 `render()` 是全站**唯一**的 Markdown 出口：`js/post.js`（文章正文）
与 `js/ai.js`（AI 回答）都调用它。输出在返回前统一经过 `sanitize()` 消毒，
因此调用方可以安全地直接赋给 `innerHTML`。

消毒策略是**定向清除**而非全量标签白名单：

| 清除项 | 原因 |
| --- | --- |
| `<script>` `<object>` `<embed>` `<base>` `<form>` `<meta>` `<style>` 等 | 可执行脚本或劫持相对路径 |
| 所有 `on*` 事件属性 | XSS 的主要载体 |
| URL 类属性中的 `javascript:` `vbscript:` `data:` `blob:` | 点击/加载即执行 |
| `<iframe srcdoc>` | 内联 HTML 会在子文档中执行脚本 |
| SVG 的 `<animate>` / `<set>` / `<foreignObject>` | 可改写 `href` 绕过协议检查 |
| `style` 中的 `expression()` | 老旧浏览器可借此执行脚本 |

为什么不引入 DOMPurify：本站的原则是「降级优先」，引入外部消毒库会新增一个
「CDN 挂了就失去防护」的单点。为什么不用全量白名单：全量白名单容易误伤合法内容
（代码高亮的 `span`、表格对齐的 `style`、脚注的 `id`、任务列表的 `input`……），
而本站内容由站主本人撰写，真正要堵的是「能让脚本执行」的那几条路径。

**回归验证**：仓库里跑不到（本项目无 npm 依赖），需在装有 `jsdom` 与 `marked`
的环境下执行本地脚本 `design-preview/security-selftest.cjs`。
判据是「消毒前后 DOM 完全相同」——既确认攻击载荷被中和，也确认渲染结果没被改动。

### 作品与友链的 URL 协议白名单

`tools/sync_extras.py` 在数据侧对 `href` / `url` / `image` / `avatar` 做协议校验，
只放行 `http(s)`、`mailto`、`tel`、`sms`、`ftp` 与**站内相对路径**，
其余一律丢弃并打印告警。不依赖前端的 `target="_blank"` 行为兜底。

### 后台与 OAuth 代理

| 项 | 位置 |
| --- | --- |
| 后台页面 | 仓库 `admin/`（与博客同源） |
| OAuth Worker | **不在本仓库**，源码在本机 `C:\Users\31195\my-blog-oauth\` |

OAuth Worker 已做到：`postMessage` 目标 origin 写死为站点 origin（不用 `*`）、
`/auth` 生成并校验 `state`、`scope` 收窄为 `public_repo`、CORS 收窄到站点 origin。

> ⚠️ 两个调试页（`oauth-debug.html`、`entry-debug.html`）已移出 `admin/`，
> 放在不上传的 `design-preview/` 下，避免公开暴露内部握手流程。
> 排查登录问题时仍可从本地打开使用。

> ⚠️ `scope` 为 `public_repo`，**仅适用于公开仓库**。若把博客仓库转为私有，
> 需把 Worker 的 `OAUTH_SCOPE` 环境变量改回 `repo`，或改用 GitHub App 只授权该仓库。

### 安全响应头（Cloudflare）

GitHub Pages 不支持自定义响应头，所以 CSP 等头部需要由 Cloudflare 注入。
完整配置见 **[`deploy/security-headers.md`](deploy/security-headers.md)**，要点：

- 用一条 **Transform Rules → 修改响应头** 规则，只匹配 `www.flllme.xyz`
- 先上 `Content-Security-Policy-Report-Only`（只报告不拦截，零风险），
  确认无误伤后再改成 `Content-Security-Policy`
- 同时注入 `X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`

⚠️ CSP 的 `script-src` 用 **SHA-256 哈希白名单**放行内联脚本（主题预设那一小段）。
**改动那段脚本后必须重跑 `node tools/csp_hash.js` 并更新规则**，
否则它会因哈希不匹配被静默拒绝执行，症状是深色模式闪一下白。

### 尚未处理

- **后台与博客同源**（`/admin/` 与页面共用 origin）。要彻底切断，
  需把后台部署到独立子域 `admin.flllme.xyz`。
  注意：渲染出口已消毒（见上），因此这一项现在是纵深防御，
  而非可直接利用的漏洞。
