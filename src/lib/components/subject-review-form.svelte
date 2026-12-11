<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Textarea } from '$lib/components/ui/textarea/index.js';
	import { Label } from '$lib/components/ui/label/index.js';
	import MarkdownHint from '$lib/components/markdown-hint.svelte';
	import { toast } from 'svelte-sonner';
	let {
		subjectKind,
		relation,
		noteUpdated = false
	}: {
		subjectKind: 'book' | 'series';
		relation: { note: string | null; containsSpoilers: boolean } | null;
		noteUpdated?: boolean;
	} = $props();
	const noteId = $derived(`${subjectKind}-note`);
</script>

<details class="rounded-lg border border-border">
	<summary class="cursor-pointer px-4 py-3 font-medium">
		{relation?.note ? 'Edit Review / Notes' : 'Add Review / Notes'}
	</summary>
	<form
		method="POST"
		action="?/updateNote"
		aria-label="Review and notes"
		use:enhance={() => {
			return async ({ result, update }) => {
				await update({ reset: false });
				if (result.type === 'success') toast.success('Review updated!');
			};
		}}
		class="space-y-3 border-t border-border/60 px-4 py-4"
	>
		<Label for={noteId}>Review / Notes</Label>
		<p id={`${noteId}-help`} class="text-xs text-muted-foreground">Visible to club members.</p>
		<Textarea
			name="note"
			rows={4}
			id={noteId}
			aria-describedby={`${noteId}-help`}
			placeholder={subjectKind === 'series'
				? 'Review the series or add notes, such as release news for the next book.'
				: 'Add a review or note about your experience with this book.'}
			value={relation?.note ?? ''}
		/>
		<MarkdownHint />
		<label class="flex items-center gap-2 text-sm text-muted-foreground">
			<input
				type="checkbox"
				name="containsSpoilers"
				class="rounded border-input"
				checked={relation?.containsSpoilers ?? false}
			/>
			This note contains spoilers
		</label>
		{#if noteUpdated}
			<p role="status" class="text-sm">Notes saved.</p>
		{/if}
		<div class="flex items-center gap-2">
			<Button type="submit" size="sm">Save notes</Button>
		</div>
	</form>
</details>
