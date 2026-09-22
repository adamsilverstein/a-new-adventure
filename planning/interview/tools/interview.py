#!/usr/bin/env python3
"""
Game design interview recorder.

A small SQLite-backed CLI that records every question asked, every answer
given, every decision made (with rationale), open questions, contradictions,
and successive snapshots of the evolving plan.

Standard library only. Run `python3 interview.py -h` for usage.

Typical flow for the interviewing agent:

    python3 interview.py init
    python3 interview.py seed ../question-bank.json
    python3 interview.py next                       # what to ask now
    python3 interview.py answer P1-03 "A cozy roguelike" --tags genre:roguelike,tone:cozy
    python3 interview.py add-question --id P1-03a --phase 1 --topic hook \
        --text "What makes YOUR roguelike different from Hades?" --after P1-03
    python3 interview.py decide --area core-loop --title "Runs are 15 minutes" \
        --decision "..." --rationale "..." --from P3-02,P3-05
    python3 interview.py snapshot --version v0.2 --file /path/to/plan.md
    python3 interview.py status
    python3 interview.py export --out ../export
"""

from __future__ import annotations

import argparse
import datetime as _dt
import json
import os
import sqlite3
import sys
import textwrap

DEFAULT_DB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "interview.db")

SCHEMA = """
CREATE TABLE IF NOT EXISTS sessions (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    started_at  TEXT NOT NULL,
    ended_at    TEXT,
    notes       TEXT
);
CREATE TABLE IF NOT EXISTS phases (
    id          INTEGER PRIMARY KEY,
    name        TEXT NOT NULL,
    goal        TEXT
);
CREATE TABLE IF NOT EXISTS questions (
    id          TEXT PRIMARY KEY,
    phase       INTEGER NOT NULL,
    topic       TEXT NOT NULL,
    ord         INTEGER NOT NULL DEFAULT 0,
    text        TEXT NOT NULL,
    why         TEXT,
    kind        TEXT NOT NULL DEFAULT 'core',     -- core | branch | followup
    requires    TEXT NOT NULL DEFAULT '[]',       -- JSON list of tags; all must be present
    requires_any TEXT NOT NULL DEFAULT '[]',      -- JSON list of tags; at least one must be present
    skip_if     TEXT NOT NULL DEFAULT '[]',       -- JSON list of tags; any present -> skip
    followups   TEXT NOT NULL DEFAULT '[]',       -- JSON list of suggested follow-up prompts
    parent_id   TEXT,                             -- for dynamically added follow-ups
    created_at  TEXT NOT NULL,
    source      TEXT NOT NULL DEFAULT 'bank'      -- bank | dynamic
);
CREATE TABLE IF NOT EXISTS answers (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    question_id TEXT NOT NULL REFERENCES questions(id),
    session_id  INTEGER REFERENCES sessions(id),
    asked_text  TEXT,                             -- the question as actually phrased
    answer      TEXT NOT NULL,
    confidence  TEXT NOT NULL DEFAULT 'medium',   -- low | medium | high (user's certainty)
    tags        TEXT NOT NULL DEFAULT '[]',       -- JSON list of tags this answer sets
    note        TEXT,                             -- interviewer note / interpretation
    created_at  TEXT NOT NULL,
    superseded  INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS decisions (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    area        TEXT NOT NULL,                    -- e.g. core-loop, art, narrative, scope, tech
    title       TEXT NOT NULL,
    decision    TEXT NOT NULL,
    rationale   TEXT NOT NULL,
    alternatives TEXT,
    consequences TEXT,
    status      TEXT NOT NULL DEFAULT 'accepted', -- proposed | accepted | superseded
    supersedes  INTEGER REFERENCES decisions(id),
    source_qids TEXT NOT NULL DEFAULT '[]',       -- JSON list of question ids that led here
    created_at  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS open_items (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    text        TEXT NOT NULL,
    blocked_on  TEXT,
    status      TEXT NOT NULL DEFAULT 'open',     -- open | resolved | dropped
    resolved_by INTEGER REFERENCES decisions(id),
    created_at  TEXT NOT NULL,
    resolved_at TEXT
);
CREATE TABLE IF NOT EXISTS contradictions (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    qid_a       TEXT NOT NULL,
    qid_b       TEXT NOT NULL,
    description TEXT NOT NULL,
    status      TEXT NOT NULL DEFAULT 'open',     -- open | resolved
    resolved_by INTEGER REFERENCES decisions(id),
    created_at  TEXT NOT NULL,
    resolved_at TEXT
);
CREATE TABLE IF NOT EXISTS snapshots (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    version     TEXT NOT NULL,
    summary     TEXT NOT NULL,                    -- markdown of the plan at this point
    created_at  TEXT NOT NULL
);
"""


