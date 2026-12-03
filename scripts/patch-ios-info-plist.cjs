#!/usr/bin/env node
/**
 * After `npx cap add ios` / `npx cap sync ios`, ensure microphone and
 * speech-recognition usage strings exist in the iOS Info.plist.
 */
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..')
const CANDIDATES = [
  path.join(ROOT, 'ios/App/App/Info.plist'),
  path.join(ROOT, 'ios/App/Info.plist'),
]

const KEYS = {
  NSMicrophoneUsageDescription: '跟读需要使用麦克风，才能听你读出的德语单词。',
  NSSpeechRecognitionUsageDescription:
    '跟读会用系统语音识别，把听到的内容显示在页面上，例如「系统听成了：Zug」。',
}

function insertKeys(text) {
  let next = text
  for (const [key, value] of Object.entries(KEYS)) {
    if (next.includes(`<key>${key}</key>`)) continue
    const entry = `\\t<key>${key}</key>\\n\\t<string>${value}</string>\\n`
    if (!next.includes('</dict>')) {
      throw new Error(`cannot find </dict> in Info.plist when adding ${key}`)
    }
    next = next.replace('</dict>', `${entry}</dict>`)
  }
  return next
}

const target = CANDIDATES.find((p) => fs.existsSync(p))
if (!target) {
  console.log('ios Info.plist not found yet. Run this after `npx cap add ios` on a Mac.')
  process.exit(0)
}

const before = fs.readFileSync(target, 'utf8')
const after = insertKeys(before)
if (after === before) {
  console.log(`Info.plist already has microphone and speech-recognition usage strings: ${path.relative(ROOT, target)}`)
} else {
  fs.writeFileSync(target, after)
  console.log(`Updated ${path.relative(ROOT, target)} with microphone and speech-recognition usage strings.`)
}
