import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { requirePermission } from '$lib/server/auth';
import {
	bookLists,
	bookListEntries,
	bookListContributions,
	books,
	series,
	users
} from '$lib/server/db/schema';
import { newId } from '$lib/server/ids';

const text = (data: FormData, key: string) => data.get(key)?.toString().trim() || null;
async function findList(locals: App.Locals, slug: string) {
	requirePermission(locals, 'lists:edit');
	const list = await locals.db.select().from(bookLists).where(eq(bookLists.slug, slug)).get();
	if (!list) error(404, 'List not found.');
	return list;
}
const touch = (locals: App.Locals, id: string) =>
	locals.db
		.update(bookLists)
		.set({ updatedAt: new Date().toISOString() })
		.where(eq(bookLists.id, id));

export const load: PageServerLoad = async ({ locals, params }) => {
	const list = await findList(locals, params.slug);
	const [entries, catalog, seriesCatalog, members, contributions] = await Promise.all([
		locals.db
			.select({
				entry: bookListEntries,
				book: { title: books.title, deletedAt: books.deletedAt, authorText: books.authorText },
				series: { title: series.title, deletedAt: series.deletedAt, authorText: series.authorText }
			})
			.from(bookListEntries)
			.leftJoin(books, eq(bookListEntries.bookId, books.id))
			.leftJoin(series, eq(bookListEntries.seriesId, series.id))
			.where(eq(bookListEntries.listId, list.id))
			.orderBy(asc(bookListEntries.position), asc(bookListEntries.id))
			.all(),
		locals.db
			.select({ id: books.id, title: books.title, authorText: books.authorText })
			.from(books)
			.where(isNull(books.deletedAt))
			.orderBy(asc(books.title))
			.all(),
		locals.db
			.select({ id: series.id, title: series.title, authorText: series.authorText })
			.from(series)
			.where(isNull(series.deletedAt))
			.orderBy(asc(series.title))
			.all(),
		locals.db
			.select({ id: users.id, displayName: users.displayName })
			.from(users)
			.where(eq(users.status, 'active'))
			.orderBy(asc(users.displayName))
			.all(),
		locals.db
			.select({ contribution: bookListContributions, displayName: users.displayName })
			.from(bookListContributions)
			.innerJoin(bookListEntries, eq(bookListContributions.entryId, bookListEntries.id))
			.innerJoin(users, eq(bookListContributions.userId, users.id))
			.where(eq(bookListEntries.listId, list.id))
			.all()
	]);
	return {
		list,
		entries: entries.map(({ entry, book, series }) => ({
			entry,
			subject: {
				...(book ?? series)!,
				type: series ? ('series' as const) : ('book' as const)
			}
		})),
		books: catalog,
		series: seriesCatalog,
		members,
		contributions
	};
};

