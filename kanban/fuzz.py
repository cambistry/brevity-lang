#!/usr/bin/env python3
"""Shakes the board: random keys into the real board in a pseudo-terminal.

    python3 kanban/fuzz.py [--seed N] [--steps N] [--slow SECONDS] [--writer RATE] [--board PATH]

Each run builds a throwaway tree (12 tickets, 5 columns, its own .kanban git repo)
and drives kanban/board.mjs on it: arrows, space (grab, drop), esc, paging,
filters, reload. Never touches the real board.

  --slow SECONDS  an origin whose every fetch and push takes this long, so drops
                  queue behind the network as they do for real
  --writer RATE   a second writer that, after each key with this chance, moves a
                  ticket in the list files (another session editing .kanban/lists)

Checks after quitting: a clean exit, every ticket in exactly one list (and its
file in the folder that list keeps), and no error on screen. With no --writer it
also replays the same keys into kanban/board.mjs's model with no delays
(kanban/fuzz-replay.mjs) and checks both end with the same lists: a difference
means a card skipped somewhere. --board runs another board live (an older
one, say) against that reference. A failing run's tree is kept and named.
"""
import argparse, fcntl, json, os, pty, random, select, shutil, struct, subprocess, sys, tempfile, termios, time

HERE = os.path.dirname(os.path.abspath(__file__))
COLS = ['inbox', 'todo', 'queued', 'review', 'done']
FINISHED = ('review', 'done')
SLUGS = [f't{i}' for i in range(12)]
KEYS = ['\x1b[A', '\x1b[B', '\x1b[C', '\x1b[D', ' ', ' ', ' ', '\x1b', '\x1b[5~', '\x1b[6~', 'g', 'G', 'r', 'f']

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument('--seed', type=int, default=1)
ap.add_argument('--steps', type=int, default=150)
ap.add_argument('--slow', type=float, default=0)
ap.add_argument('--writer', type=float, default=0)
ap.add_argument('--board', default=os.path.join(HERE, 'board.mjs'))
opt = ap.parse_args()
rnd = random.Random(opt.seed)

root = os.path.realpath(tempfile.mkdtemp(prefix='board-fuzz-'))
kanban = os.path.join(root, 'kanban')
lists = os.path.join(root, '.kanban', 'lists')
for d in ('tickets', 'finished'):
    os.makedirs(os.path.join(kanban, d))
os.makedirs(lists)
shutil.copy(opt.board, os.path.join(kanban, 'board.mjs'))
with open(os.path.join(kanban, 'columns'), 'w') as f:
    f.write('inbox Inbox\ntodo To Do\nqueued Queued\nreview Review\ndone Done\n')
for s in SLUGS:
    with open(os.path.join(kanban, 'tickets', f'{s}.md'), 'w') as f:
        f.write(f'---\ncreated: 2026-11-29\n---\n# T {s}\n')


def read_lists():
    out = {}
    for c in COLS:
        p = os.path.join(lists, c)
        if os.path.exists(p):
            with open(p) as f:
                out[c] = [l.strip() for l in f if l.strip()]
    return out


def write_lists(assign):
    for c in COLS:
        folder = 'finished' if c in FINISHED else 'tickets'
        with open(os.path.join(lists, c), 'w') as f:
            f.write(''.join(f'kanban/{folder}/{s}.md\n' for s in assign.get(c, [])))


slug = lambda line: os.path.basename(line)[:-3]
write_lists({'inbox': SLUGS[:6], 'todo': SLUGS[6:]})


def git(*args):
    return subprocess.run(['git', *args], cwd=os.path.join(root, '.kanban'), check=True, capture_output=True, text=True).stdout


git('init', '-q', '-b', 'kanban')
git('config', 'user.name', 'fuzz')
git('config', 'user.email', 'fuzz@localhost')
git('add', '-A')
git('commit', '-qm', 'lists')
if opt.slow:
    bare = os.path.join(root, 'origin.git')
    subprocess.run(['git', 'init', '-q', '--bare', bare], check=True)
    slow = os.path.join(root, 'slow.sh')
    with open(slow, 'w') as f:
        f.write(f'#!/bin/sh\nsleep {opt.slow}\nexec git "${{1#git-}}" "$2"\n')
    os.chmod(slow, 0o755)
    git('config', 'protocol.ext.allow', 'always')
    git('remote', 'add', 'origin', f'ext::{slow} %s {bare}')
    git('push', '-q', '-u', 'origin', 'kanban')

