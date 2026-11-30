import test from 'node:test';
import assert from 'node:assert/strict';
import { database } from './database.mjs';
import { actions, load as adminLoad } from '../src/routes/admin/lists/[slug]/+page.server.ts';
import { actions as indexActions } from '../src/routes/admin/lists/+page.server.ts';
import { load as memberLoad } from '../src/routes/lists/[slug]/+page.server.ts';
import { GET as publicIndex, OPTIONS } from '../src/routes/api/v1/lists/+server.ts';
import { GET as publicDetail } from '../src/routes/api/v1/lists/[slug]/+server.ts';
import { visibleBookList } from '../src/lib/server/book-lists.ts';

function fixture() {
	const { sqlite, db } = database();
	sqlite.exec(`
		INSERT INTO users (id, email, display_name, role) VALUES
		('admin', 'admin@example.test', 'Admin', 'admin'),
		('alice', 'alice@example.test', 'Alice', 'member'),
		('bob', 'bob@example.test', 'Bob', 'member');
		INSERT INTO books (id, slug, title, author_text) VALUES
		('one', 'one', 'First Book', 'An Author'),
		('two', 'two', 'Second Book', 'Another Author'),
		('three', 'three', 'Third Book', 'An Author');
		INSERT INTO book_lists (id, slug, name) VALUES ('list', 'favourites-2026', 'Favourites of 2026');
		INSERT INTO book_lists (id, slug, name, status) VALUES ('other', 'other', 'Other', 'public');
	`);
	const locals = {
		db,
		user: { id: 'admin' },
		permissions: new Set(['lists:edit', 'access:general'])
	};
	const event = { locals, params: { slug: 'favourites-2026' } };
	const call = (action, fields) => {
		const body = new FormData();
		for (const [key, value] of Object.entries(fields)) {
			for (const item of Array.isArray(value) ? value : [value]) body.append(key, item);
		}
		return actions[action]({
			...event,
			request: new Request('https://example.test', { method: 'POST', body })
		});
	};
	const entryId = (book) =>
		sqlite
			.prepare('SELECT id FROM book_list_entries WHERE book_id = ? AND list_id = ?')
			.get(book, 'list').id;
	const publish = (extra = {}) =>
		call('update', { name: 'Favourites of 2026', status: 'public', ...extra });
	return { sqlite, db, locals, event, call, entryId, publish };
}

test('new lists start private and get distinct stable slugs', async () => {
	const { locals, sqlite } = fixture();
	for (let n = 0; n < 2; n++) {
		const body = new FormData();
		body.set('name', 'Top ten');
		await assert.rejects(
			indexActions.create({
				locals,
				request: new Request('https://example.test', { method: 'POST', body })
			}),
			(e) => e.status === 303 && e.location.startsWith('/admin/lists/')
		);
	}
	const rows = sqlite.prepare("SELECT * FROM book_lists WHERE name = 'Top ten'").all();
	assert.equal(rows.length, 2);
	assert.notEqual(rows[0].slug, rows[1].slug);
	assert.ok(
		rows.every((r) => r.status === 'draft' && r.numbered === 0 && r.show_contributors === 0)
	);
});

test('draft, member and public visibility apply to the index and direct URLs', async () => {
	const { event, locals, call, publish } = fixture();
	assert.equal((await publicDetail(event)).status, 404);
	assert.deepEqual(
		(await (await publicIndex({ locals })).json()).map((r) => r.slug),
		['other']
	);
	await assert.rejects(memberLoad(event), (e) => e.status === 404);
	await call('update', { name: 'Favourites', status: 'members' });
	assert.equal((await memberLoad(event)).list.name, 'Favourites');
	assert.equal((await publicDetail(event)).status, 404);
	await publish();
	assert.equal((await publicDetail(event)).status, 200);
	assert.equal((await (await publicIndex({ locals })).json()).length, 2);
	await call('update', { name: 'Favourites', status: 'draft' });
	assert.equal((await publicDetail(event)).status, 404);
});

