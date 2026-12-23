# Conveyed

**The official says leave by 6. The signing says 9.** A Deaf viewer can't hear the 6. An official who doesn't sign can't read the 9. Neither can catch it alone.

Conveyed is for Deaf viewers of emergency briefings. It reads the ASL on screen with Sign-Speak IRIS 5, hears the official with Sign-Speak speech recognition, and usually turns red in about a minute when the two do not match. Then it shows what was really said, in English and in ASL.

The 6 and the 9 are an exercise we wrote, signed by an avatar. All our results are from avatar signers: in 12 live runs something was wrong, and 9 turned red ([all results](#measured)).

Live: **https://hk-iris-5-hackathon.fly.dev** (no sign-up; desktop Chrome or Edge for live checks). Film: (2:14) https://youtu.be/y_4vNTnfBKQ

## A real case
"I asked other people if the hurricane was actually headed straight for us. I had no idea." That is Julie Beacham-Hooie, a deaf resident of Bradenton, Florida, in [The Weather Channel, 18 Sept 2017](https://weather.com/news/news/sign-language-pizza-bear-monster-irma). Her county's Hurricane Irma evacuation briefing had been signed by a man who was not a qualified interpreter. One line of his signing was reported as "Pizza want you are. Need be bear monster." Another deaf resident, Phyllis Corvett, said: "It was a life and death thing."

That day, viewers could see that something was wrong. What they did not get was the message. With a wrong time, nothing on screen looks wrong at all. Conveyed checks for both kinds and gives the viewer the official's own words. Neither woman has any connection to Conveyed.

Why not just read the captions? Do, if they are there and they work for you. But captions are English, and ASL is a language of its own, "the primary language of many North Americans who are deaf and hard of hearing" ([US National Institute on Deafness](https://www.nidcd.nih.gov/health/american-sign-language)). And if you follow the interpreter, nothing tells you to doubt the time you were just given.

## What you can do
- **Watch**: four recorded runs, all signed by an avatar. One wrong time, 9 p.m. for 6 p.m. (red). The words reported from 2017 over the real hurricane advisory (red). A signer who is gone after 20 seconds (red). The order signed right (green).
- **Check a broadcast**: share a browser tab, open a video, or use a camera (tested with a simulated camera, not yet with a phone in front of a TV). Draw a box around the interpreter. Up to 3 minutes a check.
- **Report in ASL**: sign what you saw; IRIS 5 writes the English, you edit it and email it.
- **Sign it yourself**: interpret a hurricane advisory to your camera.

## How it works
1. The interpreter's part of the picture is cropped to 640x480 and streamed to **IRIS 5** (`iris.5.glance`; `iris.5.glimpse` gives interim text on the pages where you sign to your own camera) over the realtime WebRTC API. Each 10 s window is one utterance: `slr.stop`, `slr.transcript.done`, then `slr.start` with `preroll_frames`, so no signing is lost. If nobody is in the picture IRIS sends nothing back; after 9 s that window counts as "no signing".
2. The sound goes to **speech recognition** (`asr`) in the same call.
3. Every 10 s, the last 30 s of signing are compared with the speech for meaning by a small language model (gpt-6-luna). "Says the opposite" needs a second question to the same model: does the speaker perhaps also say what was signed?
4. A swapped number, time, date or zone turns the page amber and gets a second look: **IRIS 5 Gaze** reads the same 10 s again (`POST /v1/sign/translations`). It turns red only if that reading has the wrong value and not the official's (`src/lib/values.ts`, no language model).
5. On red, **sign generation** (`slg.3.md`) signs the official's own words when the viewer asks. For a wrong detail that is the one sentence with the right value.

Server: Bun (`server/index.ts`); the Sign-Speak key stays there. It reads Sign-Speak's usage report to keep credit for the judges. Frontend: React, TypeScript, Tailwind.

## Measured
- 12 live runs with something wrong: 9 turned red. All three runs with 9 p.m. signed for 6 p.m. did, about a minute in.
- Missed: an advisory signed with every instruction reversed. "Zone C" for "Zone A" got only an amber note. An empty picture stayed green until we fixed that; the four runs after the fix turned red in 47 to 51 seconds.
- One live run was signed right. It stayed green.
- Recorded signing against changed speech: 4 pairs that say the same, none red. 5 pairs that say the opposite, 5 red. 5 evacuation orders against a hurricane advisory, none red: two messages about the same kind of emergency can look alike to it.
- One false alarm about a detail: "3-1-1" was taken for another number than "311". Fixed since.

Every signer in these tests is Sign-Speak's avatar. That is a small test on synthetic signing and does not tell how often Conveyed would be wrong with real interpreters. We tried earlier versions on published videos of real signers too, but we had not asked the people in them, so those videos and every result from them are out of the entry. Details, and the runs that went badly: `eval/README.md`.

## Limits
- No Deaf person has tested Conveyed yet, no fluent signer has checked the avatar's ASL, and none of our results come from real signers.
- Sign reading makes mistakes. Conveyed misses details that were left out, can miss a headshake that means "no", missed a live run in which every instruction was reversed, and can take two messages about the same kind of emergency for one.
- Green means no problem was found, not that the interpreting is good. It does not grade interpreters: it says that two things do not match, so that someone checks.
- An avatar is not an interpreter. It fills the minutes when nobody on screen is signing the message.
- The second look takes about 30 seconds. The page is amber until it answers.
- Conveyed keeps no video or sound. Sign-Speak receives them, and [its terms](https://sign-speak.com/legal/customer) let it use what it receives to improve its AI.

## What is real, what is not
- Real: the hurricane advisory text (National Hurricane Center), the photo of Irma (NASA, iss053e007343) and the words weather.com printed from the 2017 briefing.
- Synthetic: every signer is Sign-Speak's avatar following a script we wrote. No real person signs in the app, the film or the tests. The Zone A order is an exercise. Demo voices are Sign-Speak text to speech.
- NASA, the National Hurricane Center and the people quoted have no connection to Conveyed.

## Run it
```
bun install && bun run build && SIGN_SPEAK_API_KEY=... LLM_API_KEY=... bun server/index.ts
```

Built by Touko Ursin with AI agents (Claude), 20 to 23 December 2026. Code: MIT.
