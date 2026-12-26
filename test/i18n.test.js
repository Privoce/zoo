import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deviceLanguage } from '../public/i18n.js'

test('language selection follows the device’s ordered preferences including regional and script variants', () => {
  for (const [languages, expected] of [
    [['zh-Hans-CN', 'en-US'], 'zh'],
    [['en-GB', 'zh-CN'], 'en'],
    [['es', 'zh-Hant-TW', 'en'], 'zh'],
    [['ZH_hk'], 'zh'],
    [['de-DE', 'fr'], 'en'],
  ])
    assert.equal(deviceLanguage({ languages }), expected)
  assert.equal(deviceLanguage({ language: 'zh-SG' }), 'zh')
  assert.equal(deviceLanguage({ languages: [], language: 'zh' }), 'zh')
  assert.equal(deviceLanguage(), 'en')
})
