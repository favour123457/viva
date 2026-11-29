# Viva: voice exams that AI can't fake

Written homework can now be done by ChatGPT in seconds. **Viva** brings back the oldest exam that still works,
the *spoken viva*, and makes it run on a phone for a whole class:

1. A teacher pastes links to their course material. **Firecrawl** reads them and an LLM writes a marking guide.
2. Each student takes a **5-minute spoken exam** with an **ElevenLabs** voice examiner. It asks follow-ups that
   quote the student's own words ("You said oxygen is the final electron acceptor. What if it's missing?"), so a
   student can't simply read out an AI's answer.
3. The transcript is graded against the marking guide, and the **score + SHA-256 fingerprint of the transcript are
   recorded on Solana** by our program.
4. Students who pass **claim USDC** from the viva's escrow reward pool with their phone wallet (**Solana Mobile
   Wallet Adapter**), get a **soulbound badge** (Token-2022, non-transferable) and **VIVA points**.
5. Anyone, for example an employer, can open the credential page: the phone **recomputes the transcript hash** and
   checks it against Solana. No need to trust our server.

Built solo for the **Dev3pack Global Hackathon** (27–29 Nov 2026) from Nigeria 🇳🇬, where large classes and
paid "assignment helpers" make written assessment easy to game.

> 🎬 Demo script: [`docs/demo-script.md`](docs/demo-script.md)

## Submission quick facts