def now() -> str:
    return _dt.datetime.now().isoformat(timespec="seconds")


def connect(path: str) -> sqlite3.Connection:
    con = sqlite3.connect(path)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    return con


def jl(s: str | None) -> list:
    return json.loads(s) if s else []


def split_tags(s: str | None) -> list[str]:
    return [t.strip() for t in (s or "").split(",") if t.strip()]


def current_tags(con: sqlite3.Connection) -> set[str]:
    tags: set[str] = set()
    for row in con.execute("SELECT tags FROM answers WHERE superseded = 0"):
        tags.update(jl(row["tags"]))
    return tags


def answered_qids(con: sqlite3.Connection) -> set[str]:
    return {r["question_id"] for r in con.execute("SELECT DISTINCT question_id FROM answers WHERE superseded = 0")}


def applicable(q: sqlite3.Row, tags: set[str]) -> tuple[bool, str]:
    req = set(jl(q["requires"]))
    req_any = set(jl(q["requires_any"]))
    skip = set(jl(q["skip_if"]))
    if skip & tags:
        return False, f"skipped: has {sorted(skip & tags)}"
    if req and not req <= tags:
        return False, f"waiting on tags {sorted(req - tags)}"
    if req_any and not (req_any & tags):
        return False, f"waiting on any of {sorted(req_any)}"
    return True, "ready"


# ----------------------------------------------------------------------------
# commands
# ----------------------------------------------------------------------------

def cmd_init(a, con):
    con.executescript(SCHEMA)
    sid = con.execute("INSERT INTO sessions (started_at, notes) VALUES (?, ?)", (now(), a.notes)).lastrowid
    con.commit()
    print(f"initialized {a.db}; session {sid} started")


def cmd_session(a, con):
    if a.close:
        con.execute("UPDATE sessions SET ended_at = ? WHERE ended_at IS NULL", (now(),))
        con.commit()
        print("closed open session(s)")
    else:
        sid = con.execute("INSERT INTO sessions (started_at, notes) VALUES (?, ?)", (now(), a.notes)).lastrowid
        con.commit()
        print(f"session {sid} started")


