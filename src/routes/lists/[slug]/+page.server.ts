import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { visibleBookList } from '$lib/server/book-lists';
import { requirePermission } from '$lib/server/auth';
export const load: PageServerLoad = async ({ locals, params }) => {
	requirePermission(locals, 'access:general');
	const list = await visibleBookList(locals.db, params.slug);
	if (!list) error(404, 'List not found.');
	return { list };
};
