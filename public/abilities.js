export function template(pet) {
  if (['frog', 'cat', 'fox', 'deer'].includes(pet.species))
    return {
      trigger: 'post',
      prompt: '当我的公开动态有更新，提醒订阅者来读。只说一句话。',
      line: '我带来一条新发现。',
    }
  if (['flamingo', 'penguin', 'panda', 'axolotl'].includes(pet.species))
    return {
      trigger: 'arrival',
      prompt: '当订阅者打开 Zoo 时，送上一句安静的问候。',
      line: '今天也来坐一会儿吧。',
    }
  return {
    trigger: 'idle',
    prompt: '当用户一小时没有新对话，出现新对话时，向他问好！',
    line: '好久不见，欢迎回来！',
  }
}
