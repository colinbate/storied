<script lang="ts">
	import { page } from '$app/state';
	import UsersIcon from '@lucide/svelte/icons/users';
	import ShieldIcon from '@lucide/svelte/icons/shield';
	import LayoutDashboardIcon from '@lucide/svelte/icons/layout-dashboard';
	import CalendarIcon from '@lucide/svelte/icons/calendar';
	import LightbulbIcon from '@lucide/svelte/icons/lightbulb';
	import BookOpenIcon from '@lucide/svelte/icons/book-open';
	import LibraryIcon from '@lucide/svelte/icons/library';
	import PenLineIcon from '@lucide/svelte/icons/pen-line';
	import SparklesIcon from '@lucide/svelte/icons/sparkles';
	import TagIcon from '@lucide/svelte/icons/tag';
	import { resolve } from '$app/paths';

	let { children, data } = $props();

	const navItems = $derived([
		{ href: '/admin', label: 'Dashboard', icon: LayoutDashboardIcon, show: true },
		{
			href: '/admin/members',
			label: 'Members',
			icon: UsersIcon,
			show: data.permissions.has('members:edit')
		},
		{
			href: '/admin/groups',
			label: 'Groups',
			icon: UsersIcon,
			show: data.permissions.has('groups:edit')
		},
		{
			href: '/admin/moderation',
			label: 'Moderation',
			icon: ShieldIcon,
			show: data.permissions.has('moderate')
		},
		{
			href: '/admin/sessions',
			label: 'Sessions',
			icon: CalendarIcon,
			show: data.permissions.has('sessions:edit')
		},
		{
			href: '/admin/venues',
			label: 'Venues',
			icon: CalendarIcon,
			show: data.permissions.has('sessions:edit')
		},
		{
			href: '/admin/attendees',
			label: 'Attendees',
			icon: UsersIcon,
			show: data.permissions.has('sessions:edit')
		},
		{
			href: '/admin/themes',
			label: 'Themes',
			icon: LightbulbIcon,
			show: data.permissions.has('sessions:edit')
		},
		{
			href: '/admin/books',
			label: 'Books',
			icon: BookOpenIcon,
			show: data.permissions.has('book:edit')
		},
		{
			href: '/admin/lists',
			label: 'Book lists',
			icon: BookOpenIcon,
			show: data.permissions.has('lists:edit')
		},
		{
			href: '/admin/series',
			label: 'Series',
			icon: LibraryIcon,
			show: data.permissions.has('series:edit')
		},
		{
			href: '/admin/authors',
			label: 'Authors',
			icon: PenLineIcon,
			show: data.permissions.has('author:edit')
		},
		{
			href: '/admin/ai-descriptions',
			label: 'AI Descriptions',
			icon: SparklesIcon,
			show: data.permissions.has('book:edit') || data.permissions.has('series:edit')
		},
		{
			href: '/admin/genres',
			label: 'Genres',
			icon: TagIcon,
			show: data.permissions.has('genre:edit')
		}
	] as const);

	function isActive(href: string) {
		return href === '/admin'
			? page.url.pathname === href
			: page.url.pathname === href || page.url.pathname.startsWith(`${href}/`);
	}
</script>

<div class="flex flex-col gap-6 md:flex-row">
	<aside class="shrink-0 md:w-48">
		<nav class="flex flex-row flex-wrap gap-1 md:flex-col">
			{#each navItems as item (item.href)}
				{#if item.show}
					<a
						href={resolve(item.href)}
						aria-current={isActive(item.href) ? 'page' : undefined}
						class="flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors {isActive(
							item.href
						)
							? 'bg-primary text-primary-foreground'
							: 'text-muted-foreground hover:bg-muted hover:text-foreground'}"
					>
						<item.icon class="h-4 w-4" />
						{item.label}
					</a>
				{/if}
			{/each}
		</nav>
	</aside>

	<div class="min-w-0 flex-1">
		{@render children()}
	</div>
</div>
