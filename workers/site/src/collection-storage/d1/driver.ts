import type {
	CollectionStorageDriver,
	CollectionStorageSnapshot,
	StoredEntry,
} from 'astro';

const SNAPSHOTS_TABLE = 'astro_collection_snapshots';
const ENTRIES_TABLE = 'astro_collection_entries';
const BATCH_SIZE = 100;

interface SnapshotRow {
	committed_at: string;
	dev: number;
	snapshot: string;
}

interface EntryRow {
	content?: string | null;
	id: string;
	metadata: string;
}

/** The subset of the D1 client API the driver uses, met by a binding and by Miniflare. */
export type D1Client = Pick<D1Database, 'batch' | 'prepare'>;

function columns(content: boolean): string {
	return content ? 'id, metadata, content' : 'id, metadata';
}

function toStoredEntry(row: EntryRow): StoredEntry {
	return typeof row.content === 'string'
		? { content: row.content, id: row.id, metadata: row.metadata }
		: { id: row.id, metadata: row.metadata };
}

/**
 * Creates a collection storage driver that keeps every snapshot in two tables of a D1 database,
 * created on first use.
 */
export function createD1Driver(db: D1Client): CollectionStorageDriver {
	let ready: Promise<unknown> | undefined;

	function createTables(): Promise<unknown> {
		ready ??= db
			.batch([
				db.prepare(
					`CREATE TABLE IF NOT EXISTS ${SNAPSHOTS_TABLE} (snapshot TEXT PRIMARY KEY, committed_at TEXT NOT NULL, dev INTEGER NOT NULL) WITHOUT ROWID`,
				),
				db.prepare(
					`CREATE TABLE IF NOT EXISTS ${ENTRIES_TABLE} (snapshot TEXT NOT NULL, collection TEXT NOT NULL, id TEXT NOT NULL, metadata TEXT NOT NULL, content TEXT, PRIMARY KEY (snapshot, collection, id)) WITHOUT ROWID`,
				),
			])
			.catch((error: unknown) => {
				ready = undefined;
				throw error;
			});
		return ready;
	}

	return {
		async deleteSnapshot(snapshot) {
			await createTables();
			await db.batch([
				db
					.prepare(`DELETE FROM ${ENTRIES_TABLE} WHERE snapshot = ?`)
					.bind(snapshot),
				db
					.prepare(`DELETE FROM ${SNAPSHOTS_TABLE} WHERE snapshot = ?`)
					.bind(snapshot),
			]);
		},
		async listSnapshots(): Promise<Array<CollectionStorageSnapshot>> {
			await createTables();
			const { results } = await db
				.prepare(`SELECT snapshot, committed_at, dev FROM ${SNAPSHOTS_TABLE}`)
				.all<SnapshotRow>();
			return results.map((row) => ({
				committedAt: new Date(row.committed_at),
				dev: row.dev === 1,
				snapshot: row.snapshot,
			}));
		},
		async openReader({ snapshot }) {
			await createTables();
			const committed = await db
				.prepare(`SELECT 1 FROM ${SNAPSHOTS_TABLE} WHERE snapshot = ?`)
				.bind(snapshot)
				.first();
			if (committed === null) {
				throw new Error(
					`The D1 collection storage driver could not find the snapshot "${snapshot}".`,
				);
			}
			return {
				async entries(collection, { content }) {
					const { results } = await db
						.prepare(
							`SELECT ${columns(content)} FROM ${ENTRIES_TABLE} WHERE snapshot = ? AND collection = ?`,
						)
						.bind(snapshot, collection)
						.all<EntryRow>();
					return results.map(toStoredEntry);
				},
				async get(collection, id, { content }) {
					const row = await db
						.prepare(
							`SELECT ${columns(content)} FROM ${ENTRIES_TABLE} WHERE snapshot = ? AND collection = ? AND id = ?`,
						)
						.bind(snapshot, collection, id)
						.first<EntryRow>();
					return row === null ? undefined : toStoredEntry(row);
				},
			};
		},
		async openWriter({ dev, snapshot }) {
			await createTables();
			await db
				.prepare(`DELETE FROM ${ENTRIES_TABLE} WHERE snapshot = ?`)
				.bind(snapshot)
				.run();
			return {
				async commit() {
					await db
						.prepare(
							`INSERT INTO ${SNAPSHOTS_TABLE} (snapshot, committed_at, dev) VALUES (?, ?, ?) ON CONFLICT (snapshot) DO UPDATE SET committed_at = excluded.committed_at`,
						)
						.bind(snapshot, new Date().toISOString(), dev ? 1 : 0)
						.run();
				},
				async write(collection, entries) {
					const insert = db.prepare(
						`INSERT OR REPLACE INTO ${ENTRIES_TABLE} (snapshot, collection, id, metadata, content) VALUES (?, ?, ?, ?, ?)`,
					);
					for (let start = 0; start < entries.length; start += BATCH_SIZE) {
						await db.batch(
							entries
								.slice(start, start + BATCH_SIZE)
								.map(({ content, id, metadata }) =>
									insert.bind(
										snapshot,
										collection,
										id,
										metadata,
										content ?? null,
									),
								),
						);
					}
				},
			};
		},
	};
}
