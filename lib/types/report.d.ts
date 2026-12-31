/** Structured result validation and durable attribution for review feedback. */
import { type ToolDefinition } from '@deepseek-ai/dsh-tools';
import type { MessageId } from '@deepseek-ai/dsh-llm';
import type { SessionId } from '@deepseek-ai/dsh-session';
/** A validated result; infrastructure failures never become silent reviews. */
export interface ReviewResult {
    readonly status: 'report' | 'silent' | 'not_relevant';
    readonly content: string;
    readonly refs: readonly number[];
}
/** Attribution carried with every accepted report in the parent's durable message. */
export interface Report extends ReviewResult {
    readonly mode: 'review' | 'worker';
    readonly runId: string;
    readonly shadowId: string;
    readonly shadowName: string;
    readonly childSessionId: SessionId;
    readonly capturedThroughSeq: number;
}
declare module '@deepseek-ai/dsh-llm' {
    interface MessageSourceMap {
        'shadow-report': {
            readonly kind: 'shadow-report';
            readonly form: 'relay';
            readonly taskId: MessageId;
            readonly reports: readonly Report[];
        };
    }
}
/**
 * Build the child-scoped completion tool; accepted results conclude the turn.
 * @param maxChars - Maximum report content length.
 * @param refs - Parent event references supplied to the child.
 * @param accept - Receives a validated result.
 * @returns Native DSH tool that records completion in the child's history.
 */
export declare function reviewResultTool(maxChars: number, refs: readonly number[], accept: (result: ReviewResult | Error) => void): ToolDefinition;
/**
 * Validate an activation result and every citation against its captured input.
 * @param value - Untrusted structured model output.
 * @param refs - References actually supplied to this child.
 * @param maxChars - Maximum accepted report length.
 * @returns Normalized result; invalid or contradictory results throw.
 */
export declare function parseResult(value: unknown, refs: readonly number[], maxChars: number, mode?: 'review' | 'worker'): ReviewResult;
//# sourceMappingURL=report.d.ts.map