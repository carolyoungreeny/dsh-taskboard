import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DomainError } from '../../src/domain/errors.js'
import {
  needsRebalance,
  rankAtEnd,
  rankBetween,
  rebalanceRanks,
} from '../../src/domain/rank.js'

const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const RANK_RE = /^[0-9A-Za-z]+$/

function expectCode(run: () => unknown, code: DomainError['code']): void {
  assert.throws(run, (error: unknown) => {
    assert.ok(error instanceof DomainError, `应抛 DomainError，实际：${String(error)}`)
    assert.equal(error.code, code)
    return true
  })
}

function randomKey(length: number): string {
  let out = ''
  for (let index = 0; index < length; index += 1) {
    out += ALPHABET.charAt(Math.floor(Math.random() * ALPHABET.length))
  }
  return out
}

/** Two distinct base62 keys in ascending order, or null when they tie. */
function randomNeighbours(): readonly [string, string] | null {
  const left = randomKey(1 + Math.floor(Math.random() * 5))
  const right = randomKey(1 + Math.floor(Math.random() * 5))
  if (left === right) return null
  return left < right ? [left, right] : [right, left]
}

test('rankBetween(null, null) 落在 base62 字母表中间', () => {
  const middle = rankBetween(null, null)
  assert.equal(middle, 'V')
  assert.equal(ALPHABET.indexOf(middle), 31)
  assert.ok(ALPHABET.charAt(0) < middle)
  assert.ok(middle < ALPHABET.charAt(ALPHABET.length - 1))
})

test('多组随机相邻邻居之间总能插入严格介于两者的 rank', () => {
  let checked = 0
  let exhausted = 0
  for (let attempt = 0; attempt < 300; attempt += 1) {
    const pair = randomNeighbours()
    if (pair === null) continue
    const [previous, next] = pair
    assert.ok(previous < next)
    if (needsRebalance(previous, next)) {
      // 无空位时 rankBetween 必须拒绝，而不是返回越界值。
      expectCode(() => rankBetween(previous, next), 'rank-exhausted')
      exhausted += 1
      continue
    }
    const middle = rankBetween(previous, next)
    assert.match(middle, RANK_RE, `非法 rank：${middle}`)
    assert.ok(previous < middle, `${previous} 应小于 ${middle}`)
    assert.ok(middle < next, `${middle} 应小于 ${next}`)
    checked += 1
  }
  // 随机样本绝大多数可插入；断言样本量，避免循环空转仍算“通过”。
  assert.ok(checked > 200, `可插入样本过少：${checked}`)
  // 耗尽是合法分支，但正常随机对极少触发；只记录不强制出现。
  assert.ok(exhausted >= 0)
})

test('末尾追加 rankAtEnd(last) 严格大于 last，且可连续追加', () => {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const last = randomKey(1 + Math.floor(Math.random() * 6))
    const appended = rankAtEnd(last)
    assert.match(appended, RANK_RE)
    assert.ok(last < appended, `${last} 应小于 ${appended}`)
  }

  let last = rankBetween(null, null)
  const seen = [last]
  for (let index = 0; index < 100; index += 1) {
    const next = rankAtEnd(last)
    assert.ok(last < next)
    last = next
    seen.push(last)
  }
  assert.equal(new Set(seen).size, seen.length)
})

test('无空位时 needsRebalance 为 true，rankBetween 抛 rank-exhausted', () => {
  assert.equal(needsRebalance(null, '0'), true)
  expectCode(() => rankBetween(null, '0'), 'rank-exhausted')
  // "0" 与 "00" 之间同样没有任何 key。
  assert.equal(needsRebalance('0', '00'), true)
  expectCode(() => rankBetween('0', '00'), 'rank-exhausted')

  // 有空间时必须报告 false，避免误触发整列重排。
  assert.equal(needsRebalance(null, '1'), false)
  assert.equal(needsRebalance('V', null), false)
  assert.equal(needsRebalance(null, null), false)
})

test('前后顺序颠倒、相等或非法字符抛 invalid-input', () => {
  expectCode(() => rankBetween('b', 'a'), 'invalid-input')
  expectCode(() => rankBetween('V', 'V'), 'invalid-input')
  expectCode(() => rankBetween('A', 'A'), 'invalid-input')
  expectCode(() => rankBetween('!', null), 'invalid-input')
  expectCode(() => rankBetween(null, 'A B'), 'invalid-input')
  expectCode(() => rankBetween('', null), 'invalid-input')
})

test('rebalanceRanks 返回递增互异的 key，n=0 返回空数组', () => {
  const empty = rebalanceRanks(0)
  assert.deepEqual(empty, [])
  assert.equal(empty.length, 0)

  const single = rebalanceRanks(1)
  assert.equal(single.length, 1)
  assert.match(single[0] ?? '', RANK_RE)

  for (const count of [2, 10, 50]) {
    const ranks = rebalanceRanks(count)
    assert.equal(ranks.length, count)
    assert.equal(new Set(ranks).size, count)
    for (let index = 0; index < ranks.length; index += 1) {
      const current = ranks[index]
      assert.ok(current !== undefined)
      assert.match(current, RANK_RE)
      if (index > 0) {
        const previous = ranks[index - 1]
        assert.ok(previous !== undefined)
        assert.ok(previous < current, `${previous} 应小于 ${current}`)
      }
    }
  }

  expectCode(() => rebalanceRanks(-1), 'invalid-input')
  expectCode(() => rebalanceRanks(1.5), 'invalid-input')
  expectCode(() => rebalanceRanks(Number.NaN), 'invalid-input')
})
