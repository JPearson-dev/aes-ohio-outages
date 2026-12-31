#!/usr/bin/env python3
"""
Historical incident database builder.

Requires Python 3.10+ (see requirements-history.txt: git-history>=0.7 needs
it - earlier 0.6.1 only found files at the repo root and silently produced
an empty db for a nested path like current/incidents.json).

Wraps git-history (https://github.com/simonw/git-history) to turn the `data`
branch's commit-by-commit snapshots of current/incidents.json into a SQLite
db with one row per distinct state an incident has taken on, rather than one
row per poll. Runs with --full-versions so every item_version row carries a
complete set of column values (not just the ones that changed), which the
presence enrichment below and the by-size chart both rely on.

git-history's schema only ever records value *changes* - it never records
that an id disappeared from the tracked file (resolved incidents just stop
getting new item_version rows, indistinguishable from "unchanged"). Since
"which incidents were active at time T" needs that fact, this script adds
its own enrichment pass after git-history runs: it walks any commits not yet
processed (tracked via a cursor stored in the db itself), reads the actual
current/incidents.json content at each one directly from git, and maintains
`_first_seen_commit`/`_last_seen_commit` columns on `item`, plus an `absence`
table for the few that leave the file and come back. That keeps the db
self-sufficient - anything that needs "was this incident active, and what
size, as of commit C" can answer it from the db alone, without re-parsing
JSON at query time.

A second pass adds `commits.source_at`: when AES Ohio says the snapshot is
from, as opposed to `commit_at`, when we happened to fetch it. A third adds
`feed_update`, with every update including those that changed nothing. A
fourth adds `probable_merge`, a guess at which incidents were replaced by a
larger one. A fifth adds `pinned_location`, where to show each incident without
the constant small shifts in its reported location.
"""

import argparse
import json
import math
import sqlite3
import subprocess
import sys
from collections import defaultdict
from collections.abc import Iterator
from datetime import datetime, timedelta
from pathlib import Path

import git_history.cli as ghcli

REPO_ROOT = Path(__file__).resolve().parents[3]
DEFAULT_REPO = REPO_ROOT / "ingest" / ".data-branch"
DEFAULT_DB = REPO_ROOT / "ingest" / "history.db"

# For probable_merge. How these were chosen, and how often they're wrong, is in
# docs/incident-links.md.
MERGE_MAX_KM = 1
# Updates come every 15 minutes. Any further apart and there's one missing.
MERGE_MAX_UPDATE_GAP = timedelta(minutes=25)

FEET_PER_DEGREE = 364_567
# For pinned_location. AES's routine shifts all lie along one diagonal, never
# span more than about 2,310 ft of it, and stray under 2 ft to either side. The
# smallest known real move strays 30 ft. See quirk #9 in docs/schema.md.
SHIFT_MAX_FEET = 2_330
SHIFT_MAX_SIDEWAYS_FEET = 10
# How far east a routine shift goes for each foot north.
SHIFT_EAST_PER_NORTH = 1.0184

_original_get_versions_and_hashes = ghcli.get_versions_and_hashes


def _reconstruct_versions_and_hashes(db, namespace):
    # --full-versions never writes _item_full_hash (see comment on
    # _patched_get_versions_and_hashes below), so rebuild each item's latest
    # hash from its own stored row instead of a column that was never
    # written. Every item_version row is a complete snapshot under
    # --full-versions, so hashing its own (non-bookkeeping) columns is exactly
    # what git-history would have hashed live for an unchanged item - our
    # incidents data is flat primitives only, so jsonify_all (applied before
    # storage) is a no-op and the stored row matches the original item
    # verbatim. If a future field is ever a list/dict, the only consequence
    # is one spurious extra version recorded the next time that item's row
    # changes, not a crash or data loss.
    version_table = f"{namespace}_version"
    ignore_columns = {"_id", "_item", "_version", "_commit"}
    item_id_to_version = {}
    item_id_to_last_full_hash = {}
    rows = db.query(
        "select {namespace}._item_id as _item_id_value, {version_table}.* "
        "from {version_table} join {namespace} on {version_table}._item = {namespace}._id "
        "order by {namespace}._item_id, {version_table}._version".format(
            namespace=namespace, version_table=version_table
        )
    )
    for row in rows:
        item_id = row["_item_id_value"]
        item_id_to_version[item_id] = row["_version"]
        record = {
            key: value
            for key, value in row.items()
            if key not in ignore_columns and key != "_item_id_value"
        }
        item_id_to_last_full_hash[item_id] = ghcli._hash(record)
    return item_id_to_version, item_id_to_last_full_hash


