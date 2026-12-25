// 词库体检：检查运行时词库 public/data/word-bank.json（应用实际加载的数据）。
// 规则来自教学审计：空释义、占位释义、教材标记（Sg./Pl.）、换算式词形、括号截断、首尾空格。
const fs = require('fs')
const path = require('path')

const file = path.join(process.cwd(), 'public/data/word-bank.json')
const bank = JSON.parse(fs.readFileSync(file, 'utf8'))

const problems = []
let total = 0
let withExample = 0
let withPlural = 0
let nouns = 0

const unbalanced = (s) => {
  const count = (re) => (s.match(re) || []).length
  return count(/（/g) !== count(/）/g) || count(/\(/g) !== count(/\)/g)
}

for (const cat of bank.categories) {
  for (const e of cat.entries) {
    total++
    const g = e.german ?? ''
    const zh = e.zh ?? ''
    if (e.example) withExample++
    if (e.plural) withPlural++
    if (/^(der|die|das)\s/.test(g)) nouns++
    if (!g.trim()) problems.push(`${cat.id}: 空词形`)
    if (!zh.trim()) problems.push(`${cat.id}: 无释义 -> "${g}"`)
    if (/笔记/.test(zh)) problems.push(`${cat.id}: 占位释义 -> "${g}"`)
    if (/\s(?:Sg|Pl)\.?\s*$/.test(g) || /(?:Sg|Pl)\.\s*$/.test(g)) problems.push(`${cat.id}: 教材标记残留 -> "${g}"`)
    if (/[=+]/.test(g)) problems.push(`${cat.id}: 词形含 =/+ -> "${g}"`)
    if (g.includes('/')) problems.push(`${cat.id}: 词形含 / -> "${g}"`)
    if (g !== g.trim()) problems.push(`${cat.id}: 首尾空格 -> "${g}"`)
    if (unbalanced(zh)) problems.push(`${cat.id}: 释义括号不配对 -> "${g}"`)
  }
}

console.log(`categories: ${bank.categories.length}`)
console.log(`TOTAL: ${total} (名词 ${nouns}，带例句 ${withExample}，带复数 ${withPlural})`)
if (problems.length) {
  console.log(`PROBLEMS (${problems.length}):`)
  for (const p of problems.slice(0, 100)) console.log('  ' + p)
  if (problems.length > 100) console.log(`  ... 其余 ${problems.length - 100} 条`)
  process.exitCode = 1
} else {
  console.log('OK - 无问题行')
}
