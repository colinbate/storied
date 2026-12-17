# Changelog

All notable changes to Storied will be documented in this file.

## [0.7.0](https://github.com/colinbate/storied/compare/storied-v0.6.0...storied-v0.7.0) (2026-12-17)


### Features

* add negative book recommendations and member theme editing ([0f064f9](https://github.com/colinbate/storied/commit/0f064f9faba8f7f9f991164eeddcb8baba04ff5d))
* add series reviews and notes with spoiler controls ([19e76d2](https://github.com/colinbate/storied/commit/19e76d21b2c9e2e81e4353c3a4ef502334b7a94d))
* **lists:** support series alongside books ([cf346a3](https://github.com/colinbate/storied/commit/cf346a3930c9284352a38fdb7b0c286b47593119))
* restyle member book lists ([9b01090](https://github.com/colinbate/storied/commit/9b01090f0267bf336a4bb7671e5e4aa1cf8a13ac))


### Bug Fixes

* align book and series member controls and show notes by default ([38abadd](https://github.com/colinbate/storied/commit/38abadd56196d672938a6b4ec17961ef0d10d78a))
* **sessions:** show past attendance, clarify reminders and emphasise ([605d747](https://github.com/colinbate/storied/commit/605d7477bdc5072d56e4d870c49f9306f74c318a))
* **sessions:** show recorded attendance for past sessions ([fc87096](https://github.com/colinbate/storied/commit/fc870966dfb568b23c5602bb249b4b1264368cbd))

## [0.6.0](https://github.com/colinbate/storied/compare/storied-v0.5.0...storied-v0.6.0) (2026-11-30)


### Features

* add curated club book lists and public API ([1843dae](https://github.com/colinbate/storied/commit/1843daef0db3f65c64711df7d14f95e5fe5a7bbb))
* add emoji reactions with throttled notifications ([8f9fc4d](https://github.com/colinbate/storied/commit/8f9fc4de872f2e4714bc72d08beb1da1303358ce))
* add RSVP-aware calendar exports and revocable subscriptions ([2a8803d](https://github.com/colinbate/storied/commit/2a8803d855e306fc74b13db2395ccfeba9270023))
* add session Libby collections and book availability ([bf7eb0a](https://github.com/colinbate/storied/commit/bf7eb0a75bfb3e6ad47c415da215ec1de7682b9c))
* Better PWA support with offline warning. ([df1957b](https://github.com/colinbate/storied/commit/df1957bd48259d90c2eb2761235515e8c4f56bd2))
* let members leave the club ([7c9abd9](https://github.com/colinbate/storied/commit/7c9abd90891bb75252f3ccf6de40eb9ce3f48525))
* require introductions for moderated signups ([3cd9dfd](https://github.com/colinbate/storied/commit/3cd9dfdddafaeef0bc4a36d8b37bd5aace1909a2))
* **sessions:** add saved venues and private joining details ([e5faa23](https://github.com/colinbate/storied/commit/e5faa23ca67f6dc2f0284f27508c1509795ab662))
* **themes:** support bulk book URL imports ([abc2202](https://github.com/colinbate/storied/commit/abc220220ad0ff239916bad5d58a6cf7e535af50))


### Bug Fixes

* exclude completed sessions from next meeting ([b63c681](https://github.com/colinbate/storied/commit/b63c681c3ce9baaff8048c9b3da37accd5acf10f))
* improve book and series picker performance and ranking ([e2b010b](https://github.com/colinbate/storied/commit/e2b010bf6fcb5c8fc086f158007082c42dc5f79f))
* Increase session length ([7347a61](https://github.com/colinbate/storied/commit/7347a612c0381fe5ecbae748e7b96959c0df8860))
* **notifications:** notify members mentioned in new threads ([be96ec6](https://github.com/colinbate/storied/commit/be96ec68012921f56e33c1f881ac6c8b7e08be52))
* recover failed and stale session reminders ([5239226](https://github.com/colinbate/storied/commit/523922639fefaa3a11b89406ebf67fa2d844eb04))
* respect email delivery mode for reactions and messages ([afb07b1](https://github.com/colinbate/storied/commit/afb07b170ce1828b28b58f63c51d4932391d0105))
* show event timezone and member local meeting time ([274a11a](https://github.com/colinbate/storied/commit/274a11a8a064ccee532cd27e46b089c67cec4e24))
* sync reading choices with personal book status ([672f2db](https://github.com/colinbate/storied/commit/672f2db4c94c0ca9b6e2fb37fedc07d029a40138))

## 0.5.0 (2026-09-20)

Initial versioned release of Storied.

### Highlights

- Private, permission-based member spaces with passwordless sign-in, invitations, profiles, roles, moderation, groups, and restricted discussions.
- Threaded Markdown discussions with replies, mentions, image attachments, spoilers, subscriptions, saved drafts, search, read positions, and participant summaries.
- Session planning with themes, book lists, reading choices, RSVPs, waitlists, attendee management, reminders, agendas, live facilitation, feedback, recaps, and calendar links.
- A shared library covering books, authors, series, genres, classifications, member shelves, club reading history, and related conversations.
- Private messages and configurable notifications through email digests, session reminders, targeted alerts, and Pushover.
- Responsive member and administration interfaces with dark mode, timezone-aware dates, and an optional OpenDyslexic typeface.
- Public session APIs and integration points for a separate club website, including public RSVPs and deployment hooks.
- Self-hosted Cloudflare architecture using Workers, D1, R2, Queues, scheduled jobs, and automated database migrations.
- Installable PWA metadata, cached application assets, deployment update detection, and a dedicated offline page.
