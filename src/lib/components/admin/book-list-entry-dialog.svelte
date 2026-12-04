<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '@sveltejs/kit';
	import { untrack } from 'svelte';
	import { toast } from 'svelte-sonner';
	import * as Dialog from '$lib/components/ui/dialog';
	import { Button } from '$lib/components/ui/button';
	import { Label } from '$lib/components/ui/label';
	import { Textarea } from '$lib/components/ui/textarea';
	import { NativeSelect, NativeSelectOption } from '$lib/components/ui/native-select';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import Trash2Icon from '@lucide/svelte/icons/trash-2';
	import PlusIcon from '@lucide/svelte/icons/plus';

	let {
		entry,
		members,
		contributions: initialContributions,
		onclose
	}: {
		entry: {
			id: string;
			type: 'book' | 'series';
			title: string;
			authorText: string | null;
			note: string | null;
		};
		members: { id: string; displayName: string }[];
		contributions: {
			userId: string;
			displayName: string;
			privateNote: string | null;
			consentedAt: string | null;
		}[];
		onclose: () => void;
	} = $props();

	// The dialog edits a draft. Background page refreshes must not replace unsaved fields.
	let note = $state(untrack(() => entry.note ?? ''));
	let contributions = $state(
		untrack(() =>
			initialContributions.map((c) => ({
				userId: c.userId,
				displayName: c.displayName,
				privateNote: c.privateNote ?? '',
				consent: !!c.consentedAt
			}))
		)
	);
	let selectedMember = $state('');
	let editingMember = $state<string | null>(null);
	let saving = $state(false);
	let errorMessage = $state('');
	const availableMembers = $derived(
		members.filter((m) => !contributions.some((c) => c.userId === m.id))
	);

	function addMember() {
		const member = availableMembers.find((m) => m.id === selectedMember);
		if (!member) return;
		contributions.push({
			userId: member.id,
			displayName: member.displayName,
			privateNote: '',
			consent: false
		});
		selectedMember = '';
	}

	const save: SubmitFunction = () => {
		saving = true;
		errorMessage = '';
		return async ({ result, update }) => {
			try {
				await update({ reset: false });
				if (result.type === 'success') {
					toast.success('Entry details saved.');
					onclose();
				} else if (result.type === 'failure') {
					errorMessage = String(result.data?.error ?? 'Unable to save entry details.');
					toast.error(errorMessage);
				}
			} finally {
				saving = false;
			}
		};
	};
</script>

<Dialog.Root
	open
	onOpenChange={(open) => {
		if (!open) onclose();
	}}
>
	<Dialog.Content class="max-h-[85dvh] overflow-y-auto sm:max-w-xl">
		<Dialog.Header>
			<Dialog.Title>Edit {entry.title}</Dialog.Title>
			<Dialog.Description
				>{entry.authorText ?? 'Entry details and member contributions'}</Dialog.Description
			>
		</Dialog.Header>
		<form method="POST" action="?/saveEntry" use:enhance={save} class="space-y-5">
			<input type="hidden" name="entryId" value={entry.id} />
			<input
				type="hidden"
				name="contributions"
				value={JSON.stringify(
					contributions.map(({ userId, privateNote, consent }) => ({
						userId,
						privateNote,
						consent
					}))
				)}
			/>
			<div class="space-y-2">
				<Label for="book-list-note">{entry.type === 'series' ? 'Series note' : 'Book note'}</Label>
				<Textarea
					id="book-list-note"
					name="note"
					bind:value={note}
					maxlength={5000}
					rows={3}
					aria-describedby="book-note-help"
				/>
				<p id="book-note-help" class="text-xs text-muted-foreground">
					Visible wherever the list is shared.
				</p>
			</div>
			<section class="space-y-2" aria-labelledby="contributors-heading">
				<h2 id="contributors-heading" class="text-sm font-medium">Contributors</h2>
				<p class="text-xs text-muted-foreground">
					Names appear only with consent and list attribution enabled. Notes stay private.
				</p>
				{#if contributions.length}
					<ul class="divide-y rounded-lg border">
						{#each contributions as contribution (contribution.userId)}
							<li class="px-3 py-2">
								<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
									<span class="min-w-0 flex-1 truncate text-sm font-medium"
										>{contribution.displayName}</span
									>
									<label class="flex items-center gap-1.5 text-xs text-muted-foreground">
										<input
											type="checkbox"
											name={`consent-${contribution.userId}`}
											bind:checked={contribution.consent}
											aria-label={`${contribution.displayName} consented to publishing their name`}
										/>
										Name may be published
									</label>
									<div class="flex items-center">
										<Button
											variant="ghost"
											size="icon-sm"
											title="Edit private note"
											aria-label={`Edit private note for ${contribution.displayName}`}
											aria-expanded={editingMember === contribution.userId}
											aria-controls={`private-note-${contribution.userId}`}
											onclick={() =>
												(editingMember =
													editingMember === contribution.userId ? null : contribution.userId)}
											><PencilIcon /></Button
										>
										<Button
											variant="ghost"
											size="icon-sm"
											title="Remove contributor"
											aria-label={`Remove ${contribution.displayName}`}
											onclick={() => {
												contributions = contributions.filter(
													(c) => c.userId !== contribution.userId
												);
												if (editingMember === contribution.userId) editingMember = null;
											}}><Trash2Icon /></Button
										>
									</div>
								</div>
								<div
									id={`private-note-${contribution.userId}`}
									hidden={editingMember !== contribution.userId}
									class="mt-2 space-y-2"
								>
									<Label for={`private-${contribution.userId}`}>Private note</Label>
									<Textarea
										id={`private-${contribution.userId}`}
										name={`private-${contribution.userId}`}
										bind:value={contribution.privateNote}
										maxlength={5000}
										rows={2}
									/>
								</div>
								{#if contribution.privateNote && editingMember !== contribution.userId}<p
										class="truncate text-xs text-muted-foreground"
									>
										{contribution.privateNote}
									</p>{/if}
							</li>
						{/each}
					</ul>
				{:else}<p class="py-2 text-sm text-muted-foreground">No contributors recorded.</p>{/if}
				{#if availableMembers.length}
					<div class="flex items-center gap-2">
						<NativeSelect
							name="newMember"
							bind:value={selectedMember}
							aria-label="Member to add"
							class="min-w-0 flex-1"
							size="sm"
						>
							<NativeSelectOption value="">Choose a member</NativeSelectOption>
							{#each availableMembers as member (member.id)}<NativeSelectOption value={member.id}
									>{member.displayName}</NativeSelectOption
								>{/each}
						</NativeSelect>
						<Button
							type="button"
							variant="outline"
							size="sm"
							onclick={addMember}
							disabled={!selectedMember}><PlusIcon />Add</Button
						>
					</div>
				{/if}
			</section>
			{#if errorMessage}<p role="alert" class="text-sm text-destructive">{errorMessage}</p>{/if}
			<Dialog.Footer>
				<Button type="button" variant="ghost" onclick={onclose} disabled={saving}>Cancel</Button>
				<Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save changes'}</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
