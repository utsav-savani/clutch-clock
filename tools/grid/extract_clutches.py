#!/usr/bin/env python3
"""
Find real pro clutch rounds in the official GRID VALORANT feeds and write a
small excerpt the game's Real Clutch mode reads.

The GRID data is licensed only for building the hackathon project and must
never be committed (see the data repo's LICENSE.md). So this script reads the
data from a local clone OUTSIDE this repo and writes to local-data/, which is
git-ignored. Nothing it writes may be committed.

A clutch here is a round where one player is the last alive on their team,
faces two or more enemies, kills every one of them, and their team wins the
round by elimination.

Usage:
  STL_DATA_DIR=../stl-hackathon-2026-grid-starter python3 -I tools/grid/extract_clutches.py [--team Cloud9] [--max 12]
Needs: pip install zstandard (or Python 3.14+).
"""
import argparse
import csv
import json
import math
import os
import pathlib
import sys

try:
    from compression import zstd as _z  # Python 3.14+

    def open_zst(p):
        return _z.open(p, "rt", encoding="utf-8")
except ImportError:  # pragma: no cover
    import zstandard

    def open_zst(p):
        return zstandard.open(p, "rt", encoding="utf-8")


def ms(iso):
    # 2025-08-29T23:30:33.212Z -> epoch ms (UTC)
    from datetime import datetime

    return int(datetime.fromisoformat(iso.replace("Z", "+00:00")).timestamp() * 1000)


def pos(p):
    g = (p or {}).get("state", {}).get("game", {}) or {}
    q = g.get("position")
    if q and q.get("x") is not None and q.get("y") is not None:
        return float(q["x"]), float(q["y"])
    return None


def weapon_of(actor):
    wk = (actor.get("stateDelta", {}).get("round", {}) or {}).get("weaponKills") or {}
    return next(iter(wk.keys()), "") if isinstance(wk, dict) else ""


