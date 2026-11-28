# Viva: 2-minute demo script

**Setup before recording**
- Phone: Viva dev build open, Phantom on **Devnet** and already linked (Welcome → Connect Solana wallet).
- Laptop: `npx expo start --localhost` running, phone on USB (`adb reverse tcp:8081 tcp:8081`), Solana Explorer tab open.
- Screen-record the phone (Android: quick settings → Screen recorder, with microphone audio ON so the examiner is heard).
- The student's exam is always the **newest published viva**, so the exam in the video is on the material the teacher just added.
- Do one rehearsal exam first so the class has a score, the leaderboard has entries and Metro has warmed up.

| Time | On screen | Say |
|---|---|---|
| 0:00–0:12 | Welcome screen | "Written homework can be done by ChatGPT in seconds. Viva brings back the spoken exam, on a phone, for a whole class, with results you can verify on Solana." |
| 0:12–0:30 | Teacher → Create viva: paste a Wikipedia link → **Read material** → topics + marking guide appear | "A teacher just pastes links. **Firecrawl** turns them into clean text and an AI writes the topics and a marking guide. No questions to write." |
| 0:30–0:38 | Tap **Publish** → "On Solana · … USDC reward pool ✓" | "Publishing creates the viva on our **Solana program** with a USDC reward pool held in escrow." |
| 0:38–1:05 | Student → Start viva. Examiner greets by name, asks Question one; answer; it follows up quoting your words | "The examiner is an **ElevenLabs** voice agent. Listen: the follow-up quotes what I just said. You can't read out a ChatGPT answer to that." |
| 1:05–1:20 | Result screen: score ring, feedback, card turns green **Recorded on Solana** | "The transcript is graded against the teacher's guide, and the score and a SHA-256 fingerprint of the transcript go on-chain. Pass or fail is decided by the program, not our server." |
| 1:20–1:35 | Tap **Claim 5 USDC** → Phantom pops up → approve → "Reward claimed ✓" | "I passed, so I claim my reward with **Solana Mobile Wallet Adapter**. It works with Seeker's wallet, Phantom, Solflare. One claim per student, enforced on-chain." |
| 1:35–1:48 | **Verify credential** → green "Verified credential" → expand transcript | "An employer opens my credential. The phone recomputes the hash and checks Solana. Change one word in our database and this turns red." |
| 1:48–2:00 | Wallet tab (points, USDC, **soulbound badge**) → Leaderboard → Chat | "I also earned VIVA points and a soulbound badge. Token-2022 blocks transferring it. Live class chat runs on **Supabase Realtime**. Viva: exams AI can't fake." |

**If something is slow during recording**
- Grading can take ~30–60 s: cut the wait in editing ("Marking your answers…").
- If the claim button says "a few seconds", wait for the green Solana card first.
- Keep the exam short: answer 2 questions well, and the examiner finishes after the set number of questions.
