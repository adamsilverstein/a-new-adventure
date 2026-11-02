"""Sum active agent hours per milestone from Claude Code transcripts (17-leverage-m1-m2.md).

A gap between consecutive transcript records counts as work if it is at most the cap (5 min low, 15 min high).
Usage: python3 agent_hours.py [~/.claude/projects]
"""
import collections
import datetime as dt
import glob
import json
import os
import sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/.claude/projects')
LEAD = '07d4c816-4303-416a-9e57-b7d5e78a689f'
MAIN = f'{ROOT}/-Users-adamsilverstein-repositories-a-new-adventure'
M1_START = dt.datetime.fromisoformat('2026-10-29T04:00:00+00:00')
M1_END = dt.datetime.fromisoformat('2026-10-29T19:24:00+00:00')  # The M1 gate answer.
CUTOFF = dt.datetime.fromisoformat('2026-10-31T04:34:00+00:00')  # The pre-playtest wave starts.


def stamps(path):
	out = []
	for line in open(path):
		try:
			t = json.loads(line).get('timestamp')
		except ValueError:
			continue
		if t:
			out.append(dt.datetime.fromisoformat(t.replace('Z', '+00:00')))
	return sorted(out)


def phase(t, path):
	if 'm3-planner' in path or 'ana-m3-plan' in path:
		return 'M3 planning'
	if t < M1_START:
		return 'before M1'
	if t < M1_END:
		return 'M1'
	return 'M2' if t < CUTOFF else 'after'


files = {f'{MAIN}/{LEAD}.jsonl': 'lead'}
files.update({f: 'teammates' for f in glob.glob(f'{MAIN}/{LEAD}/subagents/*.jsonl')})
files.update({f: 'hooks' for f in glob.glob(f'{ROOT}/*worktrees-ana*/*.jsonl')})
hours = collections.defaultdict(float)
for path, kind in files.items():
	ts = stamps(path)
	for cap in (5, 15):
		for a, b in zip(ts, ts[1:]):
			gap = (b - a).total_seconds()
			if gap <= cap * 60:
				hours[(cap, phase(a, path), kind)] += gap / 3600
for key in sorted(hours):
	print(f'cap {key[0]:>2} min  {key[1]:<12} {key[2]:<10} {hours[key]:.1f} h')
