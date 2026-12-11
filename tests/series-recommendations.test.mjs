import assert from 'node:assert/strict';
import test from 'node:test';
import { database } from './database.mjs';
import { actions, load } from '../src/routes/series/[slug]/+page.server.ts';

function fixture() {
	const { db, sqlite } = database();
	sqlite.exec(`
		INSERT INTO users (id, email, display_name) VALUES
			('member', 'member@example.test', 'Member'), ('other', 'other@example.test', 'Other');
		INSERT INTO series (id, slug, title) VALUES ('series', 'series', 'Series');
		INSERT INTO books (id, slug, title) VALUES ('book', 'book', 'Book');
		INSERT INTO series_books (series_id, book_id) VALUES ('series', 'book');
	`);
	const event = {
		locals: { db, user: { id: 'member' }, permissions: new Set(['access:general']) },
		params: { slug: 'series' }
	};
	const act = (name, fields = {}) =>
		actions[name]({
			...event,
			request: new Request('https://club.example.test/series/series', {
				method: 'POST',
				body: new URLSearchParams(fields)
			})
		});
	const opinion = () => ({
		...sqlite
			.prepare(
				'SELECT is_recommended AS positive, is_not_recommended AS negative FROM user_subjects WHERE user_id = ? AND subject_type = ?'
			)
			.get('member', 'series')
	});
	return { sqlite, event, act, opinion };
}

test('series opinions switch in either direction and each can be cleared', async () => {
	const { act, opinion, sqlite } = fixture();
	await act('toggleNotRecommend');
	assert.deepEqual(opinion(), { positive: 0, negative: 1 });
	await act('toggleNotRecommend');
	assert.deepEqual(opinion(), { positive: 0, negative: 0 });
	await act('toggleRecommend');
	assert.deepEqual(opinion(), { positive: 1, negative: 0 });
	await act('toggleNotRecommend');
	assert.deepEqual(opinion(), { positive: 0, negative: 1 });
	await act('toggleRecommend');
	assert.deepEqual(opinion(), { positive: 1, negative: 0 });
	await act('toggleRecommend');
	assert.deepEqual(opinion(), { positive: 0, negative: 0 });
	assert.equal(sqlite.prepare('SELECT count(*) AS n FROM user_subjects').get().n, 1);
});

test('series opinions preserve reading progress and notes without changing individual books', async () => {
	const { act, opinion, sqlite } = fixture();
	sqlite.exec(`
		INSERT INTO user_subjects (user_id, subject_type, subject_id, reading_status, note, is_recommended)
		VALUES ('member', 'series', 'series', 'read', 'Too many sequels.', 1),
			('member', 'book', 'book', 'read', 'Enjoyed the first one.', 1);
	`);
	await act('toggleNotRecommend');
	assert.deepEqual(opinion(), { positive: 0, negative: 1 });
	await act('updateStatus', { readingStatus: 'did_not_finish' });
	assert.deepEqual(opinion(), { positive: 0, negative: 1 });
	const row = sqlite.prepare("SELECT * FROM user_subjects WHERE subject_type = 'series'").get();
	assert.equal(row.note, 'Too many sequels.');
	assert.equal(row.reading_status, 'did_not_finish');
	const book = sqlite.prepare("SELECT * FROM user_subjects WHERE subject_type = 'book'").get();
	assert.equal(book.is_recommended, 1);
	assert.equal(book.is_not_recommended, 0);
	assert.equal(book.note, 'Enjoyed the first one.');
});

test('series pages report separate positive and negative totals and the current member opinion', async () => {
	const { act, event, sqlite } = fixture();
	sqlite.exec(
		"INSERT INTO user_subjects (user_id, subject_type, subject_id, is_recommended) VALUES ('other', 'series', 'series', 1)"
	);
	await act('toggleNotRecommend');
	const page = await load(event);
	assert.equal(page.stats.recommendations, 1);
	assert.equal(page.stats.notRecommendations, 1);
	assert.equal(page.mySeriesRelation.isNotRecommended, true);
	await act('toggleNotRecommend');
	assert.equal((await load(event)).stats.notRecommendations, 0);
});

test('series opinions and notes require login and reject missing or deleted series', async () => {
	for (const action of ['toggleRecommend', 'toggleNotRecommend', 'updateNote']) {
		const { act, event, sqlite } = fixture();
		event.locals.user = null;
		await assert.rejects(act(action), (error) => error.status === 302);
		event.locals.user = { id: 'member' };
		event.params.slug = 'missing';
		await assert.rejects(act(action), (error) => error.status === 404);
		event.params.slug = 'series';
		sqlite.exec("UPDATE series SET deleted_at = '2026-12-10'");
		await assert.rejects(act(action), (error) => error.status === 404);
	}
});

