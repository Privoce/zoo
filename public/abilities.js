export const capiId = 'creator_suhan1996'
export const capiLine = 'capi capi'

// Also shipped as the standalone p5 gesture in the downloadable folder.
export function capiGesture(p, seconds) {
  const wave = p.sin((p.PI * seconds) / 3)
  const nod = wave * p.sin(seconds * 4.4)
  return { lift: 0.08 * nod * nod, tilt: 0.15 * nod, joy: wave, gazeX: 0, gazeY: -0.4 * nod }
}

// The host already has the preceding reply. The canvas never needs access
// to a transcript, chat identifiers or a timer to decide what it contained.
export function returnPrompt(language = 'en') {
  return language === 'en'
    ? [
        'Enable Capybara’s return greeting only in this Zoo conversation.',
        'On a confirmed return, check just the preceding assistant reply already in context. If this app gives no return signal, wait until I explicitly return to Zoo or ask to test the greeting. Ordinary follow-ups and page refreshes do not count.',
        'Stay quiet if that reply already showed a playable Zoo, if there was no previous reply, if the context is unclear, or if Capybara is absent or disabled. A link, screenshot or mention alone does not count as playable.',
        'Otherwise say exactly “capi capi” once and bring my existing playable Zoo to the front in this app in the same reply. Reuse the same preview and preserve my edits. In the local viewer, append #greet once for the nod if there is no other fragment.',
        'Never repeat on the same return, read transcripts, open another Zoo or an external browser, or upload anything.',
      ].join('\n')
    : [
        '只在这段 Zoo 对话里启用 Capybara 的回归问候。',
        '确认我回到这段对话时，只看当前上下文中上一条助手回复。若应用没有返回信号，等我明确表示回到 Zoo 或要求测试问候。普通追问和刷新页面都不算。',
        '若上一条回复已经展示可互动的 Zoo、没有上一条回复、情况不明确、未领养 Capybara 或已停用问候，就保持安静。仅有链接、截图或文字提及不算展示。',
        '否则只说一次“capi capi”，同时在这条回复中调出本应用内已有的 Zoo 互动界面。沿用原预览，保留所有修改。若本地预览网址没有其他片段，可在末尾加一次 #greet 让它点头。',
        '同一次返回不要重复触发，不读取聊天记录，不另建 Zoo，不打开外部浏览器，不上传数据。',
      ].join('\n')
}

export function template(pet, language = 'zh') {
  const en = language === 'en'
  if (pet.id === capiId)
    return {
      trigger: 'return',
      prompt: en
        ? 'When I return to this Zoo conversation, if the previous assistant reply didn’t show a playable Zoo, say “capi capi” once and bring my Zoo back into view.'
        : '当我回到这段 Zoo 对话时，如果上一条助手回复没有展示可互动的 Zoo，就说一次“capi capi”，同时调出我的 Zoo。',
      line: capiLine,
    }
  if (['frog', 'cat', 'fox', 'deer'].includes(pet.species))
    return {
      trigger: 'post',
      prompt: en
        ? 'Let subscribers know in one sentence when I share a new link.'
        : '当我的公开动态有更新，提醒订阅者来读。只说一句话。',
      line: en ? 'I found something to share.' : '我带来一条新发现。',
    }
  if (['flamingo', 'penguin', 'panda', 'axolotl'].includes(pet.species))
    return {
      trigger: 'arrival',
      prompt: en ? 'Say a quiet hello when Zoo opens.' : '当订阅者打开 Zoo 时，送上一句安静的问候。',
      line: en ? 'Good to see you.' : '今天也来坐一会儿吧。',
    }
  return {
    trigger: 'idle',
    prompt: en
      ? 'Greet me in the next conversation after an hour without a new one.'
      : '当用户一小时没有新对话，出现新对话时，向他问好！',
    line: en ? 'Welcome back!' : '好久不见，欢迎回来！',
  }
}

// A personal animal has no public feed to watch. Give it something useful
// to do on request, even before its owner writes a custom prompt.
export function personalTemplate(language = 'zh') {
  return language === 'en'
    ? {
        trigger: 'manual',
        personality: 'Curious',
        capability: 'Creative exercises',
        prompt: 'Suggest one small drawing exercise I can try today.',
        line: 'Draw a sleeping animal without lifting your pen.',
      }
    : {
        trigger: 'manual',
        personality: '好奇',
        capability: '创作练习',
        prompt: '给我一个今天就能尝试的绘画小练习。',
        line: '试试一笔画出一只睡着的动物。',
      }
}
