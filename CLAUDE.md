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

## Phases
0. Setup: install, typecheck, git, CLAUDE.md. ✅
1. ElevenLabs voice exam: RN SDK + expo-dev-client, `start-viva` edge function (private agent,
   dynamic variables), `agent/examiner-prompt.md`, real `useVivaSession`, mic permission,
   anti-cheat signals (answer latency, AppState backgrounding, silence→fluent pattern), EAS dev build.
2. Firecrawl + grading: `crawl-material` (markdown → topics + marking guide), `grade-viva`
   (ElevenLabs transcript → score/breakdown/feedback, SHA-256 canonical transcript, review flag),
   wire TeacherCreate / VivaResult / TeacherClass.
3. Solana: Anchor 0.32 program in `/program` (register_school, add_teacher, create_viva with optional
   USDC escrow PDA, record_result by grader key only, claim_reward once if passed). Devnet deploy,
   grade-viva → record_result, Mobile Wallet Adapter (connect on Welcome, sign claim on Result),
   Token-2022 soulbound badge, VIVA SPL points, Verify screen recomputes hash.
4. Polish: Realtime class chat, on-chain leaderboard, README with architecture + per-sponsor
   sections, 2-minute demo script.
