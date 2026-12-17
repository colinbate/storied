import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { sessions, themes } from '$lib/server/db/schema';
import { hasSessionEnded } from '$shared/session-lifecycle';
import { sessionAccessCondition } from '$lib/server/session-lifecycle';
import { RSVP_STATUS_LABELS } from '$lib/rsvp-status';
import { getAttendedSessionIds, getCurrentUserSessionRsvp } from '$lib/server/rsvp';
import { asc, desc, eq } from 'drizzle-orm';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) {
		throw redirect(302, '/auth/login');
	}

	const rawRows = await locals.db
		.select({ session: sessions, themeName: themes.name, themeDescription: themes.description })
		.from(sessions)
		.leftJoin(themes, eq(sessions.themeId, themes.id))
		.where(sessionAccessCondition(locals))
		.orderBy(asc(sessions.startsAt), desc(sessions.createdAt))
		.all();
	const { db, user } = locals;
	const now = new Date();
	const attended = await getAttendedSessionIds(db, user.id);
	const rows = await Promise.all(
		rawRows.map(async ({ session, themeName, themeDescription }) => {
			const isPast =
				session.status === 'past' ||
				(session.status === 'scheduled' && hasSessionEnded(session, now));
			let memberLabel = null;
			if (isPast) {
				if (attended.has(session.id)) memberLabel = 'You attended';
			} else {
				const rsvp = await getCurrentUserSessionRsvp(db, session.id, user.id);
				if (rsvp) memberLabel = RSVP_STATUS_LABELS[rsvp.attendanceStatus];
			}
			return {
				...session,
				isPast,
				memberLabel,
				themeTitle: themeName ?? session.themeTitle,
				themeSummary: themeDescription ?? session.themeSummary
			};
		})
	);
	return {
		draftSessions: rows.filter((session) => session.status === 'draft'),
		upcomingSessions: rows.filter((session) => session.status === 'scheduled' && !session.isPast),
		cancelledSessions: rows.filter((session) => session.status === 'cancelled'),
		currentSessions: rows.filter((session) => session.status === 'current'),
		pastSessions: rows.filter((session) => session.isPast).reverse()
	};
};
