# HostelGate

Made for Laxmi Maam, warden of the girls' hostel, Inderprastha Engineering College.
Guards: Saroj and Neetu. Date: [date you submit]. A student demo, not an official college website.

Live site: https://girls-hostel-security-management.vercel.app

## The problem

Students need the warden's signature before leave, and she is not always there. Repair
workers also come into the hostel without notice to the floor. See `research.md`.

## Who can do what

| Role | Can do | How the account is made |
|---|---|---|
| Student | Apply for leave, cancel a waiting request, see status, signature times and repair visits | Sign up, then the warden approves |
| Warden | Approve or reject leave, approve or block students, plan signature times, manage repair visits | Sign up with the staff code |
| Guard | See who may leave today, mark out and returned, add or cancel repair visits | Sign up with the staff code |

## Demo in five steps

1. Sign up as a student (a private window keeps each role signed in separately).
2. Sign up as the warden with the staff code, and approve the student under Students.
3. As the student, apply for leave starting today.
4. As the warden, approve it.
5. Sign up as a guard, mark the student out, then returned.

## Run on your computer

Needs Node 18 or newer. Data is kept in memory and lost on restart. In PowerShell:

    $env:HOSTEL_CODE = "choose-a-local-code"
    node dev.js

Then open http://127.0.0.1:8765. Run the checks with `node test_api.js`.

## Deploy (Vercel)

Import the repository, add a free Upstash Redis database from Storage, set the variable
`HOSTEL_CODE` to the staff code (6 characters or more), and redeploy. The code is never
stored in this repository.

## Python scripts (need Python 3.8 or newer)

    python sign_time.py        reads data.csv, suggests signature times
    python visit_notice.py     reads visits.csv, prints a repair visit notice

The warden's "Signature planner" page does the same calculation as `sign_time.py`, and can
load and download `data.csv`. Change the settings in `sign_time.py` and `rules.js` together.

## data.csv: one row per student who went for a signature

| Column | Meaning | Format |
|---|---|---|
| date | day | YYYY-MM-DD |
| asked_at | when the student went for the signature | HH:MM, 24-hour |
| signed_at | when it was signed, empty if never | HH:MM |
| signed_by | who signed | warden, other or nobody |
| source | where the row came from | register, student or saw |
| note | anything else, no student names | |

## Real output

[Paste the output of `python sign_time.py` after data.csv has at least 20 real rows]

## What it gets wrong

- The register shows only students who got a signature. Those who gave up are missing
  unless someone asks them.
- A few days of data cannot show weekends, festivals or exam weeks.
- It does not know the warden's own duties or emergencies.
- The repair list shows only what staff typed in. It does not check who is at the gate.
- Anyone who learns the staff code can create a warden account. There is no password reset.
- A leave covers whole days; it does not track a return time.

## Recording

[link to the 3-minute video]
