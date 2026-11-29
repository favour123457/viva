@AGENTS.md

# Viva — project memory

Voice exams that are hard to fake with AI. Built solo for the **Dev3pack Global Hackathon**
(27–29 Nov 2026, Solana-only, must be open source, **submission due Sun 29 Nov 2026**).

**Flow:** teacher adds course links/PDFs → Firecrawl extracts markdown → ElevenLabs voice agent
gives each student a 5-min spoken viva with adaptive follow-ups → transcript graded → score +
SHA-256 of the transcript recorded on Solana → passing students claim USDC from a reward-pool
escrow + get a soulbound badge → employers verify on a public page.

**Prize tracks** (judges check each tool is genuinely used): Best App Overall (Solana), Best
Agentic App, Firecrawl, ElevenLabs, Solana Mobile (Seeker), Supabase, Nigeria local track.

## Developer context
- Solo student, still learning: explain steps simply.
- Low-spec Ubuntu laptop + Android phone. **No Android Studio**: use EAS cloud builds
  (`npx eas-cli@latest build --profile development --platform android`). No Expo Go after Phase 1.
- Work in small testable phases and **STOP after each phase** so the user can test on their phone.
- Commit after each working phase.
- Package manager: **npm** (`package-lock.json`). Run `npx tsc --noEmit` and `npx expo lint` before
  calling anything done.

