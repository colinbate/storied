<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import type { SubmitFunction } from '@sveltejs/kit';
	import { toast } from 'svelte-sonner';
	import { pageTitle } from '$shared/brand';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { Textarea } from '$lib/components/ui/textarea';
	import { NativeSelect, NativeSelectOption } from '$lib/components/ui/native-select';
	import BookListPicker from '$lib/components/admin/book-list-picker.svelte';
	import BookListRows from '$lib/components/admin/book-list-rows.svelte';
	import BookListEntryDialog from '$lib/components/admin/book-list-entry-dialog.svelte';
	import ConfirmButton from '$lib/components/confirm-button.svelte';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import Trash2Icon from '@lucide/svelte/icons/trash-2';

	let { data, form } = $props();
	let selectedItem = $state<string | null>(null);
	let addOpen = $state(false);
	let settingsSaving = $state(false);
	let addingEntry = $state(false);
	let editingId = $state<string | null>(null);
	const editing = $derived(data.entries.find(({ entry }) => entry.id === editingId));
	const availableBooks = $derived(
		data.books.filter((book) => !data.entries.some(({ entry }) => entry.bookId === book.id))
	);
	const availableSeries = $derived(
		data.series.filter((series) => !data.entries.some(({ entry }) => entry.seriesId === series.id))
	);
	const contributionCounts = $derived.by(() => {
		const counts: Record<string, number> = {};
		for (const { contribution } of data.contributions)
			counts[contribution.entryId] = (counts[contribution.entryId] ?? 0) + 1;
		return counts;
	});

	const saveSettings: SubmitFunction = () => {
		settingsSaving = true;
		return async ({ result, update }) => {
			try {
				await update({ reset: false });
				if (result.type === 'success') toast.success('List settings saved.');
				if (result.type === 'failure') toast.error(String(result.data?.error));
			} finally {
				settingsSaving = false;
			}
		};
	};
	const addEntry: SubmitFunction = () => {
		addingEntry = true;
		return async ({ result, update }) => {
			try {
				await update({ reset: false });
				if (result.type === 'success') {
					selectedItem = null;
					toast.success(String(result.data?.message ?? 'Entry added.'));
				}
				if (result.type === 'failure') toast.error(String(result.data?.error));
			} finally {
				addingEntry = false;
			}
		};
	};
</script>

<svelte:head><title>{pageTitle(`${data.list.name} · Admin`)}</title></svelte:head>

<div class="space-y-4">
	<a class="text-sm text-muted-foreground hover:underline" href={resolve('/admin/lists')}
		>All book lists</a
	>
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h1 class="text-2xl font-bold">{data.list.name}</h1>
		{#if data.list.status !== 'draft'}<Button
				variant="outline"
				size="sm"
				href={resolve('/lists/[slug]', { slug: data.list.slug })}>View list</Button
			>{/if}
	</div>
	<noscript>
		{#if form && 'error' in form}<p role="alert" class="text-sm text-destructive">
				{form.error}
			</p>{/if}
		{#if form && 'message' in form}<p role="status" class="text-sm">{form.message}</p>{/if}
	</noscript>
	<details class="group rounded-lg border">
		<summary
			class="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-sm font-medium [&::-webkit-details-marker]:hidden"
		>
			<ChevronRightIcon
				class="size-4 text-muted-foreground transition-transform group-open:rotate-90"
			/>
			List settings
			<span class="ml-auto text-xs font-normal text-muted-foreground"
				>{data.list.status === 'public'
					? 'Public'
					: data.list.status === 'members'
						? 'Club members'
						: 'Draft'}</span
			>
		</summary>
		<form
			method="POST"
			action="?/update"
			use:enhance={saveSettings}
			aria-label="List settings"
			class="space-y-3 border-t p-3"
		>
			<div class="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
				<div class="space-y-1.5">
					<Label for="list-name">Name</Label><Input
						id="list-name"
						name="name"
						required
						maxlength={160}
						value={data.list.name}
					/>
				</div>
				<div class="space-y-1.5">
					<Label for="list-visibility">Visibility</Label>
					<NativeSelect
						id="list-visibility"
						name="status"
						value={data.list.status}
						class="w-full [&_select]:h-9"
					>
						<NativeSelectOption value="draft">Draft, curators only</NativeSelectOption>
						<NativeSelectOption value="members">Club members</NativeSelectOption>
						<NativeSelectOption value="public">Public</NativeSelectOption>
					</NativeSelect>
				</div>
			</div>
			<div class="space-y-1.5">
				<Label for="list-description">Description</Label><Textarea
					id="list-description"
					name="description"
					maxlength={5000}
					rows={2}
					class="min-h-14 text-sm"
					value={data.list.description ?? ''}
				/>
			</div>
			<div class="flex flex-wrap items-center justify-between gap-3">
				<div class="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
					<label class="flex items-center gap-2"
						><input type="checkbox" name="numbered" checked={data.list.numbered} />Numbered list</label
					>
					<label class="flex items-center gap-2" title="Only names with recorded consent appear"
						><input
							type="checkbox"
							name="showContributors"
							checked={data.list.showContributors}
						/>Show consenting contributors</label
					>
				</div>
				<Button type="submit" size="sm" disabled={settingsSaving}
					>{settingsSaving ? 'Saving...' : 'Save settings'}</Button
				>
			</div>
		</form>
	</details>
	<section class="space-y-3" aria-labelledby="books-heading">
		<div class="flex items-center justify-between gap-3">
			<h2 id="books-heading" class="text-base font-semibold">
				Books and series <span class="ml-1 font-normal text-muted-foreground"
					>{data.entries.length}</span
				>
			</h2>
			<Button
				size="sm"
				variant="outline"
				onclick={() => (addOpen = !addOpen)}
				aria-expanded={addOpen}
				aria-controls="add-book-form"><PlusIcon />Add book or series</Button
			>
		</div>
		{#if addOpen}
			<form
				id="add-book-form"
				method="POST"
				action="?/addEntry"
				use:enhance={addEntry}
				aria-label="Add a book or series"
				class="flex items-end gap-2"
			>
				<div class="min-w-0 flex-1 space-y-1.5">
					<Label for="list-subject">Book or series</Label>
					<BookListPicker
						id="list-subject"
						series={availableSeries}
						books={availableBooks}
						bind:selectedId={selectedItem}
						class="h-11"
						placeholder="Choose a book or series from the library"
					/>
				</div>
				<Button type="submit" size="sm" disabled={addingEntry}
					>{addingEntry ? 'Adding...' : 'Add'}</Button
				>
			</form>
		{/if}
		<BookListRows
			entries={data.entries}
			numbered={data.list.numbered}
			{contributionCounts}
			onedit={(id) => (editingId = id)}
		/>
	</section>
	<div class="flex justify-end">
		<ConfirmButton
			formAction="?/delete"
			confirmText="Click again to delete this list and all contributions"
			variant="ghost"
			size="sm"
			class="text-muted-foreground hover:text-destructive"><Trash2Icon />Delete list</ConfirmButton
		>
	</div>
</div>

{#if editing}
	{#key editing.entry.id}
		<BookListEntryDialog
			entry={{
				id: editing.entry.id,
				type: editing.subject.type,
				title: editing.subject.title,
				authorText: editing.subject.authorText,
				note: editing.entry.note
			}}
			members={data.members}
			contributions={data.contributions
				.filter((c) => c.contribution.entryId === editing.entry.id)
				.map(({ contribution, displayName }) => ({ ...contribution, displayName }))}
			onclose={() => (editingId = null)}
		/>
	{/key}
{/if}
