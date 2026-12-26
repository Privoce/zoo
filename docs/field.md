# Zoo v0.3 · 画布上的时间

![Zoo 工作室](screens/studio.jpg)

## 参考作品与实现

动物的视觉参考来自 [Privoce/avo](https://github.com/Privoce/avo)。用半透明的变形轮廓和沿轨道游走的点区分个体。鼠标靠近时，动物会看过来，名字变色。每只动物只有一块主色、两只追随指针的眼睛和极少的物种特征。水豚靠吻部，红毛猩猩靠面盘，火烈鸟靠弯喙，短尾鹿靠分岔鹿角。名字会影响形状的起伏和眨眼时机，成长会增加绕行的点。

参考仓库为 [suhan1996/ProjectDodo](https://github.com/suhan1996/ProjectDodo) 这个公开 fork，来源是 [Nycolazs/ProjectDodo](https://github.com/Nycolazs/ProjectDodo)。查阅版本为 `5a75cd638e790cea5b241b4c806404a3195779fc`。它是原生运行时工程。Zoo 只借鉴交互思路，使用独立编写的 JavaScript。运行 Zoo 无需该仓库、游戏文件或外部美术资源。

| 参考 | Zoo 中的表达 | 试法 |
| --- | --- | --- |
| [本地时钟、偏移与暂停](https://github.com/suhan1996/ProjectDodo/blob/5a75cd638e790cea5b241b4c806404a3195779fc/runtime/src/game_clock.cpp) | [clock.js](../public/clock.js) 将本地时刻转换为潮汐相位，动画单独累计经过的时间。暂停时保存两者。 | 将播放速度拉到 0，再拖动 Tide clock。水纹随时钟弯曲，动物保持原来的呼吸相位。关闭面板再刷新，时间仍停在选定的一刻。 |
| [运行中的设置面板](https://github.com/suhan1996/ProjectDodo/blob/5a75cd638e790cea5b241b4c806404a3195779fc/runtime/src/ui/settings.cpp) | [panels.js](../public/panels.js) 在同一张画布上展开 Studio，调整时不退出园区。偏好保存在本地。 | 按 F1，将 Paper 切到 Ink，试试线条浓度和动物大小。按 Esc 返回。 |
| 共享空间的时间边界 | 园区停留、投喂上限和消息去重由 [game.js](../src/game.js) 的服务器时钟决定。 | 一个窗口暂停时，从另一个身份给它发链接。收件箱仍会刷新。 |

## 给 p5.js 创作者

- 想单独改一只动物，先把 [示例草图](../examples/sketch.js) 放到 p5.js 编辑器。修改 `portrait` 里的曲线和配色，移动指针观察注视，点击让它回应，按 S 输出画面。双人版见 [duet.js](../examples/duet.js)。
- 想改变整个 Zoo，编辑 [animals.js](../public/animals.js) 的 `portrait`。把绘制所需的函数都留在它内部，[edition.js](../public/edition.js) 会把函数本身写入下载文件。在项目根目录运行 `npm run examples` 更新两份示例。
- [field.js](../public/field.js) 用周期函数生成连续的线。每帧根据当前时间、视口、动物位置和交互重新绘制。按空格隐藏控制条，再按 S 生成无界面的 PNG。
- [app.js](../public/app.js) 只创建一个 p5 画布。[press.js](../public/press.js) 同步计算控件的绘制与点击区域。[typing.js](../public/typing.js) 在编辑时临时使用透明输入框接收系统输入法和粘贴，文字、选择区和光标仍由画布绘制。文件选择、剪贴板与全屏走浏览器原生接口。
- 独立文件是可改写的创作。**导入 Zoo 时只采用第一行的动物数据**，只重建已支持的物种、颜色、名字和等级。自定义绘图代码可以在可信的 p5 环境中运行，无法通过分享获得其他园区的脚本执行权限。
