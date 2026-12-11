import {
	integer,
	real,
	sqliteTable,
	text,
	uniqueIndex,
	index,
	unique,
	primaryKey,
	check
} from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

// Helper for ISO-8601 timestamp default.
const timestampDefault = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;
export type SubjectType = 'book' | 'series' | 'author';
import type { SessionStatus } from '$shared/session-lifecycle';
export type { SessionStatus } from '$shared/session-lifecycle';
export type SessionThreadRole = 'primary' | 'related';
export type SessionSubjectStatus = 'starter' | 'featured' | 'discussed' | 'mentioned_off_theme';
export type BookAccessProviderType = 'library' | 'retailer' | 'subscription' | 'other';
export type { BookAccessFormat } from '$shared/book-availability';
export type SessionAttendanceStatus =
	| 'attending'
	| 'waitlisted'
	| 'maybe'
	| 'declined'
	| 'cancelled';
/** What actually happened at the meeting, separate from the RSVP above. */
export type SessionAttendanceOutcome = 'present' | 'absent';
export type AgendaItemVisibility = 'members' | 'facilitator';
export type AgendaItemStatus = 'pending' | 'ready' | 'completed' | 'skipped';
export type AgendaItemSource = 'facilitator' | 'member';
export type SessionFeedbackPace = 'too_slow' | 'about_right' | 'too_fast';
export type SessionParticipantSource = 'member' | 'public_form' | 'admin' | 'legacy_import';
export type SessionReadingStatus =
	| 'considering'
	| 'planned'
	| 'reading'
	| 'finished'
	| 'did_not_finish';
export type SessionReminderDeliveryStatus = 'sending' | 'sent' | 'failed';
export type SessionMessageKind = 'custom' | 'update' | 'cancellation';
export type SessionMessageDeliveryStatus = 'sending' | 'sent' | 'failed';
export type ThemeStatus = 'idea' | 'shortlist' | 'selected' | 'archived';

