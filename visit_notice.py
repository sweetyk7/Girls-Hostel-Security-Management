"""Repair-visit notice for the hostel.

Reads visits.csv (the warden or guard adds a row as soon as a visit is fixed)
and prints a notice, floor by floor, to paste in the hostel WhatsApp group.

Run:  python visit_notice.py
      python visit_notice.py visits.csv 2027-01-05   (pretend today is this date)
"""
import csv
import sys
from datetime import date, datetime

MIN_NOTICE_DAYS = 1     # fewer days of notice than this is marked SHORT NOTICE
COLUMNS = ["visit_date", "from_time", "to_time", "floor", "room",
           "work", "entered_on", "status"]


def check_row(row):
    if None in row or None in row.values():
        raise ValueError("wrong number of columns")
    row = {k: v.strip() for k, v in row.items()}
    try:
        visit = datetime.strptime(row["visit_date"], "%Y-%m-%d").date()
        entered = datetime.strptime(row["entered_on"], "%Y-%m-%d").date()
    except ValueError:
        raise ValueError("visit_date and entered_on must be YYYY-MM-DD")
    try:
        start = datetime.strptime(row["from_time"], "%H:%M").time()
        end = datetime.strptime(row["to_time"], "%H:%M").time()
    except ValueError:
        raise ValueError("from_time and to_time must be HH:MM (24-hour)")
    if end <= start:
        raise ValueError("to_time must be after from_time")
    if entered > visit:
        raise ValueError("entered_on is after the visit")
    if not row["floor"] or not row["work"]:
        raise ValueError("floor and work cannot be empty")
    if row["status"].lower() not in ("planned", "cancelled"):
        raise ValueError("status must be planned or cancelled")
    return {**row, "visit": visit, "start": start, "end": end,
            "notice": (visit - entered).days,
            "cancelled": row["status"].lower() == "cancelled"}


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else "visits.csv"
    try:
        today = date.fromisoformat(sys.argv[2]) if len(sys.argv) > 2 else date.today()
    except ValueError:
        sys.exit("The date must be YYYY-MM-DD")

    visits = []
    try:
        with open(path, newline="", encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            missing = [c for c in COLUMNS if c not in (reader.fieldnames or [])]
            if missing:
                sys.exit(f"{path}: missing column(s): {', '.join(missing)}")
            for row in reader:
                try:
                    visits.append(check_row(row))
                except ValueError as e:
                    # A skipped visit is a safety gap, so say it loudly.
                    print(f"NOT IN NOTICE, fix line {reader.line_num}: {e}")
    except FileNotFoundError:
        sys.exit(f"{path} not found")

    coming = sorted((v for v in visits if v["visit"] >= today),
                    key=lambda v: (v["visit"], v["start"], v["floor"]))
    if not coming:
        print("No upcoming repair visits are entered.")
        return

    print("\nREPAIR VISITS IN THE HOSTEL")
    for v in coming:
        room = f", room {v['room']}" if v["room"] else ""
        mark = ""
        if v["cancelled"]:
            mark = "  [CANCELLED]"
        elif v["notice"] < MIN_NOTICE_DAYS:
            mark = "  [SHORT NOTICE]"
        print(f"  {v['visit']:%a %d %b}, {v['start']:%H:%M}-{v['end']:%H:%M}: "
              f"floor {v['floor']}{room} - {v['work']}{mark}")
    print("Anyone on a floor or at a time not listed here: tell the guard.")


if __name__ == "__main__":
    main()
