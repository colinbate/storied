import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { createThemeEditorActions } from '$lib/server/theme-editor';

export const load: PageServerLoad = ({ params }) => {
	redirect(303, `/themes/${encodeURIComponent(params.slug)}/edit`);
};

export const actions = createThemeEditorActions('sessions:edit');
