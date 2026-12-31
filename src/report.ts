/** Structured result validation and durable attribution for review feedback. */
import { defineTool, type ToolDefinition } from '@deepseek-ai/dsh-tools'
import type { MessageId } from '@deepseek-ai/dsh-llm'
import type { SessionId } from '@deepseek-ai/dsh-session'

/** A validated result; infrastructure failures never become silent reviews. */
export interface ReviewResult {
  readonly status: 'report' | 'silent' | 'not_relevant'
  readonly content: string
  readonly refs: readonly number[]
}

/** Attribution carried with every accepted report in the parent's durable message. */
export interface Report extends ReviewResult {
  readonly mode: 'review' | 'worker'
  readonly runId: string
  readonly shadowId: string
  readonly shadowName: string
  readonly childSessionId: SessionId
  readonly capturedThroughSeq: number
}

declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    'shadow-report': { readonly kind: 'shadow-report'; readonly form: 'relay'; readonly taskId: MessageId; readonly reports: readonly Report[] }
  }
}

/**
 * Build the child-scoped completion tool; accepted results conclude the turn.
 * @param maxChars - Maximum report content length.
 * @param refs - Parent event references supplied to the child.
 * @param accept - Receives a validated result.
 * @returns Native DSH tool that records completion in the child's history.
 */
export function reviewResultTool(maxChars: number, refs: readonly number[], accept: (result: ReviewResult | Error) => void): ToolDefinition {
  return defineTool({
    name: 'structured_output',
    description: 'Finish this review with an evidence-backed finding, or an empty silent or not_relevant result.',
    parameters: {
      status: { type: 'string', enum: ['report', 'silent', 'not_relevant'], required: true, description: 'Review outcome.' },
      content: { type: 'string', required: true, description: 'Finding text; empty for silent and not_relevant.' },
      refs: { type: 'array', items: { type: 'integer' }, required: true, description: 'Displayed parent event sequence values supporting the finding.' },
    },
    output: {
      schema: { type: 'object', properties: { accepted: { type: 'boolean' } }, additionalProperties: false },
      render: (_args, value) => [{ type: 'text', text: value.accepted ? 'Review recorded.' : 'Review rejected.' }],
    },
    async execute(args, execution) {
      try {
        accept(parseResult(args, refs, maxChars))
        return { accepted: true }
      } catch (error) {
        accept(error instanceof Error ? error : new Error(String(error)))
        return { accepted: false }
      } finally {
        execution.concludeTurn()
      }
    },
  })
}

/**
 * Validate an activation result and every citation against its captured input.
 * @param value - Untrusted structured model output.
 * @param refs - References actually supplied to this child.
 * @param maxChars - Maximum accepted report length.
 * @returns Normalized result; invalid or contradictory results throw.
 */
export function parseResult(value: unknown, refs: readonly number[], maxChars: number, mode: 'review' | 'worker' = 'review'): ReviewResult {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error('review returned no structured result')
  const data = value as Record<string, unknown>
  const { status, content } = data
  if (status !== 'report' && status !== 'silent' && status !== 'not_relevant') throw new Error('invalid review status')
  if (typeof content !== 'string' || content.length > maxChars) throw new Error('invalid review content length')
  if (!Array.isArray(data.refs) || data.refs.length > 20 || !data.refs.every((ref: unknown) => typeof ref === 'number' && Number.isSafeInteger(ref) && refs.includes(ref))) throw new Error('review cited an event outside its captured trajectory')
  const cited: number[] = data.refs
  if (status === 'report' ? content.trim() === '' || (mode === 'review' && cited.length === 0) : content !== '' || cited.length !== 0) throw new Error('reports require content and review findings require evidence; silent results require empty content and refs')
  return { status, content: content.trim(), refs: [...new Set(cited)] }
}
