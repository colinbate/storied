<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { pageTitle } from '$shared/brand';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	let { data, form } = $props();
</script>

<svelte:head><title>{pageTitle('Book lists · Admin')}</title></svelte:head>

<div class="space-y-6">
	<h1 class="text-2xl font-bold">Book lists</h1>
	{#if form?.error}<p role="alert" class="text-destructive">{form.error}</p>{/if}
	<form
		method="POST"
		action="?/create"
		use:enhance
		aria-labelledby="create-heading"
		class="space-y-3 rounded-lg border p-4"
	>
		<h2 id="create-heading" class="font-semibold">Create a list</h2>
		<Label for="name">Name (required)</Label>
		<Input
			id="name"
			name="name"
			required
			maxlength={160}
			value={form?.name ?? ''}
			placeholder="Favourite books of 2026"
		/>
		<p class="text-sm text-muted-foreground">
			New lists start as drafts, visible only to curators.
		</p>
		<Button type="submit">Create list</Button>
	</form>
	<ul class="divide-y rounded-lg border">
		{#each data.lists as list (list.id)}
			<li class="flex flex-wrap items-center justify-between gap-3 p-4">
				<a
					class="font-medium hover:underline"
					href={resolve('/admin/lists/[slug]', { slug: list.slug })}>{list.name}</a
				>
				<span class="text-sm text-muted-foreground"
					>{list.status === 'members'
						? 'Members'
						: list.status === 'public'
							? 'Public'
							: 'Draft'}</span
				>
			</li>
		{:else}<li class="p-4 text-muted-foreground">No book lists yet.</li>{/each}
	</ul>
</div>
