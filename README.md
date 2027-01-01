# Warden sign-time helper

Made for Laxmi Maam, warden of the girls' hostel, Inderprastha Engineering College, on [date]. Guards: Saroj and Neetu.

- `sign_time.py` reads `data.csv` and suggests when she should sit for leave signatures.
- `visit_notice.py` reads `visits.csv` and prints a notice of upcoming repair visits.

## Website

Open `index.html` in a browser. It does the same jobs as the two scripts below, with forms
for adding entries and CSV load and download. Entries stay in that browser on that device;
they are not shared between phones unless the backend below is set up.

### Shared backend (Vercel)

`api/data.js` stores both logs in Upstash Redis so staff phones see the same entries. In the
Vercel project, add an Upstash Redis database from Storage, set `HOSTEL_CODE` to a passcode of
12 or more characters, and redeploy. Check the API with `node test_api.js`. The settings are repeated in `index.html`, so change
both places together.

## Run

Needs Python 3.8 or newer, nothing to install.

    python sign_time.py
    python visit_notice.py

## data.csv: one row per student who went for a signature

| Column | Meaning | Example format |
|---|---|---|
| date | day | YYYY-MM-DD |
| asked_at | when the student went to get the signature | HH:MM, 24-hour |
| signed_at | when it was signed, empty if never | HH:MM |
| signed_by | who signed | warden, other or nobody |
| source | where the row came from | register, student or saw |
| note | anything else, no student names | |

## visits.csv: one row per repair visit (not uploaded, for safety)

Columns: visit_date, from_time, to_time, floor, room (can be empty), work, entered_on,
status (planned or cancelled).

## Real output

[paste the output from your real data]

## What it gets wrong

- The register shows only students who got a signature. Those who gave up are missing
  unless I asked them.
- If a row uses the signing time as asked_at, it shows when the warden was there, not when
  students needed her.
- A few days of data cannot show weekends, festivals or exam weeks.
- It does not know the warden's own duties or emergencies.
- The visit notice knows only what someone typed in. It does not check who is at the gate.

## Recording

[link to the 3-minute video]
