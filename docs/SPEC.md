# Scope

Approved on 28 December 2026.

SteadyPaw is a monthly care fund for rescue animals likely to wait longest, with an appeal coach for rescuers.

## In

- **Appeal coach:** ranks two to five versions the rescuer wrote and confirmed as true. It shows a rank and a confidence label, never an amount of money.
- **Gifts:** monthly and one-off, simulated. RM15 a month by default, with quarterly billing offered first.
- **Claims and allocation:** a claim needs a verified rescuer, an animal confirmed in care within 14 days, and a bill or receipt. Claims are ranked by long-wait risk. No rescuer gets more than 10% of a month's fund unless money would go unspent. A person approves every payout.
- **Public ledger:** entries are added, never edited. No names or bank details.
- **Live testing:** two versions of an appeal, split evenly.

## Out

Donor recommendations, photo scoring as a feature, a general campaign marketplace, live payments, AI-written appeals, and direct integration with PetFinder.my.

## Architecture

- Next.js and TypeScript, exported as static files for Cloudflare Pages (`web/`).
- Supabase for sign-in and data, with access rules in the database (`supabase/`). Nobody writes to a table directly. Every change goes through a database function that checks who is asking.
- The appeal model runs in the browser.
- The long-wait model runs inside the database, whenever an animal is saved. If the browser worked out the risk score, a rescuer could send a false one. Only operators can see the score.
- Every demo visitor gets a private fund of made-up data, so nobody can spoil it for anyone else. They can switch role, and the database then treats them as that role and nothing more.
- Receipts are shrunk and redrawn in the browser, which removes location details, and stored in the database. Supabase Storage isn't needed.

## Not built yet

- Hosting for the website (the demo database is on Supabase, in Singapore), and sign-in for real people
- Repeat charges: a regular gift records its first payment and the next date only
- A bot check on demo sign-in, and entering a correction from the operator screen
- The friends test

## Dates

Models validated by 25 January 2027. Live demo by 14 February. Video and writeup by 24 February. Deadline 28 February, 11:59 PM UTC.
