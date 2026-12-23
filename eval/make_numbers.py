#!/usr/bin/env python3
"""Builds public/media/numbers.json from the recorded live avatar runs (live5 to live7) and testS.json (PREREG9)."""
import json, os
HERE = os.path.dirname(os.path.abspath(__file__)); J = lambda f: json.load(open(os.path.join(HERE, f)))
# run -> (what was wrong, what the page did); eval/README.md has the seconds. Every live avatar run we recorded is listed.
RIGHT = ['live5/zoneok']
WRONG = {'live5/irma': 'red', 'live5/reversed': 'missed', 'live5/zone': 'amber', 'live6/time': 'red', 'live7/time-second': 'red', 'live7/time': 'red', 'live7/still': 'red',
         'live7/gone-before-fix': 'missed', 'live7/gone-6s': 'red', 'live7/gone': 'red', 'live7/back-6s': 'red', 'live7/back': 'red'}
files = {f"{d}/{f[:-5]}" for d in ('live5', 'live6', 'live7') for f in os.listdir(os.path.join(HERE, d))}; assert files == set(RIGHT) | set(WRONG), files ^ (set(RIGHT) | set(WRONG))
RED = ('alarm', 'nosign', 'reversal', 'detail')
def turned_red(f):
    j = J(f + '.json'); return any(s[1] in RED for s in j['states']) or any((t['score'] or 0) >= 45 and d.get('look') == 'confirmed' for t in j['final']['ticks'] for d in t.get('details') or [])
for f, w in WRONG.items(): assert turned_red(f) == (w == 'red'), f
assert not any(turned_red(f) for f in RIGHT)
red = sum(w == 'red' for w in WRONG.values()); S = J('testS.json'); A, B, C = S['A'], S['B'], S['C']
n = dict(live_wrong=len(WRONG), live_red=red, live_right=len(RIGHT), right_pairs=A['n'], right_red=A['red'], other_n=B['n'], other_red=B['red'], opposite_n=C['n'], opposite_red=C['red'])
num = lambda k: 'none' if k == 0 else 'all' if k is True else str(k)
n['lines'] = [
  f"{len(WRONG)} live runs with something wrong: {red} turned red. All three runs with 9 p.m. signed for 6 p.m. did, about a minute in.",
  "Missed: an advisory signed with every instruction reversed. \"Zone C\" for \"Zone A\" got only an amber note. An empty picture stayed green until we fixed that; the four runs after the fix turned red in 47 to 51 seconds.",
  "One live run was signed right. It stayed green.",
  f"Recorded signing against changed speech: {A['n']} pairs that say the same, {num(A['red'])} red. {C['n']} pairs that say the opposite, {C['red']} red. {B['n']} evacuation orders against a hurricane advisory, {num(B['red'])} red: two messages about the same kind of emergency can look alike to it.",
  "One false alarm about a detail: \"3-1-1\" was taken for another number than \"311\". Fixed since.",
]
n['method'] = "Every signer here is Sign-Speak's avatar, following a script we wrote, so this is a small test on synthetic signing. It does not tell how often Conveyed would be wrong with real interpreters. The runs were made while we built the page; eval/README.md lists each one. No fluent signer has checked the avatar's ASL."
json.dump(n, open(os.path.join(HERE, '..', 'public', 'media', 'numbers.json'), 'w'), indent=1); print(json.dumps(n, indent=1))