def _patched_get_versions_and_hashes(db, namespace):
    # Upstream git-history bug: with --full-versions, the item_version
    # dict built in `file()` never gets an _item_full_hash key (that's only
    # added in the default, changed-columns-only branch) - but this
    # function, called every time the version table already exists (i.e.
    # every run after the first against a persisted db), unconditionally
    # selects that column and crashes with "no such column:
    # item_version._item_full_hash". Work around it by reconstructing the
    # hash ourselves whenever the column is missing.
    version_table = f"{namespace}_version"
    if db[version_table].exists() and "_item_full_hash" not in {
        column.name for column in db[version_table].columns
    }:
        return _reconstruct_versions_and_hashes(db, namespace)
    return _original_get_versions_and_hashes(db, namespace)


ghcli.get_versions_and_hashes = _patched_get_versions_and_hashes


def read_at_commits(repo: Path, commit_hashes: list[str], path: str) -> Iterator[bytes | None]:
    """The content of a file at each commit, in order, or None where it doesn't exist.

    Uses one git process per few hundred commits, since a backfill covers
    thousands and starting one for each would take minutes.
    """
    batch_size = 500
    for start in range(0, len(commit_hashes), batch_size):
        batch = commit_hashes[start : start + batch_size]
        output = subprocess.run(
            ["git", "-C", str(repo), "cat-file", "--batch"],
            input="".join(f"{commit_hash}:{path}\n" for commit_hash in batch).encode(),
            capture_output=True,
            check=True,
        ).stdout
        position = 0
        for _ in batch:
            # "<object> <type> <size>\n<content>\n", or "<name> missing\n".
            header_end = output.index(b"\n", position)
            header = output[position:header_end].split()
            position = header_end + 1
            if header[-1] == b"missing":
                yield None
                continue
            size = int(header[-1])
            yield output[position : position + size]
            position += size + 1


