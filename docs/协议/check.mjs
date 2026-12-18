import { readFileSync } from 'node:fs'
const messages = JSON.parse(readFileSync('example.json','utf8'))
const seen = new Map()
let seq = 0, terms, paid = false
for (const m of messages) {
  if (m.version !== '1.0' || m.taskId !== messages[0].taskId) throw Error('版本或单号错误')
  if (seen.has(m.seq)) {
    if (seen.get(m.seq) !== JSON.stringify(m)) throw Error('同序号内容冲突')
    continue
  }
  if (m.seq !== seq + 1) throw Error('消息不连续，请重新拉取整单')
  seen.set(++seq, JSON.stringify(m))
  if (['invite', 'screen', 'release'].includes(m.type) === m.ownerConfirmed)
    throw Error('确认标记错误')
  if (m.type === 'agree') terms = m.payload.terms
  if (m.type === 'settle') {
    if (paid || m.payload.points !== terms?.points) throw Error('结算冲突')
    paid = true
  }
}
console.log('已检查',seq,'条消息')
