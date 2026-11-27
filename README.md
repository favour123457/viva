# Viva

Voice exams that ChatGPT can't fake. A teacher shares course material, an AI examiner
(ElevenLabs) gives each student a spoken viva on their phone, and passing results,
badges and rewards are recorded on Solana.

Built for the Dev3pack Global Hackathon (27–29 Nov 2026).

## Run it on your phone (2 minutes)

```bash
npm install
npx expo start
```

1. Install **Expo Go** from the Play Store.
2. Phone and laptop on the same Wi-Fi → scan the QR code in the terminal with Expo Go.
   Different networks (or it won't connect)? Use `npx expo start --tunnel`.

Right now every screen runs on mock data (`src/data/mock.ts`), so it works in Expo Go
with no keys.

## Project map

```
src/
  app/                    ← every file is a screen (Expo Router)
    index.tsx             welcome + role picker + connect wallet
    student/              home, schedule, wallet, chat, leaderboard, achievements
    viva/live.tsx         the voice exam
    viva/result.tsx       score + on-chain record + claim
    teacher/              create viva (Firecrawl), class results
    admin/                school treasury, staff, permissions
    verify/[id].tsx       public credential check (becomes the web verify page)
  components/             ui.tsx (buttons, cards, text…), BottomNav, Orb
  data/mock.ts            fake data — replaced piece by piece with Supabase/Solana
  lib/
    useVivaSession.ts     exam session (mock now → ElevenLabs next)
    supabase.ts           database client
    solana.ts             cluster, explorer links, program id
  theme.ts                colors + fonts
supabase/schema.sql       tables + who-can-do-what rules (RLS)
```

## Setup checklist

- [ ] `cp .env.example .env` and fill in Supabase URL + anon key
- [ ] Supabase → SQL Editor → paste `supabase/schema.sql` → Run
- [ ] `eas login`, then `eas init` (links the project to your Expo account)

## Build phases

1. **UI with mock data** ✅ (this commit)
2. **Native features** — add Mobile Wallet Adapter + ElevenLabs React Native SDK,
   then `eas build --profile development --platform android` and install the APK.
   From here on, use the dev build instead of Expo Go.
3. **Backend** — Supabase Edge Functions: `crawl-material` (Firecrawl),
   `start-viva` (ElevenLabs signed session), `grade-viva` (score + hash + write to Solana).
4. **Solana program** (Anchor): `create_viva`, `record_result`, `claim_reward`,
   VIVA points token, soulbound badges.
5. **Web** — verify page + teacher dashboard.

## Who can do what

| | Admin | Teacher | Student |
|---|---|---|---|
| Register school, add teachers, fund treasury | ✓ | | |
| Create vivas, override scores, reward points | | ✓ | |
| Take vivas, claim rewards, tip classmates | | | ✓ |

Enforced twice: Supabase RLS (`supabase/schema.sql`) and signer checks in the Solana program.
Scores are only written by the backend, never by the phone.

## License

MIT
