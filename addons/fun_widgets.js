/* ==========================================================================
   AI·BUFF 趣味交互前端组件脚本 (fun_widgets.js)
   零外部依赖 · 原生 JS · 手机 390px & 桌面双端适配
   支持模式：mode: 'full'（独立演示页） | 'embedded'（主站 #marketBeginnerMount 紧凑嵌入）
   全局暴露 API：window.AIBuffFunWidgets = { mount, getData, openPicker, openCompare }
   对外展示组件：纯公开价格与功能边界展示
   ========================================================================== */

(function (global) {
  'use strict';

  var LEVEL_META_FALLBACK = {
    1: { level: 1, code: 'L1', label: '尝鲜入门', cup: '小杯', tagline: '花小钱先体验', color: '#0D9488' },
    2: { level: 2, code: 'L2', label: '日常主力', cup: '中杯', tagline: '大多数人选这档', color: '#2563EB' },
    3: { level: 3, code: 'L3', label: '高配进阶', cup: '大杯', tagline: '高频干活 / 写代码', color: '#7C3AED' },
    4: { level: 4, code: 'L4', label: '重度顶配', cup: '超大杯', tagline: '额度拉满 / 专业重度', color: '#E11D48' }
  };

  var FLIP_ICONS = {
    delivery: '🔑',
    warranty: '🛡️',
    coding: '💻'
  };

  /* ==================== 人性化选品小助手（零术语 · 场景对话 · 实时商品直连） ==================== */
  var HUMAN_QUIZ_SCENES = [
    {
      id: 'chat',
      icon: '💬',
      label: '日常聊天 · 写文案 / 查资料',
      sub: '写周报、润色文章、学生论文翻译、日常问答'
    },
    {
      id: 'coding',
      icon: '💻',
      label: '写代码 · 改 Bug / 做开发',
      sub: '写脚本、接编程助手、前后端与日常开发提效'
    },
    {
      id: 'wool',
      icon: '🎁',
      label: '福利活动价 · 长期省钱',
      sub: '花一百出头用半年~18个月，性价比拉满（无质保）'
    },
    {
      id: 'media',
      icon: '🎬',
      label: '剪视频 · 做图 / 效率办公',
      sub: '国际剪映、可画设计、AI 生图视频、Notion / Office'
    },
    {
      id: 'heavy',
      icon: '🚀',
      label: '重度高频 · 专业大额度',
      sub: '深度研究、长项目开发，不想动不动被限额'
    },
    {
      id: 'newbie',
      icon: '🌱',
      label: '纯新手 · 先花小钱试试水',
      sub: '没用过 AI，先花几十块钱感受一下好不好用'
    }
  ];

  var HUMAN_QUIZ_FOLLOWUPS = {
    chat: {
      question: '明白啦！平时用来写文案、查资料，你更看重哪种省心方式？',
      options: [
        { id: 'stable', icon: '🛡️', label: '100~150 元 · 省心稳用一整月', sub: '大多数人首选！到手直接登，30 天掉线或封号都包赔' },
        { id: 'own', icon: '🔐', label: '想充到我自己常用号里', sub: '保留自己原来的聊天记录，不想来回换号' },
        { id: 'budget', icon: '🪙', label: '100 元以内 · 门槛低先用起来', sub: '¥55~¥99 就能用上，花小钱先体验主力功能' }
      ]
    },
    coding: {
      question: '写代码最怕不好用或额度不够，你平时开发更偏哪一种？',
      options: [
        { id: 'main', icon: '⚡', label: '120~150 元 · 性价比写码主力', sub: '支持编程插件、整月稳用，或者直接冲活动大额积分' },
        { id: 'ide', icon: '🧩', label: '常用编程 IDE 或带反重力环境', sub: 'Cursor / Kiro / Copilot / Gemini 反重力按需挑' },
        { id: 'own', icon: '🔐', label: '直接充在自己号里长期写项目', sub: '保留自己的账号和历史对话，适合主力开发者' },
        { id: 'pro', icon: '🔥', label: '重度开发 · 要超大额度不卡手', sub: 'ChatGPT Pro / Claude Max / Ultra，大项目专用' }
      ]
    },
    wool: {
      question: '福利活动价主打低价长周期（注意：活动特惠均无质保），你想捡哪一类？',
      options: [
        { id: 'long', icon: '✨', label: 'AI 聊天长周期（能用 6~18 个月）', sub: '¥110~¥140 一次买断大半年，折合每月十几块' },
        { id: 'codex', icon: '💻', label: '写代码大额积分神车（$100 额度）', sub: '¥120 给自己号直充 2500 积分，开发超划算' },
        { id: 'all', icon: '📦', label: '把所有福利活动价一起排给我看', sub: '聊天、写代码、Notion AI 全都列出来挑' }
      ]
    },
    media: {
      question: '做内容或办公，你最常用的是哪一类软件？',
      options: [
        { id: 'video', icon: '🎬', label: '剪视频 / AI 生成视频与图片', sub: '国际剪映 CapCut、可灵、即梦、HeyGen' },
        { id: 'design', icon: '🎨', label: '做海报 / 设计 / 创意生图', sub: 'Canva 可画年费、Muse AI 创意工具' },
        { id: 'office', icon: '📝', label: '记笔记 / 办公套件 / 学外语', sub: 'Notion AI、Office 365 全年、多邻国 Super' }
      ]
    },
    heavy: {
      question: '重度高配看重额度和稳定性（满 ¥500 均走专属客服 1 对 1 对接），你更习惯哪家？',
      options: [
        { id: 'gpt', icon: '⚡', label: 'ChatGPT 旗舰 Pro（$100 / $200 / $500）', sub: '深度思考与写码最强，按项目强度挑档位' },
        { id: 'gc', icon: '💎', label: 'Gemini Ultra / Claude Max 高配', sub: '超长上下文、长文分析与前端写码利器' },
        { id: 'compare', icon: '🤝', label: '我不挑品牌，按预算从低到高排给我', sub: '从几百块进阶到千元顶配，一次对比清楚' }
      ]
    },
    newbie: {
      question: '第一次接触 AI，完全不用花冤枉钱！你打算先拿多少预算试水？',
      options: [
        { id: 'tiny', icon: '🪙', label: '35~60 元 · 最低门槛先尝鲜', sub: '花一顿饭钱先用上，觉得好用下个月再换稳保档' },
        { id: 'steady', icon: '👍', label: '90~120 元 · 一步到位省心入门', sub: '不想折腾，直接买 3 个月或 30 天双保，上手最轻松' },
        { id: 'long', icon: '🎁', label: '110~140 元 · 买一次用大半年', sub: '福利活动价长周期，适合想少续费的朋友（无质保）' }
      ]
    }
  };

  var HUMAN_QUIZ_PLANS = {
    'instant': {
      summary: '帮你直接挑了全站卖得最稳、口碑最好的 3 个档位！完全不懂怎么选的话，直接闭眼冲第一个「30天双保成品号」最省心。',
      picks: [
        {
          slug: 'gpt-plus-30d',
          tag: '🏆 闭眼稳选 · 最多人买',
          why: '日常聊天、写文案、写代码全都能打，现成号到手直接登，30 天内掉会员或封号都包赔，几乎零踩坑。',
          caution: '发货给你现成独立账号直接登录使用；不支持多人共享或违规高频并发。'
        },
        {
          slug: 'gpt-plus-topup',
          altLabel: '🔐 想充到自己号里选这个',
          why: '直接把会员充到你自己的 ChatGPT 账号上，原来的对话和工作记录全部保留。',
          caution: '下单后需要配合完成本人号代充，适合已经习惯用自己老号的朋友。'
        },
        {
          slug: 'gemini-pro-web',
          altLabel: '💰 预算想控制在百元内选这个',
          why: '不到一百块能用整整 3 个月，折合每天只要一块钱，平时查资料、看长文超划算。',
          caution: '网页版成品号，仅保首次登录成功；如果你需要 30 天全程质保，还是选上面第一款更安心。'
        }
      ]
    },
    'chat:stable': {
      summary: '日常写文案、查资料又要省心不折腾，首选「ChatGPT Plus 30天双保」最稳；想留自己历史记录看第二款。',
      picks: [
        {
          slug: 'gpt-plus-30d',
          tag: '🏆 最稳首选',
          why: '综合能力最均衡，写文章、总结资料、偶尔写段脚本都能搞定，而且带 30 天掉线+封号双保。',
          caution: '给你现成独享账号直接登，不用绑定海外银行卡；请勿多人共用同一账号。'
        },
        {
          slug: 'gpt-plus-topup',
          altLabel: '🔐 想充自己常用号选这个',
          why: '贵 20 块但能充在你自己的账号上，历史记录和自定义指令都不会丢。',
          caution: '本人号代充，具体到账与质保边界以商品页说明为准。'
        },
        {
          slug: 'gemini-pro-topup',
          altLabel: '✨ 平时更常用谷歌生态选这个',
          why: '直接充到你的谷歌账号里，结合谷歌搜索与超长文档阅读非常好用。',
          caution: '保 30 天会员失效（官方封号不保），不含反重力，下单前留意谷歌账号协议地区。'
        }
      ]
    },
    'chat:own': {
      summary: '想把会员充在自己常用号里、不丢聊天记录，下面三款分别对应 ChatGPT、Gemini 和 Claude 的本人号直充。',
      picks: [
        {
          slug: 'gpt-plus-topup',
          tag: '🏆 自己号首选',
          why: '直接充到你自己的 ChatGPT 账号，所有历史对话、GPTs 收藏原封不动保留。',
          caution: '请确认你自己的账号能正常登录使用，代充方式和质保以商品详情页为准。'
        },
        {
          slug: 'gemini-pro-topup',
          altLabel: '✨ 习惯用谷歌账号选这个',
          why: '充到自己谷歌号里，看 PDF 长报告、写总结、和谷歌全家桶配合非常顺手。',
          caution: '保 30 天会员失效，不含反重力担保，下单前需核对账号协议归属地。'
        },
        {
          slug: 'claude-pro-topup',
          altLabel: '✍️ 追求极致中文文笔选这个',
          why: '公认中文写作和深度思考最像真人的模型，适合高频写长文、做精修的朋友。',
          caution: '本人号月充，请按详情页说明确认账号状态与质保范围。'
        }
      ]
    },
    'chat:budget': {
      summary: '百元以内想先用起来，首选「Gemini 3个月成品」每天只要约 1 块钱；如果非 ChatGPT 不可，看下面 ¥55 体验号。',
      picks: [
        {
          slug: 'gemini-pro-web',
          tag: '🏆 百元内最值',
          why: '¥94 直接用 3 个月，折合一个月才 31 块，日常提问、翻译、看长文档完全够用。',
          caution: '这款仅保首次登录成功，主打低价长用；如果需要全程 30 天质保建议加到 ¥120 买 GPT 双保。'
        },
        {
          slug: 'gpt-plus-trial',
          altLabel: '🪙 想花最少钱先试 ChatGPT',
          why: '¥55 就能上手体验正版 ChatGPT Plus 完整能力，试完顺手再换整月稳保也不迟。',
          caution: '短期体验成品号，仅保首登，不适合存放重要长期聊天记录。'
        },
        {
          slug: 'grok-plus-30d',
          altLabel: '⚡ 爱追全网实时热点选这个',
          why: '独享月卡不到百元，擅长抓最新实时资讯和开放式问答，风格很直爽。',
          caution: '成品号独享使用，下单前在详情页确认质保与登录说明。'
        }
      ]
    },
    'coding:main': {
      summary: '写代码追求稳和性价比，首选「ChatGPT Plus 30天双保」；如果你已经有号且只缺编程积分，第二款 $100 活动额度超香！',
      picks: [
        {
          slug: 'gpt-plus-30d',
          tag: '🏆 写码主力首选',
          why: '支持写代码插件（Codex），写脚本、改 Bug、日常对话一举两得，还带 30 天双保很省心。',
          caution: '现成独享成品号，到手直接登就能开干；切勿多人共享账号。'
        },
        {
          slug: 'codex-edu-100-wool',
          altLabel: '🎁 已有号想白捡大额积分选这个',
          why: '¥120 给自己号直充官方 $100（2500 积分）活动额度，写代码性价比极高。',
          caution: '注意：属于福利活动价，无质保（不包后续官方活动回收或政策变动），介意请选常规档。'
        },
        {
          slug: 'codex-credits-250',
          altLabel: '🔋 常规官方点数充值选这个',
          why: '常规官方额度点数充值，适合按需补充 Codex 写代码额度的开发者。',
          caution: '保到账直充，适合已经在使用 Codex 的老手按需补仓。'
        }
      ]
    },
    'coding:ide': {
      summary: '如果你习惯直接在编程编辑器里让 AI 自动改代码，这几款专门针对 IDE / 反重力环境，按顺手的工具直接挑。',
      picks: [
        {
          slug: 'gemini-pro-antigravity',
          tag: '🏆 带反重力环境首选',
          why: '成品号自带反重力资格，配合 Gemini 写前后端代码与长上下文非常爽。',
          caution: '带反重力成品号对网络环境有一定要求，详情页有完整使用注意事项，买前记得看一眼。'
        },
        {
          slug: 'cursor-pro',
          altLabel: '🧩 习惯用 Cursor 写项目选这个',
          why: '目前最火的 AI 编程编辑器配套账号，门槛只要几十块，接手现有代码库特别快。',
          caution: '点进去查看具体交付方式与质保说明后再拍。'
        },
        {
          slug: 'kiro-pro',
          altLabel: '⚡ 想试试新锐 AI IDE 选这个',
          why: '¥65 就能上手 Kiro Pro 编程成品号，适合想低成本体验规范化 AI 写项目的开发者。',
          caution: '成品号直登，具体质保边界以详情页为准。'
        }
      ]
    },
    'coding:own': {
      summary: '习惯用自己老号长期写项目、保留完整上下文，下面这三款都是直接充到你本人账号的方案。',
      picks: [
        {
          slug: 'gpt-plus-topup',
          tag: '🏆 自己号写码首选',
          why: '充到自己 ChatGPT 账号，支持 Codex 编程插件，项目对话和习惯全部留着。',
          caution: '本人号月充，请确认账号状态正常并查看详情页的质保档说明。'
        },
        {
          slug: 'claude-pro-topup',
          altLabel: '💎 写前端/复杂架构强烈看这个',
          why: 'Claude 写代码逻辑和代码整洁度口碑极佳，充到自己号里长期用非常舒服。',
          caution: '本人号代充，详情页写明了账号要求与售后边界。'
        },
        {
          slug: 'codex-edu-100-wool',
          altLabel: '🎁 只要大额编程积分选这个',
          why: '免提供密码直充 $100（2500积分）官方活动额度到自己号，性价比非常突出。',
          caution: '注意：福利活动价无质保，介意官方活动政策变动的话请选常规档。'
        }
      ]
    },
    'coding:pro': {
      summary: '重度写代码、每天高强度跑任务，直接上高阶大额度档才不卡手！提醒：满 ¥500 全部由专属客服 1 对 1 对接确认，更稳妥。',
      picks: [
        {
          slug: 'gpt-pro-100',
          tag: '🏆 重度开发首选',
          why: 'ChatGPT Pro $100 档，写代码和深度推理额度比普通 Plus 高出一大截，重度干活刚刚好。',
          caution: '满 ¥500 走专属客服 1 对 1 对接确认库存与细节，无需直接扫码，更放心。'
        },
        {
          slug: 'gemini-ultra-5x',
          altLabel: '✨ 需要高配反重力+超大上下文',
          why: 'Gemini Ultra 5x 本人号稳保版，30 天稳保，兼顾反重力与超长代码库分析。',
          caution: '满 ¥500 走专属客服 1 对 1 确认后再办理。'
        },
        {
          slug: 'claude-max-5x',
          altLabel: '🔥 重度 Claude Code 玩家选这个',
          why: '5 倍大额度 Claude Max，长对话连续改大项目不容易撞额度墙。',
          caution: '满 ¥500 由专属客服 1 对 1 对接确认。'
        }
      ]
    },
    'wool:long': {
      summary: '挑好了两款最火的长周期福利号！提前跟你讲清楚：福利活动价因为价格压得很低，【全部无质保】，接受这个前提再入手最值。',
      picks: [
        {
          slug: 'gemini-pro-18m-wool',
          tag: '🏆 性价比之王',
          why: '¥110 买 6-18 个月官方活动长周期号，用满半年就回本好几倍，日常问 AI、查资料超爽。',
          caution: '⚠️ 福利活动价【无质保】，售出不退不补，默认不含反重力；介意的话请选常规保 30 天档。'
        },
        {
          slug: 'gemini-plus-12m-wool',
          altLabel: '✨ 6-12个月福利版备选',
          why: '¥140 拿 6-12 个月官方活动福利成品号，适合想长期用 Gemini 少折腾续费的朋友。',
          caution: '⚠️ 福利活动价【无质保】，售出不退不补，官方活动条款可能变动，下单前确认接受。'
        },
        {
          slug: 'gpt-plus-30d',
          altLabel: '🛡️ 如果想要有质保的稳妥档',
          why: '担心活动号没质保的话，花 ¥120 买常规 30 天双保 ChatGPT Plus，掉线封号都包赔。',
          caution: '30 天双保成品号，适合追求 100% 省心的朋友。'
        }
      ]
    },
    'wool:codex': {
      summary: '写代码想薅官方大羊毛，首选这辆 $100 活动积分神车！同样提前说清楚：福利活动价【无质保】，介意请选常规档。',
      picks: [
        {
          slug: 'codex-edu-100-wool',
          tag: '🏆 编程羊毛神车',
          why: '¥120 给自己号直充官网 $100（2500积分）官方活动额度，免账密，写代码性价比炸裂。',
          caution: '⚠️ 福利活动价【无质保】，不包官方后续回收或政策变动，下单即默认接受。'
        },
        {
          slug: 'codex-credits-250',
          altLabel: '🔋 常规官方点数充值备选',
          why: '常规官方额度点数充值，价格只多 ¥30，稳妥保到账。',
          caution: '直充到本人号，具体边界看详情页说明。'
        },
        {
          slug: 'gpt-plus-30d',
          altLabel: '🛡️ 想顺带日常聊天+30天双保',
          why: '同样 ¥120，直接拿 ChatGPT Plus 30 天双保成品号，聊天写码两不误还带质保。',
          caution: '现成独享成品号，30 天掉线封号双保。'
        }
      ]
    },
    'wool:all': {
      summary: '这是全站 4 款福利活动价里目前最值得看的三款！提醒一句：福利活动价统一【无质保】，主打低价搏高性价比。',
      picks: [
        {
          slug: 'gemini-pro-18m-wool',
          tag: '🏆 长周期聊天首选',
          why: '¥110 拿 6-18 个月长周期 Gemini Pro，平时查资料写总结几乎等于白嫖。',
          caution: '⚠️ 福利活动价【无质保】，售出不退不补，不含反重力。'
        },
        {
          slug: 'codex-edu-100-wool',
          altLabel: '💻 程序员首选 $100 活动积分',
          why: '¥120 直充自己号 2500 积分官方活动额度，写代码非常顶。',
          caution: '⚠️ 福利活动价【无质保】，不包官方后续政策调整或回收。'
        },
        {
          slug: 'notion-ai-3m-wool',
          altLabel: '📝 记笔记/写文档必看 ¥55',
          why: '¥55 解锁 3 个月 Notion 商业版 + 内置 AI，做知识库和笔记整理超顺手。',
          caution: '⚠️ 福利活动价【无质保】，激活链接一经发出不支持退换。'
        }
      ]
    },
    'media:video': {
      summary: '剪视频和 AI 生成视频/图片，按你平时最常用的工具选就行，几十到一百块就能开正版会员！',
      picks: [
        {
          slug: 'capcut-pro',
          tag: '🏆 剪辑最常用',
          why: '国际版剪映 CapCut 个人 Pro 1 个月，特效、AI 字幕、抠像素材全解锁，做短视频效率翻倍。',
          caution: '成品号交付，点进去看清登录设备与质保说明。'
        },
        {
          slug: 'kling-standard',
          altLabel: '🎥 想直接 AI 生成视频选这个',
          why: '可灵国际版 Standard 1 个月成品，图生视频、文生视频画质和动态都非常稳。',
          caution: '独立成品号使用，具体额度与质保以商品详情页为准。'
        },
        {
          slug: 'jimeng-trial',
          altLabel: '✨ 做 AI 海报/生图短视频看这个',
          why: '¥66 就能上手即梦 Dreamina 国际版体验号，出图出视频审美很在线。',
          caution: '体验成品号，买前在详情页看清质保边界。'
        }
      ]
    },
    'media:design': {
      summary: '做海报、PPT 排版和创意设计，直接看下面两款高性价比会员，省掉自己找素材的大把时间。',
      picks: [
        {
          slug: 'canva-pro',
          tag: '🏆 做图/PPT 全年首选',
          why: 'Canva 可画 Pro 团队年费代开通，整整用一年！海量模板、一键抠图、做小红书/PPT 超级快。',
          caution: '支持充到自己常用账号，买前在详情页确认开通流程与质保说明。'
        },
        {
          slug: 'muse-ai',
          altLabel: '🎨 想要 AI 创意大模型出图选这个',
          why: '¥70 拿 Muse AI 创意大模型额度号，适合做创意视觉探索和灵感草图。',
          caution: '成品号交付，具体额度与售后边界以详情页为准。'
        },
        {
          slug: 'jimeng-trial',
          altLabel: '✨ 想低门槛 AI 生图看这个',
          why: '¥66 即可体验即梦国际版生图与视频能力，新手上手很快。',
          caution: '体验成品号，详情页看清质保条款。'
        }
      ]
    },
    'media:office': {
      summary: '写笔记、做办公文档或学外语，这三款都是花小钱用很久的高性价比效率神器。',
      picks: [
        {
          slug: 'office-365-12m',
          tag: '🏆 办公全年最划算',
          why: '¥68 直接用 12 个月 Office 365 Plus，Word / Excel / PPT 全套正版办公，折合一个月不到 6 块。',
          caution: '办公成品号交付，具体网盘空间与使用注意看详情页说明。'
        },
        {
          slug: 'notion-ai-3m-wool',
          altLabel: '🎁 记笔记+AI 整理选 ¥55 活动价',
          why: '¥55 激活 3 个月 Notion 商业版（含内置 AI），总结笔记、管待办非常好用。',
          caution: '⚠️ 福利活动价【无质保】，激活链接发出不退换；如需常规服务可选下方 Notion 常规版。'
        },
        {
          slug: 'duolingo-super',
          altLabel: '🦉 每天学外语打卡选这个',
          why: '多邻国 Super 个人月卡，无限红心、无广告、错题强化，坚持学英语/日语很轻松。',
          caution: '详情页看清开通方式与售后说明。'
        }
      ]
    },
    'heavy:gpt': {
      summary: 'ChatGPT Pro 系列是全站额度最顶的旗舰档，满 ¥500 全部走专属客服 1 对 1 确认对接，稳妥放心！',
      picks: [
        {
          slug: 'gpt-pro-100',
          tag: '🏆 旗舰入门最均衡',
          why: '$100 档 Pro 已经能满足 90% 的重度办公与写代码需求，深度推理不轻易撞上限。',
          caution: '满 ¥500 不走自助扫码，点进去直接联系专属客服 1 对 1 核对库存和细节。'
        },
        {
          slug: 'gpt-pro-200',
          altLabel: '🔥 全天候重度拉满选 $200 档',
          why: '官网标准 $200 Pro 档位，适合每天高强度深度研究、连续跑复杂任务的专业用户。',
          caution: '满 ¥500 由专属客服 1 对 1 对接确认。'
        },
        {
          slug: 'gpt-pro-500',
          altLabel: '👑 团队/极限重度看 $500 顶配',
          why: '本人号代充最高配档位，把算力和额度直接拉到天花板。',
          caution: '满 ¥500 专属客服 1 对 1 人工确认后办理。'
        }
      ]
    },
    'heavy:gc': {
      summary: '偏爱超长上下文、深度写长文或前端/全栈开发的话，Gemini Ultra 和 Claude Max 是公认天花板，满 ¥500 走专属客服 1 对 1 对接。',
      picks: [
        {
          slug: 'gemini-ultra-5x',
          tag: '🏆 稳保高配首选',
          why: 'Gemini Ultra 5x 本人号 30 天稳保版，既能充自己号又有 30 天保障，兼顾反重力与大额度。',
          caution: '满 ¥500 走专属客服 1 对 1 确认账号归属地和交付细节。'
        },
        {
          slug: 'claude-max-5x',
          altLabel: '💻 重度写代码/长文选 Claude Max 5x',
          why: '5 倍大额度 Claude，长文润色和大型代码库重构口碑极高。',
          caution: '满 ¥500 由专属客服 1 对 1 确认办理。'
        },
        {
          slug: 'gemini-ultra-20x',
          altLabel: '🚀 预算充裕直接冲 Ultra 20x',
          why: '20 倍超大额度本人号代充，适合重度视频生成、海量长文档分析用户。',
          caution: '满 ¥500 由专属客服 1 对 1 对接确认。'
        }
      ]
    },
    'heavy:compare': {
      summary: '帮你按预算从低到高排好了三个最值的高配阶梯：从 ¥260 进阶到 ¥750 旗舰稳保，一眼看清怎么加钱最值！',
      picks: [
        {
          slug: 'claude-pro-topup',
          tag: '💡 轻高配 · ¥260 起步',
          why: '比普通 ChatGPT Plus 强在长文写作与代码整洁度，本人号代充，预算最友好。',
          caution: '低于 ¥500 可直接自助下单，下单前在详情页确认账号要求。'
        },
        {
          slug: 'gpt-pro-100',
          altLabel: '🏆 中高配 · 综合最强 $100 档',
          why: '预算到七百左右，ChatGPT Pro $100 档的深度思考和写码体验会有质的飞跃。',
          caution: '满 ¥500 走专属客服 1 对 1 对接确认。'
        },
        {
          slug: 'gemini-ultra-5x',
          altLabel: '💎 高配稳保 · Gemini Ultra 5x',
          why: '30 天本人号稳保，带反重力且上下文极大，适合长期重度主力。',
          caution: '满 ¥500 走专属客服 1 对 1 对接确认。'
        }
      ]
    },
    'newbie:tiny': {
      summary: '第一次接触 AI，先花几十块钱试水完全明智！首选 ¥55 ChatGPT 短期体验号，到手就能直接聊天体验。',
      picks: [
        {
          slug: 'gpt-plus-trial',
          tag: '🏆 最低门槛尝鲜',
          why: '¥55 就能用上正版 ChatGPT Plus 全部主力功能，上手零门槛，试完喜欢再买整月稳保。',
          caution: '短期体验成品号，仅保首次登录成功，不建议存重要长期资料。'
        },
        {
          slug: 'gpt-blank-email',
          altLabel: '🔑 只想要一个干净免费基础号选 ¥35',
          why: '¥35 拿专属邮箱纯净白号（不含付费会员），适合自己先用免费版或后续自己充会员。',
          caution: '注意：这是空号不含 Plus 会员哦，仅保首登，想直接体验付费会员请选上面 ¥55 那款。'
        },
        {
          slug: 'gemini-pro-web',
          altLabel: '💡 多加一点直接用 3 个月选 ¥94',
          why: '多花 ¥39 直接用整整 3 个月 Gemini Pro，算下来反而更划算。',
          caution: '网页版成品号，仅保首次登录成功。'
        }
      ]
    },
    'newbie:steady': {
      summary: '新手不想被各种术语绕晕、想买完就安稳用，首选「ChatGPT Plus 30天双保」，用满一个月有售后兜底最省心！',
      picks: [
        {
          slug: 'gpt-plus-30d',
          tag: '🏆 新手闭眼稳选',
          why: '发你现成账号直接登录，不用自己注册也不用海外银行卡，30 天内掉会员或封号都包赔。',
          caution: '独立账号请自己使用，不要分享给多人同时登录。'
        },
        {
          slug: 'gemini-pro-web',
          altLabel: '💰 想省钱且一次用 3 个月选 ¥94',
          why: '不到一百块能用 3 个月，平时问问题、写总结、翻译文档完全够用。',
          caution: '仅保首次登录成功，主打长周期低价；想要 30 天全程质保选上面第一款。'
        },
        {
          slug: 'gpt-plus-topup',
          altLabel: '🔐 已经有自己号想直接升级选 ¥140',
          why: '如果你之前注册过免费 ChatGPT 账号，可以花 ¥140 直接帮你升级成会员，记录全保留。',
          caution: '本人号代充，详情页有完整步骤说明。'
        }
      ]
    },
    'newbie:long': {
      summary: '想花一次钱用大半年不用天天续费，看下面两款长周期福利活动号！提前讲明：福利活动价【无质保】，接受这个前提再拍。',
      picks: [
        {
          slug: 'gemini-pro-18m-wool',
          tag: '🏆 长期省钱首选',
          why: '¥110 拿 6-18 个月官方活动长周期号，平时当随身 AI 助手用，算下来每天不到几毛钱。',
          caution: '⚠️ 福利活动价【无质保】，售出不退不补，不含反重力；想要质保兜底看第三款。'
        },
        {
          slug: 'gemini-plus-12m-wool',
          altLabel: '✨ 6-12个月福利版备选',
          why: '¥140 拿 6-12 个月官方活动福利成品号，到手即用。',
          caution: '⚠️ 福利活动价【无质保】，售出不退不补。'
        },
        {
          slug: 'gpt-plus-30d',
          altLabel: '🛡️ 更看重有质保选 30 天双保',
          why: '如果第一次买更图安心，¥120 的 ChatGPT Plus 带 30 天掉线+封号双保，售后有兜底。',
          caution: '30 天双保成品号，新手踩坑率最低。'
        }
      ]
    }
  };

  var QUIZ_USES = HUMAN_QUIZ_SCENES;
  var QUIZ_PREFS = [
    { id: 'budget', icon: '🪙', label: '越便宜越好', sub: '先低成本试水体验' },
    { id: 'stable', icon: '🛡️', label: '省心稳用', sub: '保 15~30 天少折腾' },
    { id: 'own_account', icon: '🔐', label: '充自己号', sub: '保留聊天记录更安心' }
  ];
  var QUIZ_REASONS = {};

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isOwnAccountItem(item) {
    if (!item) return false;
    if (typeof item.isOwnAccount === 'boolean') return item.isOwnAccount;
    var d = String(item.delivery || '');
    if (d.indexOf('自己号') !== -1 || d.indexOf('本人号') !== -1 || d.indexOf('代充') !== -1 || d.indexOf('直充') !== -1) {
      return true;
    }
    return Boolean(item.quizTags && Array.isArray(item.quizTags.pref) && item.quizTags.pref.indexOf('own_account') !== -1);
  }

  function isStableItem(item) {
    if (!item) return false;
    if (item.warrantyLevel === 'stable') return true;
    if (item.warrantyLevel === 'first') return false;
    var w = String(item.warranty || '');
    return /15天|29天|30天|90天|1年|年|季|双保|月保|稳/.test(w) && w.indexOf('仅保首登') === -1 && w.indexOf('仅首登') === -1;
  }

  function getDailyCost(item) {
    var days = Number(item.periodDays) > 0 ? Number(item.periodDays) : 30;
    return Number(item.price || 0) / days;
  }

  function formatPriceNum(price) {
    var n = Number(price || 0);
    if (!isFinite(n)) return '0';
    return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, '');
  }

  function isYearlyItem(item) {
    return Number(item && item.periodDays) >= 365;
  }

  function formatPriceSuffix(item) {
    return isYearlyItem(item) ? '/年' : '';
  }

  function formatPriceWithUnit(item) {
    return '¥' + formatPriceNum(item.price) + formatPriceSuffix(item);
  }

  function formatDailyText(item) {
    if (item && !item._priceSynced && item.dailyCostText) return item.dailyCostText;
    var d = getDailyCost(item);
    return '约 ¥' + (d < 1 ? d.toFixed(2) : d.toFixed(1)) + '/天';
  }

  function humanizeBoundary(text) {
    var s = String(text || '');
    if (s.indexOf('双重验证(2FA)') === -1) {
      s = s.replace(/2FA/g, '双重验证(2FA)');
    }
    if (s.indexOf('代理转接(反代)') === -1) {
      s = s.replace(/反代/g, '代理转接(反代)');
    }
    if (s.indexOf('编程工具(CLI/IDE)') === -1) {
      s = s.replace(/Codex CLI\/IDE/g, 'Codex 编程工具(CLI/IDE)');
    }
    return s;
  }

  function compactBoundaryForPK(text) {
    var s = humanizeBoundary(text || '无额外限制').trim();
    if (s.length <= 28) return s;
    var parts = s.split(/[；。]/).map(function (p) { return p.trim(); }).filter(Boolean);
    var picked = parts[0] || s;
    for (var i = 0; i < parts.length; i++) {
      if (/不保|禁|仅保|须|限|按天退|归属地/.test(parts[i])) {
        picked = parts[i];
        break;
      }
    }
    if (picked.length <= 28) return picked;
    return picked.slice(0, 27) + '…';
  }

  function getPeriodUnit(item) {
    var days = Number(item.periodDays) || 30;
    if (days >= 300) return '年';
    if (days >= 80) return '季';
    return '月';
  }

  function getFunAnalogy(dailyCost, fallbackText) {
    if (fallbackText) return fallbackText;
    if (dailyCost <= 1) return '比一瓶矿泉水还便宜';
    if (dailyCost <= 3.5) return '比一瓶冰红茶还便宜';
    if (dailyCost <= 9) return '每天不到半杯瑞幸钱';
    if (dailyCost <= 20) return '每天一杯奶茶换效率翻倍';
    return '专业级满血生产力装备';
  }

  function shortenWarranty(warranty) {
    var w = String(warranty || '以页面说明为准');
    if (w.length <= 9) return w;
    if (w.indexOf('仅保首登') !== -1 || w.indexOf('仅首登') !== -1) return '仅保首登';
    if (w.indexOf('仅保到账') !== -1) return '仅保到账';
    if (w.indexOf('30天双保') !== -1) return '保30天双保';
    if (w.indexOf('15天双保') !== -1) return '保15天双保';
    if (w.indexOf('30天') !== -1 && w.indexOf('不保封') !== -1) return '保30天(不保封)';
    if (w.indexOf('30天') !== -1) return '保30天';
    if (w.indexOf('29天') !== -1) return '保29天';
    if (w.indexOf('15天') !== -1) return '保15天';
    if (w.indexOf('48小时') !== -1) return '保48h核验';
    if (w.indexOf('1年') !== -1 || w.indexOf('年') !== -1) return '保1年订阅';
    return w.slice(0, 9) + '…';
  }

  function copyToClipboard(text, onDone) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function' && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () {
        onDone(true);
      }).catch(function () {
        fallbackCopy(text, onDone);
      });
    } else {
      fallbackCopy(text, onDone);
    }
  }

  function fallbackCopy(text, onDone) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      onDone(Boolean(ok));
    } catch (e) {
      onDone(false);
    }
  }

  function normalizeData(raw) {
    var data = raw && typeof raw === 'object' ? raw : {};
    var brands = Array.isArray(data.brands) ? data.brands : [];
    var tierLevels = Array.isArray(data.tierLevels) && data.tierLevels.length
      ? data.tierLevels
      : [1, 2, 3, 4].map(function (lv) { return LEVEL_META_FALLBACK[lv]; });
    var flipCards = Array.isArray(data.flipCards) ? data.flipCards : [];
    var items = Array.isArray(data.items) ? data.items : [];
    return {
      updatedAt: data.updatedAt || '',
      brands: brands,
      tierLevels: tierLevels,
      flipCards: flipCards,
      items: items
    };
  }

  function isTruthyCodingFlag(val) {
    if (val === true || val === 1) return true;
    if (typeof val === 'string') {
      return /^(full|partial|supported|yes|true|1)$/i.test(val.trim());
    }
    return false;
  }

  function formatStockStatus(p) {
    if (!p) return '';
    var raw = p.stockStatus != null ? p.stockStatus : p.stock_status;
    if (!raw) return '';
    var s = String(raw).trim();
    if (/^(in_stock|available|ok)$/i.test(s)) return '现货';
    if (/^(low_stock|low|limited)$/i.test(s)) return '少量';
    if (/^(out_of_stock|sold_out|empty)$/i.test(s)) return '暂缺';
    return s;
  }

  function normalizeUsdTier(val) {
    var m = String(val || '').match(/\$\s*(\d+(?:\.\d+)?)/);
    return m ? Number(m[1]) : null;
  }

  function extractToolKeyword(name) {
    var s = String(name || '').toLowerCase();
    if (/canva/.test(s)) return 'canva';
    if (/capcut|剪映/.test(s)) return 'capcut';
    if (/kling|可灵/.test(s)) return 'kling';
    return '';
  }

  /* 将主站 /api/products 实时商品与档位数据做精准映射（兼容 camelCase 与 snake_case，严格防错配） */
  function matchLiveProduct(tierItem, apiProducts) {
    if (!Array.isArray(apiProducts) || !apiProducts.length || !tierItem) return null;
    var cat = tierItem.category || (tierItem.brand === 'google' ? 'gemini' : (tierItem.brand === 'anthropic' ? 'claude' : tierItem.brand));
    var candidates = apiProducts.filter(function (p) {
      return p && String(p.category || '').toLowerCase() === String(cat || '').toLowerCase();
    });
    if (!candidates.length) return null;

    if (tierItem.apiSlug) {
      var slugHit = candidates.filter(function (p) { return p.slug === tierItem.apiSlug; })[0];
      if (slugHit) return slugHit;
    }

    var tierUsd = normalizeUsdTier(tierItem.usd_tier || tierItem.officialTier);
    var tierTool = extractToolKeyword(tierItem.name);
    var tierWar = String(tierItem.warranty || '');
    var tierFirst = tierItem.warrantyLevel === 'first' || /首登|到账|48/.test(tierWar);
    var tier15 = /15天/.test(tierWar);
    var tier30 = /29天|30天/.test(tierWar);

    var best = null;
    var bestScore = -999;
    candidates.forEach(function (p) {
      var s = 0;
      var pName = String(p.name || '');
      var pUsd = normalizeUsdTier(p.usdTier != null ? p.usdTier : p.usd_tier);
      var pCodex = p.codexSupport != null ? p.codexSupport : p.codex_support;
      var pAnti = p.antigravitySupport != null ? p.antigravitySupport : p.antigravity_support;
      var pSupportsCoding = isTruthyCodingFlag(pCodex) || isTruthyCodingFlag(pAnti);
      var pDelivery = String(p.deliveryType || p.delivery_type || '') + ' ' + String(p.deliveryLabel || p.delivery_label || '') + ' ' + pName;
      var pWar = String(p.warrantyText || p.warranty_text || '') + ' ' + pName;

      // 效率工具必须同名产品匹配，绝不跨产品错配
      if (tierTool) {
        var pTool = extractToolKeyword(pName);
        if (pTool && pTool !== tierTool) return;
        if (pTool === tierTool) s += 45;
      }

      // 美元官档必须一致（如 $20 绝不错配 $100/$200/$500）
      if (tierUsd !== null && pUsd !== null) {
        if (Math.abs(tierUsd - pUsd) > 2) return;
        s += 35;
      }

      if (tierItem.codingSupport && pSupportsCoding) s += 18;
      else if (!tierItem.codingSupport && !pSupportsCoding) s += 12;
      else s -= 12;

      var pOwn = /代充|自己|本人|直充|topup|recharge|own/i.test(pDelivery);
      if (isOwnAccountItem(tierItem) === pOwn) s += 16;
      else s -= 12;

      var pFirst = /首登|到账|48/.test(pWar);
      if (tierFirst === pFirst) s += 12;
      if (tier15 && /15天/.test(pWar)) s += 14;
      if (tier30 && /29天|30天/.test(pWar)) s += 14;

      var priceGap = Math.abs(Number(p.price || 0) - Number(tierItem.price || 0));
      var basePrice = Math.max(40, Number(tierItem.price || 40));
      if (priceGap <= basePrice * 0.45) {
        s += Math.round(20 * (1 - priceGap / (basePrice * 0.5)));
      } else {
        s -= 25;
      }

      if (s > bestScore) {
        bestScore = s;
        best = p;
      }
    });
    return bestScore >= 40 ? best : null;
  }

  /* ==================== 单例控制器 ==================== */
  var state = {
    container: null,
    options: {},
    mode: 'full', // 'full' | 'embedded'
    embedTab: 'none', // 'none' | 'quiz' | 'ladder' | 'thermo' | 'flip'
    data: null,
    apiProducts: [],
    brand: 'all',
    onlyStable: false,
    onlyCoding: false,
    onlyOwn: false,
    compareIds: [],
    flipped: {},
    thermoItemId: '',
    hoursPerDay: 2,
    quizStep: 1,
    quizUse: '',
    quizPref: '',
    quizShift: 0,
    activeModal: null, // 'detail' | 'picker' | 'compare' | null
    detailItemId: ''
  };

  var els = {
    root: null,
    dock: null,
    modalBackdrop: null,
    toast: null
  };

  var toastTimer = null;

  function showToast(msg) {
    if (!els.toast) {
      els.toast = document.createElement('div');
      els.toast.className = 'abf-toast';
      els.toast.setAttribute('role', 'status');
      document.body.appendChild(els.toast);
    }
    els.toast.textContent = msg;
    els.toast.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      if (els.toast) els.toast.classList.remove('is-show');
    }, 2200);
  }

  function getBrandMap() {
    var map = {};
    (state.data ? state.data.brands : []).forEach(function (b) {
      map[b.id] = b;
    });
    return map;
  }

  function getLevelMap() {
    var map = {};
    (state.data ? state.data.tierLevels : []).forEach(function (lv) {
      map[lv.level] = lv;
    });
    return map;
  }

  /* 基于实时主站商品自动统一价格与日均成本，彻底消除跨页价差 */
  function getEffectiveItem(item) {
    if (!item) return null;
    var live = matchLiveProduct(item, state.apiProducts);
    if (!live) return item;
    var livePrice = Number(live.price);
    var hasLivePrice = isFinite(livePrice) && livePrice > 0;
    var merged = Object.assign({}, item, {
      _liveMatch: live
    });
    if (hasLivePrice && livePrice !== Number(item.price)) {
      merged.price = livePrice;
      merged._priceSynced = true;
      var d = getDailyCost(merged);
      merged.dailyCostText = '约 ¥' + (d < 1 ? d.toFixed(2) : d.toFixed(1)) + '/天';
    }
    return merged;
  }

  function getAllEffectiveItems() {
    if (!state.data) return [];
    return state.data.items.map(getEffectiveItem);
  }

  function findItem(id) {
    if (!state.data) return null;
    for (var i = 0; i < state.data.items.length; i++) {
      if (state.data.items[i].id === id) return getEffectiveItem(state.data.items[i]);
    }
    return null;
  }

  function getFilteredItems() {
    return getAllEffectiveItems().filter(function (item) {
      if (state.brand !== 'all' && item.brand !== state.brand && item.category !== state.brand) return false;
      if (state.onlyStable && !isStableItem(item)) return false;
      if (state.onlyCoding && !item.codingSupport) return false;
      if (state.onlyOwn && !isOwnAccountItem(item)) return false;
      return true;
    });
  }

  /* 计算同品牌相邻上下档对比（优先展示 diffNote + 精确相邻差价） */
  function getAdjacentDiff(item) {
    var peers = getAllEffectiveItems()
      .filter(function (it) { return it.brand === item.brand; })
      .slice()
      .sort(function (a, b) {
        if (a.tierLevel !== b.tierLevel) return a.tierLevel - b.tierLevel;
        return Number(a.price) - Number(b.price);
      });
    var idx = -1;
    for (var i = 0; i < peers.length; i++) {
      if (peers[i].id === item.id) { idx = i; break; }
    }
    var lower = idx > 0 ? peers[idx - 1] : null;
    var upper = idx >= 0 && idx < peers.length - 1 ? peers[idx + 1] : null;

    function describeAdvantage(better, base) {
      var pts = [];
      if (better.codingSupport && !base.codingSupport) pts.push('多了写代码支持');
      if (isStableItem(better) && !isStableItem(base)) pts.push('升级稳定质保');
      if (isOwnAccountItem(better) && !isOwnAccountItem(base)) pts.push('可充自己号留记录');
      if (better.tierLevel > base.tierLevel) pts.push('升至 L' + better.tierLevel + ' 额度更高');
      if (!pts.length) pts.push(better.oneLiner || '规格与质保更高');
      return pts.slice(0, 2).join(' + ');
    }

    var lines = [];
    if (item.diffNote) {
      lines.push({
        dir: 'down',
        tag: '核心差别',
        text: item.diffNote
      });
    }
    if (lower) {
      var diffUp = Math.max(0, Number(item.price) - Number(lower.price));
      lines.push({
        dir: 'down',
        tag: '比低一档',
        text: '比「' + lower.name + ' ' + formatPriceWithUnit(lower) + '」贵 ¥' + formatPriceNum(diffUp) + '（' + describeAdvantage(item, lower) + '）。'
      });
    }
    if (upper) {
      var diffSave = Math.max(0, Number(upper.price) - Number(item.price));
      lines.push({
        dir: 'up',
        tag: '比高一档',
        text: '比「' + upper.name + ' ' + formatPriceWithUnit(upper) + '」省 ¥' + formatPriceNum(diffSave) + '；若需要「' + describeAdvantage(upper, item) + '」再加档。'
      });
    }
    if (!lines.length) {
      lines.push({
        dir: 'up',
        tag: '档位说明',
        text: item.oneLiner || '当前品牌精选档位。'
      });
    }
    return lines;
  }

  /* 3 秒选型器打分推荐（严格校验用途/规格/交付方式，主推 GPT 与 Gemini，Claude 次选） */
  function normalizeQuizUse(useId) {
    return useId === 'creative' ? 'media' : useId;
  }

  function isQuizItemEligible(item, normUse, prefId, targetLevel) {
    if (!item) return false;
    if (prefId === 'own_account' && !isOwnAccountItem(item)) return false;
    if (prefId === 'stable' && !isStableItem(item)) return false;

    if (normUse === 'media') {
      if (item.brand !== 'tools') return false;
    } else {
      if (item.brand === 'tools') return false;
      if (normUse === 'coding' && !item.codingSupport) return false;
      if (targetLevel == null) {
        if (normUse === 'heavy' && item.tierLevel < 3) return false;
        if (normUse === 'chat' && item.tierLevel > 2) return false;
      }
    }

    if (targetLevel != null && item.tierLevel !== targetLevel) return false;
    return true;
  }

  function scoreQuizItem(item, normUse, prefId) {
    var score = 0;
    var tags = item.quizTags || {};
    var uses = Array.isArray(tags.use) ? tags.use : [];
    var prefs = Array.isArray(tags.pref) ? tags.pref : [];

    if (uses.indexOf(normUse) !== -1) score += 55;
    if (prefs.indexOf(prefId) !== -1) score += 38;

    if (normUse === 'coding') {
      score += item.codingSupport ? 30 : -50;
    } else if (normUse === 'media') {
      score += item.brand === 'tools' ? 40 : -20;
    } else if (normUse === 'heavy') {
      if (item.tierLevel === 3) score += 26;
      else if (item.tierLevel === 4) score += 16;
      else score -= 18;
    } else if (normUse === 'chat') {
      if (item.tierLevel === 2) score += 22;
      else if (item.tierLevel === 1) score += 10;
      else score -= 12;
    }

    if (prefId === 'budget') {
      if (item.tierLevel === 1) score += 26;
      else if (item.tierLevel === 2) score += 10;
      else if (item.tierLevel === 3) score -= 4;
      else score -= 16;
      score += Math.max(-18, 28 - Math.round(Number(item.price || 0) / 4));
    } else if (prefId === 'stable') {
      score += isStableItem(item) ? 26 : -28;
      if (/30天|29天|1年/.test(String(item.warranty || ''))) score += 12;
      else if (/15天/.test(String(item.warranty || ''))) score += 4;
      if (normUse === 'coding' && item.tierLevel === 2) score += 16;
    } else if (prefId === 'own_account') {
      score += isOwnAccountItem(item) ? 30 : -22;
      if (normUse !== 'heavy' && item.tierLevel === 2) score += 12;
    }

    if (item.recommend) score += (prefId === 'budget' ? 3 : 10);
    return score;
  }

  function sortScoredQuizEntries(entries) {
    return entries.slice().sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return Number(a.item.price) - Number(b.item.price);
    });
  }

  function buildQuizBrandNotice(normUse, prefId, targetLevel, gptPick, geminiPick, claudePick) {
    if (normUse === 'media') return '';
    if (!gptPick && !geminiPick && !claudePick) {
      return '当前条件组合暂无同时满足交付方式与质保边界的商品，请调整偏好或重选。';
    }

    if (!geminiPick) {
      if (normUse === 'coding' && prefId === 'stable' && targetLevel && targetLevel <= 2) {
        return '提示：Gemini 在 L' + targetLevel + ' 价位暂无同时满足「支持反重力 + 15~30天稳保」的商品（$20 带反重力成品仅保1~2h首登，本人号月充不含反重力担保）；点「看看高一档」可查看 Ultra 5x。';
      }
      if (normUse === 'coding' && prefId === 'own_account' && targetLevel && targetLevel <= 2) {
        return '提示：Gemini $20 本人号月充不含反重力担保，带反重力为现成成品号（非充自己号）；点「看看高一档」可查看充自己号+高配反重力的 Ultra 5x。';
      }
      if (prefId === 'stable' && targetLevel === 1) {
        return '提示：L1 入门档中 Gemini 网页成品仅保首登（非15~30天稳保），故本档仅列实际稳保的 GPT 选项。';
      }
      return '提示：当前档位条件暂缺完全匹配的 Gemini 商品（不跨交付方式或虚标质保硬推），以上仅展示实际达标品牌。';
    }

    if (normUse === 'coding' && prefId === 'stable' && gptPick && geminiPick.tierLevel > gptPick.tierLevel) {
      return '说明：Gemini 在 $20 档暂无「支持反重力 + 15~30天稳保」双达标商品（带反重力成品仅保1~2h首登，本人号月充不含反重力担保），故 Gemini 推荐真实双达标的 L' + geminiPick.tierLevel + ' ' + geminiPick.name + '；$20 主力优先看 GPT，次选 Claude Pro（须已过实名）。';
    }
    if (normUse === 'coding' && prefId === 'own_account' && gptPick && geminiPick.tierLevel > gptPick.tierLevel) {
      return '说明：Gemini $20 本人号月充不含反重力担保，带反重力 $20 成品不支持充自己号；充自己号+反重力需看 L' + geminiPick.tierLevel + ' ' + geminiPick.name + '，日常价位优先选 GPT，次选 Claude Pro。';
    }
    if (prefId === 'budget' && !claudePick) {
      return '说明：低预算试水优先主推 GPT 与 Gemini；Claude 起步为 ¥160+，暂不作为入门预算首选。';
    }
    if (!gptPick) {
      return '说明：当前档位条件暂缺完全匹配的 GPT 规格，以上仅展示实际达标的可用选项。';
    }
    return '';
  }

  function selectQuizPicks(eligibleItems, normUse, prefId, targetLevel) {
    var scored = sortScoredQuizEntries(eligibleItems.map(function (item) {
      return { item: item, score: scoreQuizItem(item, normUse, prefId) };
    }));

    if (normUse === 'media') {
      return {
        picks: scored.slice(0, 2).map(function (x, idx) {
          return Object.assign({}, x.item, {
            _pickRole: idx === 0 ? 'primary' : 'secondary',
            _pickBrandBadge: idx === 0 ? '主推' : '备选'
          });
        }),
        notice: ''
      };
    }

    function topForBrand(brand) {
      for (var i = 0; i < scored.length; i++) {
        if (scored[i].item.brand === brand) return scored[i].item;
      }
      return null;
    }

    var gptPick = topForBrand('openai');
    var geminiPick = topForBrand('google');
    var claudeCandidate = topForBrand('anthropic');
    var claudePrefs = (claudeCandidate && claudeCandidate.quizTags && Array.isArray(claudeCandidate.quizTags.pref))
      ? claudeCandidate.quizTags.pref : [];
    var allowClaude = Boolean(claudeCandidate) && (prefId !== 'budget' || claudePrefs.indexOf('budget') !== -1 || (!gptPick && !geminiPick));
    var claudePick = allowClaude ? claudeCandidate : null;

    var picks = [];
    if (gptPick) {
      picks.push(Object.assign({}, gptPick, {
        _pickRole: 'primary',
        _pickBrandBadge: '主推 · GPT'
      }));
    }
    if (geminiPick) {
      picks.push(Object.assign({}, geminiPick, {
        _pickRole: 'primary',
        _pickBrandBadge: '主推 · Gemini'
      }));
    }
    if (claudePick) {
      picks.push(Object.assign({}, claudePick, {
        _pickRole: 'secondary',
        _pickBrandBadge: '次选 · Claude'
      }));
    }

    return {
      picks: picks,
      notice: buildQuizBrandNotice(normUse, prefId, targetLevel, gptPick, geminiPick, claudePick)
    };
  }

  function computeQuizMatches(useId, prefId, shift) {
    var all = getAllEffectiveItems();
    if (!all.length) return { picks: [], reason: '', notice: '', canLower: false, canHigher: false, currentLevel: 2 };

    var normUse = normalizeQuizUse(useId);
    var baseEligible = all.filter(function (it) {
      return isQuizItemEligible(it, normUse, prefId, null);
    });
    var baseSelected = selectQuizPicks(baseEligible, normUse, prefId, null);
    var baseLevel = baseSelected.picks[0] ? baseSelected.picks[0].tierLevel : (normUse === 'heavy' ? 3 : 2);
    var targetLevel = Math.max(1, Math.min(4, baseLevel + (shift || 0)));

    var finalSelected = baseSelected;
    if (shift && targetLevel !== baseLevel) {
      var shiftedEligible = all.filter(function (it) {
        return isQuizItemEligible(it, normUse, prefId, targetLevel);
      });
      if (shiftedEligible.length) {
        finalSelected = selectQuizPicks(shiftedEligible, normUse, prefId, targetLevel);
      }
    }

    var reasonKey = normUse + ':' + prefId;
    var baseReason = QUIZ_REASONS[reasonKey] || '按你的用法、规格与交付方式，以下档位最贴合。';
    if (shift > 0) baseReason = '已为你切到高一档（L' + targetLevel + '）：预算多一点，体验与额度再上一个台阶。';
    if (shift < 0) baseReason = '已为你切到低一档（L' + targetLevel + '）：预算更友好，先轻装上手。';

    var hasLower = [1, 2, 3, 4].some(function (lv) {
      return lv < targetLevel && all.some(function (it) {
        return isQuizItemEligible(it, normUse, prefId, lv);
      });
    });
    var hasHigher = [1, 2, 3, 4].some(function (lv) {
      return lv > targetLevel && all.some(function (it) {
        return isQuizItemEligible(it, normUse, prefId, lv);
      });
    });

    return {
      picks: finalSelected.picks,
      reason: baseReason,
      notice: finalSelected.notice || '',
      canLower: hasLower,
      canHigher: hasHigher,
      currentLevel: targetLevel
    };
  }

  /* 生成脱敏档位介绍文案（若价格已同步主站实时价则自动用最新价） */
  function buildCustomerQuote(item) {
    if (!item._priceSynced && item.quoteSnippet) return humanizeBoundary(item.quoteSnippet);
    return [
      '【' + item.name + '】' + formatPriceWithUnit(item) + '（' + item.officialTier + ' · ' + formatDailyText(item) + '）',
      '• 定位：' + item.oneLiner,
      '• 交付：' + item.delivery + ' ｜ 质保：' + item.warranty,
      '• 编程：' + item.codingTag,
      '• 边界说明：' + humanizeBoundary(item.boundary || '具体质保范围以订单确认为准。')
    ].join('\n');
  }

  /* 生成趣味回本战绩分享文案（严格脱敏） */
  function buildThermoShareText(item, hours) {
    var daily = getDailyCost(item);
    var hourly = daily / Math.max(0.5, hours);
    var officialCny = Number(item.officialCny || 0);
    var unit = getPeriodUnit(item);
    var compareLine = '';
    if (officialCny > 0 && item.price < officialCny) {
      var save = officialCny - item.price;
      compareLine = '比官网参考每' + unit + '省约 ¥' + save + '，';
    } else {
      compareLine = '免海外卡免折腾直用，';
    }
    return [
      '🎯 我的 AI 效率账单｜' + item.name,
      '• 每天只花 ' + formatDailyText(item) + '（' + getFunAnalogy(daily, item.funCompare) + '）',
      '• 按每天用 ' + hours + ' 小时算，每小时 AI 成本仅 ¥' + hourly.toFixed(2) + '！',
      '• ' + compareLine + item.delivery + ' · ' + item.warranty
    ].join('\n');
  }

  function buildCompareCopyText(items) {
    var lines = ['⚖️ AI 档位对比清单（共 ' + items.length + ' 档）'];
    items.forEach(function (it, i) {
      lines.push(
        (i + 1) + '. ' + it.name + '｜' + formatPriceWithUnit(it) + '（' + formatDailyText(it) + '）｜' +
        it.delivery + '｜' + it.warranty + '｜' + it.codingTag
      );
    });
    return lines.join('\n');
  }

  function invokeHostSelect(tierItem) {
    var cb = state.options && (state.options.onSelectProduct || state.options.onSelect);
    if (typeof cb === 'function') {
      var live = tierItem._liveMatch || matchLiveProduct(tierItem, state.apiProducts);
      cb(live || tierItem, tierItem);
      return true;
    }
    return false;
  }

  function handleBuyNow(item) {
    if (!item) return;
    closeModal();
    if (invokeHostSelect(item)) {
      return;
    }
    var live = item._liveMatch || matchLiveProduct(item, state.apiProducts);
    var targetId = live && live.id ? live.id : item.id;
    var isHttp = global.location && /^https?:$/i.test(global.location.protocol || '');
    if (isHttp) {
      var buyUrl = (state.options && state.options.buyUrl)
        ? state.options.buyUrl.replace('{id}', encodeURIComponent(targetId))
        : ('/?product=' + encodeURIComponent(targetId));
      global.location.href = buyUrl;
    } else {
      showToast('已选中「' + String(item.name || '').replace(/\s*⭐\s*$/, '') + '」，可点「复制介绍」发给客服下单');
    }
  }

  /* ==================== 渲染模板 ==================== */
  function renderHero() {
    if (state.options && state.options.showHeader === false) return '';
    var updated = state.data && state.data.updatedAt ? ' · 行情基准 ' + state.data.updatedAt : '';
    return (
      '<header class="abf-hero">' +
        '<div class="abf-hero-inner">' +
          '<div class="abf-hero-brand">' +
            '<div class="abf-hero-title-row">' +
              '<span class="abf-logo-pill">AI·BUFF 档位指南</span>' +
              '<h1 class="abf-hero-title">3秒看懂每个价位买哪档</h1>' +
            '</div>' +
            '<div class="abf-hero-sub">小杯到超大杯一眼分清 · 价格 / 交付 / 质保 / 编程边界全透明' + esc(updated) + '</div>' +
          '</div>' +
          '<div class="abf-hero-actions">' +
            '<button type="button" class="abf-hero-btn abf-hero-btn-gold" data-abf-action="open-picker">🎯 3秒测档</button>' +
            '<button type="button" class="abf-hero-btn abf-hero-btn-ghost" data-abf-action="open-compare">⚔️ 档位PK' +
              (state.compareIds.length ? ' (' + state.compareIds.length + ')' : '') +
            '</button>' +
          '</div>' +
        '</div>' +
      '</header>'
    );
  }

  function findLiveProductBySlug(slug) {
    if (!slug || !Array.isArray(state.apiProducts) || !state.apiProducts.length) return null;
    for (var i = 0; i < state.apiProducts.length; i++) {
      var p = state.apiProducts[i];
      if (p && p.slug === slug) return p;
    }
    return null;
  }

  function findLiveProductById(id) {
    if (id == null || !Array.isArray(state.apiProducts) || !state.apiProducts.length) return null;
    var strId = String(id);
    for (var i = 0; i < state.apiProducts.length; i++) {
      var p = state.apiProducts[i];
      if (p && String(p.id) === strId) return p;
    }
    return null;
  }

  function estimateLivePeriodDays(p) {
    var text = String((p && (p.name + ' ' + (p.usdTier || '') + ' ' + (p.subtitle || ''))) || '');
    if (/6-18个月|18个月/.test(text)) return 360;
    if (/6-12个月|12个月|年费|全年/.test(text)) return 365;
    if (/3个月|3月/.test(text)) return 90;
    if (/7天/.test(text)) return 7;
    if (/15天/.test(text)) return 15;
    return 30;
  }

  function formatLiveDailyBadge(p) {
    var price = Number(p && p.price || 0);
    if (!price) return '按需咨询';
    var days = estimateLivePeriodDays(p);
    var daily = price / days;
    var dailyStr = daily < 1 ? ('约 ¥' + daily.toFixed(2) + '/天') : ('约 ¥' + daily.toFixed(1) + '/天');
    if (daily <= 1.2) return dailyStr + ' · 比矿泉水还便宜';
    if (daily <= 4.5) return dailyStr + ' · 一杯豆浆钱';
    if (daily <= 10) return dailyStr + ' · 不到半杯咖啡';
    if (daily <= 30) return dailyStr + ' · 一杯奶茶换效率翻倍';
    return dailyStr + ' · 专业高配生产力';
  }

  function isLiveSoldOut(p) {
    if (!p) return true;
    var st = String(p.stockStatus || p.stock_status || '');
    if (/售罄|无货|缺货|out_of_stock|sold_out/i.test(st)) return true;
    if (p.stockCount != null && Number(p.stockCount) === 0 && !/人工确认/.test(st)) return true;
    return false;
  }

  function resolveHumanQuizResult(sceneId, subId) {
    var key = sceneId === 'instant' ? 'instant' : (sceneId + ':' + subId);
    var plan = HUMAN_QUIZ_PLANS[key];
    if (!plan && sceneId && HUMAN_QUIZ_FOLLOWUPS[sceneId] && HUMAN_QUIZ_FOLLOWUPS[sceneId].options.length) {
      var fallbackSub = HUMAN_QUIZ_FOLLOWUPS[sceneId].options[0].id;
      plan = HUMAN_QUIZ_PLANS[sceneId + ':' + fallbackSub];
    }
    if (!plan) plan = HUMAN_QUIZ_PLANS.instant;

    var resolved = [];
    (plan.picks || []).forEach(function (entry) {
      var live = findLiveProductBySlug(entry.slug);
      if (live) {
        resolved.push({
          live: live,
          soldOut: isLiveSoldOut(live),
          tag: entry.tag || '',
          altLabel: entry.altLabel || '',
          why: entry.why || live.plainDesc || '',
          caution: entry.caution || live.warrantyDesc || ''
        });
      }
    });

    // 若全部未命中实时表（如独立无后端演示页），降级从静态档位表兜底
    if (!resolved.length && state.data && Array.isArray(state.data.items) && state.data.items.length) {
      state.data.items.slice(0, 3).forEach(function (it, idx) {
        resolved.push({
          live: {
            id: it.id,
            slug: it.apiSlug || it.id,
            name: String(it.name || '').replace(/\s*⭐\s*$/, ''),
            price: it.price,
            deliveryLabel: it.delivery || '成品号',
            warrantyBadge: shortenWarranty(it.warranty),
            stockStatus: '充足',
            plainDesc: it.oneLiner || ''
          },
          soldOut: false,
          tag: idx === 0 ? '🏆 推荐首选' : '',
          altLabel: idx === 1 ? '💡 备选方案' : '✨ 进阶备选',
          why: it.oneLiner || '结合你的用法与预算精选推荐。',
          caution: humanizeBoundary(it.boundary || it.warranty || '以页面具体说明为准。')
        });
      });
    }

    // 确保有现货的永远排在第一顺位，不把已售罄推作 #1 首选
    if (resolved.length > 1 && resolved[0].soldOut) {
      var firstInStockIdx = -1;
      for (var i = 1; i < resolved.length; i++) {
        if (!resolved[i].soldOut) {
          firstInStockIdx = i;
          break;
        }
      }
      if (firstInStockIdx > 0) {
        var moved = resolved.splice(firstInStockIdx, 1)[0];
        moved.tag = moved.tag || '🏆 现货首选';
        resolved.unshift(moved);
      }
    }

    return {
      summary: plan.summary || '结合你刚选的需求，帮你挑好了最顺手、最值的几款：',
      picks: resolved
    };
  }

  function renderQuizInner(isModal) {
    var step = state.quizStep;
    var chosenScene = HUMAN_QUIZ_SCENES.filter(function (s) { return s.id === state.quizUse; })[0];
    var followup = chosenScene ? HUMAN_QUIZ_FOLLOWUPS[chosenScene.id] : null;
    var chosenSub = (followup && followup.options)
      ? followup.options.filter(function (o) { return o.id === state.quizPref; })[0]
      : null;

    var progressHtml =
      '<div class="abf-hq-progress">' +
        '<div class="abf-hq-steps-bar">' +
          '<span class="abf-hq-seg ' + (step >= 1 ? (step > 1 ? 'is-done' : 'is-active') : '') + '"></span>' +
          '<span class="abf-hq-seg ' + (step >= 2 ? (step > 2 ? 'is-done' : 'is-active') : '') + '"></span>' +
          '<span class="abf-hq-seg ' + (step >= 3 ? 'is-done' : '') + '"></span>' +
        '</div>' +
        '<span class="abf-hq-step-txt">' + (step === 1 ? '第 1 步 · 说说用途' : (step === 2 ? '第 2 步 · 预算与习惯' : '帮你挑好了')) + '</span>' +
      '</div>';

    var body = '';

    if (step === 1) {
      body =
        '<div class="abf-hq-bubble">' +
          '<span class="abf-hq-avatar" aria-hidden="true">👋</span>' +
          '<div class="abf-hq-bubble-txt"><strong>不用背那些英文名字！</strong>告诉我你平时主要拿它干嘛，我直接帮你挑最省钱、最顺手的那一款。</div>' +
        '</div>' +
        '<div class="abf-hq-scene-grid">' +
          HUMAN_QUIZ_SCENES.map(function (u) {
            return (
              '<button type="button" class="abf-hq-opt" data-abf-action="quiz-use" data-id="' + esc(u.id) + '">' +
                '<span class="abf-hq-opt-ico" aria-hidden="true">' + u.icon + '</span>' +
                '<span class="abf-hq-opt-body">' +
                  '<span class="abf-hq-opt-title">' + esc(u.label) + '</span>' +
                  '<span class="abf-hq-opt-sub">' + esc(u.sub) + '</span>' +
                '</span>' +
                '<span class="abf-hq-opt-arrow" aria-hidden="true">›</span>' +
              '</button>'
            );
          }).join('') +
        '</div>' +
        '<button type="button" class="abf-hq-shortcut" data-abf-action="quiz-instant">' +
          '<span>✨ 懒得选？直接给我大家买得最多、最稳的那款</span>' +
          '<span aria-hidden="true">→</span>' +
        '</button>';
    } else if (step === 2 && followup) {
      body =
        '<div class="abf-hq-trail">' +
          '<span class="abf-hq-trail-chip">' + (chosenScene ? (chosenScene.icon + ' ' + esc(chosenScene.label)) : '') + '</span>' +
          '<button type="button" class="abf-hq-trail-edit" data-abf-action="quiz-back">换一个用途</button>' +
        '</div>' +
        '<div class="abf-hq-bubble">' +
          '<span class="abf-hq-avatar" aria-hidden="true">💡</span>' +
          '<div class="abf-hq-bubble-txt">' + esc(followup.question) + '</div>' +
        '</div>' +
        '<div class="abf-hq-followup-list">' +
          followup.options.map(function (p) {
            return (
              '<button type="button" class="abf-hq-opt abf-hq-opt-wide" data-abf-action="quiz-pref" data-id="' + esc(p.id) + '">' +
                '<span class="abf-hq-opt-ico" aria-hidden="true">' + p.icon + '</span>' +
                '<span class="abf-hq-opt-body">' +
                  '<span class="abf-hq-opt-title">' + esc(p.label) + '</span>' +
                  '<span class="abf-hq-opt-sub">' + esc(p.sub) + '</span>' +
                '</span>' +
                '<span class="abf-hq-opt-arrow" aria-hidden="true">›</span>' +
              '</button>'
            );
          }).join('') +
        '</div>' +
        '<div class="abf-hq-step2-foot">' +
          '<button type="button" class="abf-hq-link-btn" data-abf-action="quiz-back">← 返回上一步</button>' +
          '<button type="button" class="abf-hq-link-btn is-gold" data-abf-action="quiz-skip">跳过这步，直接看推荐 →</button>' +
        '</div>';
    } else {
      var res = resolveHumanQuizResult(state.quizUse || 'instant', state.quizPref || '');
      var primary = res.picks[0] || null;
      var alts = res.picks.slice(1);

      var trailChips = [];
      if (state.quizUse === 'instant') {
        trailChips.push('✨ 全站闭眼稳选');
      } else {
        if (chosenScene) trailChips.push(chosenScene.icon + ' ' + chosenScene.label);
        if (chosenSub) trailChips.push(chosenSub.icon + ' ' + chosenSub.label);
      }

      var primaryHtml = '';
      if (primary) {
        var p = primary.live;
        var priceNum = Number(p.price || 0);
        var isHigh = priceNum >= 500;
        var deliveryTxt = p.deliveryLabel || (p.deliveryType === 'topup' ? '充自己号' : (p.deliveryType === 'service' ? '配套服务' : '现成直登'));
        var warrantyTxt = p.warrantyBadge || (Number(p.warrantyDays) >= 30 ? '30天保' : (Number(p.warrantyDays) === 0 ? '无质保' : '见详情'));
        var stockTxt = primary.soldOut ? '暂时缺货' : (formatStockStatus(p) || '现货');
        var isNoWar = /无质保/.test(warrantyTxt) || Number(p.warrantyDays) === 0;

        primaryHtml =
          '<div class="abf-hq-best-card">' +
            '<div class="abf-hq-best-top">' +
              '<span class="abf-hq-best-badge">' + esc(primary.tag || '🏆 最适合你 · 首选') + '</span>' +
              '<span class="abf-hq-stock-pill ' + (primary.soldOut ? 'is-out' : 'is-ok') + '">' + esc(stockTxt) + '</span>' +
            '</div>' +
            '<div class="abf-hq-best-head">' +
              '<div class="abf-hq-best-name">' + esc(p.name) + '</div>' +
              '<div class="abf-hq-best-price abf-tabular">' + (priceNum > 0 ? ('¥' + esc(formatPriceNum(priceNum))) : '按需询价') + '</div>' +
            '</div>' +
            '<div class="abf-hq-best-meta">' +
              '<span class="abf-hq-meta-pill">' + esc(deliveryTxt) + '</span>' +
              '<span class="abf-hq-meta-pill ' + (isNoWar ? 'is-warn' : 'is-safe') + '">' + esc(warrantyTxt) + '</span>' +
              '<span class="abf-hq-meta-daily">' + esc(formatLiveDailyBadge(p)) + '</span>' +
            '</div>' +
            '<div class="abf-hq-explain">' +
              '<div class="abf-hq-explain-row">' +
                '<span class="abf-hq-explain-lbl">为什么推这款</span>' +
                '<span class="abf-hq-explain-val">' + esc(primary.why) + '</span>' +
              '</div>' +
              '<div class="abf-hq-explain-row is-caution">' +
                '<span class="abf-hq-explain-lbl">买前说清楚</span>' +
                '<span class="abf-hq-explain-val">' + esc(primary.caution) + '</span>' +
              '</div>' +
            '</div>' +
            '<button type="button" class="abf-hq-primary-cta" data-abf-action="quiz-open-live" data-live-id="' + esc(p.id) + '" data-slug="' + esc(p.slug || '') + '">' +
              (isHigh ? '查看详情 · 联系专属客服 →' : '就选这款 · 直接去看看 →') +
            '</button>' +
          '</div>';
      }

      var altsHtml = '';
      if (alts.length) {
        altsHtml =
          '<div class="abf-hq-alt-sec">' +
            '<div class="abf-hq-alt-title">也可以看看这 ' + alts.length + ' 个备选</div>' +
            '<div class="abf-hq-alt-list">' +
              alts.map(function (item) {
                var ap = item.live;
                var aPrice = Number(ap.price || 0);
                var aWar = ap.warrantyBadge || (Number(ap.warrantyDays) === 0 ? '无质保' : '见详情');
                var aNoWar = /无质保/.test(aWar) || Number(ap.warrantyDays) === 0;
                return (
                  '<div class="abf-hq-alt-card">' +
                    '<div class="abf-hq-alt-top">' +
                      '<span class="abf-hq-alt-tag">' + esc(item.altLabel || '💡 备选方案') + '</span>' +
                      '<span class="abf-hq-alt-price abf-tabular">' + (aPrice > 0 ? ('¥' + esc(formatPriceNum(aPrice))) : '询价') + '</span>' +
                    '</div>' +
                    '<div class="abf-hq-alt-name">' + esc(ap.name) + '</div>' +
                    '<div class="abf-hq-alt-why">' + esc(item.why) + '</div>' +
                    '<div class="abf-hq-alt-foot">' +
                      '<div class="abf-hq-alt-badges">' +
                        '<span class="abf-hq-meta-pill ' + (aNoWar ? 'is-warn' : 'is-safe') + '">' + esc(aWar) + '</span>' +
                        (aPrice >= 500 ? '<span class="abf-hq-meta-pill">专属客服对接</span>' : '') +
                      '</div>' +
                      '<button type="button" class="abf-hq-alt-btn" data-abf-action="quiz-open-live" data-live-id="' + esc(ap.id) + '" data-slug="' + esc(ap.slug || '') + '">去看看 →</button>' +
                    '</div>' +
                  '</div>'
                );
              }).join('') +
            '</div>' +
          '</div>';
      }

      body =
        '<div class="abf-quiz-result">' +
          '<div class="abf-hq-trail">' +
            trailChips.map(function (c) { return '<span class="abf-hq-trail-chip">' + esc(c) + '</span>'; }).join('') +
            '<button type="button" class="abf-hq-trail-edit" data-abf-action="quiz-reset">重选</button>' +
          '</div>' +
          '<div class="abf-hq-bubble is-done">' +
            '<span class="abf-hq-avatar" aria-hidden="true">🎯</span>' +
            '<div class="abf-hq-bubble-txt">' + esc(res.summary) + '</div>' +
          '</div>' +
          primaryHtml +
          altsHtml +
          '<div class="abf-hq-bottom-help">' +
            '<button type="button" class="abf-hq-help-btn" data-abf-action="quiz-reset">↻ 换个条件再测一次</button>' +
            '<button type="button" class="abf-hq-help-btn is-qq" data-abf-action="copy-qq">💬 拿不准？复制 QQ 群 1140169004 问客服</button>' +
          '</div>' +
        '</div>';
    }

    if (isModal) {
      return progressHtml + body;
    }

    return (
      '<section class="abf-quiz-card" aria-label="选品小助手 · 3秒测一测">' +
        progressHtml +
        body +
      '</section>'
    );
  }

  function renderLadderSection() {
    var allItems = state.data ? state.data.items : [];
    var brands = state.data ? state.data.brands : [];
    var brandMap = getBrandMap();
    var levelMap = getLevelMap();
    var filtered = getFilteredItems();

    var brandCounts = { all: allItems.length };
    allItems.forEach(function (it) {
      brandCounts[it.brand] = (brandCounts[it.brand] || 0) + 1;
    });

    var brandPills =
      '<button type="button" class="abf-brand-pill ' + (state.brand === 'all' ? 'active' : '') + '" data-abf-action="set-brand" data-brand="all">' +
        '<span>全部</span><span class="abf-brand-count abf-tabular">' + brandCounts.all + '</span>' +
      '</button>' +
      brands.map(function (b) {
        return (
          '<button type="button" class="abf-brand-pill ' + (state.brand === b.id ? 'active' : '') + '" data-abf-action="set-brand" data-brand="' + esc(b.id) + '">' +
            '<span class="abf-brand-dot" style="background:' + esc(b.color || '#2F74FF') + '"></span>' +
            '<span>' + esc(b.name) + '</span>' +
            '<span class="abf-brand-count abf-tabular">' + (brandCounts[b.id] || 0) + '</span>' +
          '</button>'
        );
      }).join('');

    var hasActiveFilter = state.brand !== 'all' || state.onlyStable || state.onlyCoding || state.onlyOwn;

    var filterBar =
      '<div class="abf-filter-panel">' +
        '<div class="abf-brand-rail">' + brandPills + '</div>' +
        '<div class="abf-toggle-row">' +
          '<div class="abf-toggles">' +
            '<button type="button" class="abf-toggle-chip ' + (state.onlyStable ? 'active' : '') + '" data-abf-action="toggle-filter" data-key="onlyStable">🛡️ 只看稳保(15-30天)</button>' +
            '<button type="button" class="abf-toggle-chip ' + (state.onlyCoding ? 'active' : '') + '" data-abf-action="toggle-filter" data-key="onlyCoding">💻 只看可写代码</button>' +
            '<button type="button" class="abf-toggle-chip ' + (state.onlyOwn ? 'active' : '') + '" data-abf-action="toggle-filter" data-key="onlyOwn">🔐 只看充自己号</button>' +
          '</div>' +
          '<div class="abf-result-meta abf-tabular">' +
            '<span>共 ' + filtered.length + ' 档</span>' +
            (hasActiveFilter ? '<button type="button" class="abf-reset-link" data-abf-action="reset-filters">重置</button>' : '') +
          '</div>' +
        '</div>' +
      '</div>';

    var groupsHtml = '';
    if (!filtered.length) {
      groupsHtml =
        '<div class="abf-empty">' +
          '<div class="abf-empty-title">当前筛选条件暂无匹配档位</div>' +
          '<div style="font-size:12px;margin-bottom:10px;">试着取消一两个开关，就能看到更多高性价比档位</div>' +
          '<button type="button" class="abf-mini-btn abf-mini-btn-primary" data-abf-action="reset-filters">重置全部筛选</button>' +
        '</div>';
    } else {
      var levels = (state.data && state.data.tierLevels && state.data.tierLevels.length)
        ? state.data.tierLevels
        : [1, 2, 3, 4].map(function (n) { return LEVEL_META_FALLBACK[n]; });

      groupsHtml = '<div class="abf-ladder-groups">' + levels.map(function (lv) {
        var list = filtered
          .filter(function (it) { return Number(it.tierLevel) === Number(lv.level); })
          .sort(function (a, b) {
            // L1 尝鲜入门优先按低价升序（月付低门槛 ¥40/¥56/¥59 排在前，避免 ¥118/年 误导）
            if (Number(lv.level) === 1) {
              var aYear = isYearlyItem(a) ? 1 : 0;
              var bYear = isYearlyItem(b) ? 1 : 0;
              if (aYear !== bYear) return aYear - bYear;
              return Number(a.price) - Number(b.price);
            }
            if (Boolean(b.recommend) !== Boolean(a.recommend)) return b.recommend ? 1 : -1;
            return Number(a.price) - Number(b.price);
          });
        if (!list.length) return '';

        var cardsHtml = list.map(function (item) {
          var brand = brandMap[item.brand] || { name: '', color: '#64748B' };
          var lvMeta = levelMap[item.tierLevel] || lv;
          var inCompare = state.compareIds.indexOf(item.id) !== -1;
          var ownCls = isOwnAccountItem(item) ? 'is-own' : '';
          var warCls = isStableItem(item) ? 'abf-tag-warranty-stable' : 'abf-tag-warranty-entry';
          var codCls = item.codingSupport ? 'abf-tag-coding-yes' : 'abf-tag-coding-no';
          var cleanName = String(item.name || '').replace(/\s*⭐\s*$/, '');
          var live = item._liveMatch || matchLiveProduct(item, state.apiProducts);
          var stockLabel = formatStockStatus(live);
          var stockTag = stockLabel ? '<span class="abf-official-pill">' + esc(stockLabel) + '</span>' : '';
          var unitSuffix = formatPriceSuffix(item);

          return (
            '<article class="abf-card ' + (inCompare ? 'is-compared' : '') + '" data-abf-action="open-detail" data-id="' + esc(item.id) + '" role="button" tabindex="0">' +
              '<div class="abf-card-strip" style="background:' + esc(lvMeta.color) + '"></div>' +
              '<div class="abf-card-body">' +
                '<div class="abf-card-top">' +
                  '<div class="abf-card-id-col">' +
                    '<div class="abf-card-title-line">' +
                      '<span class="abf-tier-chip" style="background:' + esc(lvMeta.color) + '">' + esc(lvMeta.code) + '</span>' +
                      '<span class="abf-card-name">' + esc(cleanName) + '</span>' +
                      (item.recommend ? '<span class="abf-star-tag">⭐ 热门</span>' : '') +
                    '</div>' +
                    '<div class="abf-official-line">' +
                      '<span class="abf-brand-label" style="color:' + esc(brand.color) + '">' + esc(brand.name) + '</span>' +
                      '<span class="abf-official-pill">' + esc(item.officialTier) + '</span>' +
                      stockTag +
                    '</div>' +
                  '</div>' +
                  '<div class="abf-card-price-col abf-tabular">' +
                    '<div class="abf-price-main"><span class="abf-price-yen">¥</span>' + esc(formatPriceNum(item.price)) + (unitSuffix ? '<span class="abf-price-unit">' + esc(unitSuffix) + '</span>' : '') + '</div>' +
                    '<div class="abf-price-daily">' + esc(formatDailyText(item)) + '</div>' +
                  '</div>' +
                '</div>' +
                '<div class="abf-card-oneliner">' + esc(item.oneLiner) + '</div>' +
                '<div class="abf-card-footer">' +
                  '<div class="abf-tags-3">' +
                    '<span class="abf-tag abf-tag-delivery ' + ownCls + '">' + esc(item.delivery) + '</span>' +
                    '<span class="abf-tag ' + warCls + '">' + esc(shortenWarranty(item.warranty)) + '</span>' +
                    '<span class="abf-tag ' + codCls + '">' + esc(item.codingTag) + '</span>' +
                  '</div>' +
                  '<button type="button" class="abf-pk-chip ' + (inCompare ? 'active' : '') + '" data-abf-action="toggle-compare" data-id="' + esc(item.id) + '" aria-label="加入对比">' +
                    (inCompare ? '✓ PK' : '+ PK') +
                  '</button>' +
                '</div>' +
              '</div>' +
            '</article>'
          );
        }).join('');

        return (
          '<div class="abf-tier-group" data-level="' + lv.level + '">' +
            '<div class="abf-group-head">' +
              '<div class="abf-group-left">' +
                '<span class="abf-level-pill" style="background:' + esc(lv.color) + '">' + esc(lv.code) + ' ' + esc(lv.label) + '</span>' +
                '<span class="abf-group-cup">' + esc(lv.cup) + '</span>' +
                (Number(lv.level) === 2 ? '<span class="abf-group-rec">最推荐</span>' : '') +
                '<span class="abf-group-tagline">' + esc(lv.tagline) + '</span>' +
              '</div>' +
              '<span class="abf-group-count abf-tabular">' + list.length + ' 款</span>' +
            '</div>' +
            '<div class="abf-card-grid">' + cardsHtml + '</div>' +
          '</div>'
        );
      }).join('') + '</div>';
    }

    return (
      '<section class="abf-section abf-section-plain" aria-label="价格档位天梯">' +
        '<div class="abf-sec-head abf-sec-head-plain">' +
          '<div class="abf-sec-title-wrap">' +
            '<span class="abf-sec-dot"></span>' +
            '<h2 class="abf-sec-title">一眼看懂 · 价格档位天梯</h2>' +
          '</div>' +
          '<span class="abf-sec-hint">点卡片看上下档差价</span>' +
        '</div>' +
        filterBar +
        '<div style="height:10px"></div>' +
        groupsHtml +
      '</section>'
    );
  }

  function renderThermoSection() {
    var items = getAllEffectiveItems();
    if (!items.length) return '';
    var item = findItem(state.thermoItemId) || items.filter(function (i) { return i.recommend; })[0] || items[0];
    state.thermoItemId = item.id;

    var daily = getDailyCost(item);
    var hours = state.hoursPerDay;
    var hourly = daily / Math.max(0.5, hours);
    var officialCny = Number(item.officialCny || 0);
    var unit = getPeriodUnit(item);
    var hasSavings = officialCny > 0 && Number(item.price) < officialCny;
    var saveYuan = hasSavings ? Math.round(officialCny - Number(item.price)) : 0;
    var savePct = hasSavings ? Math.round((saveYuan / officialCny) * 100) : 0;

    var heatPct = hasSavings
      ? Math.max(22, Math.min(96, savePct + 12))
      : Math.max(35, Math.min(88, Math.round(92 - Math.min(60, hourly * 14))));

    var hourlyRank = hourly <= 0.5
      ? '🏆 打工回本王'
      : (hourly <= 1.5 ? '🔥 超值效率档' : (hourly <= 4 ? '⚡ 高效生产力' : '💎 专业满血档'));

    var optionsHtml = items.map(function (it) {
      return '<option value="' + esc(it.id) + '" ' + (it.id === item.id ? 'selected' : '') + '>' +
        esc(it.name) + '（¥' + esc(formatPriceNum(it.price)) + '/' + getPeriodUnit(it) + '）</option>';
    }).join('');

    var compareBox = hasSavings
      ? (
        '<div class="abf-thermo-label">对比官方参考（¥' + esc(officialCny) + '/' + unit + '）</div>' +
        '<div class="abf-thermo-val is-green abf-tabular">省 ¥' + saveYuan + ' <span style="font-size:12px;">(-' + savePct + '%)</span></div>' +
        '<div class="abf-thermo-fun">每' + unit + '立省 ' + savePct + '% 预算</div>'
      )
      : (
        '<div class="abf-thermo-label">对比官方参考（' + (officialCny > 0 ? '¥' + esc(officialCny) + '/' + unit : esc(item.officialTier)) + '）</div>' +
        '<div class="abf-thermo-val is-blue">免海外卡 · 免折腾直用</div>' +
        '<div class="abf-thermo-fun">省去外币卡与风控折腾成本</div>'
      );

    return (
      '<section class="abf-thermo-wrap" id="abf-thermo-section" aria-label="AI回本省钱温度计">' +
        '<div class="abf-thermo-head">' +
          '<div class="abf-thermo-title"><span>🌡️</span><span>AI 回本 / 省钱温度计</span></div>' +
          '<select class="abf-thermo-select" data-abf-action="thermo-select" aria-label="选择要测算的档位">' +
            optionsHtml +
          '</select>' +
        '</div>' +
        '<div class="abf-thermo-metrics">' +
          '<div class="abf-thermo-box">' +
            '<div class="abf-thermo-label">折合每日成本</div>' +
            '<div class="abf-thermo-val abf-tabular">¥' + (daily < 1 ? daily.toFixed(2) : daily.toFixed(1)) + '<span style="font-size:12px;font-weight:600;color:#CBD5E1;">/天</span></div>' +
            '<div class="abf-thermo-fun">' + esc(getFunAnalogy(daily, item.funCompare)) + '</div>' +
          '</div>' +
          '<div class="abf-thermo-box">' + compareBox + '</div>' +
        '</div>' +
        '<div class="abf-gauge-block">' +
          '<div class="abf-gauge-top">' +
            '<span>' + (hasSavings ? '省钱热度指数' : '省心直用指数') + ' · ' + esc(hourlyRank) + '</span>' +
            '<span class="abf-gauge-pct abf-tabular">' + heatPct + '°C</span>' +
          '</div>' +
          '<div class="abf-gauge-track">' +
            '<div class="abf-gauge-fill" style="width:' + heatPct + '%"></div>' +
          '</div>' +
        '</div>' +
        '<div class="abf-slider-row">' +
          '<div class="abf-slider-head">' +
            '<span>我每天大概用 AI：<strong class="abf-slider-highlight abf-tabular">' + hours + ' 小时</strong></span>' +
            '<span style="font-size:11.5px;color:#9FB0C8;">拖动滑块实时算账</span>' +
          '</div>' +
          '<input type="range" class="abf-range" min="0.5" max="8" step="0.5" value="' + hours + '" data-abf-action="thermo-hours" aria-label="每天使用AI小时数" />' +
        '</div>' +
        '<div class="abf-thermo-foot">' +
          '<div class="abf-hourly-pill abf-tabular">⏱️ 每小时 AI 成本仅 <strong>¥' + hourly.toFixed(2) + '</strong></div>' +
          '<button type="button" class="abf-share-btn" data-abf-action="copy-thermo">📋 复制趣味战绩文案</button>' +
        '</div>' +
      '</section>'
    );
  }

  function renderFlipSection() {
    var cards = (state.data && state.data.flipCards && state.data.flipCards.length)
      ? state.data.flipCards
      : [
          { id: 'delivery', front: '现成号 vs 充自己号', badge: '交付区别', back: '现成号=给你新号直接登，便宜；充自己号=留聊天记录，更稳。' },
          { id: 'warranty', front: '仅首登 vs 保30天', badge: '质保区别', back: '仅首登=只包登上去，便宜试水；保15/30天=期内掉订包补，省心。' },
          { id: 'coding', front: '纯聊天 vs 可写代码', badge: '功能区别', back: '日常问答选普通档就行；要用 Codex / 反重力写代码，认准绿色编程标。' }
        ];

    return (
      '<section class="abf-section abf-section-plain" aria-label="买前不踩坑3张翻牌卡">' +
        '<div class="abf-sec-head abf-sec-head-plain">' +
          '<div class="abf-sec-title-wrap">' +
            '<span class="abf-sec-dot" style="background:var(--abf-blue)"></span>' +
            '<h2 class="abf-sec-title">买前不踩坑 · 3 张秒懂翻牌卡</h2>' +
          '</div>' +
          '<span class="abf-sec-hint">点卡片 3D 翻面看大白话</span>' +
        '</div>' +
        '<div class="abf-flip-grid">' +
          cards.slice(0, 3).map(function (c) {
            var flipped = Boolean(state.flipped[c.id]);
            var icon = FLIP_ICONS[c.id] || '💡';
            return (
              '<button type="button" class="abf-flip-card ' + (flipped ? 'is-flipped' : '') + '" data-abf-action="flip-card" data-id="' + esc(c.id) + '" aria-pressed="' + (flipped ? 'true' : 'false') + '">' +
                '<div class="abf-flip-inner">' +
                  '<div class="abf-flip-face abf-flip-front">' +
                    '<span class="abf-flip-badge">' + esc(c.badge || '行话速懂') + '</span>' +
                    '<div class="abf-flip-icon">' + icon + '</div>' +
                    '<div class="abf-flip-title">' + esc(c.front) + '</div>' +
                    '<div class="abf-flip-cue">点我翻面 ↻</div>' +
                  '</div>' +
                  '<div class="abf-flip-face abf-flip-back">' +
                    '<div class="abf-flip-back-top"><span>' + esc(c.badge || '秒懂结论') + '</span><span>✓</span></div>' +
                    '<div class="abf-flip-back-text">' + esc(c.back) + '</div>' +
                    '<div class="abf-flip-back-cue">点击翻回 ↺</div>' +
                  '</div>' +
                '</div>' +
              '</button>'
            );
          }).join('') +
        '</div>' +
      '</section>'
    );
  }

  /* 紧凑嵌入模式（主站 #marketBeginnerMount）：不挤占首屏，点开即玩 */
  function renderEmbeddedShell() {
    var tab = state.embedTab;
    var tabDefs = [
      { id: 'quiz', label: '🎯 3秒测档' },
      { id: 'ladder', label: '📶 档位天梯' },
      { id: 'flip', label: '🃏 3张避坑卡' },
      { id: 'thermo', label: '🌡️ 回本算账' }
    ];

    var panelHtml = '';
    if (tab === 'quiz') panelHtml = renderQuizInner(false);
    else if (tab === 'ladder') panelHtml = renderLadderSection();
    else if (tab === 'flip') panelHtml = renderFlipSection();
    else if (tab === 'thermo') panelHtml = renderThermoSection();

    return (
      '<div class="abf-embed-shell">' +
        '<div class="abf-embed-bar">' +
          '<div class="abf-embed-lead">' +
            '<span class="abf-embed-badge">小白3秒懂</span>' +
            '<span class="abf-embed-title">不知道买哪档？点一下秒匹配</span>' +
          '</div>' +
          (tab !== 'none'
            ? '<button type="button" class="abf-embed-toggle" data-abf-action="embed-tab" data-tab="none">收起 ▲</button>'
            : '<button type="button" class="abf-embed-toggle" data-abf-action="open-compare">⚔️ PK' + (state.compareIds.length ? '(' + state.compareIds.length + ')' : '') + '</button>') +
        '</div>' +
        '<div class="abf-embed-tabs">' +
          tabDefs.map(function (t) {
            return '<button type="button" class="abf-embed-tab ' + (tab === t.id ? 'active' : '') + '" data-abf-action="embed-tab" data-tab="' + t.id + '">' + t.label + '</button>';
          }).join('') +
          '<button type="button" class="abf-embed-tab" data-abf-action="open-compare">⚔️ 档位PK' + (state.compareIds.length ? ' (' + state.compareIds.length + ')' : '') + '</button>' +
        '</div>' +
        (panelHtml ? '<div class="abf-embed-body">' + panelHtml + '</div>' : '') +
      '</div>'
    );
  }

  function renderCompareDock() {
    if (!els.dock) {
      els.dock = document.createElement('div');
      els.dock.className = 'abf-compare-dock';
      els.dock.addEventListener('click', handleEvent);
      document.body.appendChild(els.dock);
    }

    var selected = state.compareIds.map(findItem).filter(Boolean);
    if (!selected.length) {
      els.dock.classList.remove('is-visible');
      els.dock.innerHTML = '';
      return;
    }

    els.dock.classList.add('is-visible');
    els.dock.innerHTML =
      '<div class="abf-dock-chips">' +
        selected.map(function (it) {
          return (
            '<span class="abf-dock-chip">' +
              '<span>' + esc(String(it.name || '').replace(/\s*⭐\s*$/, '')) + ' ' + esc(formatPriceWithUnit(it)) + '</span>' +
              '<button type="button" class="abf-dock-chip-rm" data-abf-action="toggle-compare" data-id="' + esc(it.id) + '" aria-label="移除">×</button>' +
            '</span>'
          );
        }).join('') +
      '</div>' +
      '<div class="abf-dock-actions">' +
        '<button type="button" class="abf-dock-clear" data-abf-action="clear-compare">清空</button>' +
        '<button type="button" class="abf-dock-go" data-abf-action="open-compare">⚔️ 一键 PK (' + selected.length + '/3)</button>' +
      '</div>';
  }

  function ensureModalBackdrop() {
    if (!els.modalBackdrop) {
      els.modalBackdrop = document.createElement('div');
      els.modalBackdrop.className = 'abf-modal-backdrop';
      els.modalBackdrop.addEventListener('click', function (e) {
        if (e.target === els.modalBackdrop) {
          closeModal();
          return;
        }
        handleEvent(e);
      });
      document.body.appendChild(els.modalBackdrop);
    }
    return els.modalBackdrop;
  }

  function renderModal() {
    var backdrop = ensureModalBackdrop();
    if (!state.activeModal) {
      backdrop.classList.remove('is-open');
      backdrop.innerHTML = '';
      return;
    }

    var title = '';
    var bodyHtml = '';

    if (state.activeModal === 'detail') {
      var item = findItem(state.detailItemId);
      if (!item) {
        closeModal();
        return;
      }
      var levelMap = getLevelMap();
      var lv = levelMap[item.tierLevel] || LEVEL_META_FALLBACK[item.tierLevel] || LEVEL_META_FALLBACK[2];
      var diffs = getAdjacentDiff(item);
      var inPk = state.compareIds.indexOf(item.id) !== -1;

      title = '档位速查 · 差价与边界';
      bodyHtml =
        '<div class="abf-detail-hero">' +
          '<div style="min-width:0;">' +
            '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
              '<span class="abf-tier-chip" style="background:' + esc(lv.color) + '">' + esc(lv.code) + ' ' + esc(lv.label) + '（' + esc(lv.cup) + '）</span>' +
              '<span style="font-size:11px;color:#CBD5E1;">' + esc(item.officialTier) + '</span>' +
            '</div>' +
            '<div class="abf-detail-name">' + esc(item.name) + '</div>' +
            '<div class="abf-detail-one">' + esc(item.oneLiner) + '</div>' +
          '</div>' +
          '<div class="abf-detail-price abf-tabular">' +
            '<div class="abf-detail-price-num">' + esc(formatPriceWithUnit(item)) + '</div>' +
            '<div class="abf-detail-price-sub">' + esc(formatDailyText(item)) + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="abf-tags-3">' +
          '<span class="abf-tag abf-tag-delivery ' + (isOwnAccountItem(item) ? 'is-own' : '') + '">交付：' + esc(item.delivery) + '</span>' +
          '<span class="abf-tag ' + (isStableItem(item) ? 'abf-tag-warranty-stable' : 'abf-tag-warranty-entry') + '">质保：' + esc(item.warranty) + '</span>' +
          '<span class="abf-tag ' + (item.codingSupport ? 'abf-tag-coding-yes' : 'abf-tag-coding-no') + '">' + esc(item.codingTag) + '</span>' +
        '</div>' +
        '<div class="abf-diff-box">' +
          '<div class="abf-box-label">🔍 这档跟上一档 / 下一档差在哪？</div>' +
          diffs.map(function (d) {
            return (
              '<div class="abf-diff-item">' +
                '<span class="abf-diff-arrow ' + (d.dir === 'down' ? 'is-down' : 'is-up') + '">' + esc(d.tag) + '</span>' +
                '<span>' + esc(d.text) + '</span>' +
              '</div>'
            );
          }).join('') +
        '</div>' +
        '<div class="abf-redline-box">' +
          '<div class="abf-redline-title">⚠️ 质保与使用红线（买前看清）</div>' +
          '<div class="abf-redline-text">' + esc(humanizeBoundary(item.boundary || (item.warranty + '；' + item.codingTag))) + '</div>' +
        '</div>' +
        '<div class="abf-detail-actions">' +
          '<button type="button" class="abf-btn-lg abf-btn-gold abf-btn-full" data-abf-action="buy-now" data-id="' + esc(item.id) + '">🛒 立即买这档</button>' +
          '<button type="button" class="abf-btn-lg abf-btn-navy" data-abf-action="toggle-compare" data-id="' + esc(item.id) + '">' + (inPk ? '✓ 已在对比 (' + state.compareIds.length + '/3)' : '⚖️ 加入对比 (' + state.compareIds.length + '/3)') + '</button>' +
          '<button type="button" class="abf-btn-lg abf-btn-outline" data-abf-action="jump-thermo" data-id="' + esc(item.id) + '">🌡️ 算回本温度计</button>' +
        '</div>' +
        '<div style="display:flex;justify-content:flex-end;">' +
          '<button type="button" class="abf-mini-btn" data-abf-action="copy-quote" data-id="' + esc(item.id) + '">📋 复制介绍</button>' +
        '</div>';
    } else if (state.activeModal === 'picker') {
      title = '选品小助手 · 帮你挑最值那款';
      bodyHtml = renderQuizInner(true);
    } else if (state.activeModal === 'compare') {
      var list = state.compareIds.map(findItem).filter(Boolean);
      var levelMap2 = getLevelMap();
      var minPrice = list.length ? Math.min.apply(null, list.map(function (i) { return Number(i.price); })) : 0;

      title = '多档位横排 PK（' + list.length + '/3）';
      if (list.length < 2) {
        bodyHtml =
          '<div class="abf-empty">' +
            '<div class="abf-empty-title">再选 1 档就能同屏 PK</div>' +
            '<div style="font-size:12px;margin-bottom:10px;">在天梯卡片右下角点「+ PK」，最多可同时对比 3 个档位</div>' +
            '<button type="button" class="abf-mini-btn abf-mini-btn-primary" data-abf-action="autofill-compare">一键填入热门 3 档对比</button>' +
          '</div>';
      } else {
        bodyHtml =
          '<div class="abf-pk-table-wrap">' +
            '<table class="abf-pk-table">' +
              '<thead><tr>' +
                '<th class="abf-pk-label-col">对比项</th>' +
                list.map(function (it) {
                  var lv = levelMap2[it.tierLevel] || LEVEL_META_FALLBACK[it.tierLevel] || LEVEL_META_FALLBACK[2];
                  return (
                    '<th class="abf-pk-th">' +
                      '<span class="abf-tier-chip" style="background:' + esc(lv.color) + '">' + esc(lv.code) + ' ' + esc(lv.cup) + '</span>' +
                      '<div class="abf-pk-th-name">' + esc(String(it.name || '').replace(/\s*⭐\s*$/, '')) + '</div>' +
                      '<button type="button" class="abf-pk-th-rm" data-abf-action="toggle-compare" data-id="' + esc(it.id) + '" aria-label="移出对比">×</button>' +
                    '</th>'
                  );
                }).join('') +
              '</tr></thead>' +
              '<tbody>' +
                '<tr><td class="abf-pk-label-col">售价</td>' +
                  list.map(function (it) {
                    var isLowest = Number(it.price) === minPrice;
                    return '<td class="abf-tabular"><div class="abf-pk-price">' + esc(formatPriceWithUnit(it)) + '</div>' +
                      (isLowest ? '<span class="abf-pk-best">价格最低</span>' : '') + '</td>';
                  }).join('') +
                '</tr>' +
                '<tr><td class="abf-pk-label-col">每天成本</td>' +
                  list.map(function (it) {
                    return '<td class="abf-tabular">' + esc(formatDailyText(it)) + '<div style="font-size:10.5px;color:#64748B;margin-top:2px;">' + esc(it.officialTier) + '</div></td>';
                  }).join('') +
                '</tr>' +
                '<tr><td class="abf-pk-label-col">交付方式</td>' +
                  list.map(function (it) {
                    return '<td><span class="abf-tag abf-tag-delivery ' + (isOwnAccountItem(it) ? 'is-own' : '') + '">' + esc(it.delivery) + '</span></td>';
                  }).join('') +
                '</tr>' +
                '<tr><td class="abf-pk-label-col">质保边界</td>' +
                  list.map(function (it) {
                    return '<td><span class="abf-tag ' + (isStableItem(it) ? 'abf-tag-warranty-stable' : 'abf-tag-warranty-entry') + '">' + esc(it.warranty) + '</span></td>';
                  }).join('') +
                '</tr>' +
                '<tr><td class="abf-pk-label-col">编程支持</td>' +
                  list.map(function (it) {
                    return '<td><span class="abf-tag ' + (it.codingSupport ? 'abf-tag-coding-yes' : 'abf-tag-coding-no') + '">' + (it.codingSupport ? '✅ ' : '— ') + esc(it.codingTag) + '</span></td>';
                  }).join('') +
                '</tr>' +
                '<tr><td class="abf-pk-label-col">一句话定位</td>' +
                  list.map(function (it) {
                    return '<td style="font-weight:600;color:#1E293B;">' + esc(it.oneLiner) + '</td>';
                  }).join('') +
                '</tr>' +
                '<tr><td class="abf-pk-label-col">边界差异</td>' +
                  list.map(function (it) {
                    return '<td class="abf-pk-boundary">' + esc(compactBoundaryForPK(it.boundary || '无额外限制')) + '</td>';
                  }).join('') +
                '</tr>' +
              '</tbody>' +
            '</table>' +
          '</div>' +
          '<div class="abf-detail-actions">' +
            '<button type="button" class="abf-btn-lg abf-btn-gold" data-abf-action="copy-compare">📋 复制对比清单</button>' +
            '<button type="button" class="abf-btn-lg abf-btn-outline" data-abf-action="clear-compare">清空重选</button>' +
          '</div>';
      }
    }

    backdrop.classList.add('is-open');
    if (document.body) {
      document.body.dataset.abfPrevOverflow = document.body.style.overflow || '';
      document.body.style.overflow = 'hidden';
    }
    backdrop.innerHTML =
      '<div class="abf-modal-sheet abf-modal-' + esc(state.activeModal) + '" role="dialog" aria-modal="true">' +
        '<div class="abf-modal-handle"></div>' +
        '<div class="abf-modal-head">' +
          '<h3 class="abf-modal-title">' + esc(title) + '</h3>' +
          '<button type="button" class="abf-modal-close" data-abf-action="close-modal" aria-label="关闭">×</button>' +
        '</div>' +
        '<div class="abf-modal-body">' + bodyHtml + '</div>' +
      '</div>';
    var modalBodyEl = backdrop.querySelector('.abf-modal-body');
    if (modalBodyEl) modalBodyEl.scrollTop = 0;
  }

  function renderAll() {
    if (!els.root || !state.data) return;
    if (state.mode === 'embedded') {
      els.root.classList.add('is-embedded');
      els.root.innerHTML = renderEmbeddedShell();
    } else {
      els.root.classList.remove('is-embedded');
      els.root.innerHTML =
        renderHero() +
        '<div class="abf-container">' +
          renderQuizInner(false) +
          renderLadderSection() +
          renderThermoSection() +
          renderFlipSection() +
        '</div>';
    }

    renderCompareDock();
    if (state.activeModal) {
      renderModal();
    }
  }

  /* ==================== 交互事件统一代理 ==================== */
  function closeModal() {
    state.activeModal = null;
    if (document.body) {
      document.body.style.overflow = document.body.dataset.abfPrevOverflow || '';
      delete document.body.dataset.abfPrevOverflow;
    }
    if (els.modalBackdrop) {
      els.modalBackdrop.classList.remove('is-open');
      els.modalBackdrop.innerHTML = '';
    }
  }

  function toggleCompare(id) {
    var idx = state.compareIds.indexOf(id);
    if (idx !== -1) {
      state.compareIds.splice(idx, 1);
      showToast('已移出 PK 对比栏');
    } else {
      if (state.compareIds.length >= 3) {
        showToast('最多同时对比 3 个档位，请先移除 1 个');
        return;
      }
      state.compareIds.push(id);
      showToast('已加入 PK 对比（' + state.compareIds.length + '/3）');
    }
    renderAll();
  }

  function autofillCompare() {
    if (!state.data || !state.data.items.length) return;
    var items = state.data.items;
    var picks = [];
    [1, 2, 3].forEach(function (lv) {
      var found = items.filter(function (i) { return i.tierLevel === lv && i.recommend; })[0]
        || items.filter(function (i) { return i.tierLevel === lv; })[0];
      if (found && picks.indexOf(found.id) === -1) picks.push(found.id);
    });
    for (var i = 0; i < items.length && picks.length < 3; i++) {
      if (picks.indexOf(items[i].id) === -1) picks.push(items[i].id);
    }
    state.compareIds = picks.slice(0, 3);
  }

  function handleEvent(e) {
    var target = e.target.closest('[data-abf-action]');
    if (!target) return;

    var action = target.getAttribute('data-abf-action');
    var id = target.getAttribute('data-id') || '';

    if (action === 'toggle-compare') {
      e.stopPropagation();
      toggleCompare(id);
      return;
    }

    switch (action) {
      case 'embed-tab': {
        var nextTab = target.getAttribute('data-tab') || 'none';
        state.embedTab = (state.embedTab === nextTab) ? 'none' : nextTab;
        renderAll();
        break;
      }

      case 'set-brand':
        state.brand = target.getAttribute('data-brand') || 'all';
        renderAll();
        break;

      case 'toggle-filter': {
        var key = target.getAttribute('data-key');
        if (key === 'onlyStable' || key === 'onlyCoding' || key === 'onlyOwn') {
          state[key] = !state[key];
          renderAll();
        }
        break;
      }

      case 'reset-filters':
        state.brand = 'all';
        state.onlyStable = false;
        state.onlyCoding = false;
        state.onlyOwn = false;
        renderAll();
        break;

      case 'open-detail': {
        var detailItem = findItem(id);
        if (detailItem && state.options && state.options.directSelect && invokeHostSelect(detailItem)) {
          return;
        }
        state.detailItemId = id;
        state.activeModal = 'detail';
        renderModal();
        break;
      }

      case 'buy-now':
      case 'host-select': {
        handleBuyNow(findItem(id));
        break;
      }

      case 'close-modal':
        closeModal();
        break;

      case 'open-picker':
        state.activeModal = 'picker';
        renderModal();
        break;

      case 'open-compare':
        if (state.compareIds.length < 2) {
          autofillCompare();
          renderAll();
        }
        state.activeModal = 'compare';
        renderModal();
        break;

      case 'autofill-compare':
        autofillCompare();
        renderAll();
        renderModal();
        break;

      case 'clear-compare':
        state.compareIds = [];
        if (state.activeModal === 'compare') closeModal();
        renderAll();
        showToast('已清空对比栏');
        break;

      case 'quiz-use':
        state.quizUse = id;
        state.quizPref = '';
        state.quizStep = 2;
        state.quizShift = 0;
        renderAll();
        break;

      case 'quiz-pref':
        state.quizPref = id;
        state.quizStep = 3;
        state.quizShift = 0;
        renderAll();
        break;

      case 'quiz-skip': {
        var fup = HUMAN_QUIZ_FOLLOWUPS[state.quizUse];
        state.quizPref = (fup && fup.options && fup.options[0]) ? fup.options[0].id : '';
        state.quizStep = 3;
        state.quizShift = 0;
        renderAll();
        break;
      }

      case 'quiz-instant':
        state.quizUse = 'instant';
        state.quizPref = 'instant';
        state.quizStep = 3;
        state.quizShift = 0;
        renderAll();
        break;

      case 'quiz-open-live': {
        var liveId = target.getAttribute('data-live-id') || '';
        var liveSlug = target.getAttribute('data-slug') || '';
        var liveProd = findLiveProductById(liveId) || findLiveProductBySlug(liveSlug);
        closeModal();
        var cb = state.options && (state.options.onSelectProduct || state.options.onSelect);
        if (typeof cb === 'function' && liveProd) {
          cb(liveProd, liveProd);
        } else if (liveId) {
          var fallbackItem = findItem(liveId);
          if (fallbackItem) {
            handleBuyNow(fallbackItem);
          } else {
            showToast('已选定商品，请在主列表点开查看');
          }
        }
        break;
      }

      case 'copy-qq': {
        copyToClipboard('1140169004', function (ok) {
          showToast(ok ? '✅ 已复制官方 QQ 群号 1140169004，去 QQ 搜群咨询客服' : '官方 QQ 群号：1140169004');
        });
        break;
      }

      case 'quiz-back':
        state.quizStep = 1;
        state.quizShift = 0;
        renderAll();
        break;

      case 'quiz-shift': {
        var delta = Number(target.getAttribute('data-delta') || 0);
        state.quizShift += delta;
        renderAll();
        break;
      }

      case 'quiz-reset':
        state.quizStep = 1;
        state.quizUse = '';
        state.quizPref = '';
        state.quizShift = 0;
        renderAll();
        break;

      case 'flip-card':
        state.flipped[id] = !state.flipped[id];
        renderAll();
        break;

      case 'copy-quote': {
        var quoteItem = findItem(id);
        if (!quoteItem) return;
        copyToClipboard(buildCustomerQuote(quoteItem), function (ok) {
          showToast(ok ? '✅ 已复制档位介绍，可发给朋友或客服' : '复制失败，请手动复制');
        });
        break;
      }

      case 'copy-thermo': {
        var thermoItem = findItem(state.thermoItemId);
        if (!thermoItem) return;
        copyToClipboard(buildThermoShareText(thermoItem, state.hoursPerDay), function (ok) {
          showToast(ok ? '🎉 已复制趣味战绩文案，快去发朋友圈/群里晒吧' : '复制失败，请手动复制');
        });
        break;
      }

      case 'copy-compare': {
        var cmpItems = state.compareIds.map(findItem).filter(Boolean);
        if (!cmpItems.length) return;
        copyToClipboard(buildCompareCopyText(cmpItems), function (ok) {
          showToast(ok ? '✅ 已复制对比清单，可直接发客户/朋友' : '复制失败，请手动复制');
        });
        break;
      }

      case 'jump-thermo': {
        state.thermoItemId = id;
        closeModal();
        if (state.mode === 'embedded') {
          state.embedTab = 'thermo';
        }
        renderAll();
        var sec = els.root ? els.root.querySelector('#abf-thermo-section') : null;
        if (sec && typeof sec.scrollIntoView === 'function') {
          sec.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        showToast('已载入回本温度计');
        break;
      }
    }
  }

  function handleInputChange(e) {
    var target = e.target;
    if (!target || !target.getAttribute) return;
    var action = target.getAttribute('data-abf-action');
    if (action === 'thermo-select') {
      state.thermoItemId = target.value;
      renderAll();
    } else if (action === 'thermo-hours') {
      state.hoursPerDay = Number(target.value) || 2;
      var thermoSec = els.root ? els.root.querySelector('#abf-thermo-section') : null;
      if (thermoSec) {
        var item = findItem(state.thermoItemId);
        if (item) {
          var daily = getDailyCost(item);
          var hourly = daily / Math.max(0.5, state.hoursPerDay);
          var strong = thermoSec.querySelector('.abf-slider-highlight');
          var pill = thermoSec.querySelector('.abf-hourly-pill');
          if (strong) strong.textContent = state.hoursPerDay + ' 小时';
          if (pill) pill.innerHTML = '⏱️ 每小时 AI 成本仅 <strong>¥' + hourly.toFixed(2) + '</strong>';
        }
      }
    }
  }

  function handleKeydown(e) {
    if (e.key === 'Escape' && state.activeModal) {
      closeModal();
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.classList && e.target.classList.contains('abf-card')) {
      e.preventDefault();
      var cardId = e.target.getAttribute('data-id');
      if (cardId) {
        state.detailItemId = cardId;
        state.activeModal = 'detail';
        renderModal();
      }
    }
  }

  /* ==================== 数据加载（兼容 HTTP 与 file:// 零报错） ==================== */
  function loadData(options) {
    if (options && options.data) {
      return Promise.resolve(normalizeData(options.data));
    }

    var inlineFallback = global.__AIBUFF_TIER_DATA__ ? normalizeData(global.__AIBUFF_TIER_DATA__) : null;
    var isFileProtocol = global.location && global.location.protocol === 'file:';

    if (isFileProtocol && inlineFallback) {
      return Promise.resolve(inlineFallback);
    }

    var url = (options && options.dataUrl) || './tier_guide_data.json';
    if (typeof fetch === 'function') {
      return fetch(url, { cache: 'no-cache' })
        .then(function (resp) {
          if (!resp.ok) throw new Error('HTTP ' + resp.status);
          return resp.json();
        })
        .then(function (json) {
          return normalizeData(json);
        })
        .catch(function () {
          return inlineFallback || normalizeData({});
        });
    }

    return Promise.resolve(inlineFallback || normalizeData({}));
  }

  function loadApiProducts(options) {
    if (options && Array.isArray(options.apiProducts)) {
      return Promise.resolve(options.apiProducts);
    }
    var isFileProtocol = global.location && global.location.protocol === 'file:';
    if (options && options.apiUrl && !isFileProtocol && typeof fetch === 'function') {
      return fetch(options.apiUrl, { cache: 'no-cache' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) { return j && Array.isArray(j.items) ? j.items : []; })
        .catch(function () { return []; });
    }
    return Promise.resolve([]);
  }

  /* ==================== 公开全局 API ==================== */
  var AIBuffFunWidgets = {
    mount: function (container, options) {
      var host = typeof container === 'string' ? document.querySelector(container) : container;
      if (!host) {
        return Promise.reject(new Error('AIBuffFunWidgets.mount: container not found'));
      }
      state.container = host;
      state.options = options || {};
      state.mode = state.options.mode === 'embedded' ? 'embedded' : 'full';
      state.embedTab = state.options.defaultEmbedTab || 'none';
      if (state.options.defaultBrand) {
        state.brand = state.options.defaultBrand;
      }

      if (!els.root) {
        els.root = document.createElement('div');
        els.root.className = 'abf-root';
        els.root.addEventListener('click', handleEvent);
        els.root.addEventListener('input', handleInputChange);
        els.root.addEventListener('change', handleInputChange);
        document.addEventListener('keydown', handleKeydown);
      }

      host.innerHTML = '';
      host.appendChild(els.root);

      return Promise.all([loadData(state.options), loadApiProducts(state.options)]).then(function (pair) {
        var data = pair[0];
        var apiItems = pair[1];
        state.data = data;
        state.apiProducts = apiItems;
        if (!state.thermoItemId && data.items.length) {
          var rec = data.items.filter(function (i) { return i.recommend; })[0];
          state.thermoItemId = rec ? rec.id : data.items[0].id;
        }
        renderAll();
        return AIBuffFunWidgets;
      });
    },

    getData: function () {
      return state.data ? JSON.parse(JSON.stringify(state.data)) : null;
    },

    openPicker: function () {
      state.quizStep = 1;
      state.quizUse = '';
      state.quizPref = '';
      state.quizShift = 0;
      state.activeModal = 'picker';
      renderModal();
    },

    openCompare: function (ids) {
      if (Array.isArray(ids) && ids.length) {
        state.compareIds = ids.slice(0, 3);
        renderAll();
      } else if (state.compareIds.length < 2) {
        autofillCompare();
        renderAll();
      }
      state.activeModal = 'compare';
      renderModal();
    }
  };

  global.AIBuffFunWidgets = AIBuffFunWidgets;
})(window);
