import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { publicListHeaders, visibleBookList } from '$lib/server/book-lists';
export const OPTIONS: RequestHandler = async () =>
	new Response(null, { headers: publicListHeaders });
export const GET: RequestHandler = async ({ locals, params }) => {
	const list = await visibleBookList(locals.db, params.slug, true);
	return list
		? json(list, { headers: publicListHeaders })
		: json({ error: 'List not found.' }, { status: 404, headers: publicListHeaders });
};
