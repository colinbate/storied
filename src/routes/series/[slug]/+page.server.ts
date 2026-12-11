import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { loadClassificationsBySubject } from '$lib/server/classifications';
import {
	series,
	seriesBooks,
	books,
	genres,
	genreLinks,
	userSubjects,
	threadSubjects,
	threads,
	users
} from '$lib/server/db/schema';
import { eq, and, isNull, isNotNull, desc, asc, sql, or, ne } from 'drizzle-orm';
import { renderMarkdown } from '$lib/server/markdown';
import { threadAccessCondition, threadViewer } from '$lib/server/thread-access';

const SUBJECT = 'series';

export const load: PageServerLoad = async ({ params, locals }) => {
	if (!locals.user) {
		throw redirect(302, '/auth/login');
	}

	const seriesRecord = await locals.db
		.select()
		.from(series)
		.where(eq(series.slug, params.slug))
		.get();

	if (!seriesRecord || seriesRecord.deletedAt) {
		throw error(404, 'Series not found');
	}
	const seriesClassifications = await loadClassificationsBySubject(locals.db, 'series', [
		seriesRecord.id
	]);

	const seriesGenres = await locals.db
		.select({
			id: genres.id,
			name: genres.name,
			slug: genres.slug
		})
		.from(genreLinks)
		.innerJoin(genres, eq(genreLinks.genreId, genres.id))
		.where(and(eq(genreLinks.subjectType, SUBJECT), eq(genreLinks.subjectId, seriesRecord.id)))
		.orderBy(asc(genres.name))
		.all();

	const mySeriesRelation = await locals.db
		.select()
		.from(userSubjects)
		.where(
			and(
				eq(userSubjects.userId, locals.user.id),
				eq(userSubjects.subjectType, SUBJECT),
				eq(userSubjects.subjectId, seriesRecord.id)
			)
		)
		.get();

	const relatedThreads = await locals.db
		.select({
			thread: {
				id: threads.id,
				title: threads.title,
				slug: threads.slug,
				replyCount: threads.replyCount,
				createdAt: threads.createdAt
			},
			author: {
				id: users.id,
				displayName: users.displayName,
				avatarUrl: users.avatarUrl
			}
		})
		.from(threadSubjects)
		.innerJoin(threads, eq(threadSubjects.threadId, threads.id))
		.innerJoin(users, eq(threads.authorUserId, users.id))
		.where(
			and(
				eq(threadSubjects.subjectType, SUBJECT),
				eq(threadSubjects.subjectId, seriesRecord.id),
				isNull(threads.deletedAt),
				threadAccessCondition(locals.db, threadViewer(locals))
			)
		)
		.orderBy(desc(threads.createdAt))
		.all();

	const seenIds = new Set<string>();
	const uniqueThreads = relatedThreads.filter(({ thread }) => {
		if (seenIds.has(thread.id)) return false;
		seenIds.add(thread.id);
		return true;
	});

	const recommendCount = await locals.db.$count(
		userSubjects,
		and(
			eq(userSubjects.subjectType, SUBJECT),
			eq(userSubjects.subjectId, seriesRecord.id),
			eq(userSubjects.isRecommended, true)
		)
	);

	const notRecommendCount = await locals.db.$count(
		userSubjects,
		and(
			eq(userSubjects.subjectType, SUBJECT),
			eq(userSubjects.subjectId, seriesRecord.id),
			eq(userSubjects.isNotRecommended, true)
		)
	);

	const readCount = await locals.db.$count(
		userSubjects,
		and(
			eq(userSubjects.subjectType, SUBJECT),
			eq(userSubjects.subjectId, seriesRecord.id),
			eq(userSubjects.readingStatus, 'read')
		)
	);

	const memberConnections = await locals.db
		.select({
			member: {
				id: users.id,
				displayName: users.displayName,
				avatarUrl: users.avatarUrl
			},
			relation: {
				readingStatus: userSubjects.readingStatus,
				isRecommended: userSubjects.isRecommended,
				isNotRecommended: userSubjects.isNotRecommended,
				note: userSubjects.note,
				containsSpoilers: userSubjects.containsSpoilers,
				updatedAt: userSubjects.updatedAt
			}
		})
		.from(userSubjects)
		.innerJoin(users, eq(userSubjects.userId, users.id))
		.where(
			and(
				eq(userSubjects.subjectType, SUBJECT),
				eq(userSubjects.subjectId, seriesRecord.id),
				eq(users.status, 'active'),
				or(
					eq(userSubjects.isRecommended, true),
					eq(userSubjects.isNotRecommended, true),
					ne(userSubjects.readingStatus, 'want_to_read'),
					isNotNull(userSubjects.note)
				)
			)
		)
		.orderBy(desc(userSubjects.isRecommended), desc(userSubjects.updatedAt))
		.all();

	const seriesEntries = await locals.db
		.select({
			book: {
				id: books.id,
				slug: books.slug,
				title: books.title,
				subtitle: books.subtitle,
				authorText: books.authorText,
				coverUrl: books.coverUrl,
				firstPublishYear: books.firstPublishYear
			},
			entry: {
				position: seriesBooks.position,
				positionSort: seriesBooks.positionSort
			}
		})
		.from(seriesBooks)
		.innerJoin(books, eq(seriesBooks.bookId, books.id))
		.where(and(eq(seriesBooks.seriesId, seriesRecord.id), isNull(books.deletedAt)))
		.orderBy(asc(seriesBooks.positionSort), asc(books.title))
		.all();
	const bookClassifications = await loadClassificationsBySubject(
		locals.db,
		'book',
		seriesEntries.map(({ book }) => book.id)
	);

	return {
		series: seriesRecord,
		classifications: seriesClassifications[seriesRecord.id] ?? [],
		seriesGenres,
		mySeriesRelation: mySeriesRelation ?? null,
		memberConnections: memberConnections.map((entry) => ({
			...entry,
			relation: {
				...entry.relation,
				noteHtml: entry.relation.note ? renderMarkdown(entry.relation.note) : null
			},
			canViewProfile: true
		})),
		relatedThreads: uniqueThreads,
		seriesEntries: seriesEntries.map(({ book, entry }) => ({
			book: { ...book, classifications: bookClassifications[book.id] ?? [] },
			entry
		})),
		stats: {
			recommendations: recommendCount,
			notRecommendations: notRecommendCount,
			readers: readCount
		}
	};
};

