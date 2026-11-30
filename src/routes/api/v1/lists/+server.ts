import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { publicListHeaders, visibleBookLists } from '$lib/server/book-lists';
export const OPTIONS: RequestHandler = async () =>
	new Response(null, { headers: publicListHeaders });
export const GET: RequestHandler = async ({ locals }) =>
	json(await visibleBookLists(locals.db, true), { headers: publicListHeaders });
