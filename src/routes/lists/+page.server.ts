import type { PageServerLoad } from './$types';
import { visibleBookLists } from '$lib/server/book-lists';
import { requirePermission } from '$lib/server/auth';
export const load: PageServerLoad = async ({ locals }) => {
	requirePermission(locals, 'access:general');
	return { lists: await visibleBookLists(locals.db) };
};
