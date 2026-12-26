# Capi · p5.js

默认画布有用户自己的 Milo 和唯一默认订阅的 Capi。形象参考 [Privoce/avo](https://github.com/Privoce/avo)，图形和交互由 [animals.js](../public/animals.js) 和 [field.js](../public/field.js) 绘制。作者在 [名片](../animals/suhan1996.json) 中维护名字、物种和颜色。声音通过浏览器合成，默认静音。

- 把 [sketch.js](../examples/sketch.js) 放进 [p5.js 编辑器](https://editor.p5js.org/) 即可运行。运行 `npm run examples` 可从名片重新生成它。
- 作者可以从自己的动物导出独立的草图。其他人可在动物库导入一份本地草图的造型。导入只解析第一行的数据，不执行文件里的 JavaScript。导入的动物没有作者权限。
- 草图采用 `// ZOO/1` 和一条造型记录。记录包含名字、物种、颜色以及为旧版兼容保留的固定字段，不包含身份密钥或对话内容。

另有用于早期交互研究的 [ProjectDodo fork](https://github.com/suhan1996/ProjectDodo)，源自 [Nycolazs/ProjectDodo](https://github.com/Nycolazs/ProjectDodo)。Zoo 本身只依赖独立编写的画布代码。
