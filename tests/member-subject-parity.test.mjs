import assert from 'node:assert/strict';
import test from 'node:test';
import { database } from './database.mjs';
import { actions as bookActions } from '../src/routes/books/[slug]/+page.server.ts';
import { actions as seriesActions } from '../src/routes/series/[slug]/+page.server.ts';

function fixture(kind) {
	const { db, sqlite } = database();
	sqlite.exec(`
		INSERT INTO users (id, email, display_name) VALUES ('member', 'member@example.test', 'Member');
		INSERT INTO books (id, slug, title) VALUES ('subject', 'subject', 'Book');
		INSERT INTO series (id, slug, title) VALUES ('subject', 'subject', 'Series');
	`);
	const actions = kind === 'book' ? bookActions : seriesActions;
	const event = {
		locals: { db, user: { id: 'member' }, permissions: new Set(['access:general']) },
		params: { slug: 'subject' }
	};
	const act = (action, fields = {}) =>
		actions[action]({
			...event,
			request: new Request('https://club.example.test/subject', {
				method: 'POST',
				body: new URLSearchParams(fields)
			})
		});
	const row = () => sqlite.prepare('SELECT * FROM user_subjects WHERE subject_type = ?').get(kind);
	return { sqlite, event, act, row };
}

for (const kind of ['book', 'series']) {
	test(`${kind} reading status supports every option, clearing, and validation`, async () => {
		const { act, row } = fixture(kind);
		for (const readingStatus of ['want_to_read', 'reading', 'read', 'did_not_finish']) {
			assert.equal((await act('updateStatus', { readingStatus })).statusUpdated, true);
			assert.equal(row().reading_status, readingStatus);
		}
		for (const readingStatus of ['', 'invalid']) {
			assert.equal((await act('updateStatus', { readingStatus })).status, 400);
			assert.equal(row().reading_status, 'did_not_finish');
		}
		await act('updateStatus', { readingStatus: '__clear__' });
		assert.equal(row(), undefined);
		await act('updateStatus', { readingStatus: '__clear__' });
		assert.equal(row(), undefined);
	});

	test(`${kind} clearing reading status preserves notes, spoiler settings, opinions and profile features`, async () => {
		const { act, row, sqlite } = fixture(kind);
		await act('updateNote', { note: 'Release notes.', containsSpoilers: 'on' });
		await act('toggleNotRecommend');
		await act('updateStatus', { readingStatus: 'read' });
		sqlite.exec('UPDATE user_subjects SET featured_on_profile = 1, featured_order = 2');
		await act('updateStatus', { readingStatus: '__clear__' });
		assert.equal(row().note, 'Release notes.');
		assert.equal(row().contains_spoilers, 1);
		assert.equal(row().is_not_recommended, 1);
		assert.equal(row().is_recommended, 0);
		assert.equal(row().featured_on_profile, 1);
		assert.equal(row().featured_order, 2);
	});

	test(`${kind} blank notes leave no empty relationship and do not alter another subject type`, async () => {
		const { act, sqlite } = fixture(kind);
		await act('updateNote', { note: '  ', containsSpoilers: 'on' });
		assert.equal(sqlite.prepare('SELECT count(*) AS n FROM user_subjects').get().n, 0);
		await act('updateNote', { note: 'A note.' });
		const rows = sqlite.prepare('SELECT subject_type, note FROM user_subjects').all();
		assert.equal(rows.length, 1);
		assert.equal(rows[0].subject_type, kind);
		await act('updateNote', { note: '' });
		assert.equal(sqlite.prepare('SELECT count(*) AS n FROM user_subjects').get().n, 0);
	});

	test(`${kind} reading status rejects logged-out users and unavailable subjects`, async () => {
		const { act, event, sqlite } = fixture(kind);
		event.locals.user = null;
		await assert.rejects(
			act('updateStatus', { readingStatus: 'read' }),
			(error) => error.status === 302
		);
		event.locals.user = { id: 'member' };
		event.params.slug = 'missing';
		await assert.rejects(
			act('updateStatus', { readingStatus: 'read' }),
			(error) => error.status === 404
		);
		event.params.slug = 'subject';
		sqlite.exec(`UPDATE ${kind === 'book' ? 'books' : 'series'} SET deleted_at = '2026-12-10'`);
		await assert.rejects(
			act('updateStatus', { readingStatus: 'read' }),
			(error) => error.status === 404
		);
	});
}
