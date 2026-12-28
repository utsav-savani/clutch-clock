"""Cuts the demo video from the frame sequences that frames.mjs and slides.mjs wrote.

Usage: python3 -I tools/video/edit.py /tmp/frames /tmp/cut
Writes /tmp/cut/frames/*.jpg (the edit, frame by frame), /tmp/cut/events.json (every game
sound placed on the final timeline) and /tmp/cut/overlay.txt (caption timings) for mux.sh.
"""
import json
import os
import shutil
import sys

from PIL import Image, ImageDraw, ImageFilter

src, out = sys.argv[1], sys.argv[2]
FPS = 30
meta = json.load(open(f'{src}/meta.json'))
plan = json.load(open(os.path.join(os.path.dirname(__file__), 'plan.json')))
cap_index = {c['id']: i for i, c in enumerate(plan['captions'])}
seqs = meta['seqs']


def local_of_step(seq, step):
    """Global clock step -> frame number in a sequence (None if the sequence wasn't recording)."""
    runs = seqs[seq]['runs']
    for i, (local, g) in enumerate(runs):
        end = runs[i + 1][0] if i + 1 < len(runs) else seqs[seq]['n']
        f = local + (step - g)
        if g <= step and f < end:
            return f
    return None


sounds = []
for s in meta['sounds']:
    for name in ('game', 'board'):
        f = local_of_step(name, s['step'])
        if f is not None:
            sounds.append({**s, 'seq': name, 'f': f})
            break

# Drill boundaries come from the sounds the game itself played: "go" starts a drill, "buzzer" ends it.
gos = [s['f'] for s in sounds if s['s'] == 'go' and s['seq'] == 'game']
buzz = [s['f'] for s in sounds if s['s'] == 'buzzer' and s['seq'] == 'game']
assert len(gos) >= 3 and len(buzz) >= 3, (gos, buzz)
m = seqs['game']['marks']
flick, track, hold = gos[:3]
print('marks', m, 'drills', gos[:3], 'ends', buzz[:3])

# The edit: (sequence, first frame, last frame exclusive, speed). Speed 1 keeps every frame.
S = lambda sec: int(round(sec * FPS))
edit = [
    ('hook', 'game', flick + S(17), flick + S(24), 1),
    ('attract', 'game', 0, m['offline'] + S(1.5), 1),
    ('intro', 'game', m['start'], flick + S(14), 1),
    ('track', 'game', buzz[0], track + S(9), 1),
    ('hold', 'game', buzz[1], hold + S(9), 1),
    ('results', 'game', buzz[2], m['pick'] + S(1), 1),
    ('pick', 'game', m['pick'] + S(1), m['afterSave'], 2),
    ('board', 'board', 0, seqs['board']['n'], 1),
    ('phone', 'phone', S(0.3), seqs['phone']['n'], 1),
    ('next', 'game', m['next'], m['walkaway'], 1),
    ('walkaway', 'game', m['walkaway'], m['end'], 3),
]
for sid in ('tests', 'junie', 'diary', 'end'):
    n = len(os.listdir(f'{src}/slide-{sid}'))
    edit.append((f'slide-{sid}', f'slide-{sid}', 0, n, 1))

shutil.rmtree(f'{out}/frames', ignore_errors=True)
os.makedirs(f'{out}/frames')

# The phone card sits on a blurred, dimmed still of the results screen, in a phone-shaped frame.
backdrop = None


