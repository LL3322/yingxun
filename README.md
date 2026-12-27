# 映寻

[打开网页](https://ll3322.github.io/yingxun/) · [试播两集纪录短片](https://ll3322.github.io/yingxun/#q=地球自转) · [试播动画](https://ll3322.github.io/yingxun/#q=大雄兔)

静态影视搜索与播放网页，可直接部署在 GitHub Pages。输入片名、别名、年份或已收录的平台链接，也可以按类型、地区、年份和题材浏览。在「全部来源」中选择「站内片源」可以浏览本站视频，选择「站内可播检测」会按当前网络和设备逐部检查，消耗一定流量。

## 按来源浏览

2026 年 12 月 27 日的片库共 5,854 条，其中 5,706 条有外站入口。共收录 5,806 个平台入口和 99,557 个分集链接，配音版本分别保留。有些作品跨多个来源，表中各类会重叠。

| 来源 | 作品数 | 如何使用 |
| --- | ---: | --- |
| [站内片源](https://ll3322.github.io/yingxun/#access=direct) | 54 | 点「选择画质」检测播放线路。均为无声版本。 |
| [内地平台入口](https://ll3322.github.io/yingxun/#access=domestic) | 5,666 | 合并以下三类，按片目去重。 |
| [平台免费区](https://ll3322.github.io/yingxun/#access=free) | 5,084 | 爱奇艺免费目录和逐集标记，包括 257 部动画电影、761 部动漫。剧集只覆盖当前专辑。 |
| [部分集免费](https://ll3322.github.io/yingxun/#access=partial) | 446 | 450 个版本共 3,721 个分集链接。只列目录中标为免费的集号，跳过缺集和付费集。 |
| [公开节目](https://ll3322.github.io/yingxun/#access=public) | 187 | 央视网节目页。156 个节目可选集后跳转，共 6,517 个分集链接。未核实每集免费权限。 |
| [限区入口](https://ll3322.github.io/yingxun/#access=regional) | 47 | 83 个地区性入口，包括美国广告免费目录及动画发行方合集。部分地区无法打开，集数及免费权限未实播确认。 |

外站标记来自收录时的平台目录或地区索引，详情可查看出处。部分目录依据为平台返回的 JSON 数据。外站可能含广告、限制地区、要求登录或调整收费，未逐部验证完整播放和高清权限。部分年份取自平台收录日期。外站链接仅跳转，不计入站内画质数量。片库是静态快照，在线检索只补充作品资料。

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