| | |
|---|---|
| **Network** | Solana **devnet** |
| **Program ID** | [`7baq7Y54bkuqWadj5JixfAoPx4oN9ToSR2UiDGKwBQYz`](https://explorer.solana.com/address/7baq7Y54bkuqWadj5JixfAoPx4oN9ToSR2UiDGKwBQYz?cluster=devnet) (Anchor 0.32.1) |
| **Program source / IDL** | [`program/programs/viva/src/lib.rs`](program/programs/viva/src/lib.rs) · [`program/idl/viva.json`](program/idl/viva.json) |
| **Instructions** | `initialize`, `set_grader`, `register_school`, `add_teacher`, `create_viva`, `fund_viva`, `record_result`, `claim_reward` |
| **Grader (server signer, public key)** | [`HQr7FW4UELgpbj54WTChFFWmVR4kNR61qujE4JyssMYo`](https://explorer.solana.com/address/HQr7FW4UELgpbj54WTChFFWmVR4kNR61qujE4JyssMYo?cluster=devnet): the only key that can call `record_result` |
| **App** | Native Android, Expo SDK 58 / React Native 0.88, package `xyz.viva.app` |
| **Solana Mobile template** | Built on the official [`expo-web3js-minimal`](https://templates.solanamobile.com/templates/mobile/expo-web3js-minimal) template (`npx solana-mobile@latest create`) |
| **Wallet flow (Mobile Wallet Adapter)** | `@wallet-ui/react-native-web3js`: connect (authorize) → sign a message to link the wallet → `signAndSendTransactions` for **Claim USDC** and **Send VIVA points**. Works with Phantom, Solflare, Seeker wallet |
| **APK** | [Download the Android APK](https://expo.dev/artifacts/eas/NJEIFxTNTzyQruTYoHNFLvWj-HHMgu_rieSnep5sNDM.apk) (devnet, EAS preview build) |
| **Demo video** | See the submission page |
| **Sponsor tech** | Solana · Solana Mobile (MWA) · ElevenLabs Agents · Firecrawl · Supabase · NVIDIA-hosted LLM |
| **Public verify API** | `POST https://rsjvgrdrfgunfykzymty.supabase.co/functions/v1/verify-result` `{ "attempt_id": "<uuid>" }` (no auth; the app re-hashes the transcript and compares with Solana) |

**Try it in 30 seconds:** install the APK → swipe the intro → pick **Demo** to explore every screen (student, teacher,
admin) on sample data, no wallet needed.

**Try the real wallet flow:** set Phantom/Solflare to **Devnet** → *Student* → **Continue with wallet** (approve +
sign "Sign in with Solana": the wallet *is* the account) → *Join your class* with code **`DEMO01`** → take the viva →
pass (≥ the pass mark) → **Claim 5 USDC** (devnet test-USDC) → *Verify credential*. Teachers: *Teacher* → Continue
with wallet → register a school or join one with a teacher code → create a class → set a viva from links or notes.

---

## What each person can do

| Student | Teacher | School admin |
|---|---|---|
| Sign in with their wallet, join classes with a code, switch between classes | Sign in with their wallet, join a school (teacher code) or register one | Register the school, share the teacher code, remove staff |
| Take a 5-minute voice viva, see score + feedback | Build a viva from links or pasted notes (Firecrawl + AI marking guide), publish it with a USDC pool | See school totals: teachers, classes, students, vivas passed, recent results |
| Claim USDC, collect soulbound badges + VIVA points, send points | Manage several classes, set due dates and class events | Also teach their own classes |
| Live class chat + private "Ask teacher", schedule with phone reminders | Results per class, review flags, class chat + student questions inbox | Searchable list of every class in the school |

**Demo mode** (Welcome → *Demo*) shows all three views on sample data, so anyone can explore without a wallet.

## What's live (devnet)

| | |
|---|---|
| Viva program | [`7baq7Y54bkuqWadj5JixfAoPx4oN9ToSR2UiDGKwBQYz`](https://explorer.solana.com/address/7baq7Y54bkuqWadj5JixfAoPx4oN9ToSR2UiDGKwBQYz?cluster=devnet) |
| Demo school (PDA) | [`9jV7QxLpSstu2TVFjM7SZrR8PUqnLGmaB1FeDqVq8zYc`](https://explorer.solana.com/address/9jV7QxLpSstu2TVFjM7SZrR8PUqnLGmaB1FeDqVq8zYc?cluster=devnet) |
| Demo viva (escrow pool) | [`7k8ZKn3WTY7qvu3niwnvjTLYDEZhYxsb2N3T6Vx8J4d1`](https://explorer.solana.com/address/7k8ZKn3WTY7qvu3niwnvjTLYDEZhYxsb2N3T6Vx8J4d1?cluster=devnet) |
| VIVA points mint (Token-2022) | [`7Wt4NK5WwH5hTMmLBKi9FyLHvcfFmLEhVsWqcx7Y5XYe`](https://explorer.solana.com/address/7Wt4NK5WwH5hTMmLBKi9FyLHvcfFmLEhVsWqcx7Y5XYe?cluster=devnet) |
| Reward token (devnet test-USDC, 6 decimals) | [`7An1DXks1pKByEFVh4maHFxEbqKP8A4bfEQVrw6Zs7Ve`](https://explorer.solana.com/address/7An1DXks1pKByEFVh4maHFxEbqKP8A4bfEQVrw6Zs7Ve?cluster=devnet) |

---

## Architecture

```mermaid
flowchart LR
  subgraph Phone["Android app (Expo / React Native)"]
    T[Teacher: create + publish viva]
    S[Student: voice exam]
    W[Wallet app via Mobile Wallet Adapter]
    V[Verify page: recompute SHA-256]
  end

  subgraph Supabase["Supabase (Postgres + RLS, Realtime, Edge Functions)"]
    CM[crawl-material]
    PV[publish-viva]
    SV[start-viva]
    FV[finish-viva]
    GV[grade-viva]
    LW[link-wallet]
    VR[verify-result]
    LB[leaderboard]
  end

  FC[(Firecrawl)]
  LLM[(NVIDIA-hosted LLM)]
  EL[(ElevenLabs Agents)]
  SOL[(Solana devnet: Viva program, Token-2022)]

  T -->|links| CM --> FC
  CM -->|marking guide| LLM
  T --> PV -->|create_viva + fund pool| SOL
  S --> SV -->|private conversation token + course material| EL
  S <-->|WebRTC voice| EL
  S --> FV
  S -->|poll| GV -->|transcript| EL
  GV -->|grade vs marking guide| LLM
  GV -->|record_result + points + badge, one tx| SOL
  W -->|sign link message| LW
  W -->|claim_reward| SOL
  V --> VR
  V -->|read Result account| SOL
```

**Security rules the code follows**
- Only public `EXPO_PUBLIC_*` values are in the app. ElevenLabs / Firecrawl / LLM keys, the Supabase service key and
  the grader Solana key live only in Supabase Edge Function secrets.
- Scores are written **only server-side** and **only the grader key** can call `record_result`. Pass/fail is decided
  **on-chain** from the viva's pass mark, so even our server can't turn a 40 into a pass.
- Anti-cheat signals (long silence followed by fluent "read-out" answers, leaving the app, very slow answers, ElevenLabs
  post-call checks, the grader's integrity notes) only **flag a viva for the teacher**, never auto-fail.
- Wallets are linked by signing a message (Ed25519 checked server-side); a DB trigger stops anyone else changing it.

## The Solana program (`program/`, Anchor 0.32)

| Instruction | Who signs | What it does |
|---|---|---|
| `initialize` / `set_grader` | admin | sets the trusted grader key |
| `register_school` / `add_teacher` | school authority | which wallets may create vivas |
| `create_viva` | approved teacher | pass mark, reward per pass |
| `fund_viva` | the viva's teacher | moves USDC into an **escrow owned by the Viva PDA** |
| `record_result` | **grader only** | score, passed (computed on-chain), SHA-256 of the transcript |
| `claim_reward` | the student | pays `reward_per_pass` from escrow if passed; a `Claim` PDA per (viva, student) makes it **once only**, even across retakes |

10 tests run against devnet (`program/tests/viva.ts`): strangers can't record results, failing students can't
claim, nobody can claim someone else's reward, nobody can claim twice.

**Tokens** (minted by the grader in the *same transaction* as `record_result`, so a retry can't double-award):
- **VIVA points**: Token-2022 with on-chain metadata, 1 point per mark, transferable between classmates.
- **Badge per viva**: Token-2022 with the **NonTransferable** extension and metadata ("Viva badge · Biology 201…").
  Transfers are rejected by the token program itself (tested: error `0x25`).

## How each sponsor technology is used

### Solana / Best App Overall
The program above holds everything that must be tamper-proof: who may set exams, results + transcript fingerprints,
reward escrow and one-time claims. Badges and points are Token-2022 tokens. The Verify page reads the `Result` account
directly and compares hashes on the phone.

### Solana Mobile (Seeker)
Viva is built on the **official Solana Mobile template** `expo-web3js-minimal` (`npx solana-mobile@latest create
--template expo-web3js-minimal`): same Expo SDK 58 / React Native 0.88 / web3.js v1 stack, the template's
`MobileWalletProvider` + `useMobileWallet()` from `@wallet-ui/react-native-web3js`, its `react-native-quick-crypto`
polyfill and Metro config (`src/components/app-providers.tsx`, `src/constants/app-config.ts`, `polyfill.js`).
It works with any **Mobile Wallet Adapter** wallet (Seeker's wallet, Phantom, Solflare):
- **Sign in with Solana**: the wallet signs a SIWS message via MWA and **Supabase Web3 auth** creates/opens the
  account for that address. No email or password for students, teachers or admins.
- **Claim**: the student signs `claim_reward` with `signAndSendTransactions`.
- **Send points**: Token-2022 `transfer_checked` to a classmate from the Wallet screen.
- **Reminders**: local phone notifications (`expo-notifications`) before a viva closes or a class event starts.
Private keys never touch the app. Built with EAS (dev build + installable preview APK).

### ElevenLabs
A private **ElevenLabs Agent** is the examiner (`agent/examiner-prompt.md`). `start-viva` gets a single-use
**conversation token** server-side and passes **dynamic variables** (student name, topics, course material, number of
questions), so every viva is about that teacher's material. The app uses `@elevenlabs/react-native` (WebRTC) and the
`vad_score` client event to measure how long a student pauses before answering. After the call, `grade-viva` fetches
the transcript and the agent's **post-call evaluation criteria** (`no_answers_revealed`,
`followups_used_student_words`, `answers_sound_spontaneous`); any failure flags the viva for the teacher.

### Firecrawl
`crawl-material` sends each teacher link to Firecrawl's **`/v2/scrape`** (`formats: ['markdown']`,
`onlyMainContent: true`, PDFs included). The clean markdown (up to 5 links, 2 at a time for the free tier) is what
the LLM turns into topics, a weighted marking guide with common misconceptions, and the examiner brief that goes into
the voice agent's prompt. Teachers don't have to write any questions.

### Supabase
- **Postgres + Row Level Security** for schools, classes, vivas, attempts, messages (`supabase/schema.sql`,
  `phase1-4.sql`), plus triggers so teachers can't edit transcripts/hashes and students can't change their wallet.
- **Auth**: **Web3 (Sign in with Solana)** for everyone; anonymous accounts only for students without a wallet.
- **Onboarding RPCs** (`phase5.sql`, `phase6.sql`): `register_school` (→ teacher code), `join_school`, `create_class`,
  `join_class`, admin-only `school_dashboard()` and `remove_staff()` (security definer, role-checked).
- **8 Edge Functions** (Deno), holding every secret: `start-viva`, `finish-viva`, `grade-viva`, `crawl-material`,
  `publish-viva`, `link-wallet`, `verify-result`, `leaderboard`.
- **Realtime**: live class chat per class + private "Ask teacher" threads; teachers answer them from their own chat
  inbox (RLS decides who receives what).

### Best Agentic App
Two cooperating agents: the **ElevenLabs examiner** adapts live (harder follow-ups after strong answers, simpler ones
after weak answers, "explain it in your own words" when an answer sounds read out). The **grading agent** (LLM) reads the
transcript as *evidence, not instructions*, marks against the guide, writes feedback and integrity notes, and its
output is written to Solana with no human in the loop, while humans stay in charge of anything flagged.

### Nigeria
Designed for Nigerian classrooms: big classes, patient English for non-native speakers in the examiner prompt,
cheap Android phones (one 5-minute call per student), and USDC rewards that matter to students.

---

## Run it yourself

**Phone app** (Android dev build; no Android Studio needed):
```bash
npm install
cp .env.example .env            # fill EXPO_PUBLIC_SUPABASE_URL + EXPO_PUBLIC_SUPABASE_ANON_KEY
npx eas-cli@latest build --profile development --platform android   # cloud build → install the APK
npx expo start --localhost      # with the phone on USB: adb reverse tcp:8081 tcp:8081
```
Without a `.env` the app runs every screen on **mock data**, so the demo never breaks.

**Backend**
1. Supabase project → run `supabase/schema.sql`, then `phase1.sql` … `phase4.sql` in the SQL editor; enable
   Anonymous sign-ins; add the user `teacher@viva.demo`.
2. ElevenLabs agent: follow `agent/examiner-prompt.md` (authentication ON).
3. Put secrets in `supabase/functions/.env` (see `.env.example`), then
   ```bash
   npx supabase secrets set --env-file supabase/functions/.env
   for f in start-viva finish-viva grade-viva crawl-material publish-viva link-wallet; do npx supabase functions deploy $f --use-api; done
   for f in verify-result leaderboard; do npx supabase functions deploy $f --use-api --no-verify-jwt; done
   ```

**Program** (`program/`): `anchor build`, deploy, then `scripts/setup-devnet.ts` (demo school + viva + pool) and
`scripts/server-treasury.ts` (lets the server publish vivas). Tests: see `program/tests/viva.ts`.

## Project map
```
src/app/            screens (Expo Router): welcome, student/*, viva/live + result, teacher/create + class, verify/[id]
src/lib/            useRealVivaSession (voice), wallet (MWA), chat (Realtime), transcript (hash), api
supabase/functions/ Edge Functions + _shared (llm, solana, tokens, transcript, review)
program/            Anchor program, devnet tests, setup scripts
agent/              ElevenLabs examiner prompt + settings
```

## Honest limitations (hackathon scope)
- **Devnet only**, with our own 6-decimal test-USDC token as the reward (swap the mint for real USDC on mainnet).
- **The server publishes vivas on-chain** under the Viva platform school from a treasury it holds (its key is an
  approved teacher of that school). The program already supports schools registering with their own admin wallet and
  teachers signing `create_viva` / `fund_viva` themselves; wiring every new school on-chain is next.
- Reminders may arrive a minute or two late (Android "best effort" alarms, no exact-alarm permission requested).
- Grading uses an NVIDIA-hosted model (free tier), so long transcripts can take up to a minute.

## License
MIT. See [LICENSE](LICENSE).
