export function template(pet, language = 'zh') {
  const en = language === 'en'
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
