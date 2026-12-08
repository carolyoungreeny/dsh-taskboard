/** Domain-level failures. The HTTP layer is the only place that maps them. */
export type DomainErrorCode =
  | 'invalid-input'
  | 'invalid-stage'
  | 'not-found'
  | 'rank-exhausted'
  | 'conflict'
  | 'write-failed'

export class DomainError extends Error {
  readonly code: DomainErrorCode

  constructor(code: DomainErrorCode, message: string) {
    super(message)
    this.name = 'DomainError'
    this.code = code
  }
}
