import { error, fail } from '@sveltejs/kit';
import type { Actions } from '@sveltejs/kit';
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import { books, sessionSubjects, sessions, themeBooks, themes, users } from '$lib/server/db/schema';
import { requirePermission } from '$lib/server/auth';
import { detectSubjectLinks } from '$lib/server/book-links';
import { renderMarkdown } from '$lib/server/markdown';
import { ensureSubjectSource } from '$lib/server/subject-sources';
import { isThemeStatus } from '$lib/server/themes';
import { sessionAccessCondition } from '$lib/server/session-lifecycle';

function optionalString(data: FormData, key: string) {
	return data.get(key)?.toString().trim() || null;
}

async function findTheme(locals: App.Locals, slug: string | undefined) {
	if (!slug) return undefined;
	return locals.db.select().from(themes).where(eq(themes.slug, slug)).get();
}

export async function loadThemeEditor(locals: App.Locals, slug: string) {
	const themeEntry = await locals.db
		.select({
			theme: themes,
			submitter: {
				id: users.id,
				displayName: users.displayName
			}
		})
		.from(themes)
		.leftJoin(users, eq(themes.submittedByUserId, users.id))
		.where(eq(themes.slug, slug))
		.get();
	if (!themeEntry) throw error(404, 'Theme not found');

	const [bookRows, linkedBookRows, sessionRows] = await Promise.all([
		locals.db
			.select({
				id: books.id,
				slug: books.slug,
				title: books.title,
				authorText: books.authorText,
				coverUrl: books.coverUrl
			})
			.from(books)
			.where(isNull(books.deletedAt))
			.orderBy(asc(books.title))
			.all(),
		locals.db
			.select({
				link: themeBooks,
				book: {
					id: books.id,
					slug: books.slug,
					title: books.title,
					authorText: books.authorText,
					coverUrl: books.coverUrl
				}
			})
			.from(themeBooks)
			.innerJoin(books, eq(themeBooks.bookId, books.id))
			.where(and(eq(themeBooks.themeId, themeEntry.theme.id), isNull(books.deletedAt)))
			.orderBy(asc(books.title))
			.all(),
		locals.db
			.select()
			.from(sessions)
			.where(and(eq(sessions.themeId, themeEntry.theme.id), sessionAccessCondition(locals)))
			.orderBy(desc(sessions.startsAt), desc(sessions.createdAt))
			.all()
	]);

	return { ...themeEntry, books: bookRows, linkedBooks: linkedBookRows, sessions: sessionRows };
}

