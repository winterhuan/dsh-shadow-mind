/** Structured result validation and durable attribution for review feedback. */
import { defineTool } from '@deepseek-ai/dsh-tools';
/**
 * Build the child-scoped completion tool; accepted results conclude the turn.
 * @param maxChars - Maximum report content length.
 * @param refs - Parent event references supplied to the child.
 * @param accept - Receives a validated result.
 * @returns Native DSH tool that records completion in the child's history.
 */
export function reviewResultTool(maxChars, refs, accept) {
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
                accept(parseResult(args, refs, maxChars));
                return { accepted: true };
            }
            catch (error) {
                accept(error instanceof Error ? error : new Error(String(error)));
                return { accepted: false };
            }
            finally {
                execution.concludeTurn();
            }
        },
    });
}
/**
 * Validate an activation result and every citation against its captured input.
 * @param value - Untrusted structured model output.
 * @param refs - References actually supplied to this child.
 * @param maxChars - Maximum accepted report length.
 * @returns Normalized result; invalid or contradictory results throw.
 */
export function parseResult(value, refs, maxChars, mode = 'review') {
    if (value === null || typeof value !== 'object' || Array.isArray(value))
        throw new Error('review returned no structured result');
    const data = value;
    const { status, content } = data;
    if (status !== 'report' && status !== 'silent' && status !== 'not_relevant')
        throw new Error('invalid review status');
    if (typeof content !== 'string' || content.length > maxChars)
        throw new Error('invalid review content length');
    if (!Array.isArray(data.refs) || data.refs.length > 20 || !data.refs.every((ref) => typeof ref === 'number' && Number.isSafeInteger(ref) && refs.includes(ref)))
        throw new Error('review cited an event outside its captured trajectory');
    const cited = data.refs;
    if (status === 'report' ? content.trim() === '' || (mode === 'review' && cited.length === 0) : content !== '' || cited.length !== 0)
        throw new Error('reports require content and review findings require evidence; silent results require empty content and refs');
    return { status, content: content.trim(), refs: [...new Set(cited)] };
}
//# sourceMappingURL=report.js.map