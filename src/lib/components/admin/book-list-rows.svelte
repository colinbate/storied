<script lang="ts" module>
	export type BookListEditorEntry = {
		entry: { id: string; bookId: string | null; seriesId: string | null; note: string | null };
		subject: {
			type: 'book' | 'series';
			title: string;
			authorText: string | null;
			deletedAt: string | null;
		};
	};
</script>

<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '@sveltejs/kit';
	import { tick, onDestroy } from 'svelte';
	import { flip } from 'svelte/animate';
	import { toast } from 'svelte-sonner';
	import { Button } from '$lib/components/ui/button';
	import * as Popover from '$lib/components/ui/popover';
	import ConfirmButton from '$lib/components/confirm-button.svelte';
	import GripVerticalIcon from '@lucide/svelte/icons/grip-vertical';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import Trash2Icon from '@lucide/svelte/icons/trash-2';
	import StickyNoteIcon from '@lucide/svelte/icons/sticky-note';
	import UsersIcon from '@lucide/svelte/icons/users';

	let {
		entries,
		numbered,
		contributionCounts,
		onedit
	}: {
		entries: BookListEditorEntry[];
		numbered: boolean;
		contributionCounts: Record<string, number>;
		onedit: (id: string) => void;
	} = $props();
	let listElement = $state<HTMLOListElement | null>(null);
	let reorderForm = $state<HTMLFormElement | null>(null);
	let pendingOrder = $state<string[] | null>(null);
	let savingOrder = $state(false);
	let draggingId = $state<string | null>(null);
	let showDrop = $state(false);
	let moveMenuId = $state<string | null>(null);
	let announcement = $state('');
	const ordered = $derived(
		pendingOrder ? pendingOrder.flatMap((id) => entries.filter((e) => e.entry.id === id)) : entries
	);
	let drag: {
		id: string;
		pointerId: number;
		handle: HTMLButtonElement;
		row: HTMLElement;
		x: number;
		y: number;
		currentY: number;
		scrollY: number;
		beforeId: string | null;
		frame: number;
		time: number;
	} | null = null;
	let suppressClick = false;
	let released: { id: string; rect: DOMRect } | null = null;
	let announceTimer: ReturnType<typeof setTimeout>;

	function announce(message: string) {
		clearTimeout(announceTimer);
		announcement = '';
		announceTimer = setTimeout(() => {
			announcement = message;
		}, 500);
	}

	function animation(node: HTMLElement, positions: { from: DOMRect; to: DOMRect }) {
		const from = released && released.id === node.dataset.entryId ? released.rect : positions.from;
		if (released?.id === node.dataset.entryId) released = null;
		return flip(
			node,
			{ from, to: positions.to },
			{ duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 160 }
		);
	}

	async function persist(ids: string[], id: string) {
		if (savingOrder || ids.every((value, index) => value === ordered[index]?.entry.id)) {
			released = null;
			return;
		}
		pendingOrder = ids;
		savingOrder = true;
		await tick();
		const row = Array.from(listElement?.children ?? []).find(
			(node) => (node as HTMLElement).dataset.entryId === id
		) as HTMLElement | undefined;
		row?.querySelector<HTMLButtonElement>('[data-drag-handle]')?.focus({ preventScroll: true });
		row?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
		const title = entries.find((e) => e.entry.id === id)?.subject.title ?? 'Entry';
		announce(`${title}, position ${ids.indexOf(id) + 1} of ${ids.length}.`);
		reorderForm?.requestSubmit();
	}

	function move(id: string, direction: -1 | 1) {
		if (savingOrder) return;
		moveMenuId = null;
		const ids = ordered.map((e) => e.entry.id);
		const index = ids.indexOf(id);
		const target = index + direction;
		if (index < 0 || target < 0 || target >= ids.length) return;
		[ids[index], ids[target]] = [ids[target], ids[index]];
		void persist(ids, id);
	}

	function updateDrop() {
		if (!drag || !draggingId || !listElement) return;
		const rect = listElement.getBoundingClientRect();
		const y = Math.max(0, Math.min(rect.height, drag.currentY - rect.top));
		const rows = Array.from(listElement.children).filter(
			(node): node is HTMLElement =>
				node instanceof HTMLElement && !!node.dataset.entryId && node.dataset.entryId !== drag?.id
		);
		const reference = rows.find((row) => row.offsetTop + row.offsetHeight / 2 > y);
		drag.beforeId = reference?.dataset.entryId ?? null;
		const current = ordered.findIndex((e) => e.entry.id === drag?.id);
		const unchanged = (ordered[current + 1]?.entry.id ?? null) === drag.beforeId;
		showDrop = !unchanged;
		const lineY =
			reference?.getBoundingClientRect().top ??
			rows.at(-1)?.getBoundingClientRect().bottom ??
			rect.top;
		listElement.style.setProperty('--drop-x', `${rect.left + 4}px`);
		listElement.style.setProperty('--drop-y', `${lineY}px`);
		listElement.style.setProperty('--drop-width', `${rect.width - 8}px`);
		drag.row.style.translate = `0 ${drag.currentY - drag.y + window.scrollY - drag.scrollY}px`;
	}

	function autoScroll(time: number) {
		if (!drag || !draggingId) return;
		const elapsed = Math.min(time - (drag.time || time), 32);
		drag.time = time;
		const edge = Math.min(64, window.innerHeight / 3);
		const velocity =
			drag.currentY < edge
				? -Math.min(1, (edge - drag.currentY) / edge)
				: drag.currentY > window.innerHeight - edge
					? Math.min(1, (drag.currentY - window.innerHeight + edge) / edge)
					: 0;
		if (velocity) window.scrollBy({ top: velocity * elapsed * 0.7, behavior: 'instant' });
		updateDrop();
		drag.frame = requestAnimationFrame(autoScroll);
	}

	function startDrag(event: PointerEvent, id: string) {
		if (drag || savingOrder || !event.isPrimary || event.button !== 0) return;
		const handle = event.currentTarget;
		if (!(handle instanceof HTMLButtonElement)) return;
		const row = handle.closest<HTMLElement>('[data-entry-id]');
		if (!row) return;
		row.getAnimations().forEach((a) => a.finish());
		suppressClick = false;
		drag = {
			id,
			pointerId: event.pointerId,
			handle,
			row,
			x: event.clientX,
			y: event.clientY,
			currentY: event.clientY,
			scrollY: window.scrollY,
			beforeId: null,
			frame: 0,
			time: 0
		};
		handle.setPointerCapture(event.pointerId);
	}

	function dragMove(event: PointerEvent) {
		if (!drag || drag.pointerId !== event.pointerId) return;
		drag.currentY = event.clientY;
		if (!draggingId && Math.hypot(event.clientY - drag.y, event.clientX - drag.x) > 5) {
			draggingId = drag.id;
			moveMenuId = null;
			suppressClick = true;
			document.documentElement.classList.add('book-list-dragging');
			drag.frame = requestAnimationFrame(autoScroll);
		}
		updateDrop();
	}

	function cleanDrag() {
		if (!drag) return;
		const current = drag;
		drag = null;
		cancelAnimationFrame(current.frame);
		current.row.style.removeProperty('translate');
		if (current.handle.hasPointerCapture(current.pointerId))
			current.handle.releasePointerCapture(current.pointerId);
		document.documentElement.classList.remove('book-list-dragging');
		listElement?.removeAttribute('data-drop');
		showDrop = false;
		draggingId = null;
	}

	function endDrag(event: PointerEvent) {
		if (!drag || drag.pointerId !== event.pointerId) return;
		if (!draggingId) {
			cleanDrag();
			return;
		}
		drag.currentY = event.clientY;
		updateDrop();
		const { id, beforeId } = drag;
		released = { id, rect: drag.row.getBoundingClientRect() };
		const ids = ordered.map((e) => e.entry.id).filter((value) => value !== id);
		ids.splice(beforeId ? ids.indexOf(beforeId) : ids.length, 0, id);
		cleanDrag();
		void persist(ids, id);
	}

	function cancelDrag(event?: PointerEvent) {
		if (!drag || (event && drag.pointerId !== event.pointerId)) return;
		const active = !!draggingId;
		cleanDrag();
		if (active) announce('Reordering cancelled.');
	}

	const reorder: SubmitFunction =
		() =>
		async ({ result, update }) => {
			try {
				await update({ reset: false, invalidateAll: true });
				if (result.type === 'success') toast.success('List order saved.');
				else {
					toast.error(
						result.type === 'failure' ? String(result.data?.error) : 'Unable to save list order.'
					);
					announce('List order could not be saved.');
				}
			} finally {
				pendingOrder = null;
				savingOrder = false;
			}
		};
	const remove: SubmitFunction =
		() =>
		async ({ result, update }) => {
			await update({ reset: false });
			if (result.type === 'success') toast.success('Entry removed.');
			if (result.type === 'failure') toast.error(String(result.data?.error));
		};
	onDestroy(() => {
		cleanDrag();
		clearTimeout(announceTimer);
	});
