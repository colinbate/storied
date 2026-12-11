import type { PageServerLoad } from './$types';
import { requirePermission } from '$lib/server/auth';
import { createThemeEditorActions, loadThemeEditor } from '$lib/server/theme-editor';

export const load: PageServerLoad = ({ locals, params }) => {
	requirePermission(locals, 'access:general');
	return loadThemeEditor(locals, params.slug);
};

export const actions = createThemeEditorActions('access:general');
