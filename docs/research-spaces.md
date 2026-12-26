# Zoo 的轻社交设计研究

**先做一次值得回访的相遇。** 小宇收工了，让自己的水豚去朋友的园里坐一会儿。朋友晚些时候打开 Zoo，看见草丛里多了一只熟悉的动物，手点一下，向它挥手。第二天小宇问 AI「昨天谁和我打招呼了？」两人都没有约时间，也不用想开场白。

这个故事里最难验证的部分，是朋友会不会认出那只水豚，愿不愿意回应。可以先拿三件作品测试直觉。

- [teamLab 的 Sketch Ocean](https://www.teamlab.art/press/kyoto260630/) 让观众画的金枪鱼游到世界其他展厅。Zoo 可以让人在不同园里凭轮廓、花纹和走路姿势认出自己的动物。
- [《动物森友会 口袋露营广场 集合版》的 Camper Card](https://www.nintendo.com/au/news-and-articles/animal-crossing-pocket-camp-complete-is-now-available/) 把装扮和姿势装进可分享的卡片，登记后角色能在对方的区域出现。它最接近「我发一个文件，你的园里多了一位朋友」。
- [The Endless Forest](https://tale-of-tales.com/presskit/sheet.php?p=the_endless_forest) 从美术馆委托发展出让人扮演鹿、共同玩耍的无聊天森林。Zoo 的第一句问候可以只是耳朵动一下，对面也动一下。

## 先把三种「在场」讲清楚

| 玩家看到什么 | 可以据此知道什么 | 建议界面文案 | 退出时的预期 |
| --- | --- | --- | --- |
| 朋友发来的 p5.js 形象 | 朋友分享过这个造型 | 「小宇送来的纪念版」 | 可移除本地展示，已发送文件无法远程收回 |
| 服务器记录的一次拜访 | 有人让动物来过，主人可能已经关掉客户端 | 「来做客 · 还会待 6 小时」 | 到期或主人撤回后清除投影 |
| 两边此时都在操作 | 有近期活跃信号，仍然可能没在看画面 | 「刚刚挥了手」 | 没有可靠的在线信号时，只展示已经发生的动作 |

表中是产品建议。纪念版和联网来访应当可以独立成立。若接收端只拿到一个文件，至少能看见这只动物。要回访，走对方主动提供的邀请。不要在可转发的文件里嵌入登录凭证，也不要把本地播放的动画计成真实的互动。实际接入步骤见 [MCP 使用说明](mcp.md)。

## 40 个案例，按设计问题索引

范围覆盖游戏、交互装置、虚拟空间和可供阅读的代码项目。入选条件是能为「动物如何进入别人的画面」「如何产生一次低压力互动」「如何与日常使用 AI 共存」中的至少一项提供具体机制。链接指向创作者、发行方、官方帮助或仓库。中栏记录资料中可查的功能，右栏是给 Zoo 的设计判断，包含尚未实现的想法。没有用下载量或主观好评推断留存，也未逐个运行第三方程序。

### 一、怎样把我的动物送到你的画面里？

| # | 作品与一手资料 | 可核对的机制 | Zoo 可以怎么用 |
| --- | --- | --- | --- |
| 01 | [Animal Crossing Pocket Camp Complete](https://www.nintendo.com/au/news-and-articles/animal-crossing-pocket-camp-complete-is-now-available/) | 用服装、姿势和动物伙伴做卡片，二维码登记后，卡片上的玩家可来 Whistle Pass。 | 分享前预览接收者会看到的造型。导入后告诉对方这是哪一版，避免误以为创作者在线。 |
| 02 | [Animal Crossing New Horizons · 梦境](https://www.nintendo.com/en-gb/Support/Purchases-Subscriptions/Games/How-to-Visit-Another-Player-s-Dream-Island-Animal-Crossing-New-Horizons--1821306.html) | 岛主不在时也能凭梦境地址访问，梦中操作不改变原岛。 | 参观、留下投影、修改园区分别授权。访客能先看一眼，避免一打开链接就自动露脸。 |
| 03 | [teamLab · Sketch Ocean](https://www.teamlab.art/press/kyoto260630/) | 纸上涂色的鱼与其他人的鱼一起游动，金枪鱼还有机会跨展厅出现。 | 用统一的动作规则接住不同画风。到访时短暂突出新来的那只，让人找得到自己的贡献。 |
| 04 | [DrawAFish.live](https://drawafish.live/) | 自画的鱼进入公共水族箱，别人可以喂饼干，体重影响排名。 | 保留别人也能关心它的乐趣。先用挥手回应，避免把朋友数或 token 支出变成体型排名。 |
| 05 | [Drawblins · Doodle Reef](https://drawblins.com/draw-a-fish/) | 个人缸和邀请制共享缸分开。房主可以移除鱼，所有人离开后共享缸消失。 | 家园应让主人有清场权。若办 ITP 展览，可另开一池仅在展期存续的公共动物。 |
| 06 | [KimiFish · Live World Tank](https://kimicatlol.itch.io/kimifish/devlog/1849956/v019-major-update-156-collectible-hd-pixel-fish-gacha-live-world-tank) | 创作者把桌面鱼缸、可收集的鱼和浏览器里的全球共游体验放在同一项目里。 | 第一次收到朋友的作品，先在浏览器看见它动起来。把安装和配置 MCP 留给想长期饲养的人。 |

**关键取舍。** 一个可带走的文件、一场临时展览、一次联网拜访分别有不同的保存期限。可先测试一条最短路径，让接收者不看技术说明就能说出「这是谁的动物」「它会待多久」「我要怎样回应」。

### 二、同一片草地上，谁能打扰谁？

| # | 作品与一手资料 | 可核对的机制 | Zoo 可以怎么用 |
| --- | --- | --- | --- |
| 07 | [Gather · 空间音视频](https://support.gather.town/articles/4624155403-overview-of-spatial-audio-video) 与[挥手](https://support.gather.town/articles/4772337318-start-conversations-wave-ring-and-walk-over) | 距离改变连接强度，用户可设免打扰，也可挥手回应。 | 靠近时动物可自动转头。只有人明确挥手时才生成对方能收到的事件。 |
| 08 | [WorkAdventure](https://github.com/workadventure/workadventure) 与 [Webhook 文档](https://docs.workadventu.re/developer/hook-api/) | 可定制地图和邻近互动，平台也把订阅的事件推给外部服务。 | 给 Zoo 的接收端做测试事件和投递结果。这里方向要分清，案例是平台发出，Zoo 先接收玩家主动提交的事件。 |
| 09 | [SkyOffice](https://github.com/kevinshen56714/SkyOffice) | 走近其他角色能发起视频连接，使用场景里的电脑可分享屏幕。 | 让人点树下的空位邀请同坐，点水面发出涟漪。压低菜单层级，也给键盘用户同样的入口。 |
| 10 | [Covey.Town](https://github.com/neu-se/covey.town) | 同一空间里可有多组谈话，人能在组间移动。 | 草地分散设置几处停留点，避免所有动物叠在中心。只有少量访客时就让它们聚在一个点。 |
| 11 | [Kumospace](https://www.kumospace.com/spatial-audio) | 同时提供按距离衰减和整个房间覆盖的音频模式。 | 区分「对它挥手」与「向全园广播」。首版只开放有明确接收者的动作。 |
| 12 | [Hubs · Pin](https://docs.hubsfoundation.org/hubs-features) | 默认物件随创建者离开，固定后可以留在房间。 | 临时访客自动离开，想永久收藏时另存纪念。保存纪念不延长来访权限。 |
| 13 | [Third Room](https://github.com/matrix-org/thirdroom) | 用 Matrix 组织社交数据，用 glTF 表达可携带的三维内容。 | 把可移植的动物造型和服务器管理的身份、来访关系分开。初版无需自建跨服网络。 |

### 三、不说话时，哪些动作足以建立联系？

| # | 作品与一手资料 | 可核对的机制 | Zoo 可以怎么用 |
| --- | --- | --- | --- |
| 14 | [The Endless Forest](https://tale-of-tales.com/presskit/sheet.php?p=the_endless_forest) | 大家扮演鹿，在森林中共同玩耍，作品没有文字聊天和常规任务。 | 用低头、并肩、转身表达意愿。给动作配可读的文字说明，降低理解门槛。 |
| 15 | [Meadow](https://store.steampowered.com/app/486310/Meadow__A_Shelter_Game/) | 动物用表情、图符和声音交流，可逐步解锁更多表达。 | 先测试「你好」「一起坐」「我走啦」三个动作。每个动作都应在静音时可理解。 |
| 16 | [Journey](https://thatgamecompany.com/journey/) | 匿名旅程中有机会遇到同行者。 | 一次相遇可以自然结束。让公共草地的相遇不产生强制好友申请或未读待办。 |
| 17 | [Sky 光·遇 · 好友系统](https://thatgamecompany.helpshift.com/hc/en/17-sky-children-of-the-light/faq/1453-what-is-the-player-to-player-friendship-system-how-do-i-unlock-abilities-with-my-friend/) | 两人的友谊进展与可使用的互动有关。 | 两边都曾主动回应后，可以解锁专属双人动作。单方面刷访问次数不能代替两个人的选择。 |
| 18 | [WEBFISHING](https://store.steampowered.com/app/3146520/WEBFISHING/) | 在同一个营地钓鱼、弹吉他、画粉笔画，玩家有事可一起做。 | 两只动物一起给一颗种子浇水，完成后双方都看到一朵花。没有人回应时种子也能自己发芽。 |
| 19 | [Book of Travels](https://store.steampowered.com/app/1152340/) | 玩家学习一组用于交流的图符。 | 同一问候在不同物种身上可以长得不同，但图标与文字含义保持一致。避免让新手猜复杂暗号。 |

### 四、两个人错过了彼此，还能一起做什么？

| # | 作品与一手资料 | 可核对的机制 | Zoo 可以怎么用 |
| --- | --- | --- | --- |
| 20 | [Pikmin Bloom · 明信片](https://niantic.helpshift.com/hc/en/23-pikmin-bloom/faq/2858-postcards/) | 指定伙伴送卡，有送达时间，对同一朋友有每日次数限制。 | 把延迟做成可辨认的「在路上」，避免连续催促。卡片只展示虚构园名和动物，省去真实位置。 |
| 21 | [StreetPass Mii Plaza](https://en-americas-support.nintendo.com/app/answers/detail/a_id/647/p/172/c/183) | 开启擦肩通信后交换 Mii 等信息，还能从其他玩家获得拼图片。 | 两只动物初次相遇时，各自留下一枚共同花纹。反复调用同一次访问不重复奖励。 |
| 22 | [Death Stranding 2](https://www.playstation.com/en-au/games/death-stranding-2-on-the-beach/death-stranding-2-on-the-beach-guide/) | 别人建造的结构能出现在自己的世界，也可捐材料升级。 | 访客带来一片叶子，园主回来可以补另一片，合成遮阴棚。保留贡献者，也允许园主收起。 |
| 23 | [Kind Words](https://store.steampowered.com/app/1070710/Kind_Words_lo_fi_chill_beats_to_write_to) | 匿名写信，收到信后能用贴纸表达感谢。 | 允许一枚贴纸完成这次交流。无需把陌生人引入持续私聊，也不让 AI 代替人袒露私事。 |
| 24 | [This Exquisite Forest](https://experiments.withgoogle.com/this-exquisite-forest) | Google 和 Tate Modern 的历史实验，参与者接着彼此的短动画往下画。项目已停止运行。 | 一人选动作起点，另一人选择结尾，合成双人纪念动画。只允许续写副本。 |
| 25 | [Splatoon 3 · 开发者访谈](https://www.nintendo.com/us/whatsnew/ask-the-developer-vol-7-splatoon-3-part-3/) | 大厅用投影展示其他玩家的实时行动，也有独立的手绘投稿功能。 | 把「刚刚做了什么」和「曾经留下的画」分开标明。静态纪念物无需亮在线绿点。 |
| 26 | [Reddit · r/place 初代复盘](https://redditinc.com/news/place-part-two) | 2017 年的实验中，每位用户每五分钟只能放一块色块，群体合力形成图案。 | 公共草地可试一人一天种一株花。无需争夺已有地块，也不因消耗更多 token 获得额外面积。 |

### 五、当人正在和 AI 工作，Zoo 应占据多少注意力？

| # | 作品与一手资料 | 可核对的机制 | Zoo 可以怎么用 |
| --- | --- | --- | --- |
| 27 | [On-Together](https://store.steampowered.com/app/3707400/OnTogether/) | 角色可一起待在屏幕角落，使用与阅读、绘画等任务相应的动作。 | 让人自己选择「专注」「休息」姿态。日常工作内容无需被读入、推断或公开。 |
| 28 | [Rusty's Retirement](https://store.steampowered.com/app/2666510/Rusty_s_Retirement/) | 农场待在屏幕底部，可缩放，专注模式放慢生产。 | 园区缩小时只保留最容易认出的轮廓。专注期间可以合并提醒，回来再看。 |
| 29 | [Garden Galaxy](https://store.steampowered.com/app/1970460/Garden_Galaxy/) | 游戏在后台运行时也有访客带来硬币，玩家获得随机摆件并布置花园。 | 一个人开园也要能玩。环境小动物若由系统生成，应注明是园内野生动物，避免虚构真人访问。 |
| 30 | [Virtual Cottage](https://store.steampowered.com/app/1369320) | 小屋光线与本地时间呼应，雨声可开关。 | 本机绘制晨昏，静音也可享受。跨时区朋友不需要知道对方的真实作息。 |
| 31 | [Chill Corner](https://store.steampowered.com/app/1749630/Chill_Corner/) | 房间、天气、角色和宠物造型共同构成陪伴场景。 | 拆开园主的场景偏好和来访动物的个人特征。换天气时仍应认得访客。 |
| 32 | [Placid Plastic Duck Simulator](https://store.steampowered.com/app/1999360/Placid_Plastic_Duck_Simulator/) | 不同造型和性格的鸭子逐渐加入水池，玩家可以单纯观看漂浮。 | 让每个物种有独特的闲置动作。不开聊天、不点击、不额外调用模型时，园里依然有趣。 |

### 六、怎样把 MCP、多人状态与创意编程连接起来？

以下八项是代码和工具参考。项目页说明其设计意图，不能由此推断具体版本的运行稳定性。Zoo 可以先借鉴其中一小段交互，不需要整体引入这些依赖。

| # | 项目与仓库 | 可核对的机制 | Zoo 可以怎么用 |
| --- | --- | --- | --- |
| 33 | [Agent World](https://github.com/sbenodiz/agent-world) | 外部智能体通过 MCP 等待事件、观察和行动，浏览器显示像素世界。 | 把「AI 查询发生过什么」和「浏览器展示动物」拆开。先由玩家发起动作，避免在后台持续请求模型。 |
| 34 | [llmgames-online](https://github.com/skyaara/llmgames-online) | 浏览器与远程 MCP 客户端进入相同房间，由服务端维护规则、计时和私有状态。 | 同一次投喂从网页、MCP 或 webhook 进入时，应遵循同一套限额和去重规则。 |
| 35 | [Agent Inception](https://github.com/ethanwiegert/agent-inception) | AI 用 MCP 在三维世界行动，还能给共享目录添加内容、派生版本、投票。 | 区分「提出新造型」和「让别人看见」。发布前先看预览，扩展时优先增加有约束的外观参数。 |
| 36 | [GrokHack](https://github.com/integrate-your-mind/grokhack) | 浏览器、终端与 AI 智能体可从不同入口参与多人游戏。 | 各端给同一只动物使用稳定标识，昵称只用来展示。重名时让用户按造型和来源挑选。 |
| 37 | [LIKELIKE Online](https://github.com/molleindustria/likelike-online) | 以 Node.js、Socket.IO、p5.js、p5.play 搭建可改造的多人线上展厅。 | 适合研究小空间如何容纳很多人的作品。可把草地、池塘和树荫的位置放在统一场景数据里。 |
| 38 | [my life aquatic](https://github.com/dasl-/my-life-aquatic) | 每人控制一条鱼，Processing.js 客户端交换动作，作者记录了位置漂移和校正。 | 两边水波不完全一致可以接受。访客名单、问候对象与奖励必须一致，避免将客户端动画碰撞当作真实事件。 |
| 39 | [p5.party](https://github.com/jbakse/p5.party) | 为多人 p5.js 草图提供共享数据接口。 | 适合单独试验「两只动物如何同时玩一个球」。实验里的共享变量无需承担账号、授权和奖励。 |
| 40 | [P5LIVE](https://github.com/ffd8/p5live) | COCODING 同步创作代码，各设备本地渲染，也支持只看画面的模式。 | 将创作台与访客视图拆开。公开园区只读经过校验的展示数据，不在主页面执行陌生人上传的代码。 |

仓库阅读建议先从 [LIKELIKE Online 的场景结构](https://github.com/molleindustria/likelike-online)、[my life aquatic 的同步取舍](https://github.com/dasl-/my-life-aquatic)、[llmgames-online 的房间状态](https://github.com/skyaara/llmgames-online) 入手。准备使用外部代码时，逐项核对对应目录和素材的许可。例如 [WorkAdventure 仓库说明](https://github.com/workadventure/workadventure#license) 列出了含 Commons Clause 的主体许可和其他目录的独立许可。

## 可以在 ITP 工作坊里验证的三个问题

[NYU IMA 的 Collective Play 课程](https://itp.nyu.edu/ima/collective-play/) 用 p5.js、WebSocket 和 Node.js 探索非竞争式群体互动。借用这种课堂形式，可以邀请六对朋友做一轮观察。以下是研究方案，尚未采集用户数据。

| 要验证什么 | 怎么做 | 观察和下一步 |
| --- | --- | --- |
| 收到文件的人认得出谁来了吗？ | 让每对里的甲给乙一份形象。把它与另三只同物种动物放在一起，暂时隐藏名字。 | 记录第一次是否选对、依赖什么线索。若大多数人靠猜，优先改轮廓、花纹和动作，先不扩充物种。 |
| 错过彼此还有回应的冲动吗？ | 甲先拜访并离开。乙稍后独自打开园区。半数组先看带有来源和时间的到访提示，另半组只看动物。交换角色和展示顺序再试一次。 | 不提示挥手。看乙能否解释来访，是否自行回应，是否误以为甲正等回复。若存在压力，先改时间和状态文案。 |
| 是人主动问候，还是动物自己在动？ | 让动物先自动转头，再由甲明确发起挥手。询问乙这两件事分别代表什么。 | 若乙把自动动画当成真人消息，降低自动动作的强调程度，给主动动作加可辨别的发送者和时间。 |

**首轮只追一个行为。** 以真实用户对为单位，统计首次来访被园主看到后的 24 小时内，有多少对出现了园主主动回礼。分母只算实际看过来访的去重用户对，另报未被看到的来访占比。分子排除动画、机器人自动响应、重发事件和自测账号。这是建议的产品验证指标。六对朋友的结果只适合发现理解障碍，无法估计整体市场转化率。