export const actions: Actions = {
	updateStatus: async ({ request, locals, params }) => {
		if (!locals.user) {
			throw redirect(302, '/auth/login');
		}

		const data = await request.formData();
		const readingStatus = data.get('readingStatus')?.toString();

		if (!readingStatus) {
			return fail(400, { error: 'Missing reading status.' });
		}

		await locals.db
			.insert(userSubjects)
			.values({
				userId: locals.user.id,
				subjectType: SUBJECT,
				subjectId: sql`(SELECT ${series.id} FROM ${series} WHERE ${series.slug} = ${params.slug})`,
				readingStatus
			})
			.onConflictDoUpdate({
				target: [userSubjects.userId, userSubjects.subjectType, userSubjects.subjectId],
				set: {
					readingStatus,
					updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`
				}
			});

		return { statusUpdated: true };
	},

	updateNote: async ({ request, locals, params }) => {
		if (!locals.user) {
			throw redirect(302, '/auth/login');
		}

		const seriesRecord = await locals.db
			.select()
			.from(series)
			.where(eq(series.slug, params.slug))
			.get();

		if (!seriesRecord || seriesRecord.deletedAt) {
			throw error(404, 'Series not found');
		}

		const data = await request.formData();
		const note = data.get('note')?.toString().trim() || null;
		const containsSpoilers = note ? data.get('containsSpoilers') === 'on' : false;

		const existing = await locals.db
			.select()
			.from(userSubjects)
			.where(
				and(
					eq(userSubjects.userId, locals.user.id),
					eq(userSubjects.subjectType, SUBJECT),
					eq(userSubjects.subjectId, seriesRecord.id)
				)
			)
			.get();

		if (!note && !existing) return { noteUpdated: true };

		if (
			!note &&
			existing &&
			!existing.isRecommended &&
			!existing.isNotRecommended &&
			!existing.featuredOnProfile
		) {
			if (existing.readingStatus === 'want_to_read') {
				await locals.db
					.delete(userSubjects)
					.where(
						and(
							eq(userSubjects.userId, locals.user.id),
							eq(userSubjects.subjectType, SUBJECT),
							eq(userSubjects.subjectId, seriesRecord.id)
						)
					);
				return { noteUpdated: true };
			}
		}

		await locals.db
			.insert(userSubjects)
			.values({
				userId: locals.user.id,
				subjectType: SUBJECT,
				subjectId: seriesRecord.id,
				note,
				containsSpoilers,
				readingStatus: existing?.readingStatus ?? 'want_to_read',
				isRecommended: existing?.isRecommended ?? false
			})
			.onConflictDoUpdate({
				target: [userSubjects.userId, userSubjects.subjectType, userSubjects.subjectId],
				set: {
					note,
					containsSpoilers,
					updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`
				}
			});

		return { noteUpdated: true };
	},

	toggleRecommend: async ({ locals, params }) => {
		if (!locals.user) {
			throw redirect(302, '/auth/login');
		}

		const seriesRecord = await locals.db
			.select()
			.from(series)
			.where(eq(series.slug, params.slug))
			.get();

		if (!seriesRecord || seriesRecord.deletedAt) {
			throw error(404, 'Series not found');
		}

		await locals.db
			.insert(userSubjects)
			.values({
				userId: locals.user.id,
				subjectType: SUBJECT,
				subjectId: seriesRecord.id,
				isRecommended: true
			})
			.onConflictDoUpdate({
				target: [userSubjects.userId, userSubjects.subjectType, userSubjects.subjectId],
				set: {
					isRecommended: sql`1 - ${userSubjects.isRecommended}`,
					isNotRecommended: false,
					updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`
				}
			});

		return { recommendToggled: true };
	},

	toggleNotRecommend: async ({ locals, params }) => {
		if (!locals.user) {
			throw redirect(302, '/auth/login');
		}

		const seriesRecord = await locals.db
			.select()
			.from(series)
			.where(eq(series.slug, params.slug))
			.get();

		if (!seriesRecord || seriesRecord.deletedAt) {
			throw error(404, 'Series not found');
		}

		await locals.db
			.insert(userSubjects)
			.values({
				userId: locals.user.id,
				subjectType: SUBJECT,
				subjectId: seriesRecord.id,
				isNotRecommended: true
			})
			.onConflictDoUpdate({
				target: [userSubjects.userId, userSubjects.subjectType, userSubjects.subjectId],
				set: {
					isRecommended: false,
					isNotRecommended: sql`1 - ${userSubjects.isNotRecommended}`,
					updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`
				}
			});

		return { recommendToggled: true };
	}
};
