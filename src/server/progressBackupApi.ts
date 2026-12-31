import { authenticate, HttpError } from './authenticate';
import { runtimeDatabase } from './database';
import { maxSnapshotBytes, validRevision, validSnapshot, type ProgressSnapshot } from '../lib/progressSync';

type Action = { method: 'GET' } | { method: 'PUT'; expected: string | null; data: ProgressSnapshot } | { method: 'DELETE'; expected: string };
type Row = { revision: string; updated_at: string; payload?: unknown };
type Dependencies = {
  enabled?: boolean;
  authenticate?: typeof authenticate;
  execute?: (owner: string, action: Action) => Promise<Row | undefined>;
};

async function execute(owner: string, action: Action) {
  const sql = runtimeDatabase();
  // Every operation includes both a subject predicate and an RLS check.
  // Revisions are random so deleting/recreating a backup can't revive old writes.
  const query = action.method === 'GET'
    ? sql`SELECT revision, updated_at, payload FROM pipwise_app.progress_backups WHERE user_id = ${owner}::uuid`
    : action.method === 'DELETE'
      ? sql`DELETE FROM pipwise_app.progress_backups WHERE user_id = ${owner}::uuid AND revision = ${action.expected}::uuid RETURNING revision, updated_at`
      : action.expected === null
        ? sql`INSERT INTO pipwise_app.progress_backups (user_id, payload) VALUES (${owner}::uuid, ${JSON.stringify(action.data)}::jsonb)
            ON CONFLICT (user_id) DO NOTHING RETURNING revision, updated_at`
        : sql`UPDATE pipwise_app.progress_backups SET payload = ${JSON.stringify(action.data)}::jsonb, revision = gen_random_uuid(), updated_at = now()
            WHERE user_id = ${owner}::uuid AND revision = ${action.expected}::uuid RETURNING revision, updated_at`;
  const [, rows] = await sql.transaction([sql`SELECT set_config('pipwise.learner', ${owner}, true)`, query]);
  return rows[0] as Row | undefined;
}

const reply = (data: unknown, status = 200) => Response.json(data, {
  status, headers: { 'Cache-Control': 'private, no-store', Vary: 'Authorization', ...(status === 401 ? { 'WWW-Authenticate': 'Bearer' } : {}) },
});
const invalid = () => new HttpError(400, 'INVALID_PROGRESS', 'Backup is invalid.');
// Reserve space for the revision and JSON keys around a full-size snapshot.
const maxEnvelopeBytes = 128;
async function parseAction(request: Request): Promise<Action> {
  if (request.method === 'GET') return { method: 'GET' };
  if (request.method !== 'PUT' && request.method !== 'DELETE') throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Unsupported operation.');
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '')) throw new HttpError(415, 'JSON_REQUIRED', 'Expected JSON.');
  const limit = request.method === 'PUT' ? maxSnapshotBytes + maxEnvelopeBytes : 256;
  const tooLarge = () => new HttpError(413, 'TOO_LARGE', 'Backup exceeds size limit.');
  if (Number(request.headers.get('content-length')) > limit) throw tooLarge();
  const reader = request.body?.getReader();
  if (!reader) throw invalid();
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let count = 0, body = '';
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      count += part.value.byteLength;
      if (count > limit) {
        await reader.cancel().catch(() => {});
        throw tooLarge();
      }
      body += decoder.decode(part.value, { stream: true });
    }
    const input = JSON.parse(body + decoder.decode());
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw invalid();
    const { expected, data } = input;
    if (request.method === 'DELETE' && Object.keys(input).length === 1 && validRevision(expected)) return { method: 'DELETE', expected };
    if (request.method === 'PUT' && Object.keys(input).length === 2 &&
      (expected === null || validRevision(expected)) && validSnapshot(data)) {
      if (new TextEncoder().encode(JSON.stringify(data)).byteLength > maxSnapshotBytes) throw tooLarge();
      return { method: 'PUT', expected, data };
    }
    throw invalid();
  } catch (error) { throw error instanceof HttpError ? error : invalid(); }
  finally { reader.releaseLock(); }
}

export async function progressBackupApi(request: Request, deps: Dependencies = {}) {
  if (!(deps.enabled ?? (process.env.PIPWISE_PROGRESS_SYNC === '1'))) return reply({ error: 'DISABLED' }, 503);
  try {
    const { id } = await (deps.authenticate ?? authenticate)(request);
    const action = await parseAction(request);
    const row = await (deps.execute ?? execute)(id, action);
    if (!row) return action.method === 'GET' ? reply({ backup: null }) : reply({ error: 'REVISION_CHANGED' }, 409);
    if (action.method === 'DELETE') return reply({ deleted: true });
    if (action.method === 'GET' && !validSnapshot(row.payload)) throw invalid();
    return reply({ backup: { revision: row.revision, updatedAt: row.updated_at, ...(action.method === 'GET' ? { data: row.payload } : {}) } });
  } catch (error) {
    if (error instanceof HttpError) return reply({ error: error.code }, error.status);
    return reply({ error: 'BACKUP_UNAVAILABLE' }, 503);
  }
}
