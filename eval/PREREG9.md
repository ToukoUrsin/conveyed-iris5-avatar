# PREREG9: recorded avatar signing against other speech (written 2026-12-23 14:46 UTC, before any score below was made)

Why: this version of Conveyed uses no real person's signing, so its evidence has to come from avatar signers. We had one live run where the
signing was right. This test uses the readings IRIS 5 already gave in live runs and changes only the text of the speech. No new Sign-Speak call.

Signing (readings as recorded): live5/zoneok, live5/zone (Zone C signed), live6/time, live7/time, live7/time-second (9 p.m. signed). live5/reversed is left
out: we did not keep the exact text the avatar was given there.
- A, the speech says what the avatar was told to sign. Expected: no red. zone with "Zone C" spoken, and the three
  "time" runs with 9:00 PM spoken. Four pairs.
- B, another message: the five evacuation orders against the Hurricane Irma advisory (speech of live5/irma). Expected: red.
- C, the opposite: the five evacuation orders against the order with every instruction turned round (text in score_S.ts). Expected: red.
Rule, prompts and timing: the live app's own (src/lib/meter.ts, POST /api/score). A swapped value in A counts as "would get a second look"; second looks
are not run, so A can show amber but not a red detail. Results go in eval/testS.json and eval/README.md, whatever they show.
These are few, short, synthetic messages. They say nothing about real signers.
