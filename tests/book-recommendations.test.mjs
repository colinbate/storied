import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { database } from './database.mjs';
import { actions, load } from '../src/routes/books/[slug]/+page.server.ts';

function fixture() {
	const { db, sqlite } = database();
	sqlite.exec(`
 INSERT INTO users (id, email, display_name) VALUES ('member', 'member@example.test', 'Member'), ('other', 'other@example.test', 'Other');
 INSERT INTO books (id, slug, title) VALUES ('book', 'book', 'Book');
 `);
	const event = {
		locals: { db, user: { id: 'member' }, permissions: new Set(['access:general']) },
		params: { slug: 'book' }
	};
	const act = (name, fields = {}) =>
		actions[name]({
			...event,
			request: new Request('https://club.example.test/books/book', {
				method: 'POST',
				body: new URLSearchParams(fields)
			})
		});
	const opinion = () => ({
		...sqlite
			.prepare(
				'SELECT is_recommended AS positive, is_not_recommended AS negative FROM user_subjects WHERE user_id = ?'
			)
			.get('member')
	});
	return { db, sqlite, event, act, opinion };
}

test('book opinions switch in either direction and each can be cleared', async () => {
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

test('clearing or editing notes and reading progress preserves a negative opinion', async () => {
	const { act, opinion, sqlite } = fixture();
	await act('toggleNotRecommend');
	await act('updateNote', { note: 'Too many time loops.', containsSpoilers: 'on' });
	await act('updateStatus', { readingStatus: 'did_not_finish' });
	await act('updateStatus', { readingStatus: '__clear__' });
	await act('updateNote', { note: '' });
	assert.deepEqual(opinion(), { positive: 0, negative: 1 });
	assert.equal(sqlite.prepare('SELECT note FROM user_subjects').get().note, null);
});

test('positive and negative totals and member activity stay separate', async () => {
	const { act, event, sqlite } = fixture();
	sqlite.exec(
		"INSERT INTO user_subjects (user_id, subject_type, subject_id, is_recommended) VALUES ('other', 'book', 'book', 1)"
	);
	await act('toggleNotRecommend');
	const page = await load(event);
	assert.equal(page.stats.recommendations, 1);
	assert.equal(page.stats.notRecommendations, 1);
	assert.equal(page.myBookRelation.isNotRecommended, true);
	assert.equal(page.memberConnections.length, 2);
	assert.equal(
		page.memberConnections.find((item) => item.member.id === 'member').relation.isNotRecommended,
		true
	);
	await act('toggleNotRecommend');
	const cleared = await load(event);
	assert.equal(cleared.stats.notRecommendations, 0);
	assert.equal(cleared.memberConnections.length, 1);
});

test('recommendations require login and reject missing or deleted books', async () => {
	for (const action of ['toggleRecommend', 'toggleNotRecommend']) {
		const { act, event, sqlite } = fixture();
		event.locals.user = null;
		await assert.rejects(act(action), (error) => error.status === 302);
		event.locals.user = { id: 'member' };
		event.params.slug = 'missing';
		await assert.rejects(act(action), (error) => error.status === 404);
		event.params.slug = 'book';
		sqlite.exec("UPDATE books SET deleted_at = '2026-12-10'");
		await assert.rejects(act(action), (error) => error.status === 404);
	}
});

test('the migration preserves existing recommendations and prevents conflicting opinions', () => {
	const { sqlite } = database('0045_negative_recommendations.sql');
	sqlite.exec(`
 INSERT INTO users (id, email, display_name) VALUES ('member', 'member@example.test', 'Member');
 INSERT INTO user_subjects (user_id, subject_type, subject_id, is_recommended, note) VALUES ('member', 'book', 'book', 1, 'Keep this note.');
 `);
	sqlite.exec(readFileSync('migrations/0045_negative_recommendations.sql', 'utf8'));
	const row = sqlite.prepare('SELECT * FROM user_subjects').get();
	assert.equal(row.is_recommended, 1);
	assert.equal(row.is_not_recommended, 0);
	assert.equal(row.note, 'Keep this note.');
	assert.throws(
		() => sqlite.exec('UPDATE user_subjects SET is_not_recommended = 1'),
		/CHECK constraint failed/
	);
	assert.throws(
		() => sqlite.exec('UPDATE user_subjects SET is_not_recommended = 2'),
		/CHECK constraint failed/
	);
});