def cmd_seed(a, con):
    with open(a.file, encoding="utf-8") as fh:
        bank = json.load(fh)
    for i, p in enumerate(bank.get("phases", []), start=1):
        con.execute(
            "INSERT OR REPLACE INTO phases (id, name, goal) VALUES (?, ?, ?)",
            (p.get("id", i), p["name"], p.get("goal")),
        )
    n = 0
    for ord_, q in enumerate(bank["questions"], start=1):
        con.execute(
            """INSERT OR REPLACE INTO questions
               (id, phase, topic, ord, text, why, kind, requires, requires_any, skip_if, followups, parent_id, created_at, source)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (
                q["id"], int(q["phase"]), q.get("topic", "general"), q.get("ord", ord_ * 10), q["text"],
                q.get("why"), q.get("kind", "core"),
                json.dumps(q.get("requires", [])), json.dumps(q.get("requires_any", [])),
                json.dumps(q.get("skip_if", [])), json.dumps(q.get("followups", [])),
                q.get("parent_id"), now(), "bank",
            ),
        )
        n += 1
    con.commit()
    print(f"seeded {n} questions across {len(bank.get('phases', []))} phases")


def cmd_next(a, con):
    tags = current_tags(con)
    done = answered_qids(con)
    sql = "SELECT * FROM questions"
    params: list = []
    if a.phase is not None:
        sql += " WHERE phase = ?"
        params.append(a.phase)
    sql += " ORDER BY phase, ord, id"
    shown = 0
    for q in con.execute(sql, params):
        if q["id"] in done:
            continue
        ok, why = applicable(q, tags)
        if not ok and not a.all:
            continue
        marker = "" if ok else f"   [{why}]"
        print(f"{q['id']:8} P{q['phase']} {q['topic']:<14} {q['text']}{marker}")
        if a.verbose:
            if q["why"]:
                print(textwrap.indent(f"why: {q['why']}", " " * 10))
            fu = jl(q["followups"])
            if fu:
                print(textwrap.indent("follow-ups: " + " | ".join(fu), " " * 10))
        shown += 1
        if shown >= a.n:
            break
    if shown == 0:
        print("no applicable unanswered questions" + (f" in phase {a.phase}" if a.phase is not None else ""))


def cmd_answer(a, con):
    q = con.execute("SELECT * FROM questions WHERE id = ?", (a.qid,)).fetchone()
    if q is None:
        sys.exit(f"unknown question id {a.qid!r}; use add-question first")
    sid = con.execute("SELECT id FROM sessions WHERE ended_at IS NULL ORDER BY id DESC LIMIT 1").fetchone()
    if a.revise:
        con.execute("UPDATE answers SET superseded = 1 WHERE question_id = ?", (a.qid,))
    text = a.text
    if text == "-":
        text = sys.stdin.read().strip()
    aid = con.execute(
        """INSERT INTO answers (question_id, session_id, asked_text, answer, confidence, tags, note, created_at)
           VALUES (?,?,?,?,?,?,?,?)""",
        (a.qid, sid["id"] if sid else None, a.asked or q["text"], text, a.confidence,
         json.dumps(split_tags(a.tags)), a.note, now()),
    ).lastrowid
    con.commit()
    print(f"answer #{aid} recorded for {a.qid}" + (f" (tags: {a.tags})" if a.tags else ""))


def cmd_add_question(a, con):
    ord_ = a.ord
    if ord_ is None and a.after:
        prev = con.execute("SELECT ord FROM questions WHERE id = ?", (a.after,)).fetchone()
        ord_ = (prev["ord"] + 1) if prev else 0
    con.execute(
        """INSERT INTO questions (id, phase, topic, ord, text, why, kind, requires, requires_any, skip_if, followups, parent_id, created_at, source)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (a.id, a.phase, a.topic, ord_ or 0, a.text, a.why, a.kind,
         json.dumps(split_tags(a.requires)), json.dumps(split_tags(a.requires_any)),
         json.dumps(split_tags(a.skip_if)), "[]", a.after, now(), "dynamic"),
    )
    con.commit()
    print(f"added question {a.id}")


def cmd_show(a, con):
    q = con.execute("SELECT * FROM questions WHERE id = ?", (a.qid,)).fetchone()
    if q is None:
        sys.exit(f"unknown question id {a.qid!r}")
    print(f"{q['id']}  phase {q['phase']}  topic {q['topic']}  kind {q['kind']}  source {q['source']}")
    print(f"  Q: {q['text']}")
    if q["why"]:
        print(f"  why: {q['why']}")
    for key in ("requires", "requires_any", "skip_if", "followups"):
        v = jl(q[key])
        if v:
            print(f"  {key}: {v}")
    for r in con.execute("SELECT * FROM answers WHERE question_id = ? ORDER BY id", (a.qid,)):
        flag = " (superseded)" if r["superseded"] else ""
        print(f"  A#{r['id']} [{r['confidence']}] {r['created_at']}{flag}: {r['answer']}")
        if jl(r["tags"]):
            print(f"      tags: {jl(r['tags'])}")
        if r["note"]:
            print(f"      note: {r['note']}")


def cmd_decide(a, con):
    if a.supersedes:
        con.execute("UPDATE decisions SET status = 'superseded' WHERE id = ?", (a.supersedes,))
    did = con.execute(
        """INSERT INTO decisions (area, title, decision, rationale, alternatives, consequences, status, supersedes, source_qids, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?)""",
        (a.area, a.title, a.decision, a.rationale, a.alternatives, a.consequences, a.status,
         a.supersedes, json.dumps(split_tags(a.from_qids)), now()),
    ).lastrowid
    con.commit()
    print(f"decision D{did} recorded: {a.title}")


