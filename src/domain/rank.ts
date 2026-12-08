import { DomainError } from './errors.js'

/**
 * Fractional indexing over base62 (D-04). A rank is a string compared with
 * plain lexicographic order; `rankBetween` returns a key strictly between the
 * two neighbours, so one drag rewrites exactly one card file.
 *
 * Behaviour at the edges:
 *   - `rankBetween(null, null)` → the middle of the alphabet (`V`).
 *   - `rankBetween(last, null)` appends one digit, so "move to the end" never
 *     exhausts space.
 *   - `rankBetween(null, first)` only runs out when `first` is the single
 *     smallest key `"0"`; `needsRebalance` reports that before any write, and
 *     the application layer redistributes the whole column instead.
 */
const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const BASE = ALPHABET.length
const RANK_RE = /^[0-9A-Za-z]+$/
const MAX_DEPTH = 512

function digitOf(key: string, index: number): number {
  const found = ALPHABET.indexOf(key.charAt(index))
  if (found < 0) throw new DomainError('invalid-input', `排序值含非法字符：${key.charAt(index)}`)
  return found
}

function charOf(digit: number): string {
  return ALPHABET.charAt(digit)
}

function requireRank(key: string | null, side: string): string | null {
  if (key === null) return null
  if (!RANK_RE.test(key)) throw new DomainError('invalid-input', `${side}排序值不是 base62`)
  return key
}

function computeBetween(previous: string | null, next: string | null): string | null {
  const lower = requireRank(previous, '前一个')
  const upper = requireRank(next, '后一个')
  if (lower !== null && upper !== null && lower >= upper) {
    throw new DomainError('invalid-input', '排序值前后顺序颠倒')
  }
  const lowerKey = lower ?? ''
  const upperKey = upper ?? ''
  let out = ''
  let index = 0
  let upperEnded = false
  while (index < MAX_DEPTH) {
    const low = index < lowerKey.length ? digitOf(lowerKey, index) : -1
    const high = upperEnded || index >= upperKey.length ? BASE : digitOf(upperKey, index)

    if (low < 0) {
      if (high === 0) {
        // Nothing sorts below a key whose remaining digits are all zero.
        return out === '' && upperKey !== '0' ? '0' : null
      }
      if (high >= 2) return out + charOf(Math.floor(high / 2))
      // high === 1: take the digit and descend; any suffix stays below `upper`.
      out += charOf(0)
      index += 1
      upperEnded = false
      continue
    }

    const gap = high - low
    if (gap >= 2) return out + charOf(low + Math.floor(gap / 2))
    if (gap === 1) {
      out += lowerKey.charAt(index)
      upperEnded = true
      index += 1
      continue
    }
    // Equal digits: share the prefix and descend.
    out += lowerKey.charAt(index)
    index += 1
  }
  throw new DomainError('rank-exhausted', '排序值空间耗尽，需要重排该列')
}

/** True when no base62 key can be placed strictly between the neighbours. */
export function needsRebalance(previous: string | null, next: string | null): boolean {
  return computeBetween(previous, next) === null
}

export function rankBetween(previous: string | null, next: string | null): string {
  const rank = computeBetween(previous, next)
  if (rank === null) {
    throw new DomainError('rank-exhausted', '排序值空间耗尽，需要重排该列')
  }
  return rank
}

/**
 * Evenly spaced replacement ranks for one column. Width 4 leaves roughly
 * 14.7M positions, so a rebalance is rare; the values are pure data, and the
 * application layer rewrites only the cards whose rank actually changes.
 */
export function rebalanceRanks(count: number): readonly string[] {
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new DomainError('invalid-input', '重排数量不合法')
  }
  if (count === 0) return Object.freeze([])
  const span = BASE ** 4
  const step = Math.max(1, Math.floor(span / (count + 1)))
  const ranks: string[] = []
  for (let index = 0; index < count; index += 1) {
    const value = Math.min(span - 1, (index + 1) * step)
    let digits = ''
    let remaining = value
    for (let position = 0; position < 4; position += 1) {
      digits = charOf(remaining % BASE) + digits
      remaining = Math.floor(remaining / BASE)
    }
    ranks.push(digits)
  }
  return Object.freeze(ranks)
}

/** Rank for a card appended at the end of a column. */
export function rankAtEnd(last: string | null): string {
  return rankBetween(last, null)
}