def enrich_presence(db_path: Path, repo: Path, filepath: str, id_column: str) -> None:
    """Record when each item was in the tracked file.

    Its first and last commits go on `item`. Commits in between that it was
    missing from go in `absence`, as inclusive ranges, once it comes back.
    """
    conn = sqlite3.connect(db_path)
    try:
        cols = {row[1] for row in conn.execute("PRAGMA table_info(item)")}
        if "_first_seen_commit" not in cols:
            conn.execute("ALTER TABLE item ADD COLUMN _first_seen_commit INTEGER")
        if "_last_seen_commit" not in cols:
            conn.execute("ALTER TABLE item ADD COLUMN _last_seen_commit INTEGER")

        conn.execute(
            "CREATE TABLE IF NOT EXISTS _presence_cursor "
            "(id INTEGER PRIMARY KEY CHECK (id = 1), last_commit INTEGER NOT NULL)"
        )
        conn.execute("INSERT OR IGNORE INTO _presence_cursor (id, last_commit) VALUES (1, 0)")

        # Dbs from before this table (CI caches them) need every commit walked
        # again to fill it in.
        if not conn.execute("SELECT 1 FROM sqlite_master WHERE name = 'absence'").fetchone():
            conn.execute(
                "CREATE TABLE absence (_item INTEGER REFERENCES item(_id), _from_commit INTEGER, "
                "_to_commit INTEGER, PRIMARY KEY (_item, _from_commit))"
            )
            conn.execute("UPDATE item SET _last_seen_commit = NULL")
            conn.execute("UPDATE _presence_cursor SET last_commit = 0")

        conn.execute(
            "UPDATE item SET _first_seen_commit = "
            "(SELECT MIN(_commit) FROM item_version WHERE item_version._item = item._id) "
            "WHERE _first_seen_commit IS NULL"
        )

        (last_processed,) = conn.execute("SELECT last_commit FROM _presence_cursor").fetchone()
        new_commits = conn.execute(
            "SELECT id, hash FROM commits WHERE id > ? ORDER BY id", (last_processed,)
        ).fetchall()

        items = {}
        last_seen = {}
        for item, item_id, seen in conn.execute(
            f"SELECT _id, {id_column}, _last_seen_commit FROM item"
        ):
            items[item_id] = item
            last_seen[item_id] = seen

        # The commit before each one, to tell whether an item was in it.
        previous = last_processed
        updated = set()
        absences = []
        contents = read_at_commits(repo, [commit_hash for _, commit_hash in new_commits], filepath)
        for (commit_id, _), content in zip(new_commits, contents):
            # The tracked file may not exist yet at very early commits.
            for item_id in {row[id_column] for row in json.loads(content or b"[]")}:
                seen = last_seen[item_id]
                if seen is not None and seen < previous:
                    absences.append((items[item_id], seen + 1, previous))
                last_seen[item_id] = commit_id
                updated.add(item_id)
            previous = commit_id

        conn.executemany(
            "INSERT INTO absence (_item, _from_commit, _to_commit) VALUES (?, ?, ?)", absences
        )
        conn.executemany(
            "UPDATE item SET _last_seen_commit = ? WHERE _id = ?",
            [(last_seen[item_id], items[item_id]) for item_id in updated],
        )
        conn.execute("UPDATE _presence_cursor SET last_commit = ?", (previous,))
        conn.commit()
    finally:
        conn.close()


def enrich_source_times(db_path: Path, repo: Path, status_path: str) -> None:
    """Fill in commits.source_at from the status file committed with each snapshot.

    The value is the feed's own naive Eastern time ("2026-09-05T20:35:32"),
    like the other upstream times in the db. Only rows without one are read,
    so this is incremental, and also backfills dbs from before the column.
    """
    conn = sqlite3.connect(db_path)
    try:
        if "source_at" not in {row[1] for row in conn.execute("PRAGMA table_info(commits)")}:
            conn.execute("ALTER TABLE commits ADD COLUMN source_at TEXT")
        pending = conn.execute("SELECT id, hash FROM commits WHERE source_at IS NULL").fetchall()

        contents = read_at_commits(repo, [commit_hash for _, commit_hash in pending], status_path)
        updates = []
        for (commit_id, _), content in zip(pending, contents):
            source_at = json.loads(content).get("updated_at") if content else None
            if source_at:
                updates.append((source_at, commit_id))
        conn.executemany("UPDATE commits SET source_at = ? WHERE id = ?", updates)
        conn.commit()
        if len(updates) < len(pending):
            print(
                f"Warning: no source time for {len(pending) - len(updates)} commit(s)",
                file=sys.stderr,
            )
    finally:
        conn.close()


def record_updates(db_path: Path, repo: Path, branch: str, status_path: str) -> None:
    """Fill `feed_update` with a row for every update fetched, changed or not.

    git-history only records commits that changed the tracked file, which
    leaves out most updates while there are no incidents. Each row points at
    the commit whose incidents were still current then. Refilled every time,
    since even years of updates take a second or two.
    """
    conn = sqlite3.connect(db_path)
    try:
        log = subprocess.run(
            ["git", "-C", str(repo), "log", "--reverse", "--format=%H %cI", branch],
            capture_output=True,
            text=True,
            check=True,
        ).stdout
        fetches = [line.split() for line in log.splitlines()]
        commit_ids = dict(conn.execute("SELECT hash, id FROM commits"))
        rows = []
        current = None
        previous_source_at = None
        contents = read_at_commits(repo, [commit_hash for commit_hash, _ in fetches], status_path)
        for (commit_hash, commit_at), content in zip(fetches, contents):
            changed = commit_hash in commit_ids
            current = commit_ids.get(commit_hash, current)
            source_at = json.loads(content).get("updated_at") if content else None
            # Fetching the same update twice isn't another update.
            if current and source_at and (changed or source_at != previous_source_at):
                rows.append((current, source_at, commit_at))
                previous_source_at = source_at
        conn.execute("DROP TABLE IF EXISTS feed_update")
        conn.execute(
            "CREATE TABLE feed_update (id INTEGER PRIMARY KEY, "
            "_commit INTEGER REFERENCES commits(id), source_at TEXT, commit_at TEXT)"
        )
        conn.executemany(
            "INSERT INTO feed_update (_commit, source_at, commit_at) VALUES (?, ?, ?)", rows
        )
        conn.commit()
    finally:
        conn.close()


