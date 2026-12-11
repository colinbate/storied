import { error, fail, redirect, type Actions } from '@sveltejs/kit';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { books, series, userSubjects } from './db/schema';

/** Keep personal book and series actions consistent. */
export function createMemberSubjectActions(subjectType: 'book' | 'series') {
	const table = subjectType === 'book' ? books : series;
	const label = subjectType === 'book' ? 'Book' : 'Series';
	async function findSubject(locals: App.Locals, slug: string | undefined) {
		const subject = await locals.db
			.select({ id: table.id })
			.from(table)
			.where(and(eq(table.slug, slug ?? ''), isNull(table.deletedAt)))
			.get();
		if (!subject) error(404, `${label} not found`);
		return subject;
	}
	return {
		updateStatus: async ({ request, locals, params }) => {
			if (!locals.user) {
				throw redirect(302, '/auth/login');
			}

			const data = await request.formData();
			const readingStatus = data.get('readingStatus')?.toString();

			if (!readingStatus) {
				return fail(400, { error: 'Missing reading status.' });
			}

			const subject = await findSubject(locals, params.slug);

			if (readingStatus === '__clear__') {
				const existing = await locals.db
					.select()
					.from(userSubjects)
					.where(
						and(
							eq(userSubjects.userId, locals.user.id),
							eq(userSubjects.subjectType, subjectType),
							eq(userSubjects.subjectId, subject.id)
						)
					)
					.get();

				if (existing) {
					if (
						existing.isRecommended ||
						existing.isNotRecommended ||
						existing.note ||
						existing.featuredOnProfile
					) {
						await locals.db
							.update(userSubjects)
							.set({
								readingStatus: 'want_to_read',
								updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`
							})
							.where(
								and(
									eq(userSubjects.userId, locals.user.id),
									eq(userSubjects.subjectType, subjectType),
									eq(userSubjects.subjectId, subject.id)
								)
							);
					} else {
						await locals.db
							.delete(userSubjects)
							.where(
								and(
									eq(userSubjects.userId, locals.user.id),
									eq(userSubjects.subjectType, subjectType),
									eq(userSubjects.subjectId, subject.id)
								)
							);
					}
				}

				return { statusUpdated: true };
			}

			if (!['want_to_read', 'reading', 'read', 'did_not_finish'].includes(readingStatus)) {
				return fail(400, { error: 'Choose a valid reading status.' });
			}

			await locals.db
				.insert(userSubjects)
				.values({
					userId: locals.user.id,
					subjectType,
					subjectId: subject.id,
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

			const subject = await findSubject(locals, params.slug);

			const data = await request.formData();
			const note = data.get('note')?.toString().trim() || null;
			const containsSpoilers = note ? data.get('containsSpoilers') === 'on' : false;

			const existing = await locals.db
				.select()
				.from(userSubjects)
				.where(
					and(
						eq(userSubjects.userId, locals.user.id),
						eq(userSubjects.subjectType, subjectType),
						eq(userSubjects.subjectId, subject.id)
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
								eq(userSubjects.subjectType, subjectType),
								eq(userSubjects.subjectId, subject.id)
							)
						);
					return { noteUpdated: true };
				}
			}

			await locals.db
				.insert(userSubjects)
				.values({
					userId: locals.user.id,
					subjectType,
					subjectId: subject.id,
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

			const subject = await findSubject(locals, params.slug);

			await locals.db
				.insert(userSubjects)
				.values({
					userId: locals.user.id,
					subjectType,
					subjectId: subject.id,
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
			if (!locals.user) throw redirect(302, '/auth/login');
			const subject = await findSubject(locals, params.slug);

			await locals.db
				.insert(userSubjects)
				.values({
					userId: locals.user.id,
					subjectType,
					subjectId: subject.id,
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
	} satisfies Actions;
}
