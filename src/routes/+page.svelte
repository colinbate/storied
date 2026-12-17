<script lang="ts">
	import SessionRsvp from '$lib/components/session-rsvp.svelte';
	import SessionTime from '$lib/components/session-time.svelte';
	import * as Card from '$lib/components/ui/card/index.js';
	import { Badge } from '$lib/components/ui/badge/index.js';
	import { Button, buttonVariants } from '$lib/components/ui/button/index.js';
	import { Separator } from '$lib/components/ui/separator/index.js';
	import ThreadParticipants from '$lib/components/thread-participants.svelte';
	import * as Avatar from '$lib/components/ui/avatar/index.js';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import MessageSquareIcon from '@lucide/svelte/icons/message-square';
	import PinIcon from '@lucide/svelte/icons/pin';
	import LockIcon from '@lucide/svelte/icons/lock';
	import CalendarIcon from '@lucide/svelte/icons/calendar';
	import MapPinIcon from '@lucide/svelte/icons/map-pin';
	import { resolve } from '$app/paths';
	import { formatDate } from '$lib/date-format';
	import { APP_NAME, APP_SUBTITLE, PRIMARY_ORIGIN, pageTitle } from '$shared/brand';
	import { createSessionCalendarLinks } from '$shared/session-calendar-links';
	import MemberName from '$lib/components/member-name.svelte';

	let { data } = $props();
	const timeZone = $derived(data.user?.timezone);
	const currentSessionCalendarLinks = $derived(
		data.currentSession
			? createSessionCalendarLinks(data.currentSession, {
					includePrivate: true,
					detailsUrl: new URL(`/sessions/${data.currentSession.slug}`, PRIMARY_ORIGIN).toString(),
					attendanceStatus: data.currentSessionRsvp?.attendanceStatus,
					icsUrl: resolve('/sessions/[slug]/calendar.ics', { slug: data.currentSession.slug })
				})
			: []
	);
</script>

<svelte:head>
	<title>{pageTitle()}</title>
</svelte:head>

