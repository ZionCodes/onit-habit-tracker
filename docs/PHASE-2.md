# Phase 2: Friends, challenges and Discover

Status: **parked**. Phase 1 (the personal habit tracker) comes first. Start this only once the personal app feels finished.

Everything below was discussed and agreed in planning; open questions are marked **Open**.

---

## 1. The idea

Social challenges: create a challenge (run daily, read daily, under 2h screen time, 10k steps…), invite friends, post proof, see who's keeping up. Friends can challenge friends; challenges can be private or public; failures are visible.

**Core model:** a challenge is a shared habit with start/end dates and members. Joining adds it to your Today list like any habit, so one check-in counts for your personal streak and posts to the challenge.

- Personal habits stay **offline-first** (as today).
- Challenge data (members, proofs, reactions) is **online-first**, read and written live via Supabase.

## 2. Name

- **Chosen: Onit** ("you on it?"). Caveat: several non-habit apps on Google Play already use "Onit" (finance, workforce, services), plus Onit Inc (US legal tech). Store title would likely need to be **"Onit: Challenges with Friends"**; check trademark before committing.
- Alternatives considered:
  - **Dusklit:** no existing app found; ties to the Dusk call and the design.
  - **Keepon:** taken (screen utility).
  - **Dayproof:** too close to DailyProof.
  - **Daylit:** taken (planner).
  - **Diddit:** taken.
  - **LightUp / LitUp:** taken.
- **Rename before friends install.** Changing the Android package ID later forces everyone to reinstall. Data is safe because it's synced to Supabase.

## 3. Strategy (from BeReal / Locket research)

What worked for BeReal: a shared daily moment, "post to see", late labels, dual camera, a college ambassador program, and parties you could only enter by adding 5 friends.
Why it collapsed (73M → 33M MAU in 7 months): pressure to post something interesting every day, which made posts less authentic; novelty faded; no reason to return.
Locket: a friend cap (20), and screen-recording TikToks posted daily by the founder and team.
Competition exists (Folksable, Challenge With Friends, Nudge, Daily Pact, Habit Huddle, Proofit), so "photo proof + friends" alone isn't a differentiator.

Our mechanics:
1. **The Dusk call.** Each challenge has a check-in time (e.g. 9pm); everyone is notified at once. Posting within 1h shows "on time", after that "late 3h".
2. **Post to see.** You can't see today's proofs until you've posted yours.
3. **Proof, not performance.** Posts have a job (proving you did it), so there's no pressure to be interesting.
4. **Challenges end.** An end date, a results screen and awards, then one tap to "Run it back" with the same group. This is the reason to come back.
5. **Group streak.** A shared flame that only grows when everyone checks in.
6. **Small groups.** Private challenges hold 2–20 people.
7. **Live proof = two cameras.** Back photo then front photo, taken in sequence (harder to fake).
8. **Growth.** One-tap invite links; seed with one friend group, then friend groups at one school or gym; later, Locket-style TikToks of a group's 30-day challenge.

## 4. Decisions made

| Question | Decision |
|---|---|
| Who can join | Anyone with the invite link; creator can enable "approve new members". Members don't need to be friends. |
| Group size | **Min 2**, max 20 for private challenges; no cap for public ones |
| Failure | Stays on the list, dimmed, **"Out on day N"**, streak frozen; can still post "unofficial" check-ins and cheer |
| History for new members | Full challenge history visible; "post to see" still applies to *today* |
| Proof types | Live photo (camera only), Screenshot (gallery, with crop to hide other apps), Number only, None |
| Posting window | A day's proof can be posted until noon the next day |
| Verification | Trust-based. Friends can react 🤨 **Doubt**; if ≥ half of the other members doubt it, it gets a flag |
| Hardcore mode | Opt-in per challenge: a missed day marks you Out. Default: missed days are just shown. |
| Media | **Photos only at first.** Video later, max **10s** (default ~5s), recorded in-app, muted autoplay |

## 5. Public feed ("Discover")

- **Private is the default.** Creator picks Private (invite only) or Public (visible in Discover, anyone can join).
- **Per-post control.** Members can mark a check-in "Challenge only" to keep it out of Discover.
- **Discover tab:**
  - Feed of photo check-ins from public challenges
  - Trending challenges ("214 people doing No Sugar, 30 days")
  - Join a challenge or Follow a person
- **Following feed:** posts from people you follow.
- **Post-to-see** optionally applies to Discover too; try it and see.
- **Required before Discover ships** (store rules for user-posted content):
  - Report a post, person or challenge; block a person
  - Automatic image safety check on public uploads
  - Admin screen to review reports, remove posts, ban accounts
  - Terms of use and 13+ age gate at sign-up

