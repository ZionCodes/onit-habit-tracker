# Onit 1.4 redesign spec

Source of rules: `.claude/skills/appllama-app-design-skill` (native fidelity, navigation, anti-slop,
motion, state laws) and `.claude/skills/mobile-app-ui-design`. The Appllama MCP was **not** used (no
Pro account), so patterns below come from well-known habit apps (Streaks, HabitKit, Habitify) from
general knowledge, not from studied screens. Verified on an Android emulator (Pixel profile, API 34).

## What stays (brand)

- Dusk palette: indigo night + sunflower. Cool, indigo-tinted greys only (one grey family).
- Dot heatmap as the product's signature. Fonts: Bricolage Grotesque (display), Figtree (text).

## Locked rules

| Rule | Value |
|---|---|
| Accent | Sunflower `#F5B82E`, only for: primary action, active state, overall progress. Habit colours appear only inside habit content (icon tile, check fill, heatmap). |
| Shape scale | Actions and chips: pill. Cards and sheets: 20. Inputs: 14. Icon tiles, check buttons, dots: circle. Nothing else. |
| Spacing | 4-pt base. Screen gutter 16, card padding 16, list gap 12, section gap 28. |
| Type ramp | Large title 34 (Bricolage 800) · Title 22 (Bricolage 700) · Headline 17 (Figtree 600) · Body 16 (Figtree 500) · Footnote 13 · Caption 12. One display size per screen; max 4 sizes per screen; tabular numerals for every count. |
| Icons | Ionicons only (one family). Filled variant = active tab. |
| Emoji | Never in chrome (no 🔥 🎉 📊 🌱 in UI text). Habit icons default to Ionicons glyphs; emoji stay available as a user choice for a habit's icon (content). |
| Labels | One label per intent: "New habit", "Save", "Cancel", "Delete habit", "Archive habit". |
| Gradients / glow / glass | None. |

## Motion vocabulary

- Press: scale 0.97 on press-in over 120 ms (cards, buttons); rows get a highlight instead.
- Check-off: POP spring `{ duration: 400, dampingRatio: 0.8 }` on the button, success haptic on completion, light impact otherwise.
- Settle: SNAP `{ duration: 400, dampingRatio: 1 }`.
- Entrances: 220 ms, ease-out `bezier(0.23, 1, 0.32, 1)`, from scale 0.95 + fade. Exits 0.7×.
- Tabs never animate; stack transitions stay native. Reduce Motion: spatial → fade.

## Navigation

| Screen | Presentation | Back |
|---|---|---|
| Sign in / reset password | One-way door (`Stack.Protected`) | Back exits the app from Today |
| Today / Stats / Settings | Tabs (peers, no slide) | Re-tap pops to root |
| Habit page | Push | Back to Today |
| New / edit habit | Modal with its own Cancel + Save; leaving with unsaved edits asks first | Discard confirm |
| Log amount | Form sheet with detents (route `/habit/log`) | Drag down / back closes |
| Archived habits | Push from Settings | Back |

## Screens

- **Today**: large title + date, accent "New habit" button; 7-day strip (selected day = accent pill, completion dot);
  progress line "2 of 3 done" with value emphasised; habit cards (icon tile, name, status with flame icon,
  check button; heatmap in detailed mode); rest days dimmed; composed empty state with one-tap templates.
- **Habit page**: hero (icon tile + name), fact chips, 2×2 stat tiles (values large, labels small),
  history (Year/Month), day editor, notes, best days.
- **New / edit habit**: grouped form, labels above fields, icon + colour pickers, type, goal, schedule,
  reminders; sticky Save bar clear of the keyboard and home indicator.
- **Stats**: hero tiles, last-7-days chart, per-habit rows.
- **Settings**: grouped rows with icons; account, appearance, data, app.
- **States designed**: empty, offline, sync error, long names, large font scale, light + dark.

## Definition of done (per screen)

Light + dark screenshots checked · font scale 1.3 checked · long habit name checked · empty/error states
forced · press + transition recorded on the emulator and scrubbed frame by frame · tap targets ≥ 44 ·
lint + typecheck + logic tests pass.