<div class="space-y-8">
	<!-- Header section -->
	<div class="flex items-center justify-between">
		<div>
			<h1 class="text-2xl font-bold">{APP_NAME}</h1>
			<p class="text-muted-foreground">{APP_SUBTITLE}</p>
		</div>
		<Button href="/new">
			<PlusIcon class="h-4 w-4" />
			New Thread
		</Button>
	</div>

	{#if data.currentSession}
		<section>
			<Card.Root class="border-primary/40 bg-primary/5 transition-colors hover:border-primary">
				<Card.Content class="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
					<div class="min-w-0">
						<div class="mb-2 flex flex-wrap items-center gap-2">
							<Badge variant={data.currentSession.status === 'current' ? 'default' : 'secondary'}>
								{data.currentSession.status === 'current' ? 'Current session' : 'Next session'}
							</Badge>
						</div>
						<a
							href={resolve('/sessions/[slug]', { slug: data.currentSession.slug })}
							class="hover:underline"
						>
							<h2 class="text-xl font-semibold">{data.currentSession.title}</h2>
						</a>
						{#if data.currentSession.themeTitle ?? data.currentSession.theme}
							<p class="mt-1 text-lg font-semibold text-primary">
								{data.currentSession.themeTitle ?? data.currentSession.theme}
							</p>
						{/if}
						<div class="mt-3 flex flex-col gap-x-4 gap-y-2 text-sm text-muted-foreground">
							{#if data.currentSession.startsAt}
								<span class="inline-flex items-center gap-1">
									<CalendarIcon class="h-4 w-4" />
									<SessionTime session={data.currentSession} memberTimeZone={timeZone} />
								</span>
							{/if}
							{#if data.currentSession.locationName}
								<span class="inline-flex items-center gap-1">
									<MapPinIcon class="h-4 w-4" />
									{data.currentSession.locationName}
								</span>
							{/if}
						</div>
						{#if data.featuredDiscussion}
							<div class="mt-4 space-y-3 border-t pt-4">
								<div class="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
									<span class="inline-flex items-center gap-1.5">
										<MessageSquareIcon class="h-4 w-4" />
										{data.featuredDiscussion.thread.replyCount}
										{data.featuredDiscussion.thread.replyCount === 1 ? 'reply' : 'replies'}
									</span>
									{#if data.featuredDiscussion.unreadCount > 0}
										<Badge>{data.featuredDiscussion.unreadCount} new</Badge>
									{/if}
									{#if data.featuredDiscussion.participants.length > 0}
										<span>·</span>
										<ThreadParticipants participants={data.featuredDiscussion.participants} />
									{/if}
									<span>·</span>
									<span
										>{formatDate(
											data.featuredDiscussion.thread.lastPostAt ??
												data.featuredDiscussion.thread.createdAt,
											{ time: 'never', timeZone }
										)}</span
									>
								</div>
								<!-- eslint-disable svelte/no-navigation-without-resolve -- resolved route with a fragment -->
								<a
									class={buttonVariants({ variant: 'outline' })}
									href={`${resolve('/sessions/[slug]', { slug: data.currentSession.slug })}#discussion`}
								>
									View Discussion
								</a>
								<!-- eslint-enable svelte/no-navigation-without-resolve -->
							</div>
						{/if}
					</div>
					<div class="mt-3 flex flex-col items-start gap-2 sm:mt-0 sm:items-end">
						<SessionRsvp
							action="?/setSessionRsvp"
							sessionSlug={data.currentSession.slug}
							sessionStatus={data.currentSession.status}
							status={data.currentSessionRsvp?.attendanceStatus ?? null}
							canRsvp={data.canRsvpToCurrentSession}
							canDecline={data.canDeclineCurrentSessionRsvp}
							capacity={data.currentSession.rsvpCapacity}
							attendingCount={data.currentSessionCapacity}
							waitlistEnabled={data.currentSession.rsvpWaitlistEnabled}
							calendarLinks={currentSessionCalendarLinks}
						/>
						{#if data.permissions.has('admin:view') && data.permissions.has('sessions:edit')}
							<Button
								variant="outline"
								href={resolve('/admin/sessions/[slug]/attendees', {
									slug: data.currentSession.slug
								})}
							>
								View RSVPs ({data.currentSessionAttendingCount} attending)
							</Button>
						{/if}
					</div>
				</Card.Content>
			</Card.Root>
		</section>
	{/if}

	{#if data.featuredRecap}
		<section class="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4">
			<h2 class="font-medium">{data.featuredRecap.title}</h2>
			<Button
				variant="outline"
				href={resolve('/sessions/[slug]', { slug: data.featuredRecap.slug })}
			>
				View session recap
			</Button>
		</section>
	{/if}

	{#if data.upcomingSession}
		<section class="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4">
			<div>
				<p class="text-sm text-muted-foreground">Upcoming session</p>
				<a
					href={resolve('/sessions/[slug]', { slug: data.upcomingSession.slug })}
					class="font-medium hover:underline">{data.upcomingSession.title}</a
				>
				<p class="mt-1 text-sm text-muted-foreground">
					<SessionTime session={data.upcomingSession} memberTimeZone={timeZone} />
				</p>
			</div>
			{#if data.permissions.has('sessions:edit')}
				<Button
					variant="outline"
					href={resolve('/admin/sessions/[slug]/attendees', { slug: data.upcomingSession.slug })}
				>
					View RSVPs ({data.upcomingSessionAttendingCount} attending)
				</Button>
			{/if}
		</section>
	{/if}

	<!-- Recent Threads -->
	<section>
		<h2 class="mb-3 text-lg font-semibold">Recent Activity</h2>
		{#if data.recentThreads.length === 0}
			<Card.Root>
				<Card.Content class="py-12 text-center text-muted-foreground">
					<MessageSquareIcon class="mx-auto mb-3 h-8 w-8 opacity-50" />
					<p>No threads yet. Be the first to start a discussion!</p>
				</Card.Content>
			</Card.Root>
		{:else}
			<div class="space-y-3">
				{#each data.recentThreads as { thread, author, participants, unreadCount } (thread.id)}
					<a href={resolve(`/thread/${thread.slug}`)} class="block">
						<Card.Root class="transition-colors hover:border-primary/30">
							<Card.Content class="flex items-center gap-3">
								<Avatar.Root class="h-8 w-8 shrink-0">
									{#if author.avatarUrl}
										<Avatar.Image src={author.avatarUrl} alt={author.displayName} />
									{/if}
									<Avatar.Fallback class="text-xs">
										{author.displayName.charAt(0).toUpperCase()}
									</Avatar.Fallback>
								</Avatar.Root>
								<div class="min-w-0 flex-1">
									<div class="flex items-center gap-2">
										<h3 class="truncate text-base font-medium">{thread.title}</h3>
										{#if thread.isPinned}
											<PinIcon class="h-3.5 w-3.5 shrink-0 text-primary" />
										{/if}
										{#if thread.isLocked}
											<LockIcon class="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
										{/if}
										{#if unreadCount > 0}
											<Badge class="shrink-0 px-1.5 py-0 text-xs">{unreadCount} new</Badge>
										{/if}
									</div>
									<div class="mt-0.5 flex items-center gap-2 text-sm text-muted-foreground">
										<MemberName userId={author.id} name={author.displayName} />
										<span>·</span>
										<span
											>{formatDate(thread.lastPostAt ?? thread.createdAt, {
												time: 'never',
												timeZone
											})}</span
										>
										{#if thread.replyCount > 0}
											<span>·</span>
											<Badge variant="secondary" class="px-1.5 py-0 text-xs"
												>{thread.replyCount}
												{thread.replyCount === 1 ? 'reply' : 'replies'}</Badge
											>
										{/if}
									</div>
								</div>
								{#if participants.length > 0}
									<ThreadParticipants {participants} class="max-w-52 shrink-0" />
								{/if}
							</Card.Content>
						</Card.Root>
					</a>
				{/each}
			</div>
		{/if}
	</section>

	<Separator />

	{#if data.pastSessions.length > 0}
		<section class="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
			<span>Recent sessions:</span>
			{#each data.pastSessions as session (session.id)}
				<a href={resolve('/sessions/[slug]', { slug: session.slug })} class="hover:text-foreground">
					{session.title}
				</a>
			{/each}
			<a href={resolve('/sessions')} class="font-medium text-foreground hover:underline"
				>All sessions</a
			>
		</section>
	{/if}

	<section class="space-y-2">
		<h2 class="text-sm font-semibold tracking-[0.14em] text-muted-foreground uppercase">
			Categories
		</h2>
		<div class="flex flex-wrap gap-x-4 gap-y-2 text-sm">
			{#each data.categories as category (category.id)}
				<a
					href={resolve(`/category/${category.slug}`)}
					class="inline-flex items-center gap-2 text-muted-foreground transition-colors hover:text-foreground"
				>
					<span>{category.name}</span>
					<span class="text-xs">{category.size}</span>
				</a>
			{/each}
		</div>
	</section>
</div>