pid, fd = pty.fork()
if pid == 0:
    os.environ['TERM'] = 'xterm-256color'
    os.execvp('node', ['node', os.path.join(kanban, 'board.mjs')])
fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack('HHHH', 40, 160, 0, 0))
screen = bytearray()


def pump(seconds=0.0):
    end = time.time() + seconds
    while True:
        ready, _, _ = select.select([fd], [], [], max(0, end - time.time()))
        if not ready:
            return
        try:
            data = os.read(fd, 65536)
        except OSError:
            return
        if not data:
            return
        screen.extend(data)


pump(0.8)
sent = []
for _ in range(opt.steps):
    k = rnd.choice(KEYS)
    if rnd.random() < 0.03:
        k = '/t1\r'
    if rnd.random() < 0.02:
        k = '/\x1b'
    os.write(fd, k.encode())
    sent.append(k)
    if opt.writer and rnd.random() < opt.writer:
        assign = {c: [slug(l) for l in ls] for c, ls in read_lists().items()}
        listed = [s for ls in assign.values() for s in ls]
        if listed:
            s = rnd.choice(listed)
            for c in assign:
                assign[c] = [x for x in assign[c] if x != s]
            dest = rnd.choice(['inbox', 'todo', 'queued'])
            assign.setdefault(dest, []).insert(rnd.randrange(len(assign.get(dest, [])) + 1), s)
            write_lists(assign)
    pump(rnd.choice([0, 0, 0.005, 0.02, 0.06]))
os.write(fd, b'\x1b')  # esc puts back a card still carried
sent.append('\x1b')
pump(0.3)
os.write(fd, b'q')
status = None
deadline = time.time() + 120
while time.time() < deadline:
    pump(0.1)  # keep reading: the board redraws while it pushes its queued writes
    done, st = os.waitpid(pid, os.WNOHANG)
    if done:
        status = st
        break
if status is None:
    os.kill(pid, 9)
    os.waitpid(pid, 0)
    status = 9 << 8

problems = []
code = os.waitstatus_to_exitcode(status)
if code != 0:
    problems.append(f'exit {code}')
homes = {}
for c, ls in read_lists().items():
    for l in ls:
        homes.setdefault(slug(l), []).append((c, l))
for s in SLUGS:
    h = homes.get(s, [])
    if len(h) != 1:
        problems.append(f'{s} in {h}')
        continue
    c, l = h[0]
    folder = 'finished' if c in FINISHED else 'tickets'
    if l != f'kanban/{folder}/{s}.md':
        problems.append(f'{s} listed as {l} in {c}')
    if not os.path.exists(os.path.join(kanban, folder, f'{s}.md')):
        problems.append(f'{s}.md not in {folder}/')
text = screen.decode('utf8', 'replace')
for m in ('Error', 'not reloaded', 'sync:', 'TypeError'):
    if m in text:
        i = text.index(m)
        problems.append(f'screen shows {m!r}: ' + text[i:i + 160].replace('\x1b', '^['))

if not opt.writer and not problems:
    run = os.path.join(root, 'run.json')
    live = {c: [slug(l) for l in ls] for c, ls in read_lists().items()}
    with open(run, 'w') as f:
        json.dump({'keys': sent, 'lists': live}, f)
    r = subprocess.run(['node', os.path.join(HERE, 'fuzz-replay.mjs'), os.path.join(HERE, 'board.mjs'), run],
                       capture_output=True, text=True)
    if r.returncode != 0:
        problems.append('replay: ' + (r.stdout + r.stderr).strip())

label = f'seed {opt.seed}' + (f' slow {opt.slow}' if opt.slow else '') + (f' writer {opt.writer}' if opt.writer else '')
if problems:
    print(f'{label}: FAIL, tree kept in {root}')
    for p in problems:
        print(f'  {p}')
    sys.exit(1)
print(f'{label}: ok')
shutil.rmtree(root)