test('adding, deduplicating, moving, and removing books preserves display order independently of numbering', async () => {
	const { call, entryId, publish, event } = fixture();
	for (const bookId of ['one', 'two', 'three', 'one']) await call('addBook', { bookId });
	await publish();
	const read = async () => await (await publicDetail(event)).json();
	assert.deepEqual(
		(await read()).entries.map((e) => e.book.id),
		['one', 'two', 'three']
	);
	await call('entry', { entryId: entryId('three'), operation: 'up' });
	await call('entry', { entryId: entryId('one'), operation: 'down' });
	await publish({ numbered: 'on' });
	assert.equal((await read()).numbered, true);
	assert.deepEqual(
		(await read()).entries.map((e) => e.book.id),
		['three', 'one', 'two']
	);
	await publish();
	assert.equal((await read()).numbered, false);
	assert.deepEqual(
		(await read()).entries.map((e) => e.book.id),
		['three', 'one', 'two']
	);
	await call('entry', { entryId: entryId('three'), operation: 'up' });
	await call('entry', { entryId: entryId('one'), operation: 'remove' });
	await call('addBook', { bookId: 'one' });
	assert.deepEqual(
		(await read()).entries.map((e) => e.book.id),
		['three', 'two', 'one']
	);
});

test('public and member views exclude private contributions and require both attribution and consent', async () => {
	const { call, entryId, publish, event, db, sqlite } = fixture();
	await call('addBook', { bookId: 'one' });
	await call('entry', { entryId: entryId('one'), operation: 'note', note: 'A club favourite.' });
	await call('contribution', {
		entryId: entryId('one'),
		userId: 'alice',
		privateNote: 'Suggested online. Private.',
		consent: 'on'
	});
	await call('contribution', {
		entryId: entryId('one'),
		userId: 'bob',
		privateNote: 'Suggested in person. Private.'
	});
	await publish();
	let response = await publicDetail(event);
	let output = await response.json();
	assert.equal(output.entries[0].note, 'A club favourite.');
	assert.equal(output.entries[0].book.authorText, 'An Author');
	assert.equal('contributors' in output.entries[0], false);
	assert.doesNotMatch(JSON.stringify(output), /Alice|Bob|Private|userId|consentedAt|email/);
	await publish({ showContributors: 'on' });
	output = await (await publicDetail(event)).json();
	assert.deepEqual(output.entries[0].contributors, [{ displayName: 'Alice' }]);
	assert.doesNotMatch(JSON.stringify(output), /Bob|Private|userId|consentedAt|email/);
	assert.deepEqual(await visibleBookList(db, event.params.slug), output);
	assert.equal((await adminLoad(event)).contributions.length, 2);
	// Revoke consent and verify both surfaces immediately omit the name.
	await call('contribution', {
		entryId: entryId('one'),
		userId: 'alice',
		privateNote: 'Still private.'
	});
	output = await (await publicDetail(event)).json();
	assert.deepEqual(output.entries[0].contributors, []);
	assert.equal(sqlite.prepare('SELECT count(*) AS n FROM book_list_contributions').get().n, 2);
	response = await publicDetail(event);
	assert.equal(response.headers.get('cache-control'), 'no-store');
	assert.equal(response.headers.get('access-control-allow-origin'), '*');
});

test('inactive contributors and deleted books are omitted from published content', async () => {
	const { call, entryId, publish, sqlite, event } = fixture();
	await call('addBook', { bookId: 'one' });
	await call('addBook', { bookId: 'two' });
	await call('contribution', { entryId: entryId('one'), userId: 'alice', consent: 'on' });
	await publish({ showContributors: 'on' });
	sqlite.exec(
		"UPDATE users SET status = 'suspended' WHERE id = 'alice'; UPDATE books SET deleted_at = '2026-12-01' WHERE id = 'two'"
	);
	const output = await (await publicDetail(event)).json();
	assert.equal(output.entries.length, 1);
	assert.deepEqual(output.entries[0].contributors, []);
	assert.equal((await call('addBook', { bookId: 'two' })).status, 400);
});

test('curator permission is required for every mutation and private load', async () => {
	const { locals, event, call } = fixture();
	locals.permissions = new Set(['access:general']);
	await assert.rejects(adminLoad(event), (e) => e.status === 403);
	for (const action of Object.keys(actions))
		await assert.rejects(call(action, {}), (e) => e.status === 403);
	await assert.rejects(indexActions.create({ locals }), (e) => e.status === 403);
	locals.permissions.clear();
	await assert.rejects(memberLoad(event), (e) => e.status === 403);
});

