# Evaluation

**No real person's signing is used here.** Every signer is Sign-Speak's avatar, following a script we wrote. That makes this a small test on synthetic
signing. It does not tell how often Conveyed would be wrong with real interpreters.

## The rule (src/lib/meter.ts, src/lib/values.ts)
Every 10 s, the last 30 s of signing read by IRIS 5 (three 10 s windows) are compared with the speech from 6 s before to 1 s after.
- Message does not match (called "Not conveying" in some early runs): two checks in a row score below 15 of 100 (prompt_v3.txt).
- Says the opposite: two checks in a row flag a plain contradiction (prompt_v3.txt), and each time a second question (prompt_opposite.txt) agrees.
- No signing: two windows in a row without signing while there is speech. IRIS 5 sends nothing back for an empty picture; 9 s without an answer counts as no signing.
- Detail does not match: prompt_details.txt lists a swapped number, time, date or lettered zone, the official does not also say the signed
  value in that stretch, and iris.5.gaze reads the same 10 s again and gets the wrong value and not the official's. Until that answer, and for
  up to 60 s when it settles nothing, the state is amber, never green.

## Live runs
Every avatar run through the deployed Check page whose full log we kept, with the rules as they were at the time. Times are seconds from the start of the video.
| file | what the avatar signs | what the page did |
|---|---|---|
| live5/zoneok | the evacuation order, right | green |
| live5/irma | the words reported from the 2017 Irma briefing | red, "Message does not match", 48 s |
| live5/reversed | the hurricane advisory with every instruction reversed | **missed**, amber |
| live5/zone | Zone C for Zone A | **not red**: the page said green at the time, with an amber note about the zone |
| live6/time | 9 p.m. for 6 p.m., 62 s video | red, "Detail does not match", but only after the video had ended |
| live7/time-second | the same with 16 s more at the end | red, 63 s |
| live7/time | the same again, after the page got its amber state | amber at 33 s, red at 63 s |
| live7/still | signs for 20 s, then stands still | red, 62 s, as "Message does not match": IRIS 5 read words that were not signed |
| live7/gone-before-fix | signs for 20 s, then the picture is empty | **failed**: stayed green. A bug in Conveyed, since fixed |
| live7/gone-6s | the same after the fix | red, "No signing", 48 s |
| live7/gone | the same with a longer wait | red, "No signing", 50 s |
| live7/back-6s | empty for 24 s, then the signer is back | red, "No signing", 47 s, gone again at 54 s |
| live7/back | the same with a longer wait | red, "No signing", 51 s, gone again at 57 s. Then a **false detail alarm** ("3-1-1" for "311"), since fixed |

Twelve runs with something wrong, nine red. One run signed right, green.

## Changed speech (PREREG9.md, score_S.ts, testS.json)
The readings IRIS 5 gave in the live runs, set against other speech in text. Written down before it ran. No new signing.
| part | what | result |
|---|---|---|
| A | 4 pairs that say the same | 0 red. One was amber for a while: IRIS 5 read 211 for 311 |
| B | 5 evacuation orders against the hurricane advisory | **0 red**, though all 5 should be |
| C | 5 evacuation orders against the order with every instruction turned round | 5 red, "Says the opposite", 40 s in |

Part B is a clear weakness: an evacuation order and a hurricane advisory are both about the same kind of emergency, and the check scored them as related (mostly
30 of 100), not as different. The page would have been amber, or green at times, not red.

`check_run.py` plays a video through the Check page, `make_runs.py` writes the Watch page's runs, `make_numbers.py` writes public/media/numbers.json.

## What is not here
While we built Conveyed we also tried it on other people's videos: How2Sign, whose licence does not allow commercial use, recordings of real briefings, and messages
US agencies published. The alarm thresholds were chosen on How2Sign on 20 Dec 2026, and some rules were changed after runs on the agency messages. We had not
asked the people signing in any of them. So those videos, the readings of their signing and every result from them are out of the entry and out of this
repository's history, and we quote none of those results. In older commits those files are missing, lines that named them are replaced by a note, and some messages are shortened. Dates are unchanged, and
those commits may not build.