export const actions: Actions = {
	update: async ({ locals, params, request }) => {
		const list = await findList(locals, params.slug);
		const data = await request.formData();
		const name = text(data, 'name');
		const description = text(data, 'description');
		const status = text(data, 'status');
		if (
			!name ||
			name.length > 160 ||
			(description?.length ?? 0) > 5000 ||
			!['draft', 'members', 'public'].includes(status ?? '')
		)
			return fail(400, {
				error: 'Check the name, description (up to 5000 characters), and visibility.'
			});
		await locals.db
			.update(bookLists)
			.set({
				name,
				description,
				status: status as 'draft' | 'members' | 'public',
				numbered: data.has('numbered'),
				showContributors: data.has('showContributors'),
				updatedAt: new Date().toISOString()
			})
			.where(eq(bookLists.id, list.id));
		return { message: 'List saved.' };
	},
	addEntry: async ({ locals, params, request }) => {
		const list = await findList(locals, params.slug);
		const data = await request.formData();
		const bookId = text(data, 'bookId');
		const seriesId = text(data, 'seriesId');
		if ((!bookId && !seriesId) || (bookId && seriesId))
			return fail(400, { error: 'Choose one book or series from the library.' });
		const subject = bookId
			? await locals.db
					.select({ id: books.id })
					.from(books)
					.where(and(eq(books.id, bookId), isNull(books.deletedAt)))
					.get()
			: await locals.db
					.select({ id: series.id })
					.from(series)
					.where(and(eq(series.id, seriesId!), isNull(series.deletedAt)))
					.get();
		if (!subject) return fail(400, { error: 'Choose a book or series from the library.' });
		await locals.db.batch([
			locals.db
				.insert(bookListEntries)
				.values({
					id: newId(),
					listId: list.id,
					bookId,
					seriesId,
					position: sql`(SELECT coalesce(max(position), -1) + 1 FROM book_list_entries WHERE list_id = ${list.id})`
				})
				.onConflictDoNothing(),
			touch(locals, list.id)
		]);
		return { message: `${seriesId ? 'Series' : 'Book'} added to the list.` };
	},
	reorder: async ({ locals, params, request }) => {
		const list = await findList(locals, params.slug);
		const ids = (await request.formData()).getAll('entryId').map(String);
		if (!ids.length || new Set(ids).size !== ids.length)
			return fail(400, { error: 'Provide each entry once in the new order.' });
		const order = JSON.stringify(ids);
		// Validate membership inside the update so concurrent additions and removals cannot
		// turn an incomplete order into a partially saved list.
		const [saved] = await locals.db.batch([
			locals.db
				.update(bookListEntries)
				.set({
					position: sql`(SELECT CAST(key AS INTEGER) FROM json_each(${order}) WHERE value = ${bookListEntries.id})`
				})
				.where(
					and(
						eq(bookListEntries.listId, list.id),
						sql`(SELECT count(*) FROM book_list_entries WHERE list_id = ${list.id}) = ${ids.length}`,
						sql`NOT EXISTS (SELECT 1 FROM book_list_entries WHERE list_id = ${list.id} AND id NOT IN (SELECT value FROM json_each(${order})))`
					)
				)
				.returning({ id: bookListEntries.id }),
			touch(locals, list.id)
		]);
		if (saved.length !== ids.length)
			return fail(409, {
				error: 'The list changed. Review the current entries and try reordering again.'
			});
		return { message: 'List order saved.' };
	},
	saveEntry: async ({ locals, params, request }) => {
		const list = await findList(locals, params.slug);
		const data = await request.formData();
		const id = text(data, 'entryId');
		const entry =
			id &&
			(await locals.db
				.select()
				.from(bookListEntries)
				.where(and(eq(bookListEntries.id, id), eq(bookListEntries.listId, list.id)))
				.get());
		if (!entry) return fail(404, { error: 'List entry not found.' });
		const note = text(data, 'note');
		if ((note?.length ?? 0) > 5000)
			return fail(400, { error: 'Use up to 5000 characters for the entry note.' });
		let input: unknown;
		try {
			input = JSON.parse(text(data, 'contributions') ?? '[]');
		} catch {
			return fail(400, { error: 'Check the member contributions.' });
		}
		if (
			!Array.isArray(input) ||
			input.some(
				(c) =>
					!c ||
					typeof c.userId !== 'string' ||
					typeof c.privateNote !== 'string' ||
					typeof c.consent !== 'boolean' ||
					c.privateNote.length > 5000
			) ||
			new Set(input.map((c) => c.userId)).size !== input.length
		)
			return fail(400, {
				error: 'Choose each member once and use up to 5000 characters per private note.'
			});
		const contributions = input as { userId: string; privateNote: string; consent: boolean }[];
		const [existing, members] = await Promise.all([
			locals.db
				.select()
				.from(bookListContributions)
				.where(eq(bookListContributions.entryId, entry.id))
				.all(),
			locals.db
				.select({ id: users.id, status: users.status })
				.from(users)
				.where(
					sql`${users.id} IN (SELECT value FROM json_each(${JSON.stringify(contributions.map((c) => c.userId))}))`
				)
				.all()
		]);
		if (
			contributions.some(
				(c) =>
					!members.some(
						(m) =>
							m.id === c.userId &&
							(m.status === 'active' || existing.some((e) => e.userId === m.id))
					)
			)
		)
			return fail(400, { error: 'Choose an active member for each new contribution.' });
		const now = new Date().toISOString();
		await locals.db.batch([
			locals.db.update(bookListEntries).set({ note }).where(eq(bookListEntries.id, entry.id)),
			locals.db.delete(bookListContributions).where(eq(bookListContributions.entryId, entry.id)),
			...contributions.map((c) =>
				locals.db.insert(bookListContributions).values({
					entryId: entry.id,
					userId: c.userId,
					privateNote: c.privateNote.trim() || null,
					consentedAt: c.consent
						? (existing.find((e) => e.userId === c.userId)?.consentedAt ?? now)
						: null
				})
			),
			touch(locals, list.id)
		]);
		return { message: 'Entry details saved.' };
	},
	entry: async ({ locals, params, request }) => {
		const list = await findList(locals, params.slug);
		const data = await request.formData();
		const id = text(data, 'entryId');
		const entry =
			id &&
			(await locals.db
				.select()
				.from(bookListEntries)
				.where(and(eq(bookListEntries.id, id), eq(bookListEntries.listId, list.id)))
				.get());
		if (!entry) return fail(404, { error: 'List entry not found.' });
		const operation = text(data, 'operation');
		if (operation === 'remove') {
			await locals.db.batch([
				locals.db.delete(bookListEntries).where(eq(bookListEntries.id, entry.id)),
				touch(locals, list.id)
			]);
		} else if (operation === 'note') {
			const note = text(data, 'note');
			if ((note?.length ?? 0) > 5000)
				return fail(400, { error: 'Use up to 5000 characters for the entry note.' });
			await locals.db.batch([
				locals.db.update(bookListEntries).set({ note }).where(eq(bookListEntries.id, entry.id)),
				touch(locals, list.id)
			]);
		} else if (operation === 'up' || operation === 'down') {
			const rows = await locals.db
				.select()
				.from(bookListEntries)
				.where(eq(bookListEntries.listId, list.id))
				.orderBy(asc(bookListEntries.position), asc(bookListEntries.id))
				.all();
			const index = rows.findIndex((r) => r.id === entry.id);
			if (index < 0) return fail(404, { error: 'List entry not found.' });
			const other = index + (operation === 'up' ? -1 : 1);
			if (other < 0 || other >= rows.length) return { message: 'Order unchanged.' };
			[rows[index], rows[other]] = [rows[other], rows[index]];
			// One statement saves the complete order atomically, including any existing gaps.
			await locals.db.batch([
				locals.db
					.update(bookListEntries)
					.set({
						position: sql`(SELECT CAST(key AS INTEGER) FROM json_each(${JSON.stringify(rows.map((r) => r.id))}) WHERE value = ${bookListEntries.id})`
					})
					.where(
						and(
							eq(bookListEntries.listId, list.id),
							sql`${bookListEntries.id} IN (SELECT value FROM json_each(${JSON.stringify(rows.map((r) => r.id))}))`
						)
					),
				touch(locals, list.id)
			]);
		} else return fail(400, { error: 'Choose a valid entry action.' });
		return { message: 'List updated.' };
	},
	contribution: async ({ locals, params, request }) => {
		const list = await findList(locals, params.slug);
		const data = await request.formData();
		const entryId = text(data, 'entryId');
		const userId = text(data, 'userId');
		const entry =
			entryId &&
			(await locals.db
				.select()
				.from(bookListEntries)
				.where(and(eq(bookListEntries.id, entryId), eq(bookListEntries.listId, list.id)))
				.get());
		if (!entry || !userId) return fail(400, { error: 'Choose a list entry and member.' });
		if (data.get('operation') === 'remove') {
			await locals.db.batch([
				locals.db
					.delete(bookListContributions)
					.where(
						and(
							eq(bookListContributions.entryId, entry.id),
							eq(bookListContributions.userId, userId)
						)
					),
				touch(locals, list.id)
			]);
		} else {
			const member = await locals.db
				.select()
				.from(users)
				.where(and(eq(users.id, userId), eq(users.status, 'active')))
				.get();
			if (!member) return fail(400, { error: 'Choose an active member.' });
			const privateNote = text(data, 'privateNote');
			if ((privateNote?.length ?? 0) > 5000)
				return fail(400, { error: 'Use up to 5000 characters for the private note.' });
			const existing = await locals.db
				.select()
				.from(bookListContributions)
				.where(
					and(eq(bookListContributions.entryId, entry.id), eq(bookListContributions.userId, userId))
				)
				.get();
			const consentedAt = data.has('consent')
				? (existing?.consentedAt ?? new Date().toISOString())
				: null;
			await locals.db.batch([
				locals.db
					.insert(bookListContributions)
					.values({ entryId: entry.id, userId, privateNote, consentedAt })
					.onConflictDoUpdate({
						target: [bookListContributions.entryId, bookListContributions.userId],
						set: { privateNote, consentedAt }
					}),
				touch(locals, list.id)
			]);
		}
		return { message: 'Contribution updated.' };
	},
	delete: async ({ locals, params }) => {
		const list = await findList(locals, params.slug);
		await locals.db.delete(bookLists).where(eq(bookLists.id, list.id));
		redirect(303, '/admin/lists');
	}
};
