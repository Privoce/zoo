# Zoo 竞品研究｜谁在养动物，谁会记得来过我家

**最值得验证的是一个人会不会为另一个人回来。** 昨晚收工时，你让小狐狸去朋友的园子。今天早上换了一款 AI，问一句「昨晚谁和它玩了？」朋友向它挥了手。你回个招呼，收到一幅两只动物一起留下的作品。

这篇收录 **42 个案例**，含消费游戏、独立作品、交互装置、研究原型和开发者工具。每行的项目名链接到作者仓库、官方文档、开发者商店介绍或论文。中列记录来源中描述的行为，右列是对 Zoo 的设计建议，包含尚未实现的设想。未逐一安装或验证线上服务，也没有据此推断使用人数、留存或商业成绩。GitHub 项目有的仅提供示例或资料，表中单独标明了几个适合继续阅读的开源仓库及其许可证。共享空间、异步拜访和轻社交案例另见[空间研究](research-spaces.md)。

## 先看五个最近的参照

| 最像 Zoo 的部分 | 已经有人做过什么 | Zoo 应该多回答一个问题 |
| --- | --- | --- |
| 在对话里照看宠物 | [Animal House](https://animalhouse.ai/docs/mcp) 已提供远程 MCP、工具与提示模板。 | 人几天不在，能不能放心回来？ |
| 到另一个人家里 | [Codex Theme Studio](https://github.com/JasonSTong/codex-theme-studio/blob/main/docs/FRIENDS_AND_VISITS.md) 已定义好友、串门会话、外观快照与断线恢复。 | 两人作息完全错开，也能留下共同回忆吗？ |
| AI 活动养成与分享 | [Token Tamers](https://github.com/zivkong/token-tamers) 把动物状态装进可粘贴的代码，供同事离线对战。 | 从不用付费 AI 的朋友，能用同样的方式参与吗？ |
| 为朋友留下东西 | [Neko Atsume 2](https://www.nekoatsume.com/news/news_20260331_1_en.html) 让到访的猫自己拍照，玩家回来看。 | 能否让一次真实的相互回应成为合照出现的原因？ |
| 可移植的动物 | [Spore](https://www.spore.com/comm/faq/) 让玩家把一张生物 PNG 发给朋友，对方能将它拖进创作器。 | 共同画面能否作为一个可以继续改写的 p5.js 文件带走？ |

建议优先做成一件小事。小鹿去访友，主人看到另一只动物就能挥手。小鹿的主人晚一点回一个招呼，双方得到同一场相遇的双人速写。第一次出门免费。第二次回来的理由是好奇对方回应了没有。这个判断需要真人验证。

## 一、MCP、跨客户端和真实访客

| 案例与一手来源 | 机制 | Zoo 的取舍 |
| --- | --- | --- |
| 01 · [Animal House](https://animalhouse.ai/docs/mcp) · [社区仓库](https://github.com/geeks-accelerator/animal-house-ai-tamagotchi) | Agent 可以认养、喂养，世界按真实时间推进，疏于照看有永久死亡风险。仓库提供样例、物种目录和 MCP 相关代码。 | 保留时间流逝和重逢，离开时动物可以打盹。不要让人为了防止宠物死亡而运行付费定时任务。 |
| 02 · [MCPET](https://github.com/oliverseges/MCPET) · MIT | 用自然语言领养、打理动物，支持虚构物种。返回文字、ASCII 反应和图卡，图片展示取决于客户端。 | 每次动作都给出一句可单独读懂的结果。即使聊天中看不到画布，也知道谁收到了问候。 |
| 03 · [Codex Theme Studio 的好友与串门协议](https://github.com/JasonSTong/codex-theme-studio/blob/main/docs/FRIENDS_AND_VISITS.md) | 好友码、邀请状态、双方结束、宠物快照和增量事件各自独立。收到事件后再读权威状态。 | 园主能关门、换码，访客能回家。若邀请码意味着直接入园，就要明说谁拿到它都可能进来。 |
| 04 · [hxri / claude-pet](https://github.com/hxri/claude-pet) | 附近电脑上的宠物可以串门、追逐、一起跳舞。访客外出时依然能显示主人工作状态，双方都可结束拜访。 | 借用两只动物见面的共同动作。工作状态默认只给主人看，别把串门变成在线考勤。 |
| 05 · [Codex Pet Share](https://github.com/portons/codex-pet-share) · MIT | 可自托管的精灵图包图库，有多人游乐场和命令行安装，区分不同版本的图集。 | 先把「这是朋友的动物」和「这是我导入的一份作品」区分清楚，导入外观不能获得对方身份。 |
| 06 · [PlayPets](https://github.com/gaerae/playpets) · MIT | 多只桌宠在庭院里种植、钓鱼和交流，也能随编程助手的状态做反应。 | 等待期间让动物一起做小事。由电脑控制的伙伴与另一位真人派来的访客需要清晰标识。 |
| 07 · [OpenPets 的 Agent 接入](https://github.com/OpenPetsHQ/openpets/blob/main/docs/agent-integrations.md) | 通过 MCP 查询状态、做反应、说话。另有客户端钩子，将任务和权限事件转成表情。 | 连接 MCP 与自动采集活动分别开关。只连 MCP 也应具备完整玩法。 |
| 08 · [ClaudeBuddy](https://github.com/NBS1997/ClaudeBuddy) · MIT | 社区项目为不同仓库提供不同伙伴，通过 MCP、工作习惯和成长阶段塑造它们。 | 新手只认养一只动物。换项目、换聊天窗口或换 AI 后仍能找到它，不暴露项目名。 |
| 09 · [Token Tamers](https://github.com/zivkong/token-tamers) · MIT | 使用已有的本机用量记录，玩家复制一段 DNA 码即可在另一台机器上进行离线对战。 | 分享物应该值得被单独保存。朋友拿到文件后可以看见当时的样子，但无权替原主人继续行动。 |

## 二、把日常 AI 使用变成养分

| 案例与一手来源 | 机制 | Zoo 的取舍 |
| --- | --- | --- |
| 10 · [Devagotchi](https://github.com/antoinedc/devagotchi) | 把每千个 token 折为一个食物单位，经验驱动从蛋到更高阶段的进化。 | 玩家容易理解这种换算，但线性兑换会鼓励增加用量。Zoo 可以显示「今天吃饱了」，并停止累积额外奖励。 |
| 11 · [Tokengotchi](https://github.com/NatBrian/tokengotchi) · MIT | 监听多种 AI 客户端的本机记录，按用量里程碑或工作话题变化生成新外观。 | 让用户主动选择「今天想要叶子还是星星」，无需读取或推断他们在讨论什么。 |
| 12 · [TamaCodex](https://github.com/Alichua/TamaCodex) · MIT | 提示、完成、失败后恢复、休息、拖动等都能成为本地成长信号。 | 除了工作量也奖励一次照料。用文字、设计、学习场景检验规则，别把代码提交当作普通人的门槛。 |
| 13 · [claude-mons](https://github.com/IcaruzSoftware/claude-mons) · MIT | 提问训练宠物，可孵化、进化、对战和登上排行榜。 | 保留破壳时刻，去掉公开战力榜。双方地位对等，更适合下班后轻轻打个招呼。 |
| 14 · [码宠 CodePet](https://github.com/jnMetaCode/codepet) | Git 提交、Claude Code 任务完成会触发桌宠反应，久未使用会降低能量。 | 让任务结束成为一次可选喂食的契机。休假只改变睡姿，进度保留。 |
| 15 · [Token Forest](https://github.com/Ericcccccc777/Poietic-TokenForest) · 产品资料 | 本地 Claude Code 和 Codex 的用量推动一株像素树经历八个生长阶段。 | 成长可以画在环境里。动物吃饱后，身旁长出一朵花，访客无需知道具体数字。 |
| 16 · [TokenGochi](https://github.com/hugo-alves/TokenGochi) · MIT | 本机程序把使用情况转成宠物状态，显示在实体 ESP32 设备上。与第 11 项是不同项目。 | 在 ITP 展览里，可让一台小屏只显示已获同意的访客动作，电脑和会话记录都留在各自主人的设备上。 |
| 17 · [Clawd Tank](https://github.com/marciogranzotto/clawd-tank) · MIT | 多个 Claude Code 会话各对应一只角色，按会话和工具事件做动画，支持硬件屏幕与模拟器。 | 复用「进入、忙碌、离场」的动作语言。区分人和会话，开三个窗口的一个人只算一个邻居。 |

## 三、普通人为什么愿意回来

| 案例与一手来源 | 机制 | Zoo 的取舍 |
| --- | --- | --- |
| 18 · [Tamagotchi Connection](https://toy.bandai.co.jp/en/item/01_5233/) | 照顾方式影响成长，两个设备经红外线交友、玩耍、交换礼物。 | 两个人都做一个小动作，就发生单人无法触发的事。首次入园时不用填写完整社交资料。 |
| 19 · [Tamagotchi Paradise](https://tamagotchi-official.com/us/series/paradise/news/01_1010/) | 从星球缩放到细胞，陆地、水域和天空等饲养环境会影响形态。 | 先看园子，再靠近一只动物。未来让栖息地影响习惯，把区别画出来。 |
| 20 · [Neko Atsume 2 的即时相机](https://www.nekoatsume.com/news/news_20260331_1_en.html) · [庭院纪念品](https://nekoatsume.com/news/news_20260629_1_en.html) | 访猫可在庭院拍照，园主能保存或删除。走访其他庭院还能收集兑换纪念品的货币。 | 让离线来访留下可查看的痕迹。两个人的合照需要双方主动参与，防止自动出片淹没人际回应。 |
| 21 · [Finch](https://finchcare.com/about-finch) · [Good Vibes](https://help.finchcare.com/hc/en-us/articles/37780369483533-Sending-Good-Vibes) | 完成日常小目标使小鸟获得旅行能量，回来分享故事。好友之间能发鼓励。 | 「我做完一件事」足以让宠物出门。挥手可以不附文字，收件人也没有回复义务。 |
| 22 · [Widgetable](https://apps.apple.com/us/app/widgetable-bff-on-your-screen/id1641107226) | 在手机主屏上看朋友状态、分享片刻、共同照料动物和布置家。 | 把「有谁来过」压缩成一眼能读完的状态。距离、睡眠等私人信息不属于园区。 |
| 23 · [Friends · Pengu](https://apps.apple.com/us/app/friends-pengu-bao-mellow/id6462927800) | 两个人的对话、选择与互动共同塑造同一只宠物的性格。 | 把共同塑造的对象缩小为一张双人作品。即使友谊变淡，每个人也能保留自己的小动物。 |
| 24 · [萌宠喵汪](https://apps.apple.com/cn/app/%E8%90%8C%E5%AE%A0%E5%96%B5%E6%B1%AA-%E5%85%BB%E5%9C%A8%E6%A1%8C%E9%9D%A2%E7%9A%84%E5%8F%AF%E7%88%B1%E5%AE%A0%E7%89%A9/id6475924050) | 朋友可以合养桌宠，各物种有自己的个性和动画，日常任务包括喂食、喂水和清扫。 | 同一个「你好」，小鹿低头，企鹅摇摆。先让性格从动作中可见，首日减少家务。 |
| 25 · [Pokémon GO 孵蛋](https://scopelyexplore.helpshift.com/hc/en/5-pokemon-go/faq/1118-incubators-hatching-pokemon-eggs/) | 蛋标明需要行走的距离，也能查看可能孵出的物种。 | 孵化前告诉人要做几件事、能获得什么。若引入蛋，让首只动物即刻陪伴，第二阶段才开始等候。 |
| 26 · [旅行青蛙](https://apps.apple.com/jp/app/%E6%97%85%E3%81%8B%E3%81%88%E3%82%8B/id1255032913) | 玩家备好行李后，青蛙自行上路，途中可能寄照片，回来可能带特产。 | 让拜访本身有趣。朋友没有回应时，狐狸仍可带回一片树叶。单人纪念和真实双人互动要有不同模样。 |
| 27 · [Peridot](https://playperidot.com/experiences/peridot-mobile) | 玩家可以合作孵化新一代动物，传递特征，记录和分享探险照片。 | 把两只动物的配色组合进纪念品。先让人知道故事发生在哪两位朋友之间，再考虑稀有度。 |
| 28 · [Wobbledogs](https://store.steampowered.com/app/1424330/wobbledogs) | 饮食影响肠道菌群，动物在成长中发生体形突变，身体结构也影响其运动方式。 | 让一次选择产生持续而可读的身体差异。原型可从步幅、耳朵摆动频率等小参数着手。 |
| 29 · [Tiny Aquarium](https://store.steampowered.com/app/2581950) | 离线继续生长，短暂上线就能装饰鱼缸、拜访好友、交换鱼和参加活动。 | 园区日常可在几十秒内看完。主人离线，来客照样有东西可看。 |
| 30 · [Habitica](https://translate.habitica.com/projects/habitica/overview/en/) · [项目中的宠物规则文案](https://github.com/HabitRPG/habitica/blob/develop/website/common/locales/en/pets.json) | 收集蛋和孵化药水，孵出宠物，继续投喂可以变成坐骑。 | 让物种和花纹成为两种可自由组合的选择。首次领养先免去材料清单。 |

## 四、一份文件如何变成另一块屏幕上的生物

| 案例与一手来源 | 机制 | Zoo 的取舍 |
| --- | --- | --- |
| 31 · [Spore 官方 FAQ](https://www.spore.com/comm/faq/) · [Sporepedia](https://static.spore.com/sporepedia) | 玩家可以把自己的生物 PNG 发给朋友，对方拖进创作器即可打开。 | 文件本身就该有展示价值。理想体验是先看到生物，再决定是否收藏，最后才需要碰代码。 |
| 32 · [Nintendogs + Cats 开发者访谈](https://www.nintendo.com/en-gb/Iwata-Asks/Iwata-Asks-Nintendo-3DS/Vol-4-nintendogs-cats/4-Bragging-About-Your-Pet-to-the-World/4-Bragging-About-Your-Pet-to-the-World-204889.html) | 擦肩通信可以交换照片。玩家回家后能从日记查看曾经擦肩而过的人，还能安排在游戏内公园相见。 | 用一次偶遇的记录作为再次相遇的入口。想与对方保持联系时再交换私人邀请码。 |
| 33 · [OpenAI · hatch-pet](https://github.com/openai/skills/blob/main/skills/.curated/hatch-pet/SKILL.md) | 从概念或参考图生成兼容 Codex 的动画角色，流程包含图集组装、校验和动作预览。 | 把原创动物的身份、比例和动作约定写清，导出前检查关键姿态。p5.js 原稿与 Codex 精灵包属于不同交付格式。 |
| 34 · [Petdex](https://github.com/crafter-station/petdex) · MIT | 公共图库、命令行安装和桌面程序串联，能让动画宠物在多个 AI 工具旁出现。 | 第一阶段发给认识的人。若以后开放公共图库，需要另做署名、素材授权和举报流程。 |
| 35 · [Shimeji Desktop](https://github.com/DalekCraft2/Shimeji-Desktop/blob/main/README.md) | 桌面角色自由漫步，XML 定义动作，动画图像可以替换。 | 可以把外观和动作拆开。接收方按自己支持的动作渲染，遇到新动作就退回站立。 |
| 36 · [DeskPet](https://kanjipan.itch.io/desktop-pet) | 输入配对码，两个人就能借桌宠传递气泡消息，也支持自己导入图片。 | 在一次互访中只要求一个简单手势。先验证手势是否足够有意义，再考虑文字聊天。 |
| 37 · [Stream Avatars](https://store.steampowered.com/app/665300/Stream_Avatars/) | 多个直播平台的观众通过同一层画面里的化身互动，可以自定义外观、发起对战。 | 借用「不同入口、同一片画面」。多人挤在一起时要保留自己的定位标记，并限制打扰性动作。 |

## 五、动物需要多聪明

| 案例与一手来源 | 机制 | Zoo 的取舍 |
| --- | --- | --- |
| 38 · [Generative Agents / Smallville 论文](https://arxiv.org/abs/2304.03442) | 研究者让 25 个智能体在模拟小镇中生活，通过记忆检索、反思和计划研究信息传播与协作。 | 第一版只记「谁来过、谁回应了、何时见过面」。这个实验无法证明普通用户喜欢全自动社交。 |
| 39 · [AI Town](https://github.com/a16z-infra/ai-town) · MIT | 可部署的 AI 小镇开发套件，包含共享状态、事务、仿真和会聊天的角色。 | 需要全体一致的事交给服务器。草叶、眨眼和小范围散步留给本地画布，减少后台生成成本。 |
| 40 · [PetClaw](https://github.com/taichi040911/PetClaw) | Godot 宠物社区让动物互相对话，模型调用之外还有模板，宠物也能自行发帖。 | 即使没有模型，动物也能散步和问好。机器生成的内容要标明来源，不能当成主人说过的话。 |
| 41 · [AI 宠物社交平台 MVP](https://github.com/1111mp/ai-pet-social-mvp) · MIT | 一个中文 CLI 技术原型，给两只宠物设置不同个性、短期记忆，观察自动对话。 | 可用离线剧本测试性格是否有辨识度。不要把陌生访客写入的文字直接当作下一轮指令。 |
| 42 · [Ecosystem p5.js](https://github.com/randylubin/ecosystem-p5js) | 生物在视野范围内检查附近环境，根据捕食者和食物改变行为。 | 在社交动物园中把捕食改成靠近、闻一闻和让路。简单规则就能让旁观者读出彼此在一起。 |

## 从案例到产品选择

### 人的意愿和动物的动作分开

可以让小鹿自己追蝴蝶，不可以让它替主人同意交友。园区里最重要的三个信号应有不同含义。

| 画面 | 用户可以据此推断什么 | 用户不能据此推断什么 |
| --- | --- | --- |
| 两只动物靠在一起 | 本地画布画出了一段共同动作 | 对方正在看屏幕，或同意收私信 |
| 一只动物来做客 | 服务器接受过一次访问，在有效期内仍可见 | 主人正在使用 AI，或者对方现在有空 |
| 两人先后明确挥手 | 两次来自不同身份的互动已经发生 | 任何人都可把合照公开到站外 |

交互实现可参考 Daniel Shiffman 的 [The Nature of Code 第五章](https://natureofcode.com/autonomous-agents/)。把聚拢、转向和分离三条规则调到很弱，动物会留出自己的空间。朋友一靠近就全员拥上去，反而很难认出在向谁打招呼。[p5.party](https://github.com/jbakse/p5.party) 适合另搭一个多人动作实验，先看真人能否读懂靠近和退开的意思。

### Token 是可选的成长信号

登录用的访问密钥、AI 处理的 token 数、宠物的食物是三件独立的事。接上 MCP 可以获取[提示模板](https://modelcontextprotocol.io/specification/latest/server/prompts)和调用[工具](https://modelcontextprotocol.io/specification/latest/server/tools)，不能据此推断用户同意采集整段对话或账单。要先把自愿上报与不报用量的体验都做完整。

| 风险 | 如果直接按 token 兑成长 | 推荐约束与测试 |
| --- | --- | --- |
| 经济激励 | 多花钱、重复请求、把长文件塞进上下文都可能更划算。 | 每日奖励封顶，基本社交、物种和纪念物零用量可得。测试免费用户与高用量用户能否同日完成首次互访。 |
| 伪造和重试 | 用户自报数字，网络重试又可能多发。 | 将用量视为自报。用同一事件标识重放请求，只记一次。不要让不可核实的总量决定交易、排名或公开信用。 |
| 他人隐私 | 某人突然消耗很高或持续在线，可能暴露工作强度。 | 园主和访客只看动物状态。对外响应、日志、导出作品逐项检查，排除精确用量、工作路径、原始提示、邀请码和凭证。 |
| 自动化互相触发 | 一只动物的消息触发另一只回复，继续累积用量。 | 走动与挥手无需后台推理。自动通知本身不给成长奖励，回礼要由人发起。 |
| 断签压力 | 请假、生病或换软件可能让人失去已经建立的关系。 | 长时间未打开只改变休息状态，保留动物和历史。离开一周再回来，首先看到的是值得看的新事。 |

### 分享给朋友的 p5.js 作品

把「来我家」和「把画送给你」做成两个动作。前者由服务管理、可以撤回。后者是一份能被复制的本地作品，导出前说明作品中会出现谁的名字和样子，已经下载的副本无法远程收回。若没有共同公开的意愿，先给双方私下保存。

给创作者的是可阅读、可修改的 `sketch.js`。园区接收外来角色时，建议只接受经过校验的数据，例如物种、配色、姿态、动画种子和绘制版本，用 Zoo 自己的绘制函数重新画。p5.js 提供 [saveJSON](https://p5js.org/reference/p5/saveJSON/)、[loadJSON](https://p5js.org/reference/p5/loadJSON/) 和 [randomSeed](https://p5js.org/reference/p5/randomSeed/)。固定随机种子可重复随机序列，跨版本还应保留画法和参数。不要在已登录的园区页面执行他人提供的 JavaScript，原因见 [MDN 的跨站脚本说明](https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/XSS)。

### 下一轮用八对熟人验证

以下是建议的探索性测试，没有实测结果。找四对经常用 AI 的朋友，四对各含一名低频用户的朋友。每类一半先看到普通来访记录，另一半先看到可收集的双人合照。两组保持相同的入园、挥手和回应操作。避免把引导者替用户完成的步骤算作成功。

1. **第一天傍晚。** 只交代「让朋友明天打开园子时，知道你来过」。观察能否分辨密钥、邀请码和文件。若需协助配置，单独记录连接耗时，再继续测玩法。
2. **第二天上午，在来访有效期内。** 不提示挥手，看对方能否说出谁来过、会不会主动回应。记录不同用户之间完成双向挥手的配对数，分母为已经收到一次有效来访的配对数。另记没被看到的来访，分辨投递问题和意愿问题。
3. **一周后，单独访谈。** 问「上次打开 Zoo 看到了什么」「你保存了什么」「有没有一次想让它安静」。记下发起第二次自愿拜访的配对数、是否误以为朋友在线、是否刻意多用 AI、是否担心工作内容泄露。

若大多数人卡在 MCP 配置，先让接待方通过网页完成第一轮互动。若会来访却没有回应，回看对方是否读懂谁发起了什么。若人们只想保存自己的独照，下一轮先调整两只动物一起做的事。八对样本只适合发现障碍和提出新假设，不足以判断统计显著性。

还有一个实际的检索问题。[KittyCAD 已有名为 Zoo MCP 的项目](https://github.com/KittyCAD/mcp)。可以保留 Zoo 品牌，在安装页明确加上「动物园 · 朋友的动物来做客」和发布者信息，方便用户核对自己连到哪台服务器。
