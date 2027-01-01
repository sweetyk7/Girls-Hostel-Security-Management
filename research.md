# Research

**My person:** Laxmi Maam, warden of the girls' hostel, Inderprastha Engineering College

## The problem

1. Students need the warden's signature before going on leave.
2. She sometimes goes out without telling anyone, most recently on [date].
3. Students then have to find someone else to sign, or wait.
4. About [count from the register] students go on leave each day.
5. Nobody has looked at which hours students actually come, so she cannot plan around them.

Related: repair workers come into the girls' hostel with no advance notice to the floor.

## Two existing solutions, and why they may not fit

- **FretBox** (https://fretbox.in): hostel management software with leave requests, warden
  decisions and a gate view. Its site says a Starter plan is free up to 2,000 students.
  Possible misfit: it covers rooms, mess and payments too, far more than this problem needs.
  What Maam says: [ask her]
- **RKU GatePass** (https://gatepass.rku.ac.in/): an app to apply for hostel leave and track
  it. Possible misfit: it is presented as RKU's own app, and does not address when the warden
  should be available. What Maam says: [ask her]

## Two sources

1. Fingerprint-Based Hostel Outpass Management System, IRE Journals, November 2026
   https://www.irejournals.com/formatedpaper/1724494.pdf
   - Paper outpasses can be forged or reused, stall when the warden is away, and show no live view of who is out.
   - It proposes a fingerprint kiosk (Raspberry Pi) that logs exit and return and flags late entry on a warden dashboard.
   - Its tests were staged; limits it names include queues at one sensor, repeat scans and no parent alerts.
2. Amrita hostel gate pass guidelines
   https://www.amrita.edu/campus/coimbatore/gate-pass-management-system
   - Hostel residents need the warden's permission, through the campus system, before leaving campus.
   - On working days the Class Advisor recommends and the warden sanctions; on holidays the warden can sanction directly.
   - Residents apply online with out and in times, can track or cancel, and apply early for longer trips.

These notes were drafted with AI from the pages above. [Read both sources and rewrite
the notes in your own words before submitting.]