test('series notes save Markdown and spoiler state and expose sanitized member activity', async () => {
	const { act, event, sqlite } = fixture();
	const note = '**Next book:** expected next year. <script>alert(1)</script>';
	assert.equal(
		(await act('updateNote', { note: `  ${note}  `, containsSpoilers: 'on' })).noteUpdated,
		true
	);
	const row = sqlite.prepare('SELECT * FROM user_subjects').get();
	assert.equal(row.subject_type, 'series');
	assert.equal(row.user_id, 'member');
	assert.equal(row.note, note);
	assert.equal(row.contains_spoilers, 1);
	const page = await load(event);
	assert.equal(page.mySeriesRelation.note, note);
	assert.equal(page.mySeriesRelation.containsSpoilers, true);
	assert.equal(page.memberConnections.length, 1);
	assert.equal(page.memberConnections[0].member.id, 'member');
	assert.equal(page.memberConnections[0].relation.containsSpoilers, true);
	assert.match(page.memberConnections[0].relation.noteHtml, /<strong>Next book:<\/strong>/);
	assert.doesNotMatch(page.memberConnections[0].relation.noteHtml, /<script>|alert\(1\)/);
	await act('updateNote', { note: 'Release date confirmed.' });
	const edited = (await load(event)).mySeriesRelation;
	assert.equal(edited.note, 'Release date confirmed.');
	assert.equal(edited.containsSpoilers, false);
});

test('editing and clearing series notes preserve opinions, reading progress and profile features', async () => {
	for (const fields of [
		'is_recommended = 1',
		'is_not_recommended = 1',
		"reading_status = 'read'",
		'featured_on_profile = 1, featured_order = 2'
	]) {
		const { act, sqlite } = fixture();
		await act('updateNote', { note: 'Initial notes.', containsSpoilers: 'on' });
		sqlite.exec(`UPDATE user_subjects SET ${fields}`);
		const before = sqlite.prepare('SELECT * FROM user_subjects').get();
		await act('updateNote', { note: 'Updated notes.', containsSpoilers: 'on' });
		await act('updateNote', { note: '  ', containsSpoilers: 'on' });
		const after = sqlite.prepare('SELECT * FROM user_subjects').get();
		assert.equal(after.note, null);
		assert.equal(after.contains_spoilers, 0);
		for (const field of [
			'is_recommended',
			'is_not_recommended',
			'reading_status',
			'featured_on_profile',
			'featured_order'
		]) {
			assert.equal(after[field], before[field], `${fields}: ${field}`);
		}
	}
});

test('clearing the only series note removes the empty relationship without creating blank ones', async () => {
	const { act, event, sqlite } = fixture();
	await act('updateNote', { note: '  ', containsSpoilers: 'on' });
	assert.equal(sqlite.prepare('SELECT count(*) AS n FROM user_subjects').get().n, 0);
	await act('updateNote', { note: 'A note.', containsSpoilers: 'on' });
	await act('updateNote', { note: '' });
	assert.equal(sqlite.prepare('SELECT count(*) AS n FROM user_subjects').get().n, 0);
	assert.equal((await load(event)).memberConnections.length, 0);
});

test('series notes update only the current member and leave book notes untouched', async () => {
	const { act, sqlite } = fixture();
	sqlite.exec(`
		INSERT INTO user_subjects (user_id, subject_type, subject_id, note, contains_spoilers)
		VALUES ('other', 'series', 'series', 'Other member notes.', 1),
			('member', 'book', 'book', 'Book notes.', 1);
	`);
	await act('updateNote', { note: 'My series notes.', userId: 'other', subjectId: 'book' });
	assert.equal(
		sqlite.prepare("SELECT note FROM user_subjects WHERE user_id = 'other'").get().note,
		'Other member notes.'
	);
	assert.equal(
		sqlite.prepare("SELECT note FROM user_subjects WHERE subject_type = 'book'").get().note,
		'Book notes.'
	);
	assert.equal(
		sqlite
			.prepare(
				"SELECT note FROM user_subjects WHERE user_id = 'member' AND subject_type = 'series'"
			)
			.get().note,
		'My series notes.'
	);
});

test('series activity includes active member notes and excludes other subjects and inactive members', async () => {
	const { act, event, sqlite } = fixture();
	sqlite.exec(`
		INSERT INTO users (id, email, display_name, status) VALUES
			('pending', 'pending@example.test', 'Pending', 'pending'),
			('suspended', 'suspended@example.test', 'Suspended', 'suspended');
		INSERT INTO user_subjects (user_id, subject_type, subject_id, note) VALUES
			('pending', 'series', 'series', 'Pending note.'),
			('suspended', 'series', 'series', 'Suspended note.'),
			('other', 'book', 'book', 'Book note.');
	`);
	await act('updateNote', { note: 'Series release news.' });
	const page = await load(event);
	assert.deepEqual(
		page.memberConnections.map((entry) => entry.member.id),
		['member']
	);
});
