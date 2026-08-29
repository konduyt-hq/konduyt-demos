# Konduyt scenario demos

All 5 real, working Konduyt scenario demonstrations, in one app —
previously five separate Render services, each with its own environment
variables and its own point of failure. These are demos of one product,
not five separate customer projects, so they're deployed as one thing:
one Render service, one set of credentials, one thing to keep alive.

Replaces: `konduyt-test-recurring-subscription`, `konduyt-test-onetime-purchase`,
`konduyt-test-failover-demo`, `konduyt-test-crossborder`, `konduyt-test-payg`.

## The five demos

- `/recurring` — a Netflix-style recurring subscription checkout
- `/onetime` — a single-item shopping-style checkout
- `/failover` — merchant-configured payment failover (a real safe reroute
  on provider failure, never on an ambiguous one)
- `/crossborder` — the same checkout, shown to shoppers in different
  countries, with genuinely different eligible methods
- `/payg` — a bill computed from real metered usage, then a real checkout
  for that exact amount

## Setup — one Konduyt project, not five

1. Log into the Konduyt dashboard and create **one** project specifically
   for these demos — don't reuse a real business project.
2. Connect **two** providers to it (e.g. Paystack and Flutterwave).
3. Enable a method (e.g. `mpesa`) with Paystack as the primary provider.
4. Add Flutterwave as a **fallback** for that same method (see
   `.env.example` for the exact API call — there's no dashboard button for
   this yet).
5. Copy `.env.example` to `.env`, fill in that project's secret and
   publishable keys.
6. `npm install && npm start`, open `http://localhost:3000`.

That one setup covers all five demos — see `.env.example` for exactly why.

## To actually see the failover demo reroute

Use real Paystack credentials that are genuinely invalid (or that don't
support the method you're testing), so the first attempt fails safely and
Flutterwave gets tried automatically, live, in the attempt trail the page
renders.

## Honest limitation

I (Claude) verified the server logic and every real API call directly
against a locally-run konduyt-api instance before this was written this
way, including the real multi-provider failover sequence. I could not
verify this specific consolidated app's live deployment from my own
sandbox — my network doesn't reach `onrender.com`, and my other fetch tool
requires a URL to have appeared in a prior search result, which a
freshly-deployed app won't have. Please deploy this and tell me what you
see; I can debug from there using the same real logic I've verified
throughout the rest of this project.
