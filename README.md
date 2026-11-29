# Novate

**English** · [Español](README.es.md)

**Self-executing revenue-share agreements with a buyout option, for micro-SaaS products that get paid in USDC on Solana.**

> Built for the Dev3pack Global Hackathon 2026 · Team EdUCA (Buenos Aires, Argentina)

https://github.com/user-attachments/assets/6b2c7f52-5c12-4555-9875-2e1c8304aac7

- **Demo video (2:16):** https://youtu.be/D5NabyqE2Bg
- **Live demo:** https://novate.pages.dev (Solana **devnet**, test USDC: no real money)
- **Program ID (devnet):** `3myHP2rjN2DF4LjSmuW84nJCTCgLHXeYGJkWg3HtNKbv` · [view on Solana Explorer](https://explorer.solana.com/address/3myHP2rjN2DF4LjSmuW84nJCTCgLHXeYGJkWg3HtNKbv?cluster=devnet)
- **Security review:** [SECURITY.md](SECURITY.md)

## The problem
Thousands of developer side projects are finished, have a domain and a few users, and make between $0 and $300 a month. They die because the developer has no time for marketing and sales.
On the other side there are growth and sales people who could grow them, but they can't build or maintain software, and buying a project blind is a gamble: they want proof it makes money before paying for it. Novate lets them try before they buy.

## The solution
Novate turns the product into an **on-chain agreement (a "deal")** between the developer and an operator:

1. The **dev publishes** the product (link, category, description and cover image) with its terms: revenue split, monthly target, inactivity window and the buyout price (fixed, tiered by revenue, or a multiple of monthly revenue). While nobody has taken it, the dev can **edit** or **unpublish** it.
2. An **operator accepts what was published** (stating the version they saw) or opens a **private negotiation**: offer and counter-offer, terms only, until one party accepts the other's last offer. On acceptance the operator holds the **operating license** on-chain and the terms are locked.
3. Every sale of the product is paid in USDC through Novate's checkout, and the program **splits it instantly**: the dev's share, the operator's share and a small platform fee (3%).
4. If the operator beats the target for the required number of consecutive periods, the **buyout unlocks** at the agreed price and the operator **buys the business outright with one payment** (`buyout`). If they don't pay, the program collects it anyway: **the operator's share of every payment goes to the dev until the price is covered** (forced buyout). Either way, when it completes the business belongs to the operator and Novate steps out.
5. If the inactivity window passes with no sales **before** the buyout unlocks, **the license goes back to the dev** (anyone can trigger the revert).
6. The dev and the operator are always different wallets.

Nobody has to trust anybody: the rules are public, verifiable code.

## How it works

```mermaid
flowchart LR
    A[Dev publishes deal<br/>create_deal] -->|edit while open| A2[update_terms<br/>version + 1]
    A2 --> B
    A --> B{Operator}
    B -->|accepts published version| D[Deal Active<br/>accept_deal]
    B -->|private negotiation| N[open_negotiation]
    N <-->|counter_offer| N
    N -->|accept_negotiation| D
    A -->|unpublish| X[close_deal<br/>rent back to dev]
    D --> P[Customer pays in USDC<br/>pay]
    P -->|instant split| S[3% platform · dev · operator]
    S --> P
    P -->|target met N periods in a row| U[Buyout unlocked]
    U -->|operator pays the price at once,<br/>or their share covers it| F[Bought<br/>buyout or forced buyout]
    D -->|no sales within inactivity window,<br/>buyout not unlocked| R[Reverted<br/>revert: license back to dev]
```

- **Periods** close lazily on the next `pay`, `buyout` or `revert` call: no cron jobs, no off-chain keeper.
- **Streak:** each period where revenue reaches the target adds one; a missed period resets it to 0. Once the streak reaches `required_streak`, the buyout unlocks and never locks again.
- **Buyout price** is agreed before acceptance and fixed when the buyout unlocks: `Fixed`, `Tiered` (up to 5 `[min, max)` revenue brackets) or `Multiple` of monthly revenue (average of the periods in the streak that unlocked it).

## Why Solana
- **Payments are the product.** Each sale is split three ways in one transaction for a fraction of a cent, which works even for a $5 subscription. On a chain with dollar-level fees the model doesn't work.
- **Native USDC** as an SPL token, with `transfer_checked` CPIs straight from the customer to each recipient.
- **Fast finality**, so the checkout feels like a normal payment.
- **Public, verifiable rules:** the agreement is a program anyone can read, not a promise from a platform. That is the whole point: a dev and an operator who don't know each other can work together without trusting each other.

## Architecture

### On-chain accounts
| Account | PDA seeds | Holds |
|---|---|---|
| `Deal` | `["deal", dev, deal_id (u64 LE)]` | parties, terms (split, target, streak, period, inactivity window, price formula), publication (name, URL, category, description, image URL), `terms_version`, creation slot, status (`Open`, `Active`, `Bought`, `Reverted`), period and buyout progress |
| `Negotiation` | `["negotiation", deal, operator]` | private offer between one operator and the dev: last offered terms, who made it, and the creation slot of the deal it belongs to |

There is **no vault**: the program never holds tokens. Every payment moves directly from the customer's token account to the platform, the dev and the operator.

### Program instructions
| Instruction | Signer | What it does |
|---|---|---|
| `create_deal` | dev | Publishes a deal (`Open`) with its terms and publication data. |
| `update_terms` | dev | Edits an `Open` deal; bumps `terms_version`. |
| `close_deal` | dev | Unpublishes an `Open` deal and returns the rent to the dev. |
| `accept_deal` | operator | Accepts the published terms; fails if `terms_version` changed since the operator saw it. Deal becomes `Active`. |
| `open_negotiation` | operator | Opens a private negotiation with a first offer. |
| `counter_offer` | dev or operator | Replaces the offer; only the party whose turn it is, and only while the deal is `Open` and is the same deal the negotiation was opened on. |
| `accept_negotiation` | dev or operator | Accepts the other party's last offer; the deal takes those terms and becomes `Active`. |
| `close_negotiation` | dev or operator | Closes a negotiation and returns the rent to the operator. |
| `pay` | customer | Pays an `Active` deal in USDC; splits it (fee, dev, operator), closes elapsed periods and applies the forced buyout once unlocked. |
| `buyout` | operator | Pays the buyout price (or what's left of it) at once, the normal path; deal becomes `Bought`. |
| `revert` | anyone | Returns the license to the dev after the inactivity window with no sales, if the buyout hasn't unlocked; deal becomes `Reverted`. |

Invariants enforced by the program and covered by tests: `fee + dev + operator == amount` on every payment (rounding remainder goes to the dev), all arithmetic is integer and overflow-checked, destination token accounts are validated against the deal (owner and mint) on every instruction, `Bought` and `Reverted` are final, and terms never change after acceptance.

### Front end
Next.js **static export** (`output: "export"`) with `@solana/kit`, Wallet Standard and a TypeScript client generated by **Codama** from the Anchor IDL. Everything talks to Solana from the browser: there is no backend for business logic. Pages: Explore (search and filters), Publish, My Listings, My Negotiations, My Deals, deal dashboard, checkout and How it works, in English and Spanish. Connecting your wallet is your login.

### Image uploads (Cloudflare Pages Functions + R2)
Cover images are the only off-chain data. `POST /api/upload` (in `web/functions/`) requires a message signed by the wallet (Ed25519, valid for 5 minutes), accepts only real JPG/PNG/WebP files (checked by magic bytes) up to 1 MB, stores them in a **private** R2 bucket under random UUID names, and enforces limits in KV: 5 uploads per hour per wallet, 20 per day per IP, 10,000 per month and 1 GB in total. `GET /api/image/<id>` is the only way to read an image, with immutable caching. The deal stores only the image URL. Deals without a cover show a generated one with their name and category.

## Security
The program and the upload function were reviewed against the Solana security checklist (account validation, signers, PDAs, duplicate mutable accounts, overflow, account closing, token CPIs, state transitions, negotiation turns and versioning; signature expiry, replay, rate limits, file type and storage caps). One blocking issue was found and fixed with a regression test: an old negotiation could be accepted on a deal re-created with the same `deal_id`. Details, threat model and known limits are in **[SECURITY.md](SECURITY.md)**.

## Tests
**65 tests** in Rust with **LiteSVM** (`anchor/programs/novate/tests/`), with time travel on the cluster clock to test periods, streaks, inactivity and buyouts. Every acceptance criterion of the intent has its own test, and every security fix in the program has a regression test.

```bash
cd anchor
NO_DNA=1 anchor build
NO_DNA=1 anchor test       # runs cargo test -p novate against target/deploy/novate.so
cargo clippy -p novate
```

## Deployments
Everything on the live site is **demo data on devnet**: the listed projects are fictional (except Tex AI) and the "Live & closed" deals were created by the team with test USDC to show each state (active, bought, reverted).

- **Program (devnet):** `3myHP2rjN2DF4LjSmuW84nJCTCgLHXeYGJkWg3HtNKbv` · [Solana Explorer](https://explorer.solana.com/address/3myHP2rjN2DF4LjSmuW84nJCTCgLHXeYGJkWg3HtNKbv?cluster=devnet)
- **Front end:** https://novate.pages.dev (Cloudflare Pages)
- **Test USDC mint (devnet):** `AEbEenCVABRoRwChVg4Sj2CFcApyCug4zti69Z8Gzz3`

## Try it
**In the browser:** open https://novate.pages.dev with a wallet such as Phantom set to **devnet**, browse Explore, publish a deal or open a negotiation from a second wallet. See [How it works](https://novate.pages.dev/como-funciona) on the site.

**Locally.** Requirements: stable Rust, Solana CLI 4.1.x, Anchor CLI 1.2.1, Node 22+ (on Windows, the Solana toolchain runs in WSL).

```bash
# Program: build and tests
cd anchor
NO_DNA=1 anchor build
NO_DNA=1 anchor test

# Front end
cd web
npm install
npm run codama:js   # generates the TS client from anchor/target/idl/novate.json
npm run dev         # http://localhost:3000 (variables in web/.env.example)

# End-to-end demo (create, accept, 3 periods of payments, buyout, revert and negotiation)
cd scripts
npm install
CLUSTER=localnet PERIOD_SECS=10 INACTIVITY_SECS=10 npx tsx setup.ts   # test USDC and wallets
CLUSTER=localnet PERIOD_SECS=10 INACTIVITY_SECS=10 npx tsx demo.ts
```

For the local demo, start Surfpool (`surfpool start --offline --no-deploy`) and deploy `anchor/target/deploy/novate.so` with `solana program deploy`. The scripts read keypairs from `~/.config/solana/` (`id.json` pays fees) and `~/.config/solana/novate/` (`dev`, `operator`, `payer`), configurable with `KEYS_DIR`. With `CLUSTER=devnet` they run against devnet.

**Deploy the front end (Cloudflare Pages):**
```bash
cd web
# web/.env.local with NEXT_PUBLIC_USDC_MINT (the mint in scripts/.demo-state.json) and NEXT_PUBLIC_NOVATE_MOCK=0
npm run build                                                        # outputs web/out
npx wrangler pages deploy out --project-name novate --branch main   # includes web/functions
```

## Payment button
A dev can sell from their own site without writing code. In **My Listings** (or on the deal dashboard), every `Active` deal has **"Copy payment button"**, which generates a plain HTML link with inline styles (no JavaScript, no iframe) and a live preview:

```html
<a href="https://novate.pages.dev/checkout?id=<deal>&amount=9.99&return=https%3A%2F%2Fexample.com%2Fthanks" style="...">Pay with Novate</a>
```

- `amount` (optional): positive number with up to 6 decimals; when valid, the checkout shows it pre-filled and read-only. Invalid values are ignored and the customer types the amount.
- `return` (optional): only `https://` URLs (or `http://localhost` for testing) are accepted; anything else is ignored. After a confirmed payment the checkout shows **"Back to <domain>"**, which links to the return URL with `?novate_tx=<signature>` appended. It **never redirects on its own**: the customer clicks.
- Deals that are not `Active` show the button disabled, with the reason.

**Verifying `novate_tx` on your server:** [`examples/verify-payment.mjs`](examples/verify-payment.mjs) (Node 18+, no dependencies) checks that the transaction is finalized, is a Novate `pay` on *your* deal, and that the customer sent at least the expected USDC. Store used signatures so one payment can't unlock access twice. Try it with the payment from the demo video:

```bash
node examples/verify-payment.mjs 22M7QonxnMxZgKs6d2yyg7DLnT6FpuaqfQCkQqTEpUcNUtAfk4W8bcapvzUEGn74MmPmSYyazxBQRwCiEW42Bx15 HzyCFSRB8Zy5QBjpPJmAru23ZkLcivqySLWEVjmRAamq 10
# { ok: true, paid: 10, payer: '21QV...Pbw9', slot: 527067363 }
```

That payment is also [on Solana Explorer](https://explorer.solana.com/tx/22M7QonxnMxZgKs6d2yyg7DLnT6FpuaqfQCkQqTEpUcNUtAfk4W8bcapvzUEGn74MmPmSYyazxBQRwCiEW42Bx15?cluster=devnet): one transaction, +0.30 to Novate, +4.365 to the dev, +5.335 to the operator.

## What is on-chain and what isn't
- **On-chain:** the money (every payment and its split), the operating license, the listings, the negotiations, and the buyout and revert rules.
- **Off-chain:** cover images (in R2; the deal keeps only the link) and the handover of the repo, the domain and the accounts. Today that is an agreement between the parties; integrating it with registrars and GitHub is on the roadmap.

## Known limits
Being explicit about what the program can't enforce, and what we'd do next:
- **Payments outside Novate.** The program splits every payment that goes through it, but it can't see a dev who charges elsewhere (their own wallet, a card processor). Today the defense is economic and visible: the operator owns the sales channel and sends customers to the deal's checkout, every payment is public on-chain, and a product can gate access on a verified `novate_tx`. Next: an optional dev bond the operator can claim, and verified links between the deal and the product's domain and repo.
- **Inactivity rule.** If no sales go through Novate before the buyout unlocks, the license returns to the dev. Two gaps: a dev could divert payments and wait it out (the operator sees it on-chain long before the window closes), and today **any payment, even a dust amount, restarts the window**, so an operator with no real sales could keep the license by paying themselves a few micro-USDC ([SECURITY.md](SECURITY.md), S10). Next: only payments above a minimum, or the period target, count as activity.
- **Forced buyout and the operator's cash flow.** The normal path is a single `buyout` payment. If the operator doesn't pay, 100% of their share goes to the dev until the price is covered. A grace period or partial amortization is a product decision for v2.
- **First payment creates token accounts.** If the dev, operator or treasury has no USDC token account yet, the checkout creates it and the customer pays that rent once (about 0.002 SOL per account). In production the parties would create them when the deal is accepted.
- **Devnet setup.** The program is upgradeable with a single authority and the treasury address is a constant. Both are fine for a devnet demo and both change before mainnet (multisig upgrade authority, configurable treasury, external audit). See [SECURITY.md](SECURITY.md) for the full list.

## Roadmap
- Card payments converted to USDC before reaching the program, so it works with any product.
- License as a transferable NFT.
- Marketplace of projects and operators with a verifiable track record.
- External audit before any mainnet deployment.

## Built before and during the hackathon
Honest timeline (the full history is in the commits):
- **Before the kick-off (Fri 27/11, 02:00–05:15, Argentina time):** the planning docs, the project scaffold (Anchor + Next.js template), and a first version of the core program (`create_deal`, `accept_deal`, `pay` with the split, periods, streak, buyout and `revert`) with its LiteSVM tests, the demo scripts and a first front end.
- **During the hackathon (from 27/11, 12:00):** the team rules (different wallets, forced buyout, no revert once the buyout unlocks), editable listings with versioning, private negotiation, cover uploads to R2, the devnet deploy, the full front end (redesign, Explore with filters and live deals, payment button, checkout, English and Spanish), the security review and its fixes (S1, S2 and others), payment verification, and the demo video.

## Team
- Santino Hickethier: backend and program.
- Agustín Bravo: design and front end.
- Santiago Longarini: product.

## License
[MIT](LICENSE)
