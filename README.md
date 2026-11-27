# 持械入宋 · 沉浸式章节阅读

打开根目录 `index.html` 即可读第一章；运行 `node tools/serve.mjs` 后访问 <http://127.0.0.1:4173> 可浏览已开放的全部章节。

现已开放第一至第八十九章：根目录为第一章，`chapters/ch02`—`chapters/ch89` 为第二至第八十九章；第九十章起列为待开放。各章完整保留用户提供的原文，按地点、人物状态、事件目标与情绪变化拆幕，再按段落边界切成阅读节拍。场景标题、地点说明与探索内容是体验编排，正文不删节、不改写。画面为原创矢量山谷，配乐为浏览器实时合成的五声音阶与风声。

第一、二章附中文合成旁白。第三至第十章为无旁白版，页面隐藏旁白、语速和连播控件，保留场景配乐、互动与收藏。声音设置见 [制作与发布规范](制作与发布规范.md) 第 13 节。

## 阅读与玩法

点击「走入…」开启配乐；用「继续／前一段」翻段，左右方向键亦可翻段。正文旁的金色下划线链接紧跟相关原文段落，点开可查看场景详情、逐项清点或名词释义；打开详情会暂停旁白（无旁白章节不受影响）。底部声音控制可展开／收起，不改变正在播放的声音。浏览器按 `rusong-page-章节ID` 分别保存各章进度。

顶部三个入口分别是「剧情地图」「历史成就」「人物关系」：读到核验过的完整原文段落才解锁地点、成果与档案，记录保存在浏览器本地，不跨设备同步。第一至第八十九章逐步点亮剧情地点、人物关系、经核实的技术成果与正式任职。人物档案与关系随首次出场、关系证据逐条开放。事件依据见 [玩法事件编排表](玩法事件编排表.md)。

## 文件结构

```text
index.html / story.js / interactions.js / assets/   第一章（含旁白）
chapters/ch02/                                      第二章（含旁白）
chapters/ch03/ … ch89/                              第三至第八十九章（无旁白）
app.js / style.css / library.js                     共用阅读行为、视觉与章目录
chronicle-data.js / chronicle-core.js / chronicle.js / chronicle.css   地图、成就、人物关系
tools/chapter-config.mjs                            第三至第十章幕表与互动内容
tools/chapter-config-11-30.mjs                     第十一至第三十章幕表
tools/chapter-config-31-89.mjs                     第三十一至第八十九章幕表与札记
tools/chapter-template.html                         章节页面模板
tools/prepare-chapters.mjs                          统一章节生成器
tools/validate.mjs / check-chronicle.mjs / visual-check.mjs   数据与布局校验
```

## 校验与预览

```bash
node --check app.js
node tools/validate.mjs
node tools/check-chronicle.mjs
node tools/serve.mjs                 # http://127.0.0.1:4173
node tools/visual-check.mjs          # 需本机 Edge；桌面与 390px 手机截图
```

`tools/prepare.mjs` 与 `tools/prepare-ch02.mjs` 分别是第一、二章专用生成器，不要用来覆盖其他章节。第三至第十章改 `tools/chapter-config.mjs` 后运行 `node tools/prepare-chapters.mjs` 重新生成；默认不生成任何 WAV，加 `--narration-manifest` 才输出旁白清单。`tools/anchor-review.json` 记录每个节拍的互动锚点，供制作人员人工复查。

本次制作与逐项验收结果见 [制作与验收记录](制作与验收记录.md)。

## GitHub Pages

仓库默认分支 main，Settings → Pages → Source 选择 GitHub Actions，`.github/workflows/pages.yml` 会发布纯静态网页；工作流已包含 `chapters/`。资源使用相对路径，支持 `github.io/repository/` 子目录，无构建依赖。正式网址：<https://993726934.github.io/chixie-rusong/>。

第 1–89 章已公开上线。第 11–30 章采用无旁白沉浸版，详见 [第 11–30 章制作验收记录](第11至30章制作验收记录.md)；第 31–89 章见 [第 31–89 章制作验收记录](第31至89章制作验收记录.md)。发布内容包括成品网页及其所需资源，原始 TXT 与旁白生成清单仅在本地维护。

第一章原作版权归相应权利人。本项目未为原文新增开放许可。旁白使用 Windows 已安装的 Microsoft Huihui Desktop 中文合成语音，不是真人录音。
