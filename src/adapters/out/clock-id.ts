import { randomBytes } from 'node:crypto'
import type { Clock, IdSource } from '../../application/ports.js'

function pad(value: number, width = 2): string {
  return String(value).padStart(width, '0')
}

/** Local ISO-8601 with offset — the format card files store. */
export function isoNow(date: Date): string {
  const offsetMinutes = -date.getTimezoneOffset()
  const sign = offsetMinutes >= 0 ? '+' : '-'
  const absolute = Math.abs(offsetMinutes)
  return (
    `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
    `${sign}${pad(Math.floor(absolute / 60))}:${pad(absolute % 60)}`
  )
}

export function localDayKey(date: Date): string {
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function systemClock(): Clock {
  return Object.freeze({
    now: () => isoNow(new Date()),
    today: () => localDayKey(new Date()),
  })
}

export function createIdSource(): IdSource {
  return Object.freeze({
    cardId: () => `c_${randomBytes(6).toString('hex')}`,
    projectId: () => `p_${randomBytes(6).toString('hex')}`,
    subtaskId: () => `s_${randomBytes(3).toString('hex')}`,
    commentId: () => `cm_${randomBytes(4).toString('hex')}`,
  })
}
