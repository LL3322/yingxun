# 映寻

[打开网页](https://ll3322.github.io/yingxun/) · [试播两集纪录短片](https://ll3322.github.io/yingxun/#q=地球自转) · [试播动画](https://ll3322.github.io/yingxun/#q=大雄兔)

静态影视搜索与播放网页，可直接部署在 GitHub Pages。输入片名、别名、年份或已收录的平台链接，也可以按类型、地区、年份和题材浏览。在「全部来源」中选择「站内片源」可以浏览本站视频，选择「站内可播检测」会按当前网络和设备逐部检查，消耗一定流量。

## 按来源浏览

2026 年 12 月 27 日的静态片库共 107,424 条，其中 [有外站入口](https://ll3322.github.io/yingxun/#access=offers) 的作品有 **107,297 部**。共收录 130,342 个外站入口，另有 254,784 个选集链接。每部作品只计一次，分集、外站版本和纯资料页不另计。各来源筛选可重叠。

| 来源 | 作品数 | 适用范围 |
| --- | ---: | --- |
| [站内片源](https://ll3322.github.io/yingxun/#access=direct) | 54 | 均为无声版本。点「选择画质」检测当前设备和网络。 |
| [非借阅入口](https://ll3322.github.io/yingxun/#access=watch) | 101,428 | 至少有一个内地平台或限区入口。筛选时隐藏图书馆借阅链接。 |
| [内地平台入口](https://ll3322.github.io/yingxun/#access=domestic) | 18,150 | 以下三类的并集，按作品计数。 |
| [平台免费区](https://ll3322.github.io/yingxun/#access=free) | 12,313 | 爱奇艺、乐视、芒果 TV、腾讯视频和风行网的免费目录或正片标记。剧集限当前专辑。 |
| [部分集免费](https://ll3322.github.io/yingxun/#access=partial) | 3,534 | 只列出平台标记为免费的集号，保留缺集和不同配音。 |
| [公开节目](https://ll3322.github.io/yingxun/#access=public) | 3,172 | 央视网节目和正片页。可在有节目单的作品中选集。 |
| [限区入口](https://ll3322.github.io/yingxun/#access=regional) | 83,332 | 地区性点播、公开放映及档案馆等。部分地区打不开，部分影片含广告。 |
| [图书馆借阅](https://ll3322.github.io/yingxun/#access=library) | 8,212 | Hoopla 需要合作图书馆的有效借阅证，片目和额度由所属馆决定。 |

按内地平台优先、其次限区、最后借阅分组，18,150 部有内地入口，83,278 部有地区入口且暂无内地入口，5,869 部仅有图书馆借阅。平台可能调整片库、收费及地区权限，未逐一核实整片可播性、字幕、清晰度或用户所在地区的可用性。外站不会计入站内画质数量。

## 数据与复核

- 首屏优先加载[首批作品](preview.json)，其中包含热门样本和站内片源。它是[基础片库](films.json)的子集，完整载入后自动替换，不重复计数。更新基础片库时运行 `node scripts/build-preview.mjs` 重新生成。补充片库 [world.json](world.json) 和 [extra.json](extra.json) 并行加载，共享来源字段，由 [catalog.js](catalog.js) 还原。海外作品可搜原文，部分中文别名来自 [Wikidata](https://www.wikidata.org/wiki/Wikidata:Data_access)。
- 按平台作品网址、规范化片名、类型和年份等合并，辅以别名、时长、版本标记核对。电影与同名剧集或短片分开。年份可能是上架年，缺失时留空。跨语言、不同剪辑、同名作品仍可能有遗漏或误配。
- 外站依据包括原站播放页、正片选集表和平台公开的点播目录。部分依据为 JSON 或 XML。来源包括 [Fawesome 电影目录](https://fawesome.tv/sitemaps/movies-pages.xml)、[Plex](https://watch.plex.tv/on-demand)、[加拿大国家电影局](https://www.nfb.ca/)、[Film Shortage](https://filmshortage.com/short-films/)、[Short of the Week](https://www.shortoftheweek.com/) 等。只收录有独立作品页和播放器的短片推荐，不收录影评或榜单页。
- [Tubi](https://tubitv.com/help-center/About-Tubi/articles/4409975158043) 的新增电影链接来自[官方电影目录](https://tubitv.com/sitemap.xml)。批量收录时要求目录标为非直播且无须订阅，排除了标明在 2027 年 3 月前到期的条目。另有逐条核对的热门影视版本。实际可用范围以平台为准。
- [Hoopla](https://www.hoopladigital.com/) 只收录核对过借阅详情的作品，排除仅有目录匹配的条目。可借范围受[合作馆限制](https://theloop.hoopladigital.com/support/articles/getting-started/what-is-hoopla-digital/)。
- 固定[热门样本](tests/popular.json)按中文片名、年份和类型比对。200 部中有入口的从 74 部变为 83 部。优先归类后，15 部在免费区，4 部为公开节目，24 部有部分免费集，39 部仅能找到限区或同时有借阅的入口，1 部仅有借阅。其余 117 部没有匹配入口。运行 `node scripts/coverage.mjs` 可从网站片库复算。在线检索只补充资料，不参与统计。

## 如何试用

- [《名侦探柯南》](https://ll3322.github.io/yingxun/#q=名侦探柯南&access=partial)可选择日语版或普通话版，再按每 100 集一组选集。粘贴已收录的分集网址会优先显示对应版本并选中该集。[《熊出没·逆转时空》](https://ll3322.github.io/yingxun/#q=熊出没·逆转时空&access=public)可直接打开央视网电影页。

- [《将军号》](https://ll3322.github.io/yingxun/#q=将军号)有 1080P 与 480P 无声版本，详情另列爱奇艺页面。[《哪吒传奇》](https://ll3322.github.io/yingxun/#q=哪吒传奇&access=public)可选央视网第 1 至 52 集。粘贴已收录的央视网分集网址会选中对应集号。分集依照原节目单编号，《水浒传》目录缺第 23 集。
- 《从太空到云端》有两集。每集提供 1080P 本站 MP4 和 Wikimedia 原版 WebM，以及 720P 本站 MP4。播放时可打开「片源信息」查看实播分辨率、延迟、短时吞吐与波动。
- 《大雄兔》有 4K、1080P、720P、360P 独立视频轨，需设备支持 Media Source Extensions 或 Managed Media Source。播放与下载均为无声测试版，包含帧号。
- 《幻影集》提供 540P 双来源和 360P MP4。其他五部经典动画使用 Wikimedia 原片，画质显示实际短边像素。
- 在「本地播放」多选视频，按文件名顺序选集。文件保留在当前设备，可用格式由浏览器决定。
- 播放器支持换集、同集换画质保留进度、0.5 到 2 倍速、原始比例、铺满、16:9、4:3、21:9 和下载。聚焦播放器后按空格播放或暂停，左右箭头跳转 5 秒。全屏和音量使用浏览器原生控件。

## 片源与检索边界

仅识别已收录的链接，不能解析任意网页或解锁平台会员内容。站内 46 部无声电影与动画的文件页、作者及版本信息保存在 [films.json](films.json)，也可以在影片详情查看「作品与授权」。这批 57 个文件均在 Chrome 中核对过首帧，19 个文件编码高度为 1080 像素。首帧检查不代表整片流畅度或原始拍摄清晰度。

画质菜单按集检测设备支持、文件头或初始化分段和实际请求响应。去重后显示当前检测通过的数量。检测中的档位显示省略号，零来源不可选。选择后对同档来源进行三次采样，按有效吞吐相对于视频码率的余量、响应时间和吞吐稳定性排序。播放报错或持续等待 20 秒会尝试同档备用源。切到另一集时优先沿用当前画质，缺档时按可用画质从高到低尝试。

WebM 还会比对分辨率。6 个转码文件的浏览器显示尺寸与编码尺寸相差 1 像素，片库逐条记录了两组值。画质菜单按编码高度标记，片源信息显示浏览器实测尺寸。

测速是短时估计。第三方限流、跨域限制、设备解码能力或网络变化可能使某档不可用。大文件下载会使用浏览器内存，请注意流量和设备空间。移动系统可能要求点击一次开始播放或在新窗口保存文件。

输入建议在本机生成。提交片名时会尝试查询 [Bangumi](https://bangumi.github.io/api/) 和 [Wikidata](https://www.wikidata.org/wiki/Wikidata:Data_access)，用于补充片目信息。链接和本地视频不会交给检索接口。浏览器保留最近 25 条搜索与播放记录，可以在「记录」面板清空。

## 作品出处

- [Big Buck Bunny](https://peach.blender.org/about/) 与剧照 © 2008 Blender Foundation，Sunflower 版本改动 © 2013 Janus B. Kristensen，[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)。网页仅使用 [Akamai 测试流](https://dash.akamaized.net/akamai/bbb_30fps/bbb_30fps.mpd) 的独立无声视频轨。
- [DSCOVR EPIC Earth Rotation](https://commons.wikimedia.org/wiki/File:DSCOVR_EPIC_Earth_Rotation.webm) 来自 NASA/GSFC，美国公有领域。封面为视频画面。[Flight over clouds](https://commons.wikimedia.org/wiki/File:Flight_over_clouds.webm) 来自 L. Shyamal，[CC0](https://creativecommons.org/publicdomain/zero/1.0/)。两部均额外转码为 H.264 MP4，本站自行编排选集。
- Émile Cohl 的 [Fantasmagorie](https://commons.wikimedia.org/wiki/File:Fantasmagorie_%281908%29.webm)、[Le cauchemar de Fantoche](https://commons.wikimedia.org/wiki/File:Le_cauchemar_de_Fantoche_%281908%29.webm) 和 [Un drame chez les fantoches](https://commons.wikimedia.org/wiki/File:Un_drame_chez_les_fantoches_%281908%29.webm)。第一部另转码为两档 MP4。
- Winsor McCay 的 [Gertie the Dinosaur](https://commons.wikimedia.org/wiki/File:Winsor_McCay_%281914%29Gertie_the_Dinosaur.webm)，Otto Messmer 的 [Felix In The Swim](https://commons.wikimedia.org/wiki/File:Felix_In_The_Swim_%281922%29.webm) 和 [The Travel-Hog](https://commons.wikimedia.org/wiki/File:The_Travel-Hog_%281927%29.webm)。这六部原片与缩略图取自 Wikimedia Commons，文件页标注为公有领域，中文片名为本站展示用译名。
- 首页夜湖插图为本项目生成。

## 开发

无需构建步骤。在项目目录运行 `python -m http.server 8740 --bind 127.0.0.1` 后访问 [本机页面](http://127.0.0.1:8740/)。正式托管建议支持 HTTPS 和 HTTP Range。

使用 Node.js 24 运行 `npm test`。测试包括检索、筛选、来源校验、分段视频、下载和模拟播放器事件。整片封装测试需要额外的本机分段缓存，缺少时自动跳过。