test('entry mutations cannot reach another list and reject invalid inputs', async () => {
	const { call, sqlite } = fixture();
	sqlite.exec(
		"INSERT INTO book_list_entries (id, list_id, book_id) VALUES ('foreign', 'other', 'one')"
	);
	assert.equal((await call('entry', { entryId: 'foreign', operation: 'remove' })).status, 404);
	assert.equal(
		(await call('contribution', { entryId: 'foreign', userId: 'alice', consent: 'on' })).status,
		400
	);
	assert.equal((await call('addBook', { bookId: 'missing' })).status, 400);
	assert.equal((await call('update', { name: 'Valid', status: 'invalid' })).status, 400);
	assert.equal((await call('update', { name: ' ', status: 'public' })).status, 400);
	assert.equal(
		sqlite.prepare("SELECT count(*) AS n FROM book_list_entries WHERE id = 'foreign'").get().n,
		1
	);
});

test('removing a contributor or deleting a list cascades without changing other lists', async () => {
	const { call, entryId, sqlite } = fixture();
	await call('addBook', { bookId: 'one' });
	await call('contribution', { entryId: entryId('one'), userId: 'alice', consent: 'on' });
	await call('contribution', { entryId: entryId('one'), userId: 'alice', operation: 'remove' });
	assert.equal(sqlite.prepare('SELECT count(*) AS n FROM book_list_contributions').get().n, 0);
	await call('contribution', { entryId: entryId('one'), userId: 'bob' });
	await assert.rejects(
		call('delete', {}),
		(e) => e.status === 303 && e.location === '/admin/lists'
	);
	assert.equal(sqlite.prepare('SELECT count(*) AS n FROM book_list_entries').get().n, 0);
	assert.equal(sqlite.prepare('SELECT count(*) AS n FROM book_list_contributions').get().n, 0);
	assert.equal(sqlite.prepare('SELECT count(*) AS n FROM book_lists').get().n, 1);
});

test('missing list responses and preflight allow cross-origin consumers', async () => {
	const { event } = fixture();
	event.params.slug = 'missing';
	const response = await publicDetail(event);
	assert.equal(response.status, 404);
	assert.equal(response.headers.get('access-control-allow-origin'), '*');
	assert.equal((await OPTIONS(event)).headers.get('access-control-allow-methods'), 'GET, OPTIONS');
});

test('drag ordering saves the complete order and rejects incomplete, duplicate, foreign, and stale orders', async () => {
	const { call, entryId, sqlite, publish, event } = fixture();
	for (const bookId of ['one', 'two', 'three']) await call('addBook', { bookId });
	const ids = ['three', 'one', 'two'].map(entryId);
	assert.equal((await call('reorder', { entryId: ids })).message, 'Book order saved.');
	await publish();
	assert.deepEqual(
		(await (await publicDetail(event)).json()).entries.map((e) => e.book.id),
		['three', 'one', 'two']
	);
	const before = sqlite.prepare('SELECT id, position FROM book_list_entries ORDER BY id').all();
	sqlite.exec(
		"INSERT INTO book_list_entries (id, list_id, book_id) VALUES ('foreign', 'other', 'one')"
	);
	assert.equal((await call('reorder', { entryId: [ids[0], ids[0], ids[1]] })).status, 400);
	assert.equal((await call('reorder', { entryId: ids.slice(1) })).status, 409);
	assert.equal((await call('reorder', { entryId: ['foreign', ids[1], ids[2]] })).status, 409);
	assert.equal((await call('reorder', {})).status, 400);
	assert.deepEqual(
		sqlite
			.prepare("SELECT id, position FROM book_list_entries WHERE list_id = 'list' ORDER BY id")
			.all(),
		before
	);
	await call('entry', { entryId: ids[0], operation: 'remove' });
	assert.equal((await call('reorder', { entryId: ids })).status, 409);
});

