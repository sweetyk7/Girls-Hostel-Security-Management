# Reflection

## What I got wrong at the start

The first website kept entries on each phone. A repair visit added by a guard would never
have reached the warden, so it could not solve the problem. It needed shared data, and that
meant a server, accounts and rules about who may see what.

[What did you believe about the warden's problem that turned out to be wrong?]

## What I would cut

The two Python scripts now repeat what the website does. The signature planner and the leave
requests are also separate records; I would connect them only after seeing real use.

[Your view]

## Where AI helped and where it wasted time

AI (Claude) wrote most of the code and tests, and set up GitHub Pages and Vercel with me.
Time went into a first backend with one shared passcode, which was then replaced by
accounts, and into deployment steps where a short passcode left the backend switched off.

[Your own experience]