def phone_frame(path):
    global backdrop
    if backdrop is None:
        still = Image.open(f"{src}/game/{m['afterSave'] - 1:06d}.jpg").convert('RGB')
        backdrop = Image.blend(still.filter(ImageFilter.GaussianBlur(18)), Image.new('RGB', still.size, (7, 20, 43)), 0.45)
    card = Image.open(path).convert('RGB')
    h = 960
    w = int(card.width * h / card.height)
    card = card.resize((w, h), Image.LANCZOS)
    mask = Image.new('L', (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, w - 1, h - 1), radius=54, fill=255)
    img = backdrop.copy()
    x, y = 1920 - w - 260, 60
    bezel = Image.new('L', (w + 28, h + 28), 0)
    ImageDraw.Draw(bezel).rounded_rectangle((0, 0, w + 27, h + 27), radius=66, fill=255)
    img.paste((14, 20, 32), (x - 14, y - 14), bezel)
    img.paste(card, (x, y), mask)
    return img


timeline = []  # (segment id, start frame on the final timeline, length, source seq, first, speed)
n = 0
for sid, seq, a, b, speed in edit:
    start = n
    for f in range(a, b, speed):
        p = f'{src}/{seq}/{f:06d}.jpg'
        dst = f'{out}/frames/{n:06d}.jpg'
        if seq == 'phone':
            phone_frame(p).save(dst, quality=92)
        else:
            os.link(p, dst)
        n += 1
    timeline.append((sid, start, n - start, seq, a, speed))
print('total', n, 'frames', round(n / FPS, 2), 's')
for t in timeline:
    print(f'  {t[0]:<12} at {t[1] / FPS:6.2f}s  {t[2] / FPS:5.2f}s  x{t[5]}')
at = {t[0]: t[1] / FPS for t in timeline}
dur = {t[0]: t[2] / FPS for t in timeline}

# Game sounds placed on the final timeline. Sped-up parts keep only their few UI sounds.
events = []
for sid, start, length, seq, a, speed in timeline:
    for s in sounds:
        if s['seq'] != seq:
            continue
        k = (s['f'] - a) / speed
        if 0 <= k < length and (speed == 1 or s['s'] in ('ui', 'save', 'results')):
            events.append({'at': (start + k) / FPS, 's': s['s'], 'pan': s.get('pan'), 'intensity': s.get('intensity'), 'on': s.get('on')})
    if seq.startswith('slide-'):
        events.append({'at': start / FPS + 0.05, 's': 'brief'})
events.append({'at': at['slide-end'] + 0.7, 's': 'results'})
for sid in ('track', 'hold', 'board', 'phone', 'next'):
    events.append({'at': at[sid], 's': 'ui'})
events.sort(key=lambda e: e['at'])
json.dump({'seconds': n / FPS + 0.5, 'events': events}, open(f'{out}/events.json', 'w'))

# Caption windows on the final timeline: (caption, from, to).
C = [
    ('title', 0.4, at['attract'] - 0.2),
    ('problem', at['attract'] + 0.4, at['attract'] + 4.4),
    ('selfrun', at['attract'] + 4.7, at['intro'] - 1.6),
    ('offline', at['intro'] - 1.5, at['intro'] + 2.2),
    ('intro', at['intro'] + 0.5, at['intro'] + 3.5),
    ('flick', at['intro'] + 3.9, at['intro'] + 9.9),
    ('bot', at['intro'] + 10.5, at['intro'] + 16.0),
    ('track', at['track'] + 2.2, at['track'] + 8.5),
    ('hold', at['hold'] + 2.2, at['hold'] + 8.5),
    ('results', at['results'] + 1.0, at['results'] + 7.5),
    ('save', at['pick'] + 0.3, at['board'] - 0.3),
    ('board', at['board'] + 0.6, at['phone'] - 0.4),
    ('phone', at['phone'] + 0.4, at['next'] - 0.3),
    ('staff', at['next'] + dur['next'] - 6.0, at['walkaway'] - 0.2),
    ('walkaway', at['walkaway'] + 0.3, at['slide-tests'] - 0.3),
]
with open(f'{out}/overlay.txt', 'w') as fh:
    for cid, a, b in C:
        fh.write(f"{src}/captions/{cap_index[cid]:02d}.png {a:.2f} {b:.2f}\n")
print(open(f'{out}/overlay.txt').read())
