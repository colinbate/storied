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

test('series opinions require login and reject missing or deleted series', async () => {
	for (const action of ['toggleRecommend', 'toggleNotRecommend']) {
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
