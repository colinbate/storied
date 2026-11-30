import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { desc } from 'drizzle-orm';
import { requirePermission } from '$lib/server/auth';
import { bookLists } from '$lib/server/db/schema';
import { newId } from '$lib/server/ids';
import { slugify } from '$lib/server/slugify';

export const load: PageServerLoad = async ({ locals }) => {
	requirePermission(locals, 'lists:edit');
	return {
		lists: await locals.db.select().from(bookLists).orderBy(desc(bookLists.createdAt)).all()
	};
};

export const actions: Actions = {
	create: async ({ locals, request }) => {
		requirePermission(locals, 'lists:edit');
		const data = await request.formData();
		const name = data.get('name')?.toString().trim() ?? '';
		if (!name || name.length > 160)
			return fail(400, { error: 'Enter a list name of up to 160 characters.', name });
		const slug = slugify(name);
		await locals.db.insert(bookLists).values({ id: newId(), slug, name });
		redirect(303, `/admin/lists/${slug}`);
	}
};
