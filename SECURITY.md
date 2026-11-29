# Security

Novate is a hackathon project running on **Solana devnet with test USDC**. It has **not been audited** by a third party. Do not use it with real funds.

This document summarizes the internal security review, which checked every point against the code and the test suite.

## Threat model
**Assets:** USDC moving through each payment and buyout; the rules of each deal (split, target, streak, period, inactivity window, buyout price); the operating license (who is the operator of an `Active` deal); and the image storage in the team's Cloudflare account.

**Actors we defend against:**
- A **customer** trying to pay less than they appear to, or to redirect the split.
- An **operator** trying to buy below the agreed price, keep the license without sales (only partly enforced, see S10), or accept terms the dev never offered.
- A **dev** trying to change terms after acceptance, take back the license while the operator meets the target, or reuse an old negotiation on a different listing.
- **Anyone** calling instructions with forged accounts (wrong mint, wrong owner, fake deal) or abusing the upload endpoint to fill storage.

**Trusted:** the Solana runtime, the SPL Token program, Anchor 1.2.1, Cloudflare Pages/R2/KV, and the program upgrade authority (see known limits).

## What was reviewed
**Program** (`anchor/programs/novate/`): account validation, signers, PDAs and seeds, duplicate mutable accounts, arithmetic overflow, account closing and rent destination, CPIs to the Token program, that the program never holds funds, state transitions, negotiation turns and listing versioning.

**Upload function** (`web/functions/`): signature verification and expiry, signature replay, per-wallet and per-IP limits, global caps, real file type, random file names, private bucket, and the global storage caps.

Main properties confirmed:
- **No vault.** `pay` and `buyout` transfer with `transfer_checked` directly from the payer to the platform, the dev and the operator; the program owns no token account.
- **Destination accounts are validated against the deal** on every payment: `mint == deal.mint` and `owner == deal.{treasury, dev, operator}`. Only the classic SPL Token program is accepted.
- **Integer, overflow-checked arithmetic** (`u128` intermediates, `checked_*`, `overflow-checks = true` in release). `fee + dev + operator == amount` always; the rounding remainder goes to the dev.
- **State machine:** `Open → Active → Bought | Reverted`; `Bought` and `Reverted` are final. Only `Open` deals can be edited, accepted, negotiated or closed.
- **Versioning and turns:** `accept_deal` requires the `terms_version` the operator saw; in a negotiation only the party whose turn it is can counter or accept.
- **Uploads:** Ed25519 signature over `wallet + timestamp` valid for 5 minutes; magic-byte check (JPG/PNG/WebP only, ≤ 1 MB); random UUID names; private R2 bucket readable only through `GET /api/image/<id>` with `nosniff` and `default-src 'none'`; KV limits that fail closed.

## Findings and how they were resolved
| ID | Severity | Finding | Resolution |
|---|---|---|---|
| S1 | **Blocking** | If the dev unpublished a deal and created a new one with the same `deal_id`, the PDA was the same and an old open negotiation could be countered or accepted on the new deal. | **Fixed.** `Deal` stores its creation slot; `Negotiation` copies it when opened; `counter_offer` and `accept_negotiation` fail with `StaleNegotiation` if it doesn't match. Regression test: `s1_negociacion_vieja_no_sirve_para_un_acuerdo_recreado_con_el_mismo_deal_id`. |
| S2 | Non-blocking | `counter_offer` didn't read the `Deal`, so it could run on an `Active` or closed deal (accepting already failed). | **Fixed** together with S1: `counter_offer` now requires the deal to be `Open` (test `s2_contraofertar_con_el_acuerdo_ya_activo_falla`). |
| S3 | Non-blocking | Instructions after `init` rely on `Account<T>` + `has_one` instead of re-deriving `seeds`/`bump`. | Accepted: `Account<T>` checks owner and discriminator, and `has_one` binds the accounts. Explicit seeds would be defense in depth. |
| S4 | Non-blocking | If the payer uses the same token account as the dev, operator or treasury, Anchor rejects the transaction as a duplicate mutable account. | Accepted: fails safe, no funds at risk. |
| S5 | Non-blocking | Extreme agreed terms (`multiplier = u64::MAX`, `inactivity_secs = i64::MAX`, `threshold = 0`) are allowed and can make later instructions fail with `MathOverflow`. | Accepted: both parties must agree to those terms. Bounds in the front end are on the roadmap. |
| S6 | Non-blocking | The program is upgradeable with a single upgrade authority. | Known limit (see below). |
| S10 | **Open** | Any `pay`, even 0.000001 USDC, updates `last_payment_at` and restarts the inactivity window. An operator with no real sales (or anyone) can pay a dust amount before each deadline and keep `revert` from ever becoming available. | **Not fixed yet** (found after the review, close to the deadline; changing the program meant a new deploy). Planned fix: only payments that reach a minimum, or the period target, count as activity for the inactivity rule, with a regression test. Until then the dust payments are public on-chain and the dev can see them. |
| S7 | Non-blocking | An upload signature can be replayed within its 5-minute window. | Accepted: it only consumes that wallet's own quota (5/hour); no cost or funds at risk. |
| S8 | Non-blocking | KV counters are not atomic, and any fresh keypair can sign uploads. | Accepted: global caps bound total storage and KV failures fail closed, so the worst case is uploads being disabled. |
| S9 | Non-blocking | A query string in `GET /api/image/<id>` bypassed the edge cache, causing extra R2 reads. | **Fixed:** the cache key drops the query string; non-GET methods return 405. |
| S10 | Non-blocking | Some negative-path tests are missing (buyout with wrong treasury/mint, `threshold = 0`). | Logged as pending work. |

## Known limits
- **Devnet only, test USDC.** No real money is involved.
- **No external audit.** This review was done by the team with AI agents.
- **Upgradeable program.** The upgrade authority is a single team key; on mainnet it should be a multisig or the program should be frozen.
- **Everything on-chain is public.** Negotiations are "private" only in the sense that the UI shows them to the two parties; anyone can read the accounts.
- **Inactivity can be gamed with dust payments (S10).** The inactivity rule protects the dev only against an operator who stops paying entirely, not against one who sends tiny payments to reset the timer.
- **Off-chain handover** (repo, domain, accounts) is an agreement between the parties, not enforced by the program.
- **Same-slot re-creation (residual of S1).** If the dev unpublishes and re-creates a deal with the same `deal_id` in the same slot (e.g. both in one transaction), the creation slot matches. The front end never does this (it uses a fresh `deal_id`), and the old negotiation's terms are still ones that party offered.
- **Payment button:** `novate_tx` in the return URL is a hint, not a proof. A dev must verify the transaction on-chain before granting access.

## Reporting a vulnerability
Please open a GitHub issue **without exploit details** asking for a private contact, or use GitHub's "Report a vulnerability" (private security advisory) on this repository. We will acknowledge within a few days. Since this is a devnet demo, there is no bug bounty.