def scan_series(path, series_row):
    rounds = []
    cur = None
    team_names = {}
    map_name = ""
    rolled_back = set()
    for line in open_zst(path):
        env = json.loads(line)
        t_ms = ms(env["occurredAt"])
        for e in env["events"]:
            typ = e["type"]
            a, tg = e.get("actor", {}), e.get("target", {})
            if typ == "series-!started-game":
                rolled_back.add(a.get("id") or tg.get("id"))
            if typ == "game-started-round":
                st = a.get("state", {})
                map_name = (st.get("map") or {}).get("name", map_name)
                for tm in st.get("teams", []) or []:
                    if tm.get("id") and tm.get("name"):
                        team_names[tm["id"]] = tm["name"]
                cur = {
                    "game": a.get("id"),
                    "round": (tg.get("state") or {}).get("sequenceNumber"),
                    "map": map_name,
                    "alive": {},  # team id -> set(player ids)
                    "kills": [],
                    "winner": None,
                    "winType": None,
                }
                for tm in st.get("teams", []) or []:
                    cur["alive"][tm.get("id")] = {p.get("id") for p in (tm.get("players") or []) if p.get("id")}
                rounds.append(cur)
            elif cur is None:
                continue
            elif typ == "player-killed-player":
                ka, ta = a.get("state", {}), tg.get("state", {})
                kt, vt = ka.get("teamId"), ta.get("teamId")
                if kt == vt:
                    continue  # team kill: ignore
                cur["kills"].append(
                    {
                        "t": t_ms,
                        "killer": a.get("id"),
                        "killerName": ka.get("name"),
                        "killerTeam": kt,
                        "victim": tg.get("id"),
                        "victimName": ta.get("name"),
                        "victimTeam": vt,
                        "kpos": pos(a),
                        "vpos": pos(tg),
                        "weapon": weapon_of(a),
                    }
                )
                cur["alive"].setdefault(vt, set()).discard(tg.get("id"))
            elif "revived" in typ and tg.get("type") == "player":
                vt = (tg.get("state") or {}).get("teamId")
                cur["alive"].setdefault(vt, set()).add(tg.get("id"))
                cur["kills"].append({"t": t_ms, "revive": tg.get("id"), "team": vt})
            elif typ == "team-won-round":
                cur["winner"] = a.get("id")
                cur["winType"] = ((a.get("stateDelta") or {}).get("round") or {}).get("winType")
                team_names.setdefault(a.get("id"), (a.get("state") or {}).get("name"))

    out = []
    for r in rounds:
        if r["game"] in rolled_back or r["winType"] != "opponentEliminated" or not r["winner"]:
            continue
        teams = list(r["alive"].keys())
        if len(teams) != 2:
            continue
        # Replay the round's kills with full rosters (5 each) to find the moment a team is down to one.
        rosters = {}
        for k in r["kills"]:
            if "revive" in k:
                continue
            rosters.setdefault(k["killerTeam"], set()).add(k["killer"])
            rosters.setdefault(k["victimTeam"], set()).add(k["victim"])
        alive = {tm: 5 for tm in teams}
        dead = {tm: set() for tm in teams}
        clutch = None
        for i, k in enumerate(r["kills"]):
            if "revive" in k:
                if clutch:
                    clutch = None  # a revive muddies the 1vX story: skip the round
                    break
                continue
            vt = k["victimTeam"]
            if vt not in alive:
                continue
            alive[vt] -= 1
            dead[vt].add(k["victim"])
            w = r["winner"]
            if clutch is None and vt == w and alive[w] == 1:
                other = [tm for tm in teams if tm != w][0]
                if alive[other] >= 2:
                    clutch = {"start": k["t"], "startIndex": i, "vs": alive[other], "team": w, "other": other}
        if not clutch:
            continue
        after = [k for k in r["kills"][clutch["startIndex"] + 1 :] if "revive" not in k and k["victimTeam"] == clutch["other"]]
        killers = {k["killer"] for k in after}
        if len(after) != clutch["vs"] or len(killers) != 1:
            continue  # someone else finished a kill, or data is incomplete
        if any(k["kpos"] is None or k["vpos"] is None for k in after):
            continue
        th0 = None
        kills = []
        for k in after:
            dx, dy = k["vpos"][0] - k["kpos"][0], k["vpos"][1] - k["kpos"][1]
            th = math.degrees(math.atan2(dy, dx))
            if th0 is None:
                th0 = th
            rel = (th - th0 + 540) % 360 - 180
            kills.append(
                {
                    "atMs": k["t"] - clutch["start"],
                    "bearingDeg": round(rel, 1),
                    "distanceM": round(math.hypot(dx, dy) / 100, 1),
                    "weapon": k["weapon"],
                    "victim": k["victimName"],
                }
            )
        out.append(
            {
                "id": f"{series_row['series_id']}-{r['game'][:8]}-r{r['round']}",
                "player": after[0]["killerName"],
                "team": team_names.get(clutch["team"], ""),
                "opponent": team_names.get(clutch["other"], ""),
                "event": series_row["event"],
                "stage": series_row["stage"],
                "date": series_row["scheduled_start"][:10],
                "map": r["map"],
                "round": r["round"],
                "vs": clutch["vs"],
                "kills": kills,
            }
        )
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--team", default="Cloud9", help="only series with this team name (exact word)")
    ap.add_argument("--max", type=int, default=12, help="how many rounds to keep (keep it a small excerpt)")
    ap.add_argument("--out", default="local-data/clutches.json")
    ap.add_argument("--any-clutcher", action="store_true", help="also keep clutches made against the team")
    args = ap.parse_args()
    data = pathlib.Path(os.environ.get("STL_DATA_DIR", "../stl-hackathon-2026-grid-starter"))
    rows = list(csv.DictReader(open(data / "val" / "series.csv", newline="", encoding="utf-8")))
    rows = [r for r in rows if args.team in [t.strip().rsplit(" (", 1)[0] for t in r["teams"].split(" vs ")]]
    found = []
    for r in rows:
        f = data / r["file"]
        if not f.exists():
            print(f"skip (not checked out): {f}", file=sys.stderr)
            continue
        found += scan_series(f, r)
    if not args.any_clutcher:
        found = [c for c in found if c["team"] == args.team]
    # Prefer the chosen team's own clutches, then bigger ones, then faster finishes.
    found.sort(key=lambda c: (c["team"] != args.team, -c["vs"], c["kills"][-1]["atMs"]))
    keep = found[: args.max]
    out = pathlib.Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({"source": "GRID official match data via the Sky's The Limit 2026 starter (licensed for this hackathon only; not for redistribution)", "rounds": keep}, indent=1))
    print(f"{len(found)} clutches found, kept {len(keep)} -> {out}")
    for c in keep:
        print(f"  1v{c['vs']} {c['player']} ({c['team']}) vs {c['opponent']} · {c['map']} r{c['round']} · kills at {[k['atMs'] for k in c['kills']]}")


if __name__ == "__main__":
    main()
