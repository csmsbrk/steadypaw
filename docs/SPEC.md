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

- Next.js and TypeScript, exported as static files on Cloudflare Pages.
- Supabase for sign-in and data, with access rules in the database.
- The appeal model runs in the browser.
- The long-wait model runs on the server, as part of allocation. If the browser worked out the risk score, a rescuer could send a false one.

## Dates

Models validated by 25 January 2027. Live demo by 14 February. Video and writeup by 24 February. Deadline 28 February, 11:59 PM UTC.
