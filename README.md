# PayBridge — portfolio demo

PayBridge is a billing workflow project for specialty construction contractors. This repository contains the self-contained browser demo using fictional data, published as a portfolio sample by Fatin Mojumder. The live product's internal operations, deployment configuration, customer discovery records, and private development history are not included.

[Visit the live project](https://paybridge-sand-tau.vercel.app/) · [Portfolio](https://fatin.dev)

## Engineering highlights

- Searchable billing work queue with ownership, project filters, source records and next actions.
- CSV import with validation, duplicate detection, preview and explicit confirmation.
- Revision-bound approvals, evidence-backed state transitions, separate submission and receipt records.
- Integer-cent accounting with partial payments and retainage; input validation and formula-safe CSV export.
- Responsive UI, browser-local persistence, and automated domain tests.

The broader project uses TypeScript/Node.js, Supabase/PostgreSQL, Vercel, and Playwright. This public snapshot focuses on the frontend workflow and its testable domain logic, rather than distributing the production backend or private infrastructure.

## Run locally

No dependencies, credentials, or environment variables are required.

```sh
python3 -m http.server 4173
# Open http://localhost:4173/
node --test domain.test.mjs
```

## Source map

- `domain.mjs`: validation, state transitions, money calculations and CSV parsing/exports.
- `domain.test.mjs`: automated business-rule tests.
- `seed.mjs`: explicitly fictional sample data.
- `workspace.mjs`: UI, routes, forms and local persistence.
- `index.html`, `workspace.css`: responsive interface.

## Demo boundaries

The demo is not a production account system. The role selector simulates perspectives; it is not authentication. Data stays in browser storage. Use fictional records only; no messages or payments are sent. The demo is not evidence of paying customers or realized financial outcomes.
