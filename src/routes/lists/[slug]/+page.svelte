<script lang="ts">
	import { resolve } from '$app/paths';
	import { pageTitle } from '$shared/brand';
	import LibraryNav from '$lib/components/library-nav.svelte';
	import { Button } from '$lib/components/ui/button';
	import { Badge } from '$lib/components/ui/badge';
	import LibraryBigIcon from '@lucide/svelte/icons/library-big';
	import BookOpenIcon from '@lucide/svelte/icons/book-open';
	let { data } = $props();
</script>

<svelte:head><title>{pageTitle(data.list.name)}</title></svelte:head>
<div class="space-y-6">
	<LibraryNav />
	<a class="text-sm hover:underline" href={resolve('/lists')}>All book lists</a>
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h1 class="text-3xl font-bold tracking-tight sm:text-4xl">{data.list.name}</h1>
		{#if data.permissions.has('lists:edit')}<Button
				variant="outline"
				href={resolve('/admin/lists/[slug]', { slug: data.list.slug })}>Edit list</Button
			>{/if}
	</div>
	{#if data.list.description}<p
			class="max-w-prose text-base leading-relaxed whitespace-pre-line text-muted-foreground sm:text-lg"
		>
			{data.list.description}
		</p>{/if}
	<!-- Restore Safari's list semantics when the visual markers are removed. -->
	<svelte:element this={data.list.numbered ? 'ol' : 'ul'} role="list" class="list-none space-y-5">
		{#each data.list.entries as entry, index (entry.id)}
			{@const subject = (entry.book ?? entry.series)!}
			<li
				class="flex items-start gap-3 rounded-xl border border-border/70 bg-card p-4 text-card-foreground sm:gap-6 sm:p-6 lg:gap-8 lg:p-8"
			>
				{#if data.list.numbered}
					<span
						class="min-w-8 shrink-0 pt-1 text-right text-4xl leading-none font-black tracking-tighter text-muted-foreground tabular-nums sm:min-w-14 sm:text-6xl lg:min-w-18 lg:text-7xl"
						>{index + 1}</span
					>
				{/if}
				<div
					class="grid min-w-0 flex-1 grid-cols-[5rem_minmax(0,1fr)] items-start gap-x-4 gap-y-4 sm:grid-cols-[8rem_minmax(0,1fr)] sm:grid-rows-[auto_1fr] sm:gap-x-6 lg:grid-cols-[9rem_minmax(0,1fr)] lg:gap-x-8"
				>
					<div class="row-start-1 sm:row-span-2">
						{#if subject.coverUrl}<img
								src={subject.coverUrl}
								alt=""
								loading="lazy"
								width="144"
								height="216"
								class="aspect-2/3 w-full rounded-md bg-muted object-contain shadow-md"
							/>{:else}
							<div
								aria-hidden="true"
								class="flex aspect-2/3 items-center justify-center rounded-md bg-muted text-muted-foreground"
							>
								{#if entry.type === 'series'}<LibraryBigIcon
										class="size-8 sm:size-10"
									/>{:else}<BookOpenIcon class="size-8 sm:size-10" />{/if}
							</div>
						{/if}
					</div>
					<div class="min-w-0 space-y-2 sm:pt-1">
						<h2
							class="text-xl leading-tight font-semibold tracking-tight wrap-anywhere sm:text-2xl lg:text-3xl"
						>
							<a
								class="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
								href={entry.type === 'series'
									? resolve('/series/[slug]', { slug: subject.slug })
									: resolve('/books/[slug]', { slug: subject.slug })}>{subject.title}</a
							>
						</h2>
						{#if entry.type === 'series'}<div class="flex flex-wrap items-center gap-2">
								<Badge variant="outline">Series</Badge>
								{#if entry.series?.bookCount != null}<span class="text-sm text-muted-foreground"
										>{entry.series.bookCount}
										{entry.series.bookCount === 1 ? 'book' : 'books'}</span
									>{/if}
							</div>{/if}
						{#if subject.authorText}<p
								class="text-sm wrap-anywhere text-muted-foreground sm:text-lg"
							>
								{subject.authorText}
							</p>{/if}
					</div>
					{#if entry.note || entry.contributors?.length}
						<div class="col-span-2 min-w-0 space-y-3 sm:col-span-1 sm:col-start-2">
							{#if entry.note}<p
									class="max-w-prose text-base leading-relaxed wrap-anywhere whitespace-pre-line"
								>
									{entry.note}
								</p>{/if}
							{#if entry.contributors?.length}<p
									class="text-sm leading-relaxed wrap-anywhere text-muted-foreground"
								>
									Suggested by {entry.contributors.map((c) => c.displayName).join(', ')}
								</p>{/if}
						</div>
					{/if}
				</div>
			</li>
		{/each}
	</svelte:element>
	{#if data.list.entries.length === 0}<p class="text-muted-foreground">
			This list has no books or series yet.
		</p>{/if}
</div>
