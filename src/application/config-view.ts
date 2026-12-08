export interface ProjectColorOption {
  readonly name: string
  readonly color: string
}

export interface BoardConfigView {
  readonly projectColors: readonly ProjectColorOption[]
  /** Who "only mine" filters by; comes from the plugin config. */
  readonly me: string
}

/** Static presentation config the client needs once. */
export function boardConfig(me: string): BoardConfigView {
  return Object.freeze({
    projectColors: Object.freeze([
      Object.freeze({ name: 'blue', color: '#3D7BF7' }),
      Object.freeze({ name: 'teal', color: '#22B8A6' }),
      Object.freeze({ name: 'amber', color: '#F2A33C' }),
      Object.freeze({ name: 'red', color: '#EB5B5B' }),
      Object.freeze({ name: 'violet', color: '#8B6BE8' }),
      Object.freeze({ name: 'green', color: '#4CAF7D' }),
    ]),
    me,
  })
}