## 6. Extra features

- **Challenge templates:** 30 Days of Reading, 10k Steps, No Sugar 21 Days, Under 2h Screen Time, Gym 4×/week.
- **Streak freeze:** one "life" per challenge per week; not in hardcore mode.
- **Nudge:** poke a member who hasn't checked in, max once a day per person ("Sam nudged you 👀").
- **Comments** on check-ins; full chat later.
- **Weekly recap** image every Sunday.
- **Profile page:** photo, active challenges, badges, total days.
- **Number cards:** check-ins logged as a number (e.g. "32 min") render as a designed image with challenge name, day X/30, big number, streak and mini heatmap. This makes number-only check-ins visual and shareable.
- **Share to other apps** (later): export photo or number card with logo and a "Join my challenge" link, sized for Stories, TikTok and WhatsApp Status.
- **Automatic tracking** (later): steps via Health Connect / Apple Health; Android screen time via usage stats (needs special permission and native code). iOS Screen Time requires Apple approval, so it's hard.
- **Money-at-stake challenges:** maybe, much later.

## 7. Data model (Supabase)

| Table | Holds |
|---|---|
| `profiles` | username (unique), display name, avatar |
| `friendships` | requester, addressee, pending/accepted |
| `challenges` | title, description, emoji, color, type/metric/target, schedule, start/end, proof type, dusk call time, visibility, hardcore, approve-joins, invite code, creator |
| `challenge_members` | role, status (active/out/finished), out_on_day, linked personal habit id |
| `challenge_checkins` | member, date, value, photo path, caption, on-time/late, flagged, discover-visible |
| `reactions` | check-in, user, kind (cheer / fire / strong / doubt) |
| `comments` | check-in, user, text |
| `follows` | follower, followee |
| `reports`, `blocks` | moderation |
| `push_tokens` | user, token, platform |

- **Security rules:**
  - Only members see a private challenge and its check-ins.
  - You can only post as yourself.
  - Friends-only profile details.
  - Public challenges are readable by everyone signed in.
- **Server jobs:**
  - Edge Functions for push notifications (on check-in, nudge, join).
  - Nightly schedule at noon: mark missed days, apply hardcore rules, close finished challenges.

## 8. Storage

| | Supabase Storage | Cloudflare R2 | Cloudflare Stream |
|---|---|---|---|
| Use for | Photos at the start | Photos at scale | Video (later) |
| Free tier | 1 GB storage, 5 GB downloads | 10 GB, **no download fees** | None (~$5/mo to start) |
| Paid | $0.09/GB downloads after free tier | $0.015/GB/month | $5 per 1,000 min stored, $1 per 1,000 min watched |

- **Photos:** start on Supabase; upload code behind one module so moving to R2 is a one-file change. Resize on the phone to ~1080px, ~200 KB.
- **Video:** Cloudflare Stream (converts for smooth playback, makes thumbnails). Example: 20 friends × one 10s clip a day ≈ $3–5/month.

## 9. Build order (photos only)

| Step | Contents |
|---|---|
| 0. Before starting | Rename to the chosen name (package ID), EAS Update, forgot password, account deletion, crash reporting |
| 1. Profiles & friends | Username, photo, friend search and requests, profile page, Challenges tab |
| 2. Private challenges | Create (scratch or template), 2–20 members, invite link, Dusk call time, join, challenge page |
| 3. Photo check-ins | Two-camera live photo or screenshot proof, crop, captions, post-to-see, on-time/late |
| 4. Social layer | Reactions, comments, doubt flags, nudges, group streak, streak freeze, hardcore, "Out on day N" |
| 5. Notifications & endings | Push, nightly job, results screen, Run it back, weekly recap |
| 6. Public & Discover | Public challenges, Discover feed, follows, trending, report/block, image safety check, admin screen |
| Later | 10s video (Cloudflare Stream), number cards, share to other apps, automatic tracking |

After step 5: run a real 30-day challenge with 5–10 friends before building step 6.

## 10. Costs & business notes

- **Phase 2 start:**
  - Supabase free tier is fine at the start. Free projects pause after ~1 week of inactivity; Pro is $25/mo.
  - Expo push is free.
- **Store accounts:** Google Play $25 once; Apple $99/year.
- **Google Play testing rule:** new personal Play accounts must run a closed test with 12+ testers for 14 days before publishing.
- **Monetization ideas:**
  - Premium for unlimited challenges, bigger groups and video proof
  - Paid challenge templates
  - Later, brand-sponsored public challenges
  - Avoid ads.

## Open questions

- Final name check (Play Store plus trademark) before renaming.
- Whether post-to-see applies to Discover.