test('the book dialog saves notes, contribution changes, and consent together while retaining existing consent dates', async () => {
	const { call, entryId, publish, event, sqlite } = fixture();
	await call('addBook', { bookId: 'one' });
	const id = entryId('one');
	await call('contribution', {
		entryId: id,
		userId: 'alice',
		privateNote: 'Old note',
		consent: 'on'
	});
	const consentedAt = sqlite
		.prepare("SELECT consented_at FROM book_list_contributions WHERE user_id = 'alice'")
		.get().consented_at;
	let contributions = [
		{ userId: 'alice', privateNote: 'Updated private note', consent: true },
		{ userId: 'bob', privateNote: 'Suggested in person', consent: false }
	];
	assert.equal(
		(
			await call('saveEntry', {
				entryId: id,
				note: 'Club favourite',
				contributions: JSON.stringify(contributions)
			})
		).message,
		'Book details saved.'
	);
	assert.equal(
		sqlite.prepare("SELECT consented_at FROM book_list_contributions WHERE user_id = 'alice'").get()
			.consented_at,
		consentedAt
	);
	await publish({ showContributors: 'on' });
	let output = await (await publicDetail(event)).json();
	assert.equal(output.entries[0].note, 'Club favourite');
	assert.deepEqual(output.entries[0].contributors, [{ displayName: 'Alice' }]);
	assert.doesNotMatch(JSON.stringify(output), /private|person|Bob/);
	contributions = [{ userId: 'bob', privateNote: '', consent: true }];
	await call('saveEntry', { entryId: id, note: '', contributions: JSON.stringify(contributions) });
	output = await (await publicDetail(event)).json();
	assert.equal(output.entries[0].note, null);
	assert.deepEqual(output.entries[0].contributors, [{ displayName: 'Bob' }]);
	assert.equal(sqlite.prepare('SELECT count(*) AS n FROM book_list_contributions').get().n, 1);
});

test('invalid book dialog submissions preserve all existing notes and contributions', async () => {
	const { call, entryId, sqlite } = fixture();
	await call('addBook', { bookId: 'one' });
	const id = entryId('one');
	await call('entry', { entryId: id, operation: 'note', note: 'Keep this note' });
	await call('contribution', {
		entryId: id,
		userId: 'alice',
		privateNote: 'Keep this contribution'
	});
	for (const contributions of [
		'{',
		'{}',
		'[null]',
		JSON.stringify([{ userId: 'missing', privateNote: '', consent: false }]),
		JSON.stringify([{ userId: 'bob', privateNote: '', consent: 'true' }]),
		JSON.stringify(Array(2).fill({ userId: 'bob', privateNote: '', consent: false }))
	]) {
		assert.equal(
			(await call('saveEntry', { entryId: id, note: 'Replace note', contributions })).status,
			400
		);
		assert.equal(
			sqlite.prepare('SELECT note FROM book_list_entries WHERE id = ?').get(id).note,
			'Keep this note'
		);
		assert.equal(
			sqlite.prepare('SELECT private_note FROM book_list_contributions').get().private_note,
			'Keep this contribution'
		);
	}
	sqlite.exec(
		"INSERT INTO book_list_entries (id, list_id, book_id) VALUES ('foreign', 'other', 'two')"
	);
	assert.equal(
		(await call('saveEntry', { entryId: 'foreign', note: 'Foreign', contributions: '[]' })).status,
		404
	);
});

test('a failed combined book save rolls back note edits and contribution removal', async () => {
	const { call, entryId, sqlite } = fixture();
	await call('addBook', { bookId: 'one' });
	const id = entryId('one');
	await call('entry', { entryId: id, operation: 'note', note: 'Original note' });
	await call('contribution', {
		entryId: id,
		userId: 'alice',
		privateNote: 'Original contribution'
	});
	sqlite.exec(
		"CREATE TRIGGER reject_bob BEFORE INSERT ON book_list_contributions WHEN NEW.user_id = 'bob' BEGIN SELECT RAISE(ABORT, 'Simulated write failure'); END"
	);
	await assert.rejects(
		call('saveEntry', {
			entryId: id,
			note: 'Changed note',
			contributions: JSON.stringify([{ userId: 'bob', privateNote: '', consent: true }])
		})
	);
	assert.equal(
		sqlite.prepare('SELECT note FROM book_list_entries WHERE id = ?').get(id).note,
		'Original note'
	);
	assert.equal(
		sqlite.prepare('SELECT user_id FROM book_list_contributions').get().user_id,
		'alice'
	);
});