def record_probable_merges(db_path: Path) -> None:
    """Fill `probable_merge` with incidents that a larger one seems to replace.

    The feed never links incidents, so this is inferred: one leaves for good in
    the same update that a larger one appears close by, with a start no later
    than its own. An incident can match more than one. Refilled every time,
    since an incident that comes back wasn't merged after all.
    """
    conn = sqlite3.connect(db_path)
    try:
        # When each commit's incidents were first and last current.
        spans = conn.execute(
            "SELECT _commit, MIN(source_at), MAX(source_at) FROM feed_update "
            "GROUP BY _commit ORDER BY _commit"
        ).fetchall()
        next_commit = {
            before: after
            for (before, _, ended), (after, began, _) in zip(spans, spans[1:])
            if datetime.fromisoformat(began) - datetime.fromisoformat(ended) <= MERGE_MAX_UPDATE_GAP
        }
        arrivals = defaultdict(list)
        for commit, *values in conn.execute(
            """
            SELECT i._first_seen_commit, i._id, v.lat, v.lng, v.customers_affected, v.outage_time
            FROM item i
            JOIN item_version v ON v._item = i._id AND v._commit = i._first_seen_commit
            """
        ):
            arrivals[commit].append(values)

        merges = []
        # An item's own columns are its latest values.
        for last_seen, old, lat, lng, customers, start in conn.execute(
            "SELECT _last_seen_commit, _id, lat, lng, customers_affected, outage_time FROM item"
        ).fetchall():
            commit = next_commit.get(last_seen)
            for new, new_lat, new_lng, new_customers, new_start in arrivals.get(commit, ()):
                if not start or not new_start or new_start > start or new_customers <= customers:
                    continue
                # Both near (0, 0) means neither has a real location.
                if abs(lat) < 1 or abs(new_lat) < 1:
                    continue
                north = (new_lat - lat) * 111.2
                east = (new_lng - lng) * 111.2 * math.cos(math.radians(lat))
                if math.hypot(north, east) < MERGE_MAX_KM:
                    merges.append((old, new, commit))
        conn.execute("DROP TABLE IF EXISTS probable_merge")
        conn.execute(
            "CREATE TABLE probable_merge (_from_item INTEGER REFERENCES item(_id), "
            "_into_item INTEGER REFERENCES item(_id), _commit INTEGER REFERENCES commits(id), "
            "PRIMARY KEY (_from_item, _into_item))"
        )
        conn.executemany("INSERT INTO probable_merge VALUES (?, ?, ?)", merges)
        conn.commit()
    finally:
        conn.close()


def was_relocated(old: tuple[float, float], new: tuple[float, float]) -> bool:
    """Whether a change of (lat, lng) is more than AES's routine shifting."""
    lat, lng = old
    new_lat, new_lng = new
    north = (new_lat - lat) * FEET_PER_DEGREE
    east = (new_lng - lng) * FEET_PER_DEGREE * math.cos(math.radians((lat + new_lat) / 2))
    along = math.hypot(1, SHIFT_EAST_PER_NORTH) * north
    sideways = east - SHIFT_EAST_PER_NORTH * north
    return abs(along) > SHIFT_MAX_FEET or abs(sideways) > SHIFT_MAX_SIDEWAYS_FEET


