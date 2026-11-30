<script lang="ts">
	import { resolve } from '$app/paths';
	import { pageTitle } from '$shared/brand';
	import LibraryNav from '$lib/components/library-nav.svelte';
	import { Button } from '$lib/components/ui/button';
	let { data } = $props();
</script>

<svelte:head><title>{pageTitle('Book lists')}</title></svelte:head>
<div class="space-y-6">
	<LibraryNav />
	<div class="flex items-center justify-between gap-3">
		<h1 class="text-2xl font-bold">Book lists</h1>
		{#if data.permissions.has('lists:edit')}<Button variant="outline" href={resolve('/admin/lists')}
				>Manage lists</Button
			>{/if}
	</div>
	<ul class="space-y-3">
		{#each data.lists as list (list.id)}<li class="space-y-2 rounded-lg border p-4">
				<a
					class="text-lg font-semibold hover:underline"
					href={resolve('/lists/[slug]', { slug: list.slug })}>{list.name}</a
				>
				{#if list.description}<p class="whitespace-pre-line text-muted-foreground">
						{list.description}
					</p>{/if}
			</li>{:else}<li class="text-muted-foreground">No book lists to browse yet.</li>{/each}
	</ul>
</div>
