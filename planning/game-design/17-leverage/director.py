"""Cluster Adam's touchpoints into sittings and print low and high director minutes (17-leverage-m1-m2.md).

Usage: python3 director.py [touchpoints.csv]
"""
import csv
import datetime as dt
import sys
from pathlib import Path

# (label, join gap, padding per sitting, longest counted wait on a question), in minutes.
BOUNDS = [('low', 10, 3, 5), ('high', 30, 15, 45)]
# Work the records can't see, added to the high bound only.
UNLOGGED = {'M1': 90, 'M2': 90, 'M3': 0}


def load(path):
	rows = [line for line in open(path) if not line.startswith('#')]
	return list(csv.DictReader(rows))


def minutes(rows, milestone, gap, pad, ask_cap):
	spans = []
	for r in rows:
		if r['milestone'] != milestone:
			continue
		end = dt.datetime.fromisoformat(r['time'])
		start = end
		if r['asked']:
			start = max(dt.datetime.fromisoformat(r['asked']), end - dt.timedelta(minutes=ask_cap))
		spans.append([start, end])
	spans.sort()
	sittings = []
	for s, e in spans:
		if sittings and (s - sittings[-1][1]).total_seconds() <= gap * 60:
			sittings[-1][1] = max(sittings[-1][1], e)
		else:
			sittings.append([s, e])
	return len(sittings), sum((e - s).total_seconds() / 60 + pad for s, e in sittings)


rows = load(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).with_name('touchpoints.csv'))
for label, gap, pad, ask_cap in BOUNDS:
	for ms in ('M1', 'M2', 'M3'):
		n, m = minutes(rows, ms, gap, pad, ask_cap)
		extra = UNLOGGED[ms] if label == 'high' else 0
		print(f'{label} {ms}: {n} sittings, {round(m)} min + {extra} unlogged = {round(m + extra)} min')
