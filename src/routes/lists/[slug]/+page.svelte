<script lang="ts">
	import { resolve } from '$app/paths';
	import { pageTitle } from '$shared/brand';
	import LibraryNav from '$lib/components/library-nav.svelte';
	import { Button } from '$lib/components/ui/button';
	let { data } = $props();
</script>

<svelte:head><title>{pageTitle(data.list.name)}</title></svelte:head>
<div class="space-y-6">
	<LibraryNav />
	<a class="text-sm hover:underline" href={resolve('/lists')}>All book lists</a>
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h1 class="text-2xl font-bold">{data.list.name}</h1>
		{#if data.permissions.has('lists:edit')}<Button
				variant="outline"
				href={resolve('/admin/lists/[slug]', { slug: data.list.slug })}>Edit list</Button
			>{/if}
	</div>
	{#if data.list.description}<p class="whitespace-pre-line text-muted-foreground">
			{data.list.description}
		</p>{/if}
	<svelte:element
		this={data.list.numbered ? 'ol' : 'ul'}
		class={['space-y-5 pl-6', data.list.numbered ? 'list-decimal' : 'list-disc']}
	>
		{#each data.list.entries as entry (entry.id)}
			<li class="pl-2">
				<div class="flex gap-4">
					{#if entry.book.coverUrl}<img
							src={entry.book.coverUrl}
							alt=""
							loading="lazy"
							width="64"
							height="96"
							class="h-24 w-16 shrink-0 rounded object-cover"
						/>{/if}
					<div class="min-w-0 space-y-1">
						<a
							class="font-semibold hover:underline"
							href={resolve('/books/[slug]', { slug: entry.book.slug })}>{entry.book.title}</a
						>
						{#if entry.book.authorText}<p class="text-sm text-muted-foreground">
								{entry.book.authorText}
							</p>{/if}
						{#if entry.note}<p class="whitespace-pre-line">{entry.note}</p>{/if}
						{#if entry.contributors?.length}<p class="text-sm text-muted-foreground">
								Suggested by {entry.contributors.map((c) => c.displayName).join(', ')}
							</p>{/if}
					</div>
				</div>
			</li>
		{/each}
	</svelte:element>
	{#if data.list.entries.length === 0}<p class="text-muted-foreground">
			This list has no books yet.
		</p>{/if}
</div>