</script>

<svelte:window
	onpointermove={dragMove}
	onpointerup={endDrag}
	onpointercancel={cancelDrag}
	onkeydown={(event) => {
		if (event.key === 'Escape' && drag) {
			event.preventDefault();
			cancelDrag();
		}
	}}
/>

<p id="book-order-help" class="sr-only">
	Drag a handle to reorder entries, click it for move controls, or use Alt and the up or down arrow
	keys.
</p>
<p role="status" class="sr-only">{announcement}</p>
<ol
	bind:this={listElement}
	data-drop={showDrop || undefined}
	class="book-rows relative divide-y rounded-lg border"
	aria-label="List books and series"
	aria-busy={savingOrder}
>
	{#each ordered as { entry, subject }, index (entry.id)}
		<li
			data-entry-id={entry.id}
			data-dragging={draggingId === entry.id || undefined}
			animate:animation
			class="book-row flex scroll-m-4 items-center gap-2 bg-background px-2 py-2 first:rounded-t-lg last:rounded-b-lg sm:gap-3"
		>
			<Popover.Root
				open={moveMenuId === entry.id}
				onOpenChange={(open) => {
					moveMenuId = open ? entry.id : null;
				}}
			>
				<Popover.Trigger>
					{#snippet child({ props })}
						<Button
							{...props}
							variant="ghost"
							size="icon"
							class="drag-handle cursor-grab touch-none text-muted-foreground"
							data-drag-handle
							aria-label={`Reorder ${subject.title}, position ${index + 1} of ${ordered.length}`}
							aria-describedby="book-order-help"
							aria-disabled={savingOrder}
							onpointerdown={(event) => startDrag(event, entry.id)}
							onlostpointercapture={cancelDrag}
							onclick={(event) => {
								if (savingOrder) {
									event.preventDefault();
									return;
								}
								if (suppressClick && event.detail !== 0) {
									event.preventDefault();
									suppressClick = false;
								} else moveMenuId = moveMenuId === entry.id ? null : entry.id;
							}}
							onkeydown={(event) => {
								if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
									event.preventDefault();
									move(entry.id, event.key === 'ArrowUp' ? -1 : 1);
								}
							}}><GripVerticalIcon /></Button
						>
					{/snippet}
				</Popover.Trigger>
				<Popover.Content class="w-40 gap-1" align="start">
					<Button
						variant="ghost"
						size="sm"
						disabled={index === 0 || savingOrder}
						onclick={() => move(entry.id, -1)}>Move up</Button
					>
					<Button
						variant="ghost"
						size="sm"
						disabled={index === ordered.length - 1 || savingOrder}
						onclick={() => move(entry.id, 1)}>Move down</Button
					>
				</Popover.Content>
			</Popover.Root>
			{#if numbered}<span class="w-5 shrink-0 text-right text-sm text-muted-foreground tabular-nums"
					>{index + 1}.</span
				>{/if}
			<div class="min-w-0 flex-1">
				<div class="flex min-w-0 items-center gap-2">
					<p class="truncate text-sm font-medium" title={subject.title}>{subject.title}</p>
					{#if subject.type === 'series'}<span
							class="shrink-0 rounded border px-1.5 text-xs text-muted-foreground">Series</span
						>{/if}
				</div>
				{#if subject.deletedAt}<p class="text-xs text-destructive">
						Hidden, removed from library
					</p>{:else if subject.authorText}<p class="truncate text-xs text-muted-foreground">
						{subject.authorText}
					</p>{/if}
			</div>
			<div class="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
				{#if entry.note}<span title="Has an entry note"
						><StickyNoteIcon class="size-3.5" /><span class="sr-only">Has an entry note</span></span
					>{/if}
				{#if contributionCounts[entry.id]}<span
						class="flex items-center gap-1"
						title="Member contributions"
						><UsersIcon class="size-3.5" />{contributionCounts[entry.id]}<span class="sr-only"
							>contributors</span
						></span
					>{/if}
			</div>
			<div class="flex shrink-0 items-center">
				<Button
					variant="ghost"
					size="icon"
					title="Edit entry details"
					aria-label={`Edit ${subject.title}`}
					disabled={savingOrder}
					onclick={() => onedit(entry.id)}><PencilIcon /></Button
				>
				<ConfirmButton
					formAction="?/entry"
					formData={{ entryId: entry.id, operation: 'remove' }}
					enhance={remove}
					confirmText="Click again to remove this entry and its contributions"
					variant="ghost"
					size="icon"
					disabled={savingOrder}
					title={`Remove ${subject.title}`}
					><Trash2Icon /><span class="sr-only">Remove {subject.title}</span></ConfirmButton
				>
			</div>
		</li>
	{:else}<li class="px-4 py-6 text-sm text-muted-foreground">
			No books or series yet. Add one from the library.
		</li>{/each}
</ol>
<form method="POST" action="?/reorder" use:enhance={reorder} bind:this={reorderForm} class="hidden">
	{#each pendingOrder ?? [] as id (id)}<input type="hidden" name="entryId" value={id} />{/each}
</form>

<style>
	.book-rows :global(.drag-handle) {
		-webkit-user-select: none;
		user-select: none;
	}
	.book-row:has(:global(.drag-handle:focus-visible)) {
		outline: 2px solid var(--ring);
		outline-offset: 2px;
	}
	.book-row[data-dragging] {
		position: relative;
		z-index: 1;
		pointer-events: none;
		box-shadow: 0 4px 14px #0002;
	}
	.book-rows[data-drop]::after {
		content: '';
		position: fixed;
		z-index: 2;
		pointer-events: none;
		top: var(--drop-y);
		left: var(--drop-x);
		width: var(--drop-width);
		height: 2px;
		background: var(--primary);
	}
	:global(html.book-list-dragging),
	:global(html.book-list-dragging *) {
		cursor: grabbing !important;
	}
	@media (forced-colors: active) {
		.book-rows[data-drop]::after {
			background: Highlight;
		}
	}
</style>
