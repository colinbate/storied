import assert from 'node:assert/strict';
import test from 'node:test';
import { database } from './database.mjs';
import { actions, load } from '../src/routes/themes/[slug]/edit/+page.server.ts';
import { actions as themeActions, load as loadThemes } from '../src/routes/themes/+page.server.ts';
import { load as oldList } from '../src/routes/admin/themes/+page.server.ts';
import { load as oldEditor } from '../src/routes/admin/themes/[slug]/+page.server.ts';

function fixture() {
	const { db, sqlite } = database();
	sqlite.exec(`
 INSERT INTO users (id, email, display_name) VALUES ('member', 'member@example.test', 'Member');
 INSERT INTO themes (id, slug, name, submitted_by_user_id) VALUES ('theme', 'theme', 'Theme', 'member');
 INSERT INTO books (id, slug, title) VALUES ('book', 'book', 'Book'), ('draft-book', 'draft-book', 'Draft Book');
 INSERT INTO sessions (id, slug, title, theme_id, status) VALUES ('visible', 'visible', 'Visible', 'theme', 'scheduled'), ('draft', 'draft', 'Draft', 'theme', 'draft');
 INSERT INTO session_subjects (session_id, subject_type, subject_id, status) VALUES ('visible', 'book', 'book', 'starter'), ('draft', 'book', 'draft-book', 'featured');
 `);
	const event = {
		locals: { db, user: { id: 'member' }, permissions: new Set(['access:general']) },
		params: { slug: 'theme' }
	};
	const request = (fields) =>
		new Request('https://club.example.test/themes/theme/edit', {
			method: 'POST',
			body: new URLSearchParams(fields)
		});
	const act = (name, fields = {}) => actions[name]({ ...event, request: request(fields) });
	return { db, sqlite, event, act, request };
}

test('members can edit every theme field, archive themes, and restore them', async () => {
	const { act, event, sqlite } = fixture();
	assert.equal(
		(
			await act('update', {
				name: 'New Name',
				description: 'Pitch',
				guideSource: '**Time** travel <script>alert(1)</script>',
				exampleText: 'Example',
				status: 'archived'
			})
		).updated,
		true
	);
	let row = sqlite.prepare('SELECT * FROM themes').get();
	assert.equal(row.slug, 'theme');
	assert.equal(row.name, 'New Name');
	assert.equal(row.description, 'Pitch');
	assert.equal(row.example_text, 'Example');
	assert.match(row.guide_html, /<strong>Time<\/strong>/);
	assert.doesNotMatch(row.guide_html, /<script>/);
	assert.ok(row.archived_at);
	assert.equal((await loadThemes(event)).themes[0].status, 'archived');
	await act('update', { name: 'New Name', status: 'shortlist' });
	row = sqlite.prepare('SELECT * FROM themes').get();
	assert.equal(row.status, 'shortlist');
	assert.equal(row.archived_at, null);
});

test('member theme editing validates the name, status, and theme', async () => {
	const { act, event, sqlite } = fixture();
	assert.equal((await act('update', { name: ' ', status: 'idea' })).status, 400);
	assert.equal((await act('update', { name: 'Valid', status: 'unknown' })).status, 400);
	assert.equal(sqlite.prepare('SELECT name FROM themes').get().name, 'Theme');
	event.params.slug = 'missing';
	assert.equal((await act('update', { name: 'Valid', status: 'idea' })).status, 404);
	await assert.rejects(load(event), (error) => error.status === 404);
});

test('members can link and remove books and backfill only visible session books', async () => {
	const { act, event, sqlite } = fixture();
	assert.equal((await act('addBook', { bookId: 'book' })).themeBookAdded, true);
	await act('addBook', { bookId: 'book' });
	assert.equal(sqlite.prepare('SELECT count(*) AS n FROM theme_books').get().n, 1);
	assert.equal((await act('removeBook', { bookId: 'book' })).themeBookRemoved, true);
	assert.equal(sqlite.prepare('SELECT count(*) AS n FROM theme_books').get().n, 0);
	assert.equal((await act('backfillBooks')).addedCount, 1);
	const page = await load(event);
	assert.deepEqual(
		page.sessions.map((session) => session.id),
		['visible']
	);
	assert.deepEqual(
		page.linkedBooks.map((entry) => entry.book.id),
		['book']
	);
	assert.equal('email' in page.submitter, false);
});

test('members can import resolved book URLs', async () => {
	const { act, sqlite } = fixture();
	sqlite.exec(
		"INSERT INTO subject_sources (id, source_type, source_url, source_key, subject_type, subject_id, fetch_status) VALUES ('source', 'hardcover', 'https://hardcover.app/books/book', 'book', 'book', 'book', 'resolved')"
	);
	assert.equal(
		(await act('addBooks', { bookUrls: 'https://hardcover.app/books/book' })).linkedCount,
		1
	);
	assert.equal(
		sqlite.prepare('SELECT added_by_user_id FROM theme_books').get().added_by_user_id,
		'member'
	);
});

test('member theme routes reject users without general access on every mutation', async () => {
	const { act, event, request } = fixture();
	event.locals.permissions.clear();
	await assert.rejects(
		async () => load(event),
		(error) => error.status === 403
	);
	for (const action of Object.keys(actions)) {
		await assert.rejects(act(action), (error) => error.status === 403, action);
	}
	await assert.rejects(
		themeActions.create({ ...event, request: request({ name: 'Valid' }) }),
		(error) => error.status === 403
	);
});

test('legacy admin URLs redirect to the shared member theme pages', () => {
	assert.throws(
		() => oldList({}),
		(error) => error.status === 303 && error.location === '/themes'
	);
	assert.throws(
		() => oldEditor({ params: { slug: 'theme' } }),
		(error) => error.status === 303 && error.location === '/themes/theme/edit'
	);
});
