# Capybara · p5.js

![Capybara 的视线和本地问候动作](screens/capybara.gif)

Capybara 是 [Han Su 的 Avo](../animals/suhan1996.json)，也是唯一默认领养的动物。你可以保留英短蓝猫 Milo，或在「我的动物 → 选择初始动物」里挑选其他造型。换了自己的动物后，还可以从动物库领养 [Han Su 的原版 Milo](https://zoo-mcp-library.vercel.app/@zoo-milo)。所有动物在同一张 p5 画布上运行。

## 一个 Avo 的形状

[Privoce Avo 的 blob 模式](https://github.com/Privoce/avo/blob/c4afaaa1a5b3d837bdf5196de5fec36a172dd89d/js/avo.js) 用名字和变体决定比例、眼距和眼睛大小。Zoo 采用同样的种子算法，为 Capybara 选用变体 61。轮廓是一条闭合曲线，圆耳朵和脸颊连成一体。三层轮廓各自采样 p5 的噪声，随呼吸产生细小的相位差。黑色眼睛上方各有一道倾斜的白色高光。光标靠近时，视线会跟着移动。休息时眼睛轻轻合上，问好时向上弯起。没有摄像头或麦克风输入。

[绘图函数](../public/animals.js) 同时用于官网、[本地画布](../public/field.js) 和独立草图。RSS 传递名字、物种和颜色等数据，动画由本地代码逐帧绘制。旧版客户端如需更新绘图代码，可以重新获取[本地包](https://zoo-mcp-library.vercel.app/capi/capi.zip)，保留自己的 `mine.js`、`greeting.js`、`last-session.json` 和 `subscriptions.js`。

## 作品参考

浏览了上海纽约大学 [Creative Coding Lab](https://cclab.work/) 的 [2025 春](https://cclab.work/atlas-25s/)、[2025 秋](https://cclab.work/atlas-25f/) 和 [2026 春](https://cclab.work/atlas-26s/) 三期 Biodiversity Atlas。126 条记录里有 114 个画布可见，其中部分只显示起始画面。其余 12 个未能加载。这次查看的范围只包括公开作品。

- [Jellime](https://xc2830-collab.github.io/creativecoding/project-a/) 用白眼黑瞳与脉动的轮廓吸引视线。[Irradia 的创作笔记](https://sites.google.com/nyu.edu/hermione-imasite/creative-coding-lab/project-a-generative-creatures) 讨论了如何让眼睛成为画面中心。
- [Tim Tam](https://gou202.github.io/CCLab/project-a/) 的轮廓随滑动轻摆。[Pupu](https://markzhu11.github.io/CCL/The-black-hole/) 只用很小的一组五官表达情绪。
- 纽约 ITP 的 [Transform](https://itp.nyu.edu/shows/winter2015/transform/) 和 [CyberScamp](https://itp.nyu.edu/shows/winter2018/cyberscamp/) 提供了两种交互参考。前者对靠近作出回应，后者用触摸实体玩偶的方式改变画面。Zoo 把停留和抚摸分成注视与眯眼两种动作。

## 在 p5.js 里运行

把 [sketch.js](../examples/sketch.js) 放进 [p5.js 编辑器](https://editor.p5js.org/) 即可运行。仓库开发者可以运行 `npm run examples` 从名片重新生成它。

[Milo](https://zoo-mcp-library.vercel.app/capi/milo.js) 由模板生成，以 `// ZOO/1` 开头，导入时只读取首行数据。[Vela](../examples/characters/vela.js) 和 [橘猫 Yuzu](../examples/characters/yuzu.js) 是以 `// ZOO/2` 开头的原创草图。Zoo 会解析作者的 `drawAnimal(p, z)`，忽略独立播放器。访客没有作者权限。支持的绘图方法、时间与鼠标参数见[创作指南](characters.md)。

想让别人领养自己的动物，选「我的动物 → 想发布你的动物吗？ → 复制提示词」，检查自绘代码和注释后粘贴到已连接 [Zoo Library MCP](https://zoo-mcp-library.vercel.app/mcp) 的对话。只需提供公开署名。确认前请核对[完整名片](../animals/README.md)，源码和注释会随 PR 公开。

早期交互研究还参考了 [ProjectDodo fork](https://github.com/suhan1996/ProjectDodo)，源自 [Nycolazs/ProjectDodo](https://github.com/Nycolazs/ProjectDodo)。