// ──────────────────────────────────────────────
// users
// ──────────────────────────────────────────────
export const users = sqliteTable(
	'users',
	{
		id: text('id').primaryKey(),
		email: text('email').notNull().unique(),
		displayName: text('display_name').notNull(),
		avatarUrl: text('avatar_url'),
		/** Allowed values: 'member' | 'moderator' | 'admin' */
		role: text('role').notNull().default('member'),
		/** Allowed values: 'active' | 'pending' | 'suspended' */
		status: text('status').notNull().default('active'),
		leftAt: text('left_at'),
		/** IANA timezone identifier, e.g. 'Atlantic/Bermuda' */
		timezone: text('timezone').notNull().default('Atlantic/Bermuda'),
		/** 0 = default fonts, 1 = use OpenDyslexic for all site text */
		dyslexicFont: integer('dyslexic_font', { mode: 'boolean' }).notNull().default(false),
		lastLoginAt: text('last_login_at'),
		lastActivityAt: text('last_activity_at'),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [index('idx_users_status_last_activity').on(table.status, table.lastActivityAt)]
);

// ──────────────────────────────────────────────
// groups  (optional discussion audiences)
// ──────────────────────────────────────────────
export const groups = sqliteTable(
	'groups',
	{
		id: text('id').primaryKey(),
		slug: text('slug').notNull().unique(),
		name: text('name').notNull(),
		description: text('description'),
		createdByUserId: text('created_by_user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'restrict' }),
		archivedAt: text('archived_at'),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [
		index('idx_groups_archived_name').on(table.archivedAt, table.name),
		index('idx_groups_creator').on(table.createdByUserId)
	]
);

export const groupMemberships = sqliteTable(
	'group_memberships',
	{
		groupId: text('group_id')
			.notNull()
			.references(() => groups.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		addedByUserId: text('added_by_user_id').references(() => users.id, {
			onDelete: 'set null'
		}),
		createdAt: text('created_at').notNull().default(timestampDefault)
	},
	(table) => [
		primaryKey({ columns: [table.groupId, table.userId] }),
		index('idx_group_memberships_user').on(table.userId, table.groupId)
	]
);

// ─────────────────────────────────────────────
// user_achievements
// ─────────────────────────────────────────────
export const userAchievements = sqliteTable(
	'user_achievements',
	{
		id: text('id').primaryKey(),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		achievementKey: text('achievement_key').notNull(),
		/** Where the award originated, e.g. 'challenge' or 'admin'. */
		source: text('source').notNull().default('challenge'),
		/** Optional achievement-specific details. */
		metadataJson: text('metadata_json'),
		awardedAt: text('awarded_at').notNull().default(timestampDefault)
	},
	(table) => [
		uniqueIndex('user_achievements_user_key_unique').on(table.userId, table.achievementKey),
		index('idx_user_achievements_key').on(table.achievementKey, table.awardedAt)
	]
);

// ──────────────────────────────────────────────
// conversations
// ──────────────────────────────────────────────
export const conversations = sqliteTable(
	'conversations',
	{
		id: text('id').primaryKey(),
		kind: text('kind').notNull().default('direct'),
		createdByUserId: text('created_by_user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'restrict' }),
		lastMessageAt: text('last_message_at'),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [index('idx_conversations_last_message').on(table.lastMessageAt)]
);

// ──────────────────────────────────────────────
// conversation_members
// ──────────────────────────────────────────────
export const conversationMembers = sqliteTable(
	'conversation_members',
	{
		conversationId: text('conversation_id')
			.notNull()
			.references(() => conversations.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		role: text('role').notNull().default('member'),
		lastReadMessageId: text('last_read_message_id'),
		lastReadAt: text('last_read_at'),
		mutedAt: text('muted_at'),
		archivedAt: text('archived_at'),
		createdAt: text('created_at').notNull().default(timestampDefault)
	},
	(table) => [
		primaryKey({ columns: [table.conversationId, table.userId] }),
		index('idx_conversation_members_user').on(table.userId, table.createdAt),
		index('idx_conversation_members_user_archived').on(table.userId, table.archivedAt)
	]
);

// ──────────────────────────────────────────────
// private_messages
// ──────────────────────────────────────────────
export const privateMessages = sqliteTable(
	'private_messages',
	{
		id: text('id').primaryKey(),
		conversationId: text('conversation_id')
			.notNull()
			.references(() => conversations.id, { onDelete: 'cascade' }),
		authorUserId: text('author_user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'restrict' }),
		bodySource: text('body_source').notNull(),
		bodyHtml: text('body_html').notNull(),
		imageKey: text('image_key'),
		deletedAt: text('deleted_at'),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [
		index('idx_private_messages_conversation_created').on(table.conversationId, table.createdAt),
		index('idx_private_messages_author').on(table.authorUserId, table.createdAt),
		index('idx_private_messages_deleted').on(table.deletedAt)
	]
);

// ──────────────────────────────────────────────
// direct_conversation_keys
// ──────────────────────────────────────────────
export const directConversationKeys = sqliteTable(
	'direct_conversation_keys',
	{
		userAId: text('user_a_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		userBId: text('user_b_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		conversationId: text('conversation_id')
			.notNull()
			.references(() => conversations.id, { onDelete: 'cascade' }),
		createdAt: text('created_at').notNull().default(timestampDefault)
	},
	(table) => [
		primaryKey({ columns: [table.userAId, table.userBId] }),
		uniqueIndex('direct_conversation_keys_conversation_unique').on(table.conversationId)
	]
);

// ──────────────────────────────────────────────
// user_profiles  (club-facing identity)
// ──────────────────────────────────────────────
export const userProfiles = sqliteTable('user_profiles', {
	userId: text('user_id')
		.primaryKey()
		.references(() => users.id, { onDelete: 'cascade' }),
	headline: text('headline'),
	bio: text('bio'),
	favoriteGenresText: text('favorite_genres_text'),
	locationText: text('location_text'),
	websiteUrl: text('website_url'),
	showReadBooks: integer('show_read_books', { mode: 'boolean' }).notNull().default(true),
	showRecommendations: integer('show_recommendations', { mode: 'boolean' }).notNull().default(true),
	showInMemberList: integer('show_profile', { mode: 'boolean' }).notNull().default(true),
	createdAt: text('created_at').notNull().default(timestampDefault),
	updatedAt: text('updated_at').notNull().default(timestampDefault)
});

// ──────────────────────────────────────────────
// user_profile_links  (external member profiles)
// ──────────────────────────────────────────────
export const userProfileLinks = sqliteTable(
	'user_profile_links',
	{
		id: text('id').primaryKey(),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		label: text('label').notNull(),
		url: text('url').notNull(),
		displayOrder: integer('display_order').notNull().default(0),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [
		index('idx_user_profile_links_user_order').on(table.userId, table.displayOrder),
		uniqueIndex('user_profile_links_user_url_unique').on(table.userId, table.url)
	]
);

// ──────────────────────────────────────────────
// themes  (book-club theme library)
// ──────────────────────────────────────────────
export const themes = sqliteTable(
	'themes',
	{
		id: text('id').primaryKey(),
		slug: text('slug').notNull().unique(),
		name: text('name').notNull(),
		description: text('description'),
		exampleText: text('example_text'),
		guideSource: text('guide_source'),
		guideHtml: text('guide_html'),
		status: text('status').notNull().default('idea').$type<ThemeStatus>(),
		submittedByUserId: text('submitted_by_user_id').references(() => users.id, {
			onDelete: 'set null'
		}),
		selectedAt: text('selected_at'),
		archivedAt: text('archived_at'),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [
		index('idx_themes_status_name').on(table.status, table.name),
		index('idx_themes_submitted_by').on(table.submittedByUserId, table.createdAt),
		index('idx_themes_selected_at').on(table.selectedAt)
	]
);

// ──────────────────────────────────────────────
// sessions  (book-club sessions, NOT auth sessions)
// ──────────────────────────────────────────────
export const venues = sqliteTable(
	'venues',
	{
		id: text('id').primaryKey(),
		name: text('name').notNull(),
		meetingFormat: text('meeting_format')
			.notNull()
			.default('in_person')
			.$type<'in_person' | 'online' | 'hybrid'>(),
		address: text('address'),
		joiningUrl: text('joining_url'),
		accessibilityNotes: text('accessibility_notes'),
		archivedAt: text('archived_at'),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [index('idx_venues_archived_name').on(table.archivedAt, table.name)]
);

export const sessions = sqliteTable(
	'sessions',
	{
		id: text('id').primaryKey(),
		slug: text('slug').notNull().unique(),
		title: text('title').notNull(),
		startsAt: text('starts_at'),
		reminderRevision: integer('reminder_revision').notNull().default(1),
		timezone: text('timezone').notNull().default('Atlantic/Bermuda'),
		status: text('status').notNull().default('draft').$type<SessionStatus>(),
		themeId: text('theme_id').references(() => themes.id, { onDelete: 'set null' }),
		theme: text('theme'),
		themeTitle: text('theme_title'),
		themeSummary: text('theme_summary'),
		bodySource: text('body_source'),
		bodyHtml: text('body_html'),
		durationMinutes: integer('duration_minutes'),
		locationName: text('location_name'),
		venueId: text('venue_id').references(() => venues.id, { onDelete: 'set null' }),
		meetingFormat: text('meeting_format').$type<'in_person' | 'online' | 'hybrid'>(),
		locationAddress: text('location_address'),
		joiningUrl: text('joining_url'),
		accessibilityNotes: text('accessibility_notes'),
		rsvpSlug: text('rsvp_slug'),
		rsvpCapacity: integer('rsvp_capacity').notNull().default(12),
		rsvpEnabled: integer('rsvp_enabled', { mode: 'boolean' }).notNull().default(true),
		rsvpWaitlistEnabled: integer('rsvp_waitlist_enabled', { mode: 'boolean' })
			.notNull()
			.default(true),
		isPublic: integer('is_public', { mode: 'boolean' }).notNull().default(false),
		astroPath: text('astro_path'),
		externalUrl: text('external_url'),
		libbyCollectionUrl: text('libby_collection_url'),
		/** Set by the facilitator runner; independent of the publication status. */
		liveStartedAt: text('live_started_at'),
		liveEndedAt: text('live_ended_at'),
		/** Interim next-theme idea captured before the next session exists. */
		nextThemeNote: text('next_theme_note'),
		facilitatorRecap: text('facilitator_recap'),
		memberRecap: text('member_recap'),
		memberRecapHtml: text('member_recap_html'),
		publicRecap: text('public_recap'),
		publicRecapHtml: text('public_recap_html'),
		feedbackEnabled: integer('feedback_enabled', { mode: 'boolean' }).notNull().default(true),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [
		index('idx_sessions_slug').on(table.slug),
		index('idx_sessions_status_starts_at').on(table.status, table.startsAt),
		index('idx_sessions_is_public_starts_at').on(table.isPublic, table.startsAt),
		uniqueIndex('sessions_rsvp_slug_unique').on(table.rsvpSlug),
		uniqueIndex('sessions_one_current')
			.on(table.status)
			.where(sql`${table.status} = 'current'`),
		index('idx_sessions_theme_id').on(table.themeId)
	]
);

// ──────────────────────────────────────────────
// categories
// ──────────────────────────────────────────────
export const categories = sqliteTable(
	'categories',
	{
		id: text('id').primaryKey(),
		slug: text('slug').notNull().unique(),
		name: text('name').notNull(),
		description: text('description'),
		sortOrder: integer('sort_order').notNull().default(0),
		/** 0 = public, 1 = private */
		isPrivate: integer('is_private', { mode: 'boolean' }).notNull().default(false),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [index('idx_categories_sort_order').on(table.sortOrder, table.name)]
);

// ──────────────────────────────────────────────
// threads
// ──────────────────────────────────────────────
export const threads = sqliteTable(
	'threads',
	{
		id: text('id').primaryKey(),
		categoryId: text('category_id')
			.notNull()
			.references(() => categories.id, { onDelete: 'restrict' }),
		authorUserId: text('author_user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'restrict' }),
		sessionId: text('session_id').references(() => sessions.id, { onDelete: 'set null' }),
		sessionThreadRole: text('session_thread_role').$type<SessionThreadRole>(),
		audienceGroupId: text('audience_group_id').references(() => groups.id, {
			onDelete: 'restrict'
		}),
		title: text('title').notNull(),
		slug: text('slug').notNull().unique(),
		bodySource: text('body_source').notNull(),
		bodyHtml: text('body_html').notNull(),
		/** 0 = ordinary content, 1 = the entire opening post may contain spoilers */
		containsSpoilers: integer('contains_spoilers', { mode: 'boolean' }).notNull().default(false),
		imageKey: text('image_key'),
		/** Allowed values: 'public' | 'members' | 'admins' */
		visibility: text('visibility').notNull().default('members'),
		/** 0 = unlocked, 1 = locked */
		isLocked: integer('is_locked', { mode: 'boolean' }).notNull().default(false),
		/** 0 = not pinned, 1 = pinned */
		isPinned: integer('is_pinned', { mode: 'boolean' }).notNull().default(false),
		replyCount: integer('reply_count').notNull().default(0),
		lastPostAt: text('last_post_at'),
		deletedAt: text('deleted_at'),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [
		index('idx_threads_category_last_post').on(table.categoryId, table.isPinned, table.lastPostAt),
		index('idx_threads_author').on(table.authorUserId, table.createdAt),
		index('idx_threads_session').on(table.sessionId, table.createdAt),
		index('idx_threads_session_role').on(table.sessionId, table.sessionThreadRole, table.createdAt),
		index('idx_threads_audience_group').on(
			table.audienceGroupId,
			table.deletedAt,
			table.lastPostAt
		),
		index('idx_threads_visibility').on(table.visibility, table.deletedAt, table.lastPostAt)
	]
);

// ──────────────────────────────────────────────
// posts  (replies within a thread)
// ──────────────────────────────────────────────
export const posts = sqliteTable(
	'posts',
	{
		id: text('id').primaryKey(),
		threadId: text('thread_id')
			.notNull()
			.references(() => threads.id, { onDelete: 'cascade' }),
		authorUserId: text('author_user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'restrict' }),
		parentPostId: text('parent_post_id'),
		bodySource: text('body_source').notNull(),
		bodyHtml: text('body_html').notNull(),
		/** 0 = ordinary content, 1 = the entire reply may contain spoilers */
		containsSpoilers: integer('contains_spoilers', { mode: 'boolean' }).notNull().default(false),
		imageKey: text('image_key'),
		editCount: integer('edit_count').notNull().default(0),
		deletedAt: text('deleted_at'),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [
		index('idx_posts_thread_created').on(table.threadId, table.createdAt),
		index('idx_posts_author').on(table.authorUserId, table.createdAt)
	]
);

export const postReactions = sqliteTable(
	'post_reactions',
	{
		id: text('id').primaryKey(),
		targetKey: text('target_key').notNull(),
		threadId: text('thread_id')
			.notNull()
			.references(() => threads.id, { onDelete: 'cascade' }),
		postId: text('post_id').references(() => posts.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		emoji: text('emoji').notNull(),
		createdAt: text('created_at').notNull().default(timestampDefault)
	},
	(table) => [
		uniqueIndex('post_reactions_target_user_emoji_unique').on(
			table.targetKey,
			table.userId,
			table.emoji
		),
		index('idx_post_reactions_thread').on(table.threadId, table.targetKey),
		index('idx_post_reactions_target_created').on(table.targetKey, table.createdAt)
	]
);

export const reactionNotificationState = sqliteTable('reaction_notification_state', {
	targetKey: text('target_key').primaryKey(),
	threadId: text('thread_id')
		.notNull()
		.references(() => threads.id, { onDelete: 'cascade' }),
	postId: text('post_id').references(() => posts.id, { onDelete: 'cascade' }),
	lastNotifiedAt: text('last_notified_at').notNull().default('1970-01-01T00:00:00.000Z'),
	lastReactionAt: text('last_reaction_at').notNull().default('1970-01-01T00:00:00.000Z')
});

// ──────────────────────────────────────────────
// thread_read_states
// ──────────────────────────────────────────────
export const threadReadStates = sqliteTable(
	'thread_read_states',
	{
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		threadId: text('thread_id')
			.notNull()
			.references(() => threads.id, { onDelete: 'cascade' }),
		lastReadPostId: text('last_read_post_id').references(() => posts.id, {
			onDelete: 'set null'
		}),
		lastReadPostCreatedAt: text('last_read_post_created_at').notNull(),
		lastReadAt: text('last_read_at').notNull().default(timestampDefault)
	},
	(table) => [
		primaryKey({ columns: [table.userId, table.threadId] }),
		index('idx_thread_read_states_user').on(table.userId, table.lastReadAt)
	]
);

// ──────────────────────────────────────────────
// subscriptions
// ──────────────────────────────────────────────
export const subscriptions = sqliteTable(
	'subscriptions',
	{
		id: text('id').primaryKey(),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		threadId: text('thread_id').references(() => threads.id, { onDelete: 'cascade' }),
		categoryId: text('category_id').references(() => categories.id, { onDelete: 'cascade' }),
		/** Allowed values: 'immediate' | 'daily_digest' | 'mute' */
		mode: text('mode').notNull(),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [
		uniqueIndex('subscriptions_user_thread_unique').on(table.userId, table.threadId),
		uniqueIndex('subscriptions_user_category_unique').on(table.userId, table.categoryId),
		index('idx_subscriptions_user').on(table.userId)
	]
);

// ──────────────────────────────────────────────
// notification_preferences
// ──────────────────────────────────────────────
export const notificationPreferences = sqliteTable('notification_preferences', {
	userId: text('user_id')
		.primaryKey()
		.references(() => users.id, { onDelete: 'cascade' }),
	/** 0 = disabled, 1 = enabled */
	emailEnabled: integer('email_enabled', { mode: 'boolean' }).notNull().default(true),
	/** 0 = disabled, 1 = enabled */
	marketingEnabled: integer('marketing_enabled', { mode: 'boolean' }).notNull().default(false),
	/** 0 = disabled, 1 = enabled. Initially used for admin notifications. */
	pushoverEnabled: integer('pushover_enabled', { mode: 'boolean' }).notNull().default(false),
	/** Pushover user/group key. */
	pushoverUserKey: text('pushover_user_key'),
	/** Optional Pushover device name. */
	pushoverDevice: text('pushover_device'),
	/** Hour 0–23 in the user's local timezone for digest delivery. NULL = digest disabled. */
	digestHourLocal: integer('digest_hour_local'),
	/** Allowed values: 'immediate' | 'daily_digest'. Applied when auto-subscribing. */
	defaultSubMode: text('default_sub_mode').notNull().default('immediate'),
	/** 0 = do not auto-subscribe on create/reply, 1 = auto-subscribe. */
	autoSubscribeOwn: integer('auto_subscribe_own', { mode: 'boolean' }).notNull().default(true),
	/** 0 = do not auto-subscribe to primary session threads, 1 = auto-subscribe. */
	autoSubscribeSessionThreads: integer('auto_subscribe_session_threads', { mode: 'boolean' })
		.notNull()
		.default(true),
	/** ISO-8601 timestamp of the last digest delivery, or NULL if none. */
	lastDigestAt: text('last_digest_at'),
	createdAt: text('created_at').notNull().default(timestampDefault),
	updatedAt: text('updated_at').notNull().default(timestampDefault)
});

// ──────────────────────────────────────────────
// notification_events
// ──────────────────────────────────────────────
export const notificationEvents = sqliteTable(
	'notification_events',
	{
		id: text('id').primaryKey(),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		/** Allowed values: 'reply' | 'mention' | 'new_thread' | 'digest' | 'announcement' | 'pending_signup' | 'pushover_test' | 'private_message' | 'reaction' */
		eventType: text('event_type').notNull(),
		threadId: text('thread_id').references(() => threads.id, { onDelete: 'cascade' }),
		postId: text('post_id').references(() => posts.id, { onDelete: 'cascade' }),
		payloadJson: text('payload_json'),
		/** Allowed values: 'pending' | 'sent' | 'failed' | 'cancelled' */
		status: text('status').notNull().default('pending'),
		availableAt: text('available_at'),
		sentAt: text('sent_at'),
		failureReason: text('failure_reason'),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [
		index('idx_notification_events_status').on(table.status, table.availableAt, table.createdAt)
	]
);

// ──────────────────────────────────────────────
// moderation_events
// ──────────────────────────────────────────────
export const moderationEvents = sqliteTable(
	'moderation_events',
	{
		id: text('id').primaryKey(),
		actorUserId: text('actor_user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'restrict' }),
		/** Allowed values: 'user' | 'thread' | 'post' | 'book' | 'recommendation' */
		targetType: text('target_type').notNull(),
		targetId: text('target_id').notNull(),
		action: text('action').notNull(),
		reason: text('reason'),
		createdAt: text('created_at').notNull().default(timestampDefault)
	},
	(table) => [
		index('idx_moderation_events_target').on(table.targetType, table.targetId, table.createdAt)
	]
);

// ──────────────────────────────────────────────
// auth_magic_links
// ──────────────────────────────────────────────
// Private signup context. These records never form part of a public member profile.
export const signupIntroductions = sqliteTable('signup_introductions', {
	userId: text('user_id')
		.primaryKey()
		.references(() => users.id, { onDelete: 'cascade' }),
	message: text('message').notNull()
});

export const signupTickets = sqliteTable('signup_tickets', {
	tokenHash: text('token_hash').primaryKey(),
	email: text('email').notNull(),
	displayName: text('display_name'),
	timezone: text('timezone'),
	expiresAt: text('expires_at').notNull()
});

export const authMagicLinks = sqliteTable(
	'auth_magic_links',
	{
		id: text('id').primaryKey(),
		email: text('email').notNull(),
		tokenHash: text('token_hash').notNull().unique(),
		codeHash: text('code_hash'),
		failedAttempts: integer('failed_attempts').notNull().default(0),
		userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
		expiresAt: text('expires_at').notNull(),
		consumedAt: text('consumed_at'),
		createdAt: text('created_at').notNull().default(timestampDefault)
	},
	(table) => [index('idx_magic_links_email').on(table.email, table.expiresAt)]
);

// ──────────────────────────────────────────────
// invites
// ──────────────────────────────────────────────
export const invites = sqliteTable(
	'invites',
	{
		id: text('id').primaryKey(),
		email: text('email'),
		codeHash: text('code_hash').notNull().unique(),
		createdByUserId: text('created_by_user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'restrict' }),
		claimedByUserId: text('claimed_by_user_id').references(() => users.id, {
			onDelete: 'set null'
		}),
		expiresAt: text('expires_at'),
		claimedAt: text('claimed_at'),
		createdAt: text('created_at').notNull().default(timestampDefault)
	},
	(table) => [index('idx_invites_email').on(table.email, table.expiresAt)]
);

// ──────────────────────────────────────────────
// user_sessions  (auth session tokens)
// ──────────────────────────────────────────────
export const userSessions = sqliteTable(
	'user_sessions',
	{
		id: text('id').primaryKey(),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		tokenHash: text('token_hash').notNull().unique(),
		expiresAt: text('expires_at').notNull(),
		createdAt: text('created_at').notNull().default(timestampDefault)
	},
	(table) => [
		index('idx_user_sessions_token').on(table.tokenHash),
		index('idx_user_sessions_user').on(table.userId)
	]
);

// ──────────────────────────────────────────────
// books  (canonical book metadata)
// ──────────────────────────────────────────────
export const books = sqliteTable(
	'books',
	{
		id: text('id').primaryKey(),
		slug: text('slug').notNull().unique(),
		title: text('title').notNull(),
		subtitle: text('subtitle'),
		authorText: text('author_text'),
		coverUrl: text('cover_url'),
		isbn13: text('isbn13'),
		openLibraryId: text('open_library_id'),
		googleBooksId: text('google_books_id'),
		amazonAsin: text('amazon_asin'),
		goodreadsUrl: text('goodreads_url'),
		hardcoverUrl: text('hardcover_url'),
		firstPublishYear: integer('first_publish_year'),
		editionLabel: text('edition_label'),
		language: text('language'),
		pageCount: integer('page_count'),
		audiobookMinutes: integer('audiobook_minutes'),
		description: text('description'),
		deletedAt: text('deleted_at'),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [
		index('idx_books_slug').on(table.slug),
		index('idx_books_title').on(table.title),
		index('idx_books_deleted_at').on(table.deletedAt)
	]
);

// ──────────────────────────────────────────────
// book_lists  (curated lists and private contribution records)
// ──────────────────────────────────────────────
export const bookLists = sqliteTable('book_lists', {
	id: text('id').primaryKey(),
	slug: text('slug').notNull().unique(),
	name: text('name').notNull(),
	description: text('description'),
	status: text('status').notNull().default('draft').$type<'draft' | 'members' | 'public'>(),
	numbered: integer('numbered', { mode: 'boolean' }).notNull().default(false),
	showContributors: integer('show_contributors', { mode: 'boolean' }).notNull().default(false),
	createdAt: text('created_at').notNull().default(timestampDefault),
	updatedAt: text('updated_at').notNull().default(timestampDefault)
});

export const bookListEntries = sqliteTable(
	'book_list_entries',
	{
		id: text('id').primaryKey(),
		listId: text('list_id')
			.notNull()
			.references(() => bookLists.id, { onDelete: 'cascade' }),
		bookId: text('book_id').references(() => books.id, { onDelete: 'cascade' }),
		seriesId: text('series_id').references(() => series.id, { onDelete: 'cascade' }),
		position: integer('position').notNull().default(0),
		note: text('note')
	},
	(table) => [
		uniqueIndex('book_list_entries_list_book').on(table.listId, table.bookId),
		uniqueIndex('book_list_entries_list_series').on(table.listId, table.seriesId),
		check(
			'book_list_entries_one_subject',
			sql`(${table.bookId} IS NOT NULL AND ${table.seriesId} IS NULL) OR (${table.bookId} IS NULL AND ${table.seriesId} IS NOT NULL)`
		),
		index('idx_book_list_entries_order').on(table.listId, table.position, table.id)
	]
);

export const bookListContributions = sqliteTable(
	'book_list_contributions',
	{
		entryId: text('entry_id')
			.notNull()
			.references(() => bookListEntries.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		privateNote: text('private_note'),
		consentedAt: text('consented_at')
	},
	(table) => [primaryKey({ columns: [table.entryId, table.userId] })]
);

// Curated many-to-many theme matches.
export const themeBooks = sqliteTable(
	'theme_books',
	{
		themeId: text('theme_id')
			.notNull()
			.references(() => themes.id, { onDelete: 'cascade' }),
		bookId: text('book_id')
			.notNull()
			.references(() => books.id, { onDelete: 'cascade' }),
		addedByUserId: text('added_by_user_id').references(() => users.id, {
			onDelete: 'set null'
		}),
		createdAt: text('created_at').notNull().default(timestampDefault)
	},
	(table) => [
		primaryKey({ columns: [table.themeId, table.bookId] }),
		index('idx_theme_books_book').on(table.bookId, table.themeId)
	]
);

// ──────────────────────────────────────────────
// book_access_options  (manually maintained ways to obtain a book)
// ──────────────────────────────────────────────
export const bookAccessOptions = sqliteTable(
	'book_access_options',
	{
		id: text('id').primaryKey(),
		bookId: text('book_id')
			.notNull()
			.references(() => books.id, { onDelete: 'cascade' }),
		providerName: text('provider_name').notNull(),
		providerType: text('provider_type')
			.notNull()
			.default('library')
			.$type<BookAccessProviderType>(),
		/** One or more comma-separated format keys. Existing single values remain valid. */
		format: text('format').notNull().default('print'),
		url: text('url'),
		note: text('note'),
		createdByUserId: text('created_by_user_id').references(() => users.id, {
			onDelete: 'set null'
		}),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [
		index('idx_book_access_options_book').on(table.bookId, table.providerName, table.format)
	]
);

// ──────────────────────────────────────────────
// series  (collection of books)
// ──────────────────────────────────────────────
export const series = sqliteTable(
	'series',
	{
		id: text('id').primaryKey(),
		slug: text('slug').notNull().unique(),
		title: text('title').notNull(),
		authorText: text('author_text'),
		description: text('description'),
		coverUrl: text('cover_url'),
		amazonAsin: text('amazon_asin'),
		goodreadsUrl: text('goodreads_url'),
		hardcoverUrl: text('hardcover_url'),
		/** 0 = ongoing, 1 = complete */
		isComplete: integer('is_complete', { mode: 'boolean' }).notNull().default(false),
		bookCount: integer('book_count'),
		deletedAt: text('deleted_at'),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [
		index('idx_series_slug').on(table.slug),
		index('idx_series_title').on(table.title),
		index('idx_series_deleted_at').on(table.deletedAt)
	]
);

// ──────────────────────────────────────────────
// classifications  (extensible editorial advisories)
// ──────────────────────────────────────────────
export const classifications = sqliteTable(
	'classifications',
	{
		id: integer('id').primaryKey(),
		slug: text('slug').notNull().unique(),
		name: text('name').notNull(),
		description: text('description'),
		/** Lucide icon identifier. Unknown values fall back to a tag icon. */
		icon: text('icon').notNull().default('tag'),
		displayOrder: integer('display_order').notNull().default(0),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [index('idx_classifications_order_name').on(table.displayOrder, table.name)]
);

export const subjectClassifications = sqliteTable(
	'subject_classifications',
	{
		classificationId: integer('classification_id')
			.notNull()
			.references(() => classifications.id, { onDelete: 'cascade' }),
		/** Currently assigned to books and series; the polymorphic shape supports future subjects. */
		subjectType: text('subject_type').notNull().$type<SubjectType>(),
		subjectId: text('subject_id').notNull(),
		createdAt: text('created_at').notNull().default(timestampDefault)
	},
	(table) => [
		primaryKey({ columns: [table.classificationId, table.subjectType, table.subjectId] }),
		index('idx_subject_classifications_subject').on(table.subjectType, table.subjectId)
	]
);

// ──────────────────────────────────────────────
// authors  (canonical author metadata)
// ──────────────────────────────────────────────
export const authors = sqliteTable(
	'authors',
	{
		id: text('id').primaryKey(),
		slug: text('slug').notNull().unique(),
		name: text('name').notNull(),
		bio: text('bio'),
		photoUrl: text('photo_url'),
		goodreadsUrl: text('goodreads_url'),
		hardcoverUrl: text('hardcover_url'),
		openLibraryId: text('open_library_id'),
		websiteUrl: text('website_url'),
		deletedAt: text('deleted_at'),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [
		index('idx_authors_slug').on(table.slug),
		index('idx_authors_name').on(table.name),
		index('idx_authors_deleted_at').on(table.deletedAt)
	]
);

export const bookAuthors = sqliteTable(
	'book_authors',
	{
		bookId: text('book_id')
			.notNull()
			.references(() => books.id, { onDelete: 'cascade' }),
		authorId: text('author_id')
			.notNull()
			.references(() => authors.id, { onDelete: 'cascade' }),
		displayOrder: integer('display_order').notNull().default(0),
		linkedAt: text('linked_at').notNull().default(timestampDefault)
	},
	(table) => [
		primaryKey({ columns: [table.bookId, table.authorId] }),
		index('idx_book_authors_book').on(table.bookId, table.displayOrder),
		index('idx_book_authors_author').on(table.authorId)
	]
);

export const seriesAuthors = sqliteTable(
	'series_authors',
	{
		seriesId: text('series_id')
			.notNull()
			.references(() => series.id, { onDelete: 'cascade' }),
		authorId: text('author_id')
			.notNull()
			.references(() => authors.id, { onDelete: 'cascade' }),
		displayOrder: integer('display_order').notNull().default(0),
		linkedAt: text('linked_at').notNull().default(timestampDefault)
	},
	(table) => [
		primaryKey({ columns: [table.seriesId, table.authorId] }),
		index('idx_series_authors_series').on(table.seriesId, table.displayOrder),
		index('idx_series_authors_author').on(table.authorId)
	]
);

// ──────────────────────────────────────────────
// subject_sources  (external source links for books, series, or authors)
// ──────────────────────────────────────────────
export const subjectSources = sqliteTable(
	'subject_sources',
	{
		id: text('id').primaryKey(),
		/** Allowed values include Goodreads, Hardcover, Amazon, Open Library, Google Books, and manual sources. */
		sourceType: text('source_type').notNull(),
		sourceUrl: text('source_url').notNull(),
		sourceKey: text('source_key').notNull(),
		/** Allowed values: 'book' | 'series' | 'author' */
		subjectType: text('subject_type').$type<SubjectType>(),
		subjectId: text('subject_id'),
		rawMetadata: text('raw_metadata'),
		/** Allowed values: 'pending' | 'resolved' | 'failed' | 'ignored' */
		fetchStatus: text('fetch_status').notNull().default('pending'),
		lastFetchedAt: text('last_fetched_at'),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [
		unique('subject_sources_type_key_unique').on(table.sourceType, table.sourceKey),
		index('idx_subject_sources_status').on(table.fetchStatus, table.updatedAt),
		index('idx_subject_sources_subject').on(table.subjectType, table.subjectId)
	]
);

// ──────────────────────────────────────────────
// thread_subjects  (junction between threads and subjects)
// ──────────────────────────────────────────────
export const threadSubjects = sqliteTable(
	'thread_subjects',
	{
		id: text('id').primaryKey(),
		threadId: text('thread_id')
			.notNull()
			.references(() => threads.id, { onDelete: 'cascade' }),
		postId: text('post_id').references(() => posts.id, { onDelete: 'set null' }),
		/** Allowed values: 'book' | 'series' | 'author' */
		subjectType: text('subject_type').notNull().$type<SubjectType>(),
		subjectId: text('subject_id').notNull(),
		displayOrder: integer('display_order').notNull().default(0),
		context: text('context').notNull().default('linked').$type<'linked' | 'mentioned' | 'manual'>(),
		createdAt: text('created_at').notNull().default(timestampDefault),
		addedBy: text('added_by').references(() => users.id, { onDelete: 'set null' })
	},
	(table) => [
		unique('thread_subjects_thread_subject_unique').on(
			table.threadId,
			table.subjectType,
			table.subjectId
		),
		index('idx_thread_subjects_thread').on(table.threadId, table.displayOrder),
		index('idx_thread_subjects_subject').on(table.subjectType, table.subjectId, table.createdAt)
	]
);

// ──────────────────────────────────────────────
// genres  (hierarchical genre taxonomy)
// ──────────────────────────────────────────────
export const genres = sqliteTable(
	'genres',
	{
		id: integer('id').primaryKey(),
		name: text('name').notNull(),
		slug: text('slug').notNull().unique(),
		parentId: integer('parent_id'),
		description: text('description'),
		/** 0 = mainstream, 1 = speculative */
		isSpeculative: integer('is_speculative', { mode: 'boolean' }).notNull().default(true),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [index('idx_genres_parent').on(table.parentId, table.name)]
);

// ──────────────────────────────────────────────
// genre_links  (polymorphic genre assignment)
// ──────────────────────────────────────────────
export const genreLinks = sqliteTable(
	'genre_links',
	{
		genreId: integer('genre_id')
			.notNull()
			.references(() => genres.id, { onDelete: 'cascade' }),
		/** Allowed values: 'book' | 'series' | 'author' */
		subjectType: text('subject_type').notNull().$type<SubjectType>(),
		subjectId: text('subject_id').notNull(),
		/** Allowed values: 'manual' | 'inferred' | 'imported' */
		confidence: text('confidence').notNull(),
		linkedAt: text('linked_at').notNull().default(timestampDefault)
	},
	(table) => [
		primaryKey({ columns: [table.genreId, table.subjectType, table.subjectId] }),
		index('idx_genre_links_subject').on(table.subjectType, table.subjectId)
	]
);

// ──────────────────────────────────────────────
// series_books  (ordered books within a series)
// ──────────────────────────────────────────────
export const seriesBooks = sqliteTable(
	'series_books',
	{
		seriesId: text('series_id')
			.notNull()
			.references(() => series.id, { onDelete: 'cascade' }),
		bookId: text('book_id')
			.notNull()
			.references(() => books.id, { onDelete: 'cascade' }),
		positionSort: real('position_sort'),
		position: text('position'),
		linkedAt: text('linked_at').notNull().default(timestampDefault)
	},
	(table) => [
		primaryKey({ columns: [table.seriesId, table.bookId] }),
		index('idx_series_books_series').on(table.seriesId, table.positionSort),
		index('idx_series_books_book').on(table.bookId)
	]
);

// ──────────────────────────────────────────────
// user_subjects  (personal member relationship to a subject)
// ──────────────────────────────────────────────
export const userSubjects = sqliteTable(
	'user_subjects',
	{
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		/** Allowed values: 'book' | 'series' | 'author' */
		subjectType: text('subject_type').notNull().$type<SubjectType>(),
		subjectId: text('subject_id').notNull(),
		/** Allowed values: 'want_to_read' | 'reading' | 'read' | 'did_not_finish' */
		readingStatus: text('reading_status').notNull().default('want_to_read'),
		/** Whether the member recommends this subject. */
		isRecommended: integer('is_recommended', { mode: 'boolean' }).notNull().default(false),
		/** An explicit negative opinion, separate from having no opinion. */
		isNotRecommended: integer('is_not_recommended', { mode: 'boolean' }).notNull().default(false),
		note: text('note'),
		/** 1–5 star rating */
		rating: integer('rating'),
		/** 0 = no spoilers, 1 = note may contain spoilers */
		containsSpoilers: integer('contains_spoilers', { mode: 'boolean' }).notNull().default(false),
		/** 0 = not featured, 1 = feature on club profile */
		featuredOnProfile: integer('featured_on_profile', { mode: 'boolean' }).notNull().default(false),
		featuredOrder: integer('featured_order'),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [
		primaryKey({ columns: [table.userId, table.subjectType, table.subjectId] }),
		index('idx_user_subjects_user').on(table.userId, table.updatedAt),
		index('idx_user_subjects_subject').on(table.subjectType, table.subjectId),
		check(
			'chk_user_subjects_recommendation',
			sql`${table.isNotRecommended} IN (0, 1) AND (${table.isNotRecommended} = 0 OR ${table.isRecommended} = 0)`
		)
	]
);

// ──────────────────────────────────────────────
// session_subjects  (session-level relationship to a subject)
// ──────────────────────────────────────────────
export const sessionSubjects = sqliteTable(
	'session_subjects',
	{
		sessionId: text('session_id')
			.notNull()
			.references(() => sessions.id, { onDelete: 'cascade' }),
		/** Allowed values: 'book' | 'series' | 'author' */
		subjectType: text('subject_type').notNull().$type<SubjectType>(),
		subjectId: text('subject_id').notNull(),
		/** Allowed values: 'starter' | 'featured' | 'discussed' | 'mentioned_off_theme' */
		status: text('status').notNull().default('starter').$type<SessionSubjectStatus>(),
		note: text('note'),
		addedByUserId: text('added_by_user_id').references(() => users.id, {
			onDelete: 'set null'
		}),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [
		primaryKey({ columns: [table.sessionId, table.subjectType, table.subjectId] }),
		index('idx_session_subjects_session').on(table.sessionId, table.status, table.createdAt),
		index('idx_session_subjects_subject').on(table.subjectType, table.subjectId)
	]
);

// ──────────────────────────────────────────────
// attendee_identities  (members and public/administrative guests)
// ──────────────────────────────────────────────
export const attendeeIdentities = sqliteTable(
	'attendee_identities',
	{
		id: text('id').primaryKey(),
		userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
		name: text('name').notNull(),
		email: text('email'),
		emailNormalized: text('email_normalized'),
		legacyRsvpPersonId: integer('legacy_rsvp_person_id'),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [
		uniqueIndex('attendee_identities_user_unique').on(table.userId),
		uniqueIndex('attendee_identities_email_normalized_unique').on(table.emailNormalized),
		uniqueIndex('attendee_identities_legacy_rsvp_person_unique').on(table.legacyRsvpPersonId),
		index('idx_attendee_identities_name').on(table.name)
	]
);

// ──────────────────────────────────────────────
// session_participants  (one RSVP/attendance record per person and session)
// ──────────────────────────────────────────────
export const sessionParticipants = sqliteTable(
	'session_participants',
	{
		id: text('id').primaryKey(),
		sessionId: text('session_id')
			.notNull()
			.references(() => sessions.id, { onDelete: 'cascade' }),
		attendeeId: text('attendee_id')
			.notNull()
			.references(() => attendeeIdentities.id, { onDelete: 'cascade' }),
		nameSnapshot: text('name_snapshot').notNull(),
		emailSnapshot: text('email_snapshot'),
		attendanceStatus: text('attendance_status')
			.notNull()
			.default('attending')
			.$type<SessionAttendanceStatus>(),
		rsvpSource: text('rsvp_source').$type<SessionParticipantSource>(),
		confirmationToken: text('confirmation_token'),
		calendarToken: text('calendar_token').$defaultFn(
			() => crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', '')
		),
		legacyRsvpRegistrationId: integer('legacy_rsvp_registration_id'),
		note: text('note'),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [
		uniqueIndex('session_participants_session_attendee_unique').on(
			table.sessionId,
			table.attendeeId
		),
		uniqueIndex('session_participants_confirmation_token_unique').on(table.confirmationToken),
		uniqueIndex('session_participants_calendar_token_unique').on(table.calendarToken),
		uniqueIndex('session_participants_legacy_rsvp_registration_unique').on(
			table.legacyRsvpRegistrationId
		),
		index('idx_session_participants_attendee').on(table.attendeeId, table.updatedAt),
		index('idx_session_participants_session_status').on(
			table.sessionId,
			table.attendanceStatus,
			table.updatedAt
		)
	]
);

// ──────────────────────────────────────────────
// session_reminder_deliveries  (one successful reminder per schedule revision)
// ──────────────────────────────────────────────
export const sessionReminderDeliveries = sqliteTable(
	'session_reminder_deliveries',
	{
		id: text('id').primaryKey(),
		sessionId: text('session_id')
			.notNull()
			.references(() => sessions.id, { onDelete: 'cascade' }),
		// These IDs are snapshots rather than foreign keys so the delivery audit remains
		// even if an attendee identity or individual session record is later reconciled.
		attendeeId: text('attendee_id').notNull(),
		participantId: text('participant_id').notNull(),
		recipientEmail: text('recipient_email').notNull(),
		scheduleRevision: integer('schedule_revision').notNull().default(1),
		scheduleStartsAt: text('schedule_starts_at'),
		scheduleTimezone: text('schedule_timezone'),
		activeAttemptId: text('active_attempt_id'),
		leaseExpiresAt: text('lease_expires_at'),
		attemptCount: integer('attempt_count').notNull().default(1),
		status: text('status').notNull().default('sending').$type<SessionReminderDeliveryStatus>(),
		failureReason: text('failure_reason'),
		attemptedAt: text('attempted_at').notNull().default(timestampDefault),
		sentAt: text('sent_at'),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [
		uniqueIndex('session_reminder_deliveries_session_attendee_revision_unique').on(
			table.sessionId,
			table.attendeeId,
			table.scheduleRevision
		),
		index('idx_session_reminder_deliveries_session_status').on(
			table.sessionId,
			table.status,
			table.attemptedAt
		)
	]
);

export const calendarSubscriptions = sqliteTable('calendar_subscriptions', {
	userId: text('user_id')
		.primaryKey()
		.references(() => users.id, { onDelete: 'cascade' }),
	tokenHash: text('token_hash').notNull().unique(),
	includeWaitlist: integer('include_waitlist', { mode: 'boolean' }).notNull().default(true),
	createdAt: text('created_at').notNull().default(timestampDefault)
});

export const sessionCalendarEntries = sqliteTable(
	'session_calendar_entries',
	{
		sessionId: text('session_id').notNull(),
		attendeeId: text('attendee_id')
			.notNull()
			.references(() => attendeeIdentities.id, { onDelete: 'cascade' }),
		startsAt: text('starts_at'),
		timezone: text('timezone').notNull(),
		durationMinutes: integer('duration_minutes'),
		sequence: integer('sequence').notNull().default(0),
		changedAt: text('changed_at').notNull().default(timestampDefault),
		removed: integer('removed', { mode: 'boolean' }).notNull().default(false)
	},
	(table) => [
		primaryKey({ columns: [table.sessionId, table.attendeeId] }),
		index('idx_session_calendar_entries_attendee').on(table.attendeeId)
	]
);

export const sessionReminderAttempts = sqliteTable(
	'session_reminder_attempts',
	{
		id: text('id').primaryKey(),
		deliveryId: text('delivery_id')
			.notNull()
			.references(() => sessionReminderDeliveries.id, { onDelete: 'cascade' }),
		recipientEmail: text('recipient_email').notNull(),
		status: text('status')
			.notNull()
			.default('sending')
			.$type<'sending' | 'sent' | 'failed' | 'expired' | 'skipped'>(),
		failureReason: text('failure_reason'),
		source: text('source').notNull().$type<'scheduled' | 'facilitator'>(),
		requestedByUserId: text('requested_by_user_id'),
		attemptedAt: text('attempted_at').notNull(),
		completedAt: text('completed_at')
	},
	(table) => [
		index('idx_session_reminder_attempts_delivery').on(table.deliveryId, table.attemptedAt)
	]
);

export const sessionReadingChoices = sqliteTable(
	'session_reading_choices',
	{
		sessionId: text('session_id')
			.notNull()
			.references(() => sessions.id, { onDelete: 'cascade' }),
		attendeeId: text('attendee_id')
			.notNull()
			.references(() => attendeeIdentities.id, { onDelete: 'cascade' }),
		bookId: text('book_id')
			.notNull()
			.references(() => books.id, { onDelete: 'cascade' }),
		readingStatus: text('reading_status')
			.notNull()
			.default('planned')
			.$type<SessionReadingStatus>(),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [
		primaryKey({ columns: [table.sessionId, table.attendeeId, table.bookId] }),
		index('idx_session_reading_choices_session_book').on(table.sessionId, table.bookId),
		index('idx_session_reading_choices_attendee').on(table.attendeeId, table.createdAt)
	]
);

// ──────────────────────────────────────────────
// session_messages  (emails sent to a session's attendees, with delivery audit)
// ──────────────────────────────────────────────
export const sessionMessages = sqliteTable(
	'session_messages',
	{
		id: text('id').primaryKey(),
		sessionId: text('session_id')
			.notNull()
			.references(() => sessions.id, { onDelete: 'cascade' }),
		senderUserId: text('sender_user_id').references(() => users.id, { onDelete: 'set null' }),
		kind: text('kind').notNull().default('custom').$type<SessionMessageKind>(),
		/** Comma-separated audience keys, see shared/session-messages.ts. */
		audiences: text('audiences').notNull(),
		subject: text('subject').notNull(),
		bodySource: text('body_source').notNull(),
		bodyHtml: text('body_html').notNull(),
		recipientCount: integer('recipient_count').notNull().default(0),
		sentCount: integer('sent_count').notNull().default(0),
		failedCount: integer('failed_count').notNull().default(0),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [index('idx_session_messages_session_created').on(table.sessionId, table.createdAt)]
);

export const sessionMessageDeliveries = sqliteTable(
	'session_message_deliveries',
	{
		id: text('id').primaryKey(),
		messageId: text('message_id')
			.notNull()
			.references(() => sessionMessages.id, { onDelete: 'cascade' }),
		sessionId: text('session_id')
			.notNull()
			.references(() => sessions.id, { onDelete: 'cascade' }),
		// Snapshot rather than a foreign key so the audit survives identity reconciliation.
		attendeeId: text('attendee_id').notNull(),
		recipientName: text('recipient_name').notNull(),
		recipientEmail: text('recipient_email').notNull(),
		audience: text('audience').notNull(),
		status: text('status').notNull().default('sending').$type<SessionMessageDeliveryStatus>(),
		failureReason: text('failure_reason'),
		attemptCount: integer('attempt_count').notNull().default(0),
		attemptedAt: text('attempted_at'),
		sentAt: text('sent_at'),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [
		uniqueIndex('session_message_deliveries_message_attendee_unique').on(
			table.messageId,
			table.attendeeId
		),
		index('idx_session_message_deliveries_message_status').on(table.messageId, table.status)
	]
);

// ──────────────────────────────────────────────
// session workflow: agenda, attendance, quick notes, feedback
// ──────────────────────────────────────────────
export const sessionAgendaItems = sqliteTable(
	'session_agenda_items',
	{
		id: text('id').primaryKey(),
		sessionId: text('session_id')
			.notNull()
			.references(() => sessions.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		description: text('description'),
		sortOrder: integer('sort_order').notNull().default(0),
		visibility: text('visibility').notNull().default('members').$type<AgendaItemVisibility>(),
		status: text('status').notNull().default('ready').$type<AgendaItemStatus>(),
		source: text('source').notNull().default('facilitator').$type<AgendaItemSource>(),
		submittedByUserId: text('submitted_by_user_id').references(() => users.id, {
			onDelete: 'set null'
		}),
		completedAt: text('completed_at'),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [
		index('idx_session_agenda_items_session_order').on(
			table.sessionId,
			table.status,
			table.sortOrder
		)
	]
);

export const defaultAgendaItems = sqliteTable('default_agenda_items', {
	id: text('id').primaryKey(),
	title: text('title').notNull(),
	description: text('description'),
	sortOrder: integer('sort_order').notNull().default(0),
	visibility: text('visibility').notNull().default('members').$type<AgendaItemVisibility>(),
	createdAt: text('created_at').notNull().default(timestampDefault),
	updatedAt: text('updated_at').notNull().default(timestampDefault)
});

export const sessionAttendance = sqliteTable(
	'session_attendance',
	{
		id: text('id').primaryKey(),
		sessionId: text('session_id')
			.notNull()
			.references(() => sessions.id, { onDelete: 'cascade' }),
		attendeeId: text('attendee_id')
			.notNull()
			.references(() => attendeeIdentities.id, { onDelete: 'cascade' }),
		status: text('status').notNull().default('present').$type<SessionAttendanceOutcome>(),
		recordedAt: text('recorded_at').notNull().default(timestampDefault),
		recordedByUserId: text('recorded_by_user_id').references(() => users.id, {
			onDelete: 'set null'
		}),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [
		uniqueIndex('session_attendance_session_attendee_unique').on(table.sessionId, table.attendeeId),
		index('idx_session_attendance_attendee').on(table.attendeeId, table.status)
	]
);

export const sessionQuickNotes = sqliteTable(
	'session_quick_notes',
	{
		id: text('id').primaryKey(),
		sessionId: text('session_id')
			.notNull()
			.references(() => sessions.id, { onDelete: 'cascade' }),
		body: text('body').notNull(),
		createdByUserId: text('created_by_user_id').references(() => users.id, {
			onDelete: 'set null'
		}),
		createdAt: text('created_at').notNull().default(timestampDefault)
	},
	(table) => [index('idx_session_quick_notes_session').on(table.sessionId, table.createdAt)]
);

export const sessionFeedback = sqliteTable(
	'session_feedback',
	{
		id: text('id').primaryKey(),
		sessionId: text('session_id')
			.notNull()
			.references(() => sessions.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		overallRating: integer('overall_rating'),
		pace: text('pace').$type<SessionFeedbackPace>(),
		comments: text('comments'),
		futureDiscussion: text('future_discussion'),
		createdAt: text('created_at').notNull().default(timestampDefault),
		updatedAt: text('updated_at').notNull().default(timestampDefault)
	},
	(table) => [uniqueIndex('session_feedback_session_user_unique').on(table.sessionId, table.userId)]
);
