<script lang="ts">
	let { html, containsSpoilers = false }: { html: string | null; containsSpoilers?: boolean } =
		$props();
</script>

{#snippet content()}
	<div class="prose mt-2 max-w-none rounded-md bg-muted/40 p-3 text-sm dark:prose-invert">
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		{@html html}
	</div>
{/snippet}

{#if html}
	{#if containsSpoilers}
		<details class="mt-3 text-sm text-muted-foreground">
			<summary class="cursor-pointer font-medium text-foreground">Show spoiler note</summary>
			{@render content()}
		</details>
	{:else}
		{@render content()}
	{/if}
{/if}
