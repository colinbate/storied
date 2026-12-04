<script lang="ts">
	import * as Popover from '$lib/components/ui/popover';
	import * as Command from '$lib/components/ui/command';
	import { Button } from '$lib/components/ui/button';
	import ChevronsUpDown from '@lucide/svelte/icons/chevrons-up-down';
	import CheckIcon from '@lucide/svelte/icons/check';
	import BookOpenIcon from '@lucide/svelte/icons/book-open';
	import LibraryBigIcon from '@lucide/svelte/icons/library-big';
	import type { ClassValue } from 'svelte/elements';
	import { createPickerSearchIndex, searchPickerItems } from '$lib/picker-search';

	type LibraryItem = {
		id: string;
		title: string;
		authorText?: string | null;
	};

	type Props = {
		books: LibraryItem[];
		series: LibraryItem[];
		selectedId?: string | undefined | null;
		id: string;
		class?: ClassValue;
		placeholder?: string;
	};

	let {
		books,
		series,
		selectedId = $bindable(),
		id,
		class: className,
		placeholder = 'Choose a book or series from the library'
	}: Props = $props();
	let open = $state(false);
	let query = $state('');

	const items = $derived([
		...books.map((book) => ({
			...book,
			id: `book:${book.id}`,
			subjectId: book.id,
			type: 'book' as const
		})),
		...series.map((series) => ({
			...series,
			id: `series:${series.id}`,
			subjectId: series.id,
			type: 'series' as const
		}))
	]);
	const searchIndex = $derived(createPickerSearchIndex(items));
	const results = $derived(searchPickerItems(searchIndex, query));
	const selected = $derived(items.find((s) => s.id === selectedId));
</script>

<input type="hidden" name="bookId" value={selected?.type === 'book' ? selected.subjectId : ''} />
<input
	type="hidden"
	name="seriesId"
	value={selected?.type === 'series' ? selected.subjectId : ''}
/>

<Popover.Root
	bind:open
	onOpenChange={(isOpen) => {
		if (!isOpen) query = '';
	}}
>
	<Popover.Trigger {id}>
		{#snippet child({ props })}
			<Button
				{...props}
				type="button"
				variant="outline"
				class={['h-auto min-h-10 w-full justify-between px-3 py-2 text-left', className]}
			>
				<span class="flex min-w-0 items-center gap-3 text-left">
					{#if selected?.type === 'series'}<LibraryBigIcon
							class="h-4 w-4 text-muted-foreground"
						/>{:else}<BookOpenIcon class="h-4 w-4 text-muted-foreground" />{/if}
					<span class={['min-w-0 flex-1', !selectedId && 'text-muted-foreground']}>
						{#if selected}
							<span class="block truncate font-medium">{selected.title}</span>
							<span class="block text-xs text-muted-foreground"
								>{selected.type === 'series' ? 'Series' : 'Book'}{selected.authorText
									? ` · ${selected.authorText}`
									: ''}</span
							>
						{:else}
							<span class="block">{placeholder}</span>
						{/if}
					</span>
				</span>
				<ChevronsUpDown class="ml-2 shrink-0 opacity-50" />
			</Button>
		{/snippet}
	</Popover.Trigger>
	<Popover.Content class="w-[min(36rem,calc(100vw-2rem))] p-0">
		<Command.Root shouldFilter={false} label="Book or series picker">
			<Command.Input
				autofocus
				placeholder="Search books, series, or authors..."
				aria-label="Search books, series, or authors"
				class="h-10"
				bind:value={query}
			/>
			<Command.List class="max-h-80" aria-label="Book and series results">
				{#if results.total === 0}
					<Command.Empty forceMount>No books or series found.</Command.Empty>
				{/if}
				<Command.Group>
					{#each results.items as s (s.id)}
						<Command.Item
							value={s.id}
							onSelect={() => {
								selectedId = s.id;
								query = '';
								open = false;
							}}
							class="items-start px-3 py-2"
						>
							<span
								class="mt-0.5 flex h-8 w-6 shrink-0 items-center justify-center rounded bg-muted"
							>
								{#if s.type === 'series'}<LibraryBigIcon
										class="h-4 w-4 text-muted-foreground"
									/>{:else}<BookOpenIcon class="h-4 w-4 text-muted-foreground" />{/if}
							</span>
							<div class="min-w-0 flex-1">
								<span class="block truncate font-medium">{s.title}</span>
								<span class="block truncate text-xs text-muted-foreground"
									>{s.type === 'series' ? 'Series' : 'Book'}{s.authorText
										? ` · ${s.authorText}`
										: ''}</span
								>
							</div>
							{#if selectedId === s.id}<CheckIcon class="ml-auto size-4 shrink-0" /><span
									class="sr-only">Selected</span
								>{/if}
						</Command.Item>
					{/each}
				</Command.Group>
			</Command.List>
			{#if results.total > results.items.length}
				<p class="px-3 py-2 text-xs text-muted-foreground" role="status">
					Showing {results.items.length} of {results.total} results. Type more to narrow your search.
				</p>
			{/if}
		</Command.Root>
	</Popover.Content>
</Popover.Root>