def cmd_open(a, con):
    oid = con.execute(
        "INSERT INTO open_items (text, blocked_on, created_at) VALUES (?,?,?)", (a.text, a.blocked_on, now())
    ).lastrowid
    con.commit()
    print(f"open item O{oid} recorded")


def cmd_resolve(a, con):
    status = "dropped" if a.drop else "resolved"
    con.execute(
        "UPDATE open_items SET status = ?, resolved_by = ?, resolved_at = ? WHERE id = ?",
        (status, a.decision, now(), a.oid),
    )
    con.commit()
    print(f"open item O{a.oid} {status}")


def cmd_contradiction(a, con):
    cid = con.execute(
        "INSERT INTO contradictions (qid_a, qid_b, description, created_at) VALUES (?,?,?,?)",
        (a.a, a.b, a.desc, now()),
    ).lastrowid
    con.commit()
    print(f"contradiction C{cid} recorded between {a.a} and {a.b}")


def cmd_resolve_contradiction(a, con):
    con.execute(
        "UPDATE contradictions SET status = 'resolved', resolved_by = ?, resolved_at = ? WHERE id = ?",
        (a.decision, now(), a.cid),
    )
    con.commit()
    print(f"contradiction C{a.cid} resolved")


def cmd_snapshot(a, con):
    with open(a.file, encoding="utf-8") as fh:
        summary = fh.read()
    sid = con.execute(
        "INSERT INTO snapshots (version, summary, created_at) VALUES (?,?,?)", (a.version, summary, now())
    ).lastrowid
    con.commit()
    print(f"snapshot S{sid} ({a.version}) stored, {len(summary)} chars")


def cmd_tags(a, con):
    for t in sorted(current_tags(con)):
        print(t)


def cmd_status(a, con):
    tags = current_tags(con)
    done = answered_qids(con)
    print("phase  name                          answered  ready  waiting  skipped")
    for p in con.execute("SELECT * FROM phases ORDER BY id"):
        qs = con.execute("SELECT * FROM questions WHERE phase = ?", (p["id"],)).fetchall()
        ans = sum(1 for q in qs if q["id"] in done)
        ready = waiting = skipped = 0
        for q in qs:
            if q["id"] in done:
                continue
            ok, why = applicable(q, tags)
            if ok:
                ready += 1
            elif why.startswith("skipped"):
                skipped += 1
            else:
                waiting += 1
        print(f"  {p['id']:<4} {p['name']:<30} {ans:>7}  {ready:>5}  {waiting:>7}  {skipped:>7}")
    n_q = con.execute("SELECT COUNT(*) FROM questions").fetchone()[0]
    n_dyn = con.execute("SELECT COUNT(*) FROM questions WHERE source = 'dynamic'").fetchone()[0]
    n_d = con.execute("SELECT COUNT(*) FROM decisions WHERE status != 'superseded'").fetchone()[0]
    n_o = con.execute("SELECT COUNT(*) FROM open_items WHERE status = 'open'").fetchone()[0]
    n_c = con.execute("SELECT COUNT(*) FROM contradictions WHERE status = 'open'").fetchone()[0]
    n_s = con.execute("SELECT COUNT(*) FROM snapshots").fetchone()[0]
    print(f"\nquestions: {n_q} ({n_dyn} dynamic)  answered: {len(done)}  decisions: {n_d}  "
          f"open items: {n_o}  open contradictions: {n_c}  snapshots: {n_s}")
    print(f"tags: {', '.join(sorted(tags)) or '(none)'}")