## Stack & layout
- Expo SDK 58, Expo Router, TypeScript, React 19.3, RN 0.88. Check versioned docs
  (https://docs.expo.dev/versions/v58.0.0/) before touching Expo APIs. Check current docs for
  ElevenLabs, Mobile Wallet Adapter, Firecrawl, Anchor and Supabase before using them.
- `src/app/` holds 13 screens (welcome, student/*, viva/live + result, teacher/create + class, admin, verify/[id]).
- `src/data/mock.ts`: mock data. **Keep it as the fallback when env vars are missing so the demo never breaks.**
- `src/theme.ts` and `src/components/ui.tsx`: keep the existing dark purple design.
- `src/lib/useVivaSession.ts`: exam session hook. Interface must stay
  `{ status, isSpeaking, lines, muted, question, totalQuestions, remaining, start, end, toggleMute }`.
- `src/lib/supabase.ts` (`hasSupabase` flag), `src/lib/solana.ts` (cluster, program id, explorer links).
- `supabase/schema.sql`: tables + RLS. Edge Functions go in `supabase/functions/`.
- Integration points are marked `TODO(backend|solana|supabase)`. Find them with `grep -rn "TODO(" src`.

## Security rules (non-negotiable)
- Only `EXPO_PUBLIC_*` values go in `.env` (git-ignored). Secrets (`ELEVENLABS_API_KEY`,
  `FIRECRAWL_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GRADER_SOLANA_KEYPAIR`, any LLM key) live
  only in Supabase Edge Function secrets.
- Scores/results are written **only server-side** (service role in Edge Functions), never from the phone.
- Anti-cheat signals only set `needs_review`. Never auto-fail a student.

## Decisions & gotchas (Phase 1)
- **Identity for now:** Supabase anonymous sign-in + `join_class('DEMO01', name)` RPC (`src/lib/api.ts`).
  Phase 3 swaps this for Solana wallet sign-in.
- **ElevenLabs on RN = WebRTC + conversation token only** (signed URLs throw). `start-viva` fetches the token
  server-side from `GET /v1/convai/conversation/token?agent_id=` and returns `dynamic_variables` that fill
  `{{…}}` in `agent/examiner-prompt.md`. `<ConversationProvider>` wraps `src/app/viva/live.tsx`.
- `@livekit/react-native-webrtc` is pinned EXACTLY to **144.1.2** (and `@livekit/react-native` to 2.12.0): 144.2.0 renamed the Java package to `livekit.org.webrtc` and breaks the Android build of LiveKit RN 2.x. Do not upgrade either without checking that.
- `@livekit/react-native-expo-plugin` is pinned to **~1.1.0**: 1.2+ needs `@livekit/react-native` 3.x, but
  `@elevenlabs/react-native` 1.3 needs 2.x.
- Edge Functions use `npm:@supabase/server@1` `withSupabase({ auth: 'user' })` (`ctx.userClaims.id`,
  `ctx.supabaseAdmin`). Shared code is in `supabase/functions/_shared/`. Typecheck them with
  `cd supabase/functions && npx -y deno@2 check --node-modules-dir=none */index.ts` (excluded from root tsc/eslint).
- Anti-cheat: the app collects raw signals (VAD-based answer latency, AppState backgrounding). `finish-viva`
  sanitizes them and applies rules in `_shared/review.ts` → `needs_review` + `review_reasons`. Phase 2 should
  cross-check latency against ElevenLabs transcript timestamps (server truth).
- Voice SDK is loaded lazily via `require()` only when `NativeModules.WebRTCModule` exists (`useVivaSession.ts` → `useRealVivaSession.ts`, and the provider in `viva/live.tsx`). Never import `@elevenlabs/react-native` at the top level elsewhere, or Expo Go / old APKs crash.
- Question progress: the examiner says "Question two: …" and the hook parses it.
- Attempt status: in_progress → submitted (finish-viva) → graded (Phase 2) | abandoned | overridden.
- Dev-mode Metro bundles routes lazily, so use `npx expo export --platform android` to check that everything compiles.
- `package.json` scripts must stay `expo start --android` (prebuild rewrites them to `expo run:*`; we have no Android SDK).

## Decisions & gotchas (Phase 2)
- **LLM = NVIDIA hosted API** (user has no Anthropic budget). `supabase/functions/_shared/llm.ts`: OpenAI-compatible
  `POST https://integrate.api.nvidia.com/v1/chat/completions`, streamed SSE, default model
  `nvidia/nemotron-3-ultra-550b-a55b` (`LLM_MODEL`), `reasoning_effort` medium (`LLM_REASONING_EFFORT`). No documented
  JSON-schema mode → schema in prompt (`z.toJSONSchema`), zod validation, one corrective retry. ElevenLabs analysis
  prompts are agent-wide (can't see a per-viva rubric), so they're only extra review checks.
- Server secrets live in git-ignored `supabase/functions/.env` → `npx supabase secrets set --env-file supabase/functions/.env`.
- `crawl-material`: Firecrawl v2 `/scrape` (markdown, onlyMainContent, max 5 URLs, 2 at a time) → Claude makes
  topics + marking guide + `material` (≤10k-char examiner brief); full text in `vivas.source_markdown`. Vivas
  start `published=false`; the teacher publishes from the app (RLS teacher update).
- `grade-viva`: idempotent and polled by the result screen. Claims via status `submitted→grading` (3-min stale
  claim), returns `{status:'pending'}` until ElevenLabs conversation is `done`, verifies agent_id/user_id/
  dynamic_variables.attempt_id, score = 0.5·accuracy + 0.3·depth + 0.2·clarity.
- **Transcript hash** (`_shared/transcript.ts`): turns `{role,t,text}`, keys sorted at every level, no whitespace,
  SHA-256 hex. Verify page (Phase 3) must use the identical canonicalization; matches plain `sha256sum`.
- `phase2.sql` trigger stops teachers editing transcript/hash/conversation via their override policy.
- Teacher identity for now: email+password (`TeacherGate`, `signInTeacher`); `ensureStudent` signs a non-anonymous
  user out first so a teacher never takes an exam on a shared demo phone.

## Decisions & gotchas (Phase 3)
- **Program** `program/` (Anchor 0.32.1, crate `viva`), devnet id `7baq7Y54bkuqWadj5JixfAoPx4oN9ToSR2UiDGKwBQYz`,
  upgrade authority = CLI wallet. Program keypair backed up at `~/.config/solana/viva-program-keypair.json`.
  PDAs: config `["config"]`, school `["school", authority]`, teacher `["teacher", school, wallet]`,
  viva `["viva", school, uuid16]`, result `["result", viva, attempt_uuid16]`, claim `["claim", viva, student]`
  (one claim per student even with retakes). Pass/fail is decided on-chain from `viva.pass_mark`.
  Escrow pool = the Viva PDA's associated token account (`fund_viva`).
- Build: `cd program && anchor build` (~7 min on this laptop). Deploy: `solana program deploy target/deploy/viva.so
  --program-id target/deploy/viva-keypair.json` (CLI RPC = Helius devnet). No local validator (too little RAM):
  tests run against devnet: `ANCHOR_PROVIDER_URL=<rpc> ANCHOR_WALLET=~/.config/solana/id.json npx ts-mocha -p
  ./tsconfig.json -t 1000000 --exit tests/viva.ts`. Use `.accountsPartial()` in TS when passing resolvable accounts.
- Grader key: `~/.config/solana/viva-grader.json` → secret `GRADER_SOLANA_KEYPAIR`. `VIVA_SCHOOL` secret = demo
  School PDA. `program/scripts/setup-devnet.ts <viva uuid> <pass_mark> <reward> [pool]` puts a Supabase viva
  on-chain (idempotent; test-USDC mint saved in `scripts/devnet-state.json`).
- `grade-viva` → `_shared/solana.ts` hand-builds `record_result` (discriminator from the IDL; update it if the
  instruction changes), runs it via `EdgeRuntime.waitUntil` after saving, retries on later calls after 45 s.
  `onchain_tx` = signature, or `result:<address>`. Vivas not on-chain are skipped quietly (still graded).
- Students without a linked wallet get `student = default pubkey` on-chain (hash verifiable, reward unclaimable).
- **Solana Mobile (3c):** the hackathon's Seeker track REQUIRES the official template, so the app follows
  `npx solana-mobile@latest create --template expo-web3js-minimal` (SDK 58, web3.js **1.x**: keep `^1.99`):
  `MobileWalletProvider` (`src/components/app-providers.tsx`, wraps `_layout`) + `useMobileWallet()` from
  `@wallet-ui/react-native-web3js`; screens pass the hook's object into `src/lib/wallet.ts` functions.
  `index.js` imports `./polyfill` (template's react-native-quick-crypto install, guarded, + Buffer) then `expo-router/entry`.
  Template's `metro.config.js` (per-project cache). Don't add the raw `@solana-mobile/*` packages back directly. `authorize({ chain: 'solana:devnet', identity, auth_token })`;
  account addresses are base64. Students link wallets by signing a message → `link-wallet` (WebCrypto Ed25519,
  accepts sig / msg+sig / sig+msg, moves the wallet from an older profile, sponsors 0.02 devnet SOL from the grader).
  `claimReward` hand-builds claim_reward and reads account bytes at fixed offsets (see comments) — update if the
  Rust structs change. `grade-viva` returns `onchain_viva` / `onchain_result` for the claim button.
- EAS builds use Node 24.10.0 (`eas.json` base profile): the default image's npm 10 fails `npm ci` on our lock file.
- **3d tokens** (`_shared/tokens.ts`): Token-2022 mints created lazily by the grader, address = `Keypair.fromSeed(
  sha256(grader secret + "viva-mint:<label>"))`. `points` = VIVA (0 decimals, transferable, 1 per mark);
  `badge:<viva uuid>` = soulbound (NonTransferable, symbol VIVAB). Both have MetadataPointer + tokenMetadata.
  Points/badge mint instructions ride in the SAME tx as record_result (no double award on retry); only for
  students with a linked wallet. Public mints: points `7Wt4NK5WwH5hTMmLBKi9FyLHvcfFmLEhVsWqcx7Y5XYe`,
  test-USDC `7An1DXks1pKByEFVh4maHFxEbqKP8A4bfEQVrw6Zs7Ve` (`EXPO_PUBLIC_VIVA_POINTS_MINT` / `EXPO_PUBLIC_REWARD_MINT`).
- **Verify** (`verify/[id]`, id = attempt uuid): public `verify-result` (auth `none`, deployed `--no-verify-jwt`)
  returns transcript + addresses; the phone recomputes SHA-256 (`src/lib/transcript.ts`, @noble/hashes, must stay
  identical to `_shared/transcript.ts`) and compares with the on-chain Result hash + score.
- **Publish → on-chain** (`publish-viva`): teachers sign in with email, so the SERVER publishes: the grader key is an
  approved teacher of the demo school (`program/scripts/server-treasury.ts`) and holds the "school treasury"
  (10k test-USDC). It saves the viva (published) then create_viva + fund_viva (pool = reward × class size, 5–50)
  in one tx, idempotent. Secret `REWARD_MINT`. `start-viva` serves the newest published viva, so a fresh publish
  becomes the students' next exam.
- **Phase 4 chat**: `src/lib/chat.ts` (Supabase Realtime postgres_changes on `messages`, filter class_id; RLS keeps
  "Ask teacher" messages private: tested). `supabase/phase4.sql` adds `messages` to the `supabase_realtime`
  publication (applied). Realtime needs a few seconds after enabling a table.
- **Leaderboard**: `leaderboard` Edge Function (auth none, `--no-verify-jwt`) = largest holders of the VIVA points mint
  via our RPC (public devnet RPC returns 429 for getTokenLargestAccounts) + names from `profiles.wallet`.
- `npx supabase db query --remote --read-only "<sql>"` works for reads; writes need the user's OK (`--yes`).
- `supabase/phase3.sql` (applied 2026-11-28): trigger so only the service role can change `profiles.wallet`. Run SQL files with `npx supabase db query --remote --yes -f <file>` (passing SQL as a string silently did nothing).

## Decisions & gotchas (Phase 5: production onboarding)
- **Wallet = account** (Supabase Web3 auth, Solana): `signInWithWallet` (`src/lib/wallet.ts`) signs a SIWS message via MWA
  (`detachSignature` handles wallets returning message+signature) → `supabase.auth.signInWithWeb3`. Supabase: Web3 provider
  on, **Site URL = https://viva.app** (the SIWS domain/URI must match it). No email/password anywhere; teacher name +
  contact email go in the user's own metadata (`saveStaffContact`). `link-wallet` accepts `via:'web3'` (checks the
  account's web3 identity, no 2nd signature). wallet-ui's cache restores `account.address` as a STRING → always
  `new PublicKey(...)`. Android blocks the app's network while the wallet is in front → confirmation polling retries.
- `supabase/phase5.sql` (applied): `register_school` (→ teacher code), `join_school`, `create_class`, `my_school_admin`,
  `join_class` saves the student's own name. `schools.teacher_code` is column-revoked from non-admins.
- Students: sign in → dashboard; "Join your class" card until they join (`src/app/student/join.tsx`, name + class code
  saved by `src/lib/student.ts`). `ensureStudent()` never auto-joins a class. Dashboard/schedule/badges are live
  (`loadStudentHome`, `loadSchedule`, `loadStudentProgress` in `vivaData.ts`; badges/points read from Solana).
- Teachers: `/teacher` dashboard, teacher `BottomNav variant="teacher"`, `ClassSwitcher`; the selected class is shared by
  all teacher screens (`src/lib/teacher.ts`, AsyncStorage `viva.teacher.class`). `/teacher/schedule`: viva due dates +
  class events (quick chips, no native date picker). `crawl-material` takes `class_id` and pasted `notes`.
- `TeacherGate` = wallet sign-in → join/register school → first class (`requireClass={false}` on /admin).
- One-time onboarding slideshow `src/app/onboarding.tsx` (`src/lib/onboarding.ts`), sponsor logos in `BrandLogo.tsx`.
- ElevenLabs moved to a second account (key + agent in `supabase/functions/.env` → secrets). Its prompt must be ONLY the
  examiner prompt (pasting the whole md adds `{{double_braces}}` as a required variable).
- `supabase/phase6.sql` (applied 2026-11-29): `school_dashboard()` (admin-only school totals, since RLS hides other
  teachers' rosters) + `remove_staff()`. Admin = teacher or non-teacher; `/admin` uses `TeacherGate schoolMode="register"`.
- Students have many classes: `useStudentClasses` (`src/lib/student.ts`, AsyncStorage `viva.student.class`) drives the
  dashboard, chat (`useClassChat(private, classId)`) and Start viva (`/viva/live?viva=<id>`). Classes screens:
  `/student/classes`, `/teacher/classes` (searchable `ClassList`). Teacher chat: `/teacher/chat` (`useTeacherChat`).
- Reminders: `expo-notifications` LOCAL notifications (`src/lib/reminders.ts`, `ReminderCard`), guarded by
  `requireOptionalNativeModule('ExpoNotificationScheduler')`; needs a build made after it was added.
- Dev loop: Metro must run WITHOUT `CI=1` (CI mode disables reloads). `adb reverse` is lost when the cable moves.

## Phases
0. Setup: install, typecheck, git, CLAUDE.md. ✅
1. ElevenLabs voice exam: RN SDK + expo-dev-client, `start-viva` edge function (private agent,
   dynamic variables), `agent/examiner-prompt.md`, real `useVivaSession`, mic permission,
   anti-cheat signals (answer latency, AppState backgrounding, silence→fluent pattern), EAS dev build. ✅ (tested on phone)
2. Firecrawl + grading: `crawl-material` (markdown → topics + marking guide), `grade-viva`
   (ElevenLabs transcript → score/breakdown/feedback, SHA-256 canonical transcript, review flag),
   wire TeacherCreate / VivaResult / TeacherClass. ✅ code (awaiting phone test)
3. Solana (3a program+tests ✅, 3b grade-viva→record_result ✅, 3c MWA connect/link/claim ✅ code, 3d badge/points/verify/wallet ✅ code): Anchor 0.32 program in `/program` (register_school, add_teacher, create_viva with optional
   USDC escrow PDA, record_result by grader key only, claim_reward once if passed). Devnet deploy,
   grade-viva → record_result, Mobile Wallet Adapter (connect on Welcome, sign claim on Result),
   Token-2022 soulbound badge, VIVA SPL points, Verify screen recomputes hash.
4. Polish (chat ✅, leaderboard ✅, publish→on-chain ✅): Realtime class chat, on-chain leaderboard, README with architecture + per-sponsor
   sections, 2-minute demo script.