export function createThemeEditorActions(permission: string) {
	return {
		update: async ({ request, params, locals }) => {
			requirePermission(locals, permission);
			const theme = await findTheme(locals, params.slug);
			if (!theme) return fail(404, { error: 'Theme not found.' });

			const data = await request.formData();
			const name = optionalString(data, 'name');
			if (!name || name.length < 2) {
				return fail(400, { error: 'Theme name must be at least 2 characters.' });
			}
			const status = data.get('status');
			if (!isThemeStatus(status)) return fail(400, { error: 'Choose a valid theme status.' });
			const guideSource = optionalString(data, 'guideSource');
			const now = new Date().toISOString();
			await locals.db
				.update(themes)
				.set({
					name,
					description: optionalString(data, 'description'),
					exampleText: optionalString(data, 'exampleText'),
					guideSource,
					guideHtml: guideSource ? renderMarkdown(guideSource) : null,
					status,
					selectedAt: status === 'selected' ? (theme.selectedAt ?? now) : theme.selectedAt,
					archivedAt: status === 'archived' ? (theme.archivedAt ?? now) : null,
					updatedAt: now
				})
				.where(eq(themes.id, theme.id));

			return { updated: true };
		},

		addBook: async ({ request, params, locals, platform }) => {
			requirePermission(locals, permission);
			const theme = await findTheme(locals, params.slug);
			if (!theme) return fail(404, { error: 'Theme not found.' });

			const data = await request.formData();
			const bookId = optionalString(data, 'bookId');
			const url = optionalString(data, 'url');
			if (url) {
				const links = detectSubjectLinks(url);
				if (links.length !== 1 || links[0].subjectKind !== 'book') {
					return fail(400, { error: 'Use one Goodreads or Hardcover book URL.' });
				}
				const result = await ensureSubjectSource(locals.db, links[0], platform?.env, {
					themeBookLink: { themeId: theme.id, addedByUserId: locals.user?.id ?? null }
				});
				return result.resolvedSubjectId ? { themeBookAdded: true } : { themeBookQueued: true };
			}

			if (!bookId) return fail(400, { error: 'Choose a book or enter a book URL.' });
			const book = await locals.db
				.select({ id: books.id })
				.from(books)
				.where(and(eq(books.id, bookId), isNull(books.deletedAt)))
				.get();
			if (!book) return fail(404, { error: 'Book not found.' });

			await locals.db
				.insert(themeBooks)
				.values({ themeId: theme.id, bookId, addedByUserId: locals.user?.id ?? null })
				.onConflictDoNothing();
			return { themeBookAdded: true };
		},

		addBooks: async ({ request, params, locals, platform }) => {
			requirePermission(locals, permission);
			const theme = await findTheme(locals, params.slug);
			if (!theme) return fail(404, { error: 'Theme not found.' });

			const data = await request.formData();
			const bookUrls = data.get('bookUrls')?.toString() ?? '';
			const lines = bookUrls.split(/\r?\n/);
			const entries = lines
				.map((url, index) => ({ url: url.trim(), line: index + 1 }))
				.filter((entry) => entry.url);
			if (entries.length === 0 || entries.length > 50) {
				return fail(400, { error: 'Enter between 1 and 50 book URLs, one per line.', bookUrls });
			}

			const links = new Map<string, ReturnType<typeof detectSubjectLinks>[number]>();
			for (const entry of entries) {
				const validUrl =
					/^https?:\/\/(?:www\.)?(?:hardcover\.app\/books\/[a-z0-9][a-z0-9-]*|goodreads\.com\/book\/show\/\d+[\w.-]*)\/?(?:[?#]\S*)?$/i.test(
						entry.url
					);
				const detected = detectSubjectLinks(entry.url);
				if (!validUrl || detected.length !== 1 || detected[0].subjectKind !== 'book') {
					return fail(400, {
						error: `Line ${entry.line}: use one Goodreads or Hardcover book URL. No books were added.`,
						bookUrls
					});
				}
				const link = detected[0];
				links.set(`${link.sourceType}:${link.sourceKey}`, link);
			}

			let linkedCount = 0;
			let queuedCount = 0;
			try {
				for (const link of links.values()) {
					const result = await ensureSubjectSource(locals.db, link, platform?.env, {
						themeBookLink: { themeId: theme.id, addedByUserId: locals.user?.id ?? null }
					});
					if (result.resolvedSubjectId) linkedCount++;
					else queuedCount++;
				}
			} catch (cause) {
				console.error('Unable to import theme books:', cause);
				return fail(503, {
					error: `Import stopped after ${linkedCount} linked and ${queuedCount} queued. Retry the list to finish; existing links are kept.`,
					bookUrls
				});
			}

			return {
				bulkBookMessage: `${linkedCount} linked to theme. ${queuedCount} queued and will be linked after import.`,
				linkedCount,
				queuedCount
			};
		},

		removeBook: async ({ request, params, locals }) => {
			requirePermission(locals, permission);
			const theme = await findTheme(locals, params.slug);
			if (!theme) return fail(404, { error: 'Theme not found.' });

			const data = await request.formData();
			const bookId = optionalString(data, 'bookId');
			if (!bookId) return fail(400, { error: 'Missing theme book link.' });
			await locals.db
				.delete(themeBooks)
				.where(and(eq(themeBooks.themeId, theme.id), eq(themeBooks.bookId, bookId)));
			return { themeBookRemoved: true };
		},

		backfillBooks: async ({ params, locals }) => {
			requirePermission(locals, permission);
			const theme = await findTheme(locals, params.slug);
			if (!theme) return fail(404, { error: 'Theme not found.' });

			const eligible = await locals.db
				.select({ bookId: sessionSubjects.subjectId })
				.from(sessionSubjects)
				.innerJoin(sessions, eq(sessionSubjects.sessionId, sessions.id))
				.innerJoin(books, eq(sessionSubjects.subjectId, books.id))
				.where(
					and(
						eq(sessions.themeId, theme.id),
						sessionAccessCondition(locals),
						eq(sessionSubjects.subjectType, 'book'),
						inArray(sessionSubjects.status, ['starter', 'featured']),
						isNull(books.deletedAt)
					)
				)
				.groupBy(sessionSubjects.subjectId)
				.all();
			const existing = new Set(
				(
					await locals.db
						.select({ bookId: themeBooks.bookId })
						.from(themeBooks)
						.where(eq(themeBooks.themeId, theme.id))
						.all()
				).map((entry) => entry.bookId)
			);
			const additions = eligible.filter((entry) => !existing.has(entry.bookId));

			if (additions.length > 0) {
				await locals.db
					.insert(themeBooks)
					.values(
						additions.map((entry) => ({
							themeId: theme.id,
							bookId: entry.bookId,
							addedByUserId: locals.user?.id ?? null
						}))
					)
					.onConflictDoNothing();
			}

			return { themeBooksBackfilled: true, addedCount: additions.length };
		}
	} satisfies Actions;
}