def cmd_export(a, con):
    os.makedirs(a.out, exist_ok=True)
    # answers.md
    lines = ["# Interview transcript (current answers)\n"]
    for p in con.execute("SELECT * FROM phases ORDER BY id"):
        lines.append(f"\n## Phase {p['id']}: {p['name']}\n")
        if p["goal"]:
            lines.append(f"_{p['goal']}_\n")
        rows = con.execute(
            """SELECT q.id, q.topic, q.text, a.answer, a.confidence, a.tags, a.note, a.asked_text
               FROM questions q JOIN answers a ON a.question_id = q.id
               WHERE q.phase = ? AND a.superseded = 0 ORDER BY q.ord, q.id, a.id""",
            (p["id"],),
        ).fetchall()
        for r in rows:
            lines.append(f"\n### {r['id']} ({r['topic']})\n")
            lines.append(f"**Q:** {r['asked_text'] or r['text']}\n")
            lines.append(f"**A** _(confidence: {r['confidence']})_: {r['answer']}\n")
            if jl(r["tags"]):
                lines.append(f"Tags: `{'`, `'.join(jl(r['tags']))}`\n")
            if r["note"]:
                lines.append(f"> Interviewer note: {r['note']}\n")
    _write(os.path.join(a.out, "answers.md"), "\n".join(lines))

    # decisions.md
    lines = ["# Decision log\n"]
    for d in con.execute("SELECT * FROM decisions ORDER BY id"):
        lines.append(f"\n## D{d['id']}: {d['title']}  ({d['status']})\n")
        lines.append(f"- **Area:** {d['area']}")
        lines.append(f"- **Date:** {d['created_at']}")
        if jl(d["source_qids"]):
            lines.append(f"- **From questions:** {', '.join(jl(d['source_qids']))}")
        if d["supersedes"]:
            lines.append(f"- **Supersedes:** D{d['supersedes']}")
        lines.append(f"\n**Decision:** {d['decision']}\n")
        lines.append(f"**Rationale:** {d['rationale']}\n")
        if d["alternatives"]:
            lines.append(f"**Alternatives considered:** {d['alternatives']}\n")
        if d["consequences"]:
            lines.append(f"**Consequences:** {d['consequences']}\n")
    _write(os.path.join(a.out, "decisions.md"), "\n".join(lines))

    # open-items.md
    lines = ["# Open questions and contradictions\n", "\n## Open items\n"]
    for o in con.execute("SELECT * FROM open_items ORDER BY id"):
        mark = "[ ]" if o["status"] == "open" else "[x]"
        extra = f" (blocked on: {o['blocked_on']})" if o["blocked_on"] else ""
        res = f" -> D{o['resolved_by']}" if o["resolved_by"] else ""
        lines.append(f"- {mark} O{o['id']}: {o['text']}{extra}{res}")
    lines.append("\n## Contradictions\n")
    for c in con.execute("SELECT * FROM contradictions ORDER BY id"):
        mark = "[ ]" if c["status"] == "open" else "[x]"
        res = f" -> D{c['resolved_by']}" if c["resolved_by"] else ""
        lines.append(f"- {mark} C{c['id']}: {c['qid_a']} vs {c['qid_b']}: {c['description']}{res}")
    _write(os.path.join(a.out, "open-items.md"), "\n".join(lines))

    # snapshots
    for s in con.execute("SELECT * FROM snapshots ORDER BY id"):
        _write(os.path.join(a.out, f"plan-{s['version']}.md"), s["summary"])

    # raw json
    dump = {}
    for table in ("sessions", "phases", "questions", "answers", "decisions", "open_items", "contradictions", "snapshots"):
        dump[table] = [dict(r) for r in con.execute(f"SELECT * FROM {table} ORDER BY rowid")]
    _write(os.path.join(a.out, "interview-dump.json"), json.dumps(dump, indent=2))
    print(f"exported to {a.out}")


def _write(path: str, content: str) -> None:
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(content.rstrip() + "\n")


# ----------------------------------------------------------------------------
# argparse
# ----------------------------------------------------------------------------

