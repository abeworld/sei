// Real-process fixture. The read barrier makes a lost-update race repeatable
// without replacing either the memory implementation or its transaction lock.
import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'

const { file, text, mode = 'append' } = JSON.parse(process.argv[2])
if (mode === 'hold') {
  const { withMemoryFileLock } = await import('../fileLock.js')
  await withMemoryFileLock(file, async () => {
    process.send({ event: 'locked' })
    await new Promise(resolve => process.once('message', resolve))
  })
} else {
  const original = fs.promises.readFile
  let gated = false
  fs.promises.readFile = async (...args) => {
    const body = await original(...args)
    if (args[0] === file && !gated) {
      gated = true
      process.send({ event: 'snapshot' })
      await new Promise(resolve => process.once('message', resolve))
    }
    return body
  }
  syncBuiltinESMExports()
  const { appendMemory } = await import('../../memory/memoryLog.js')
  const written = await appendMemory(file, text)
  process.send({ event: 'done', written })
}
process.disconnect()
