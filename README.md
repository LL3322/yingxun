# 映寻

[打开网页](https://ll3322.github.io/yingxun/) · [试播两集纪录短片](https://ll3322.github.io/yingxun/#q=地球自转) · [试播动画](https://ll3322.github.io/yingxun/#q=大雄兔)

静态影视搜索与播放网页，可直接部署在 GitHub Pages。输入片名、别名、年份或已收录的平台链接，也可以按类型、地区、年份和题材浏览。

## 搜到后怎么看

- 点结果上方的「站内片源」可筛出带视频的作品。旁边的数字按作品计数，点「选择画质」后各档数字按当前设备检测通过的线路计数。全为 0 时可重新检测，或查看其他入口。选择「站内可播检测」会逐部检查，消耗一定流量。
- 只有外站入口的作品可点平台名打开原站，剧集可点「选集观看」。点片名查看其他版本和地区限制。仅会员、仅试看、权限不明和只有资料的作品不显示画质菜单。

## 暂无片源怎么办

- 搜片名时可以加年份，例如[最后命令 1928](https://ll3322.github.io/yingxun/#q=最后命令+1928)。网站先用片名查询，用年份筛选结果。遇到同名作品，点目标版本的「单独查源」。
- 找到唯一对应作品、但没有站内片源或外站入口时，网站会用 Wikidata 的多语言片名及 Bangumi 的原名补搜。先匹配完整片库，再按片名语言查询适用的实时目录。补搜只合并主标题与已确认片名相符、年份和类型一致、已知地区不冲突的记录。导演和制片厂等搜索关键词不用于自动补搜。
- 展开实时查询可以看到查询词、每个平台的匹配情况以及超时和失败情况。只要有真实站内视频，才会显示画质菜单。外站仍区分免费目录、限区、借阅和付费等条件。
- 仍没有找到时，点「加入待看」。以后在「记录」中点片名重新查询，也可以单独移出待看。片单仅保存在当前浏览器，不会自动定时查询或推送，清空搜索和播放记录不会清空待看。

## 实时查源

提交片名后先显示本地结果，同时查询公开目录。点开「实时入口」一行可查看各平台的查询进度、收费标记和连接失败情况。点「只看实时」只保留本次查到的外站入口，可用「重查」再次请求目录。例子有[小兵张嘎](https://ll3322.github.io/yingxun/#q=小兵张嘎&access=live)、[小城之春](https://ll3322.github.io/yingxun/#q=小城之春&access=live)和[以家人之名](https://ll3322.github.io/yingxun/#q=以家人之名&access=live)。

- 爱奇艺使用公开搜索页内的目录数据，对部分剧集再核对分集表的前 100 集。芒果 TV 使用公开搜索建议，最多核对两个相关专辑的正片标记。两者只按平台明确标注列出免费版本或集号。长篇剧集在「全部来源」下可能另有标明「片库」的历史集数。
- 维基共享资源只列有影片分类、时长和许可标记的文件页。其中原站标为公有领域或 CC0、元数据可核对为单视频轨且无音轨的 WebM 原片，可接入站内播放器，例如 [Sherlock Holmes 1916](https://ll3322.github.io/yingxun/#q=Sherlock+Holmes+1916&access=direct)。搜索本身只查元数据。播放器按原片尺寸分档，检测时还会核对浏览器读取的尺寸。可起播不保证全片无中断。
- 英文片名还会用 [Internet Archive 高级搜索](https://archive.org/advancedsearch.php) 检索 1890 至 1930 年有开放许可标记的电影馆藏，保留原站入口。
- 汇总按本次查询返回的不同外站网址计数，同名与相关作品分别列出。列表按作品合并。会员、试看、权限未明的页面和资料条目不计入口，外站入口不计站内画质。旧记录与本次同网址结果冲突时，以本次查询为准。
- 实时查询由浏览器直接发出，不带平台账户凭据。每个来源独立限时 9.5 秒。结果受网站接口变更、地区和网络影响。查询失败时仍可使用原片库。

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
- 固定[热门样本](tests/popular.json)按中文片名、年份和类型比对。200 部中有入口的从 74 部变为 83 部。优先归类后，15 部在免费区，4 部为公开节目，24 部有部分免费集，39 部仅能找到限区或同时有借阅的入口，1 部仅有借阅。其余 117 部没有匹配入口。运行 `node scripts/coverage.mjs` 可从网站片库复算。实时入口与在线资料均不参与这份静态统计。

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

输入建议在本机生成。提交片名或打开带片名的分享链接时，除实时查源外，还会向 [Bangumi](https://bangumi.github.io/api/) 和 [Wikidata](https://www.wikidata.org/wiki/Wikidata:Data_access) 查询作品资料。粘贴的平台链接和本地视频不会交给检索接口。浏览器保留最近 25 条搜索与播放记录，可以在「记录」面板清空。

## 作品出处

- [Big Buck Bunny](https://peach.blender.org/about/) 与剧照 © 2008 Blender Foundation，Sunflower 版本改动 © 2013 Janus B. Kristensen，[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)。网页仅使用 [Akamai 测试流](https://dash.akamaized.net/akamai/bbb_30fps/bbb_30fps.mpd) 的独立无声视频轨。
- [DSCOVR EPIC Earth Rotation](https://commons.wikimedia.org/wiki/File:DSCOVR_EPIC_Earth_Rotation.webm) 来自 NASA/GSFC，美国公有领域。封面为视频画面。[Flight over clouds](https://commons.wikimedia.org/wiki/File:Flight_over_clouds.webm) 来自 L. Shyamal，[CC0](https://creativecommons.org/publicdomain/zero/1.0/)。两部均额外转码为 H.264 MP4，本站自行编排选集。
- Émile Cohl 的 [Fantasmagorie](https://commons.wikimedia.org/wiki/File:Fantasmagorie_%281908%29.webm)、[Le cauchemar de Fantoche](https://commons.wikimedia.org/wiki/File:Le_cauchemar_de_Fantoche_%281908%29.webm) 和 [Un drame chez les fantoches](https://commons.wikimedia.org/wiki/File:Un_drame_chez_les_fantoches_%281908%29.webm)。第一部另转码为两档 MP4。
- Winsor McCay 的 [Gertie the Dinosaur](https://commons.wikimedia.org/wiki/File:Winsor_McCay_%281914%29Gertie_the_Dinosaur.webm)，Otto Messmer 的 [Felix In The Swim](https://commons.wikimedia.org/wiki/File:Felix_In_The_Swim_%281922%29.webm) 和 [The Travel-Hog](https://commons.wikimedia.org/wiki/File:The_Travel-Hog_%281927%29.webm)。这六部原片与缩略图取自 Wikimedia Commons，文件页标注为公有领域，中文片名为本站展示用译名。
- 首页夜湖插图为本项目生成。

## 开发

无需构建步骤。在项目目录运行 `python -m http.server 8740 --bind 127.0.0.1` 后访问 [本机页面](http://127.0.0.1:8740/)。正式托管建议支持 HTTPS 和 HTTP Range。

使用 Node.js 24 运行 `npm test`。测试包括检索、筛选、来源校验、分段视频、下载和模拟播放器事件。整片封装测试需要额外的本机分段缓存，缺少时自动跳过。