def record_pinned_locations(db_path: Path) -> None:
    """Fill `pinned_location` with where to show each incident, and since when.

    Each incident stays at the first location AES reported until one that its
    routine shifts can't explain. Always a location AES reported, never one
    worked out from several. Refilled every time, which takes under a second.
    """
    conn = sqlite3.connect(db_path)
    try:
        rows = []
        item = pinned = None
        for next_item, commit, lat, lng in conn.execute(
            "SELECT _item, _commit, lat, lng FROM item_version ORDER BY _item, _commit"
        ):
            location = (lat, lng)
            # Near (0, 0) means AES had no location for it.
            missing = abs(lat) < 1
            if next_item != item:
                item, relocated = next_item, False
            elif missing or abs(pinned[0]) < 1:
                # Losing or gaining a location isn't a move.
                if missing and abs(pinned[0]) < 1:
                    continue
                relocated = False
            elif was_relocated(pinned, location):
                relocated = True
            else:
                continue
            pinned = location
            rows.append((item, commit, lat, lng, relocated))
        conn.execute("DROP TABLE IF EXISTS pinned_location")
        conn.execute(
            "CREATE TABLE pinned_location (_item INTEGER REFERENCES item(_id), "
            "_commit INTEGER REFERENCES commits(id), lat REAL, lng REAL, relocated INTEGER, "
            "PRIMARY KEY (_item, _commit)) WITHOUT ROWID"
        )
        conn.executemany("INSERT INTO pinned_location VALUES (?, ?, ?, ?, ?)", rows)
        conn.commit()
    finally:
        conn.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", type=Path, default=DEFAULT_DB, help="Output SQLite file")
    parser.add_argument(
        "--repo", type=Path, default=DEFAULT_REPO, help="Path to the data-branch checkout/worktree"
    )
    parser.add_argument("--branch", default="data", help="Git branch to walk")
    parser.add_argument(
        "--filepath",
        default="current/incidents.json",
        help="File to track, relative to --repo",
    )
    parser.add_argument("--id", dest="id_column", default="id", help="Column to use as item ID")
    args = parser.parse_args()

    repo = args.repo.resolve()
    filepath = repo / args.filepath
    if not filepath.exists():
        sys.exit(f"{filepath} does not exist - is --repo a checkout of the data branch?")

    ghcli.cli.main(
        args=[
            "file",
            str(args.db),
            str(filepath),
            "--repo",
            str(repo),
            "--branch",
            args.branch,
            "--id",
            args.id_column,
            "--full-versions",
            # The upstream feed has occasionally (3 of ~650 commits so far,
            # all one incident) emitted multiple Markers under one
            # INCIDENTID - fetch.py merges those going forward, but already
            # -committed historical commits still have the duplicates baked
            # in. Without this, git-history raises DuplicateIdsException and
            # the whole build aborts.
            "--ignore-duplicate-ids",
        ],
        prog_name="git-history",
        standalone_mode=False,
    )

    # git-history exits 0 and writes a db with no `item` table at all if
    # --branch/--filepath don't match any commits - e.g. a typo'd branch
    # name. Catch that here rather than silently producing a useless db.
    conn = sqlite3.connect(args.db)
    row = conn.execute(
        "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='item'"
    ).fetchone()
    item_count = conn.execute("SELECT COUNT(*) FROM item").fetchone()[0] if row[0] else 0
    conn.close()
    if item_count == 0:
        print(
            f"Warning: {args.db} has 0 rows in `item` - check --repo/--branch/--filepath",
            file=sys.stderr,
        )
    else:
        enrich_presence(args.db, repo, args.filepath, args.id_column)
        status_path = str(Path(args.filepath).with_name("status.json"))
        enrich_source_times(args.db, repo, status_path)
        record_updates(args.db, repo, args.branch, status_path)
        record_probable_merges(args.db)
        record_pinned_locations(args.db)

    print(f"Wrote {args.db}")


if __name__ == "__main__":
    main()
