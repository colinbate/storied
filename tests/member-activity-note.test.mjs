import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { compile } from 'svelte/compiler';
import { render } from 'svelte/server';

test('member activity shows ordinary notes immediately and keeps spoiler notes collapsed', async () => {
	const directory = mkdtempSync(join(tmpdir(), 'storied-activity-note-'));
	try {
		const source = readFileSync('src/lib/components/member-activity-note.svelte', 'utf8');
		const { js } = compile(source, { filename: 'member-activity-note.svelte', generate: 'server' });
		const code = js.code.replaceAll(
			"'svelte/internal/server'",
			JSON.stringify(import.meta.resolve('svelte/internal/server'))
		);
		const modulePath = join(directory, 'member-activity-note.mjs');
		writeFileSync(modulePath, code);
		const { default: Component } = await import(pathToFileURL(modulePath).href);
		const html = '<p><strong>Release update:</strong> Next year.</p>';
		const normal = render(Component, { props: { html, containsSpoilers: false } }).body;
		assert.ok(normal.includes(html));
		assert.doesNotMatch(normal, /<details|<summary/);
		const spoiler = render(Component, { props: { html, containsSpoilers: true } }).body;
		assert.ok(spoiler.includes(html));
		assert.match(spoiler, /<summary[^>]*>Show spoiler note<\/summary>/);
		assert.match(spoiler, /<details\b[^>]*>/);
		assert.doesNotMatch(spoiler.match(/<details\b[^>]*>/)[0], /\bopen\b/);
		const empty = render(Component, { props: { html: null } }).body;
		assert.doesNotMatch(empty, /<details|<summary|<div/);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
});
