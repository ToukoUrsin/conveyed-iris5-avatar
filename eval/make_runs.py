#!/usr/bin/env python3
"""Builds public/media/runs.json (the Watch page) from recorded live runs. Nothing is edited."""
import json, os
HERE = os.path.dirname(os.path.abspath(__file__)); M = os.path.join(HERE, '..', 'public', 'media')
AV = dict(x=1074/1920, y=208/1080, w=792/1920, h=648/1080)
ORDER = dict(text='Everyone in Zone A must leave home by 6 p.m. tonight.', video='/media/asl/say_zone.mp4')
RUNS = [
 dict(id='time', src='live7/time.json', title='One wrong time', where='Zone A evacuation order (training exercise)', clip=ORDER,
  about="A training exercise we wrote. The official says 6 p.m. The avatar was told to sign 9 p.m., and the rest as the official says it. A viewer who follows the signing has no way to know.", credit="Voice and signer: Sign-Speak."),
 dict(id='irma', src='live5/irma.json', title='Hurricane Irma, 2017', where='Hurricane Irma advisory (test)', clip=dict(text='Persons in these areas should take all necessary actions to protect life and property. Promptly follow evacuation and other instructions from local officials.', video='/media/asl/say_irma.mp4'),
  about="A test. Sign-Speak's avatar signs the words reporters printed from the 2017 briefing (“Pizza want you are. Need be bear monster.”) over the real National Hurricane Center advisory.",
  credit="Words signed: weather.com, 18 Sept 2017. Advisory 44: National Hurricane Center, voiced by Sign-Speak text to speech. Photo of Irma from the International Space Station, 8 Sept 2017: NASA."),
 dict(id='gone', src='live7/gone.json', title='The signer is gone', where='Zone A evacuation order (training exercise)', clip=ORDER,
  about="The same order. The avatar signs the first 20 seconds, then the picture is empty while the official goes on.", credit="Voice and signer: Sign-Speak."),
 dict(id='right', src='live5/zoneok.json', title='The order signed right', where='Zone A evacuation order (training exercise)',
  about="The same order, and the avatar was told to sign it as the official says it. IRIS 5 misreads some words, but the message matches.", credit="Voice and signer: Sign-Speak."),
]
out = []
for r in RUNS:
    j = json.load(open(os.path.join(HERE, r['src']))); f = j['final']
    segs = [dict(start=s['start'], end=s['end'], text=s['text'], final=True, seen=round(s.get('seen') or s['end'] + 2, 2)) for s in sorted(f['segments'], key=lambda s: s['start'])]
    ticks = [dict(t=t['t'], at=round(t.get('at') or t['b'] + 3, 2), a=t['a'], b=t['b'], score=t['score'], reason=t['reason'], said=t['said'], signed=t['signed'], winSigned=t['winSigned'], contradiction=bool(t.get('contradiction')), details=t.get('details') or []) for t in f['ticks']]
    out.append(dict(id=r['id'], title=r['title'], where=r['where'], video=f"/media/briefings/{r['id']}.mp4", poster=f"/media/briefings/{r['id']}.jpg", box=AV, length=round(j['duration']), said=[dict(start=l['start'], end=l['end'], text=l['text']) for l in f['saidLines']], signed=segs, ticks=ticks, about=r['about'], credit=r['credit'], recorded='Recorded through the live Check page, ' + j['recorded'][:10] + '.', **({'clip': r['clip']} if r.get('clip') else {})))
json.dump(out, open(os.path.join(M, 'runs.json'), 'w'), indent=1); print([(r['id'], len(r['ticks'])) for r in out])
