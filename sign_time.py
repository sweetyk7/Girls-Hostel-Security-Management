"""Warden sign-time helper.

Reads data.csv (one row = one student who went for a leave signature) and tells
the warden which hours to sit for signatures and when it is safest to go out.

Run:  python sign_time.py            (reads data.csv)
      python sign_time.py other.csv
"""
import csv
import sys
from datetime import datetime

# ---- Settings you can change ----
SIT_MINUTES = 60        # length of one sitting
SITTINGS = 2            # how many sittings per day
OUT_MINUTES = 120       # how long the warden is usually out
DAY_START = 7 * 60      # 07:00, in minutes from midnight
DAY_END = 21 * 60       # 21:00
STEP = 30               # try a start time every 30 minutes
MIN_ROWS = 20           # fewer good rows than this prints a warning
LONG_WAIT = 30          # a wait longer than this (minutes) counts as "long"

COLUMNS = ["date", "asked_at", "signed_at", "signed_by", "source", "note"]
SIGNERS = ("warden", "other", "nobody")


def to_minutes(text):
    t = datetime.strptime(text.strip(), "%H:%M")
    return t.hour * 60 + t.minute


def clock(minutes):
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


def check_row(row):
    """Return a clean row, or raise ValueError saying what is wrong."""
    if None in row or None in row.values():
        raise ValueError("wrong number of columns")
    try:
        date = datetime.strptime(row["date"].strip(), "%Y-%m-%d").date()
    except ValueError:
        raise ValueError(f"date '{row['date']}' is not YYYY-MM-DD")
    if date > datetime.now().date():
        raise ValueError(f"date {date} is in the future")
    try:
        asked = to_minutes(row["asked_at"])
    except ValueError:
        raise ValueError(f"asked_at '{row['asked_at']}' is not HH:MM (24-hour)")
    if not DAY_START <= asked < DAY_END:
        raise ValueError(f"asked_at {clock(asked)} is outside "
                         f"{clock(DAY_START)}-{clock(DAY_END)}")
    signer = row["signed_by"].strip().lower()
    if signer not in SIGNERS:
        raise ValueError(f"signed_by '{signer}' must be one of {', '.join(SIGNERS)}")
    wait = None
    if row["signed_at"].strip():
        if signer == "nobody":
            raise ValueError("signed_at is filled but signed_by is 'nobody'")
        try:
            wait = to_minutes(row["signed_at"]) - asked
        except ValueError:
            raise ValueError(f"signed_at '{row['signed_at']}' is not HH:MM (24-hour)")
        if wait < 0:
            raise ValueError("signed_at is earlier than asked_at")
    return {"date": date, "asked": asked, "signer": signer, "wait": wait}


def load(path):
    good, bad = [], []
    with open(path, newline="", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        missing = [c for c in COLUMNS if c not in (reader.fieldnames or [])]
        if missing:
            sys.exit(f"{path}: missing column(s): {', '.join(missing)}")
        for row in reader:
            try:
                good.append(check_row(row))
            except ValueError as e:
                bad.append((reader.line_num, str(e)))
    return good, bad


def count_in(times, start, length):
    return sum(start <= t < start + length for t in times)


def best_sittings(times):
    """Pick the busiest slot, remove those students, then pick the next."""
    left, chosen = list(times), []
    for _ in range(SITTINGS):
        if not left:
            break
        starts = range(DAY_START, DAY_END - SIT_MINUTES + 1, STEP)
        free = [s for s in starts
                if all(abs(s - c) >= SIT_MINUTES for c in chosen)]
        if not free:
            break
        start = max(free, key=lambda s: count_in(left, s, SIT_MINUTES))
        if count_in(left, start, SIT_MINUTES) == 0:
            break
        chosen.append(start)
        left = [t for t in left if not start <= t < start + SIT_MINUTES]
    return sorted(chosen), len(times) - len(left)


def quietest_time(times, sittings):
    """Quietest slot to be out that does not overlap a sitting."""
    starts = [s for s in range(DAY_START, DAY_END - OUT_MINUTES + 1, STEP)
              if all(s + OUT_MINUTES <= c or s >= c + SIT_MINUTES for c in sittings)]
    if not starts:
        return None
    # Ties go to the slot nearest the middle of the day.
    middle = (DAY_START + DAY_END - OUT_MINUTES) // 2
    return min(starts, key=lambda s: (count_in(times, s, OUT_MINUTES), abs(s - middle)))


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else "data.csv"
    try:
        rows, bad = load(path)
    except FileNotFoundError:
        sys.exit(f"{path} not found")

    for line, why in bad:
        print(f"Skipped line {line}: {why}")
    if not rows:
        sys.exit("No usable rows yet. Fill data.csv with real entries first.")

    times = [r["asked"] for r in rows]
    total, days = len(rows), len({r["date"] for r in rows})
    print(f"\n{total} requests over {days} day(s), {len(bad)} bad row(s) skipped")
    if total < MIN_ROWS:
        print(f"WARNING: fewer than {MIN_ROWS} rows, treat this as a guess")

    print("\nWhen students come for a signature")
    for h in range(DAY_START, DAY_END, 60):
        n = count_in(times, h, 60)
        if n:
            print(f"  {clock(h)}-{clock(h + 60)}  {'#' * n} {n}")

    missed = [r for r in rows if r["signer"] != "warden"]
    waits = [r["wait"] for r in rows if r["wait"] is not None]
    print(f"\nWarden did not sign: {len(missed)} of {total}")
    if waits:
        print(f"Waited more than {LONG_WAIT} min: "
              f"{sum(w > LONG_WAIT for w in waits)} of {len(waits)} "
              f"(longest {max(waits)} min)")

    sittings, covered = best_sittings(times)
    slots = " and ".join(f"{clock(s)}-{clock(s + SIT_MINUTES)}" for s in sittings)
    print(f"\nSUGGESTION\n  Sit for signatures: {slots}")
    print(f"  This covers {covered} of {total} requests ({100 * covered // total}%)")
    out = quietest_time(times, sittings)
    if out is not None:
        print(f"  Best time to go out: {clock(out)}-{clock(out + OUT_MINUTES)} "
              f"({count_in(times, out, OUT_MINUTES)} of {total} requests came then)")
    print(f"\nNotice for the door / WhatsApp group:\n"
          f"  Leave signature time: {slots}. Please come in this time.")


if __name__ == "__main__":
    main()
