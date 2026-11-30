import { and, asc, desc, eq, isNotNull, isNull, ne } from 'drizzle-orm';
import type { ORM } from './db';
import { bookLists, bookListEntries, bookListContributions, books, users } from './db/schema';

// Public and member views share this explicit projection. Curator records never enter it.
export const listFields = {
	id: bookLists.id,
	slug: bookLists.slug,
	name: bookLists.name,
	description: bookLists.description,
	numbered: bookLists.numbered,
	showContributors: bookLists.showContributors,
	updatedAt: bookLists.updatedAt
};

export async function visibleBookLists(db: ORM, publicOnly = false) {
	return db
		.select(listFields)
		.from(bookLists)
		.where(publicOnly ? eq(bookLists.status, 'public') : ne(bookLists.status, 'draft'))
		.orderBy(desc(bookLists.createdAt), asc(bookLists.id))
		.all();
}

export async function visibleBookList(db: ORM, slug: string, publicOnly = false) {
	const list = await db
		.select(listFields)
		.from(bookLists)
		.where(
			and(
				eq(bookLists.slug, slug),
				publicOnly ? eq(bookLists.status, 'public') : ne(bookLists.status, 'draft')
			)
		)
		.get();
	if (!list) return null;
	const entries = await db
		.select({
			id: bookListEntries.id,
			note: bookListEntries.note,
			book: {
				id: books.id,
				slug: books.slug,
				title: books.title,
				subtitle: books.subtitle,
				authorText: books.authorText,
				coverUrl: books.coverUrl,
				isbn13: books.isbn13,
				firstPublishYear: books.firstPublishYear,
				hardcoverUrl: books.hardcoverUrl,
				goodreadsUrl: books.goodreadsUrl
			}
		})
		.from(bookListEntries)
		.innerJoin(books, eq(bookListEntries.bookId, books.id))
		.where(and(eq(bookListEntries.listId, list.id), isNull(books.deletedAt)))
		.orderBy(asc(bookListEntries.position), asc(bookListEntries.id))
		.all();
	const contributors = list.showContributors
		? await db
				.select({
					entryId: bookListContributions.entryId,
					displayName: users.displayName
				})
				.from(bookListContributions)
				.innerJoin(bookListEntries, eq(bookListContributions.entryId, bookListEntries.id))
				.innerJoin(users, eq(bookListContributions.userId, users.id))
				.where(
					and(
						eq(bookListEntries.listId, list.id),
						isNotNull(bookListContributions.consentedAt),
						eq(users.status, 'active')
					)
				)
				.orderBy(asc(users.displayName), asc(users.id))
				.all()
		: [];
	return {
		...list,
		entries: entries.map((entry) => ({
			...entry,
			...(list.showContributors
				? {
						contributors: contributors
							.filter((c) => c.entryId === entry.id)
							.map((c) => ({ displayName: c.displayName }))
					}
				: {})
		}))
	};
}

// Avoid shared caches retaining member names after consent is revoked.
export const publicListHeaders = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Methods': 'GET, OPTIONS',
	'Cache-Control': 'no-store'
};