def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--db", default=os.path.normpath(DEFAULT_DB), help="path to sqlite db (default: planning/interview/interview.db)")
    sub = p.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("init", help="create the database and start a session")
    s.add_argument("--notes")
    s.set_defaults(fn=cmd_init)

    s = sub.add_parser("session", help="start a new session or close the open one")
    s.add_argument("--close", action="store_true")
    s.add_argument("--notes")
    s.set_defaults(fn=cmd_session)

    s = sub.add_parser("seed", help="load a question bank json file")
    s.add_argument("file")
    s.set_defaults(fn=cmd_seed)

    s = sub.add_parser("next", help="list the next applicable unanswered questions")
    s.add_argument("--phase", type=int)
    s.add_argument("-n", type=int, default=5)
    s.add_argument("--all", action="store_true", help="include questions whose conditions are not yet met")
    s.add_argument("-v", "--verbose", action="store_true")
    s.set_defaults(fn=cmd_next)

    s = sub.add_parser("answer", help="record an answer ('-' reads answer text from stdin)")
    s.add_argument("qid")
    s.add_argument("text")
    s.add_argument("--tags", help="comma-separated tags this answer establishes, e.g. genre:roguelike,team:solo")
    s.add_argument("--confidence", choices=["low", "medium", "high"], default="medium")
    s.add_argument("--asked", help="the question as actually phrased, if reworded")
    s.add_argument("--note", help="interviewer interpretation or context")
    s.add_argument("--revise", action="store_true", help="supersede earlier answers to this question")
    s.set_defaults(fn=cmd_answer)

    s = sub.add_parser("add-question", help="add a dynamic follow-up question")
    s.add_argument("--id", required=True)
    s.add_argument("--phase", type=int, required=True)
    s.add_argument("--topic", required=True)
    s.add_argument("--text", required=True)
    s.add_argument("--why")
    s.add_argument("--kind", default="followup", choices=["core", "branch", "followup"])
    s.add_argument("--requires")
    s.add_argument("--requires-any", dest="requires_any")
    s.add_argument("--skip-if", dest="skip_if")
    s.add_argument("--after", help="question id to insert after")
    s.add_argument("--ord", type=int)
    s.set_defaults(fn=cmd_add_question)

    s = sub.add_parser("show", help="show a question and its answer history")
    s.add_argument("qid")
    s.set_defaults(fn=cmd_show)

    s = sub.add_parser("decide", help="record a decision with rationale")
    s.add_argument("--area", required=True)
    s.add_argument("--title", required=True)
    s.add_argument("--decision", required=True)
    s.add_argument("--rationale", required=True)
    s.add_argument("--alternatives")
    s.add_argument("--consequences")
    s.add_argument("--status", default="accepted", choices=["proposed", "accepted"])
    s.add_argument("--supersedes", type=int)
    s.add_argument("--from", dest="from_qids", help="comma-separated question ids that led to this decision")
    s.set_defaults(fn=cmd_decide)

    s = sub.add_parser("open", help="record an open item to revisit")
    s.add_argument("text")
    s.add_argument("--blocked-on", dest="blocked_on")
    s.set_defaults(fn=cmd_open)

    s = sub.add_parser("resolve", help="resolve or drop an open item")
    s.add_argument("oid", type=int)
    s.add_argument("--decision", type=int)
    s.add_argument("--drop", action="store_true")
    s.set_defaults(fn=cmd_resolve)

    s = sub.add_parser("contradiction", help="flag two answers that conflict")
    s.add_argument("--a", required=True)
    s.add_argument("--b", required=True)
    s.add_argument("--desc", required=True)
    s.set_defaults(fn=cmd_contradiction)

    s = sub.add_parser("resolve-contradiction", help="mark a contradiction resolved by a decision")
    s.add_argument("cid", type=int)
    s.add_argument("--decision", type=int, required=True)
    s.set_defaults(fn=cmd_resolve_contradiction)

    s = sub.add_parser("snapshot", help="store a markdown snapshot of the current plan")
    s.add_argument("--version", required=True)
    s.add_argument("--file", required=True)
    s.set_defaults(fn=cmd_snapshot)

    s = sub.add_parser("tags", help="list all tags established so far")
    s.set_defaults(fn=cmd_tags)

    s = sub.add_parser("status", help="progress summary")
    s.set_defaults(fn=cmd_status)

    s = sub.add_parser("export", help="write markdown + json exports")
    s.add_argument("--out", default=os.path.normpath(os.path.join(os.path.dirname(DEFAULT_DB), "export")))
    s.set_defaults(fn=cmd_export)
    return p


def main(argv: list[str] | None = None) -> None:
    a = build_parser().parse_args(argv)
    if a.cmd != "init" and not os.path.exists(a.db):
        sys.exit(f"database {a.db} not found; run `init` first")
    con = connect(a.db)
    con.executescript(SCHEMA)
    a.fn(a, con)
    con.close()


if __name__ == "__main__":
    main()
