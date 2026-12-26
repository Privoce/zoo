import { loadCreators } from '../src/creators.js'

try {
  const creators = loadCreators()
  console.log('Zoo · 已验证 ' + creators.length + ' 份动物名片')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
