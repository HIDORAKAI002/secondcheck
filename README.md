# SecondCheck

**Why is this invoice ₹1,200 over the purchase order?** SecondCheck uses [Hindsight](https://github.com/vectorize-io/hindsight) to find a prior freight exception for an accounts-payable reviewer. It can explain the charge. Only a person can approve the invoice.

[Try it locally](#try-it-locally) · [Run with real Hindsight](docs/setup.md#live-hindsight) · [Read the technical report](REPORT.md) · [See a live test result](docs/evidence/hindsight-smoke.json)

## Same invoice, different evidence

In this synthetic case, Deccan Paper Co. billed **₹49,200** on invoice **DP-1048**: ₹48,000 of goods plus ₹1,200 of freight. The invoice stays the same throughout this comparison.

| Check | Result | Why |
| :--- | :--- | :--- |
| Memory off | **Needs review** | The purchase order covers the goods. The freight is unexplained. |
| Memory on, before saving a review | **Needs review** | No applicable evidence exists yet. |
| Memory on, after saving the review of **DP-1017** | **Freight explained** | Addendum **FR-17** covers Deccan Paper Co. on HYD-LM17 under FCA HYD, up to ₹1,200. |

The middle row is an [automated control](smoke.mjs#L10-L26): switching memory on alone changes nothing. **Change the bank details**, and the same invoice goes on hold before any lookup.

[![Live Hindsight workbench: DP-1048 goes from Needs review to Freight explained, citing DP-1017 and freight addendum FR-17.](docs/evidence/workbench.png)](docs/evidence/workbench.png)

*Live Hindsight run with synthetic data. The invoice is on the left. The earlier review and comparison are on the right.*

## Try it locally

Use **Node.js 22.13+**. No `npm install` is required. This short route uses a **local simulation**, not live Hindsight.

```bash
git clone https://github.com/HIDORAKAI002/secondcheck.git
cd secondcheck
```

Then start the workbench in your shell:

- **macOS / Linux:** `SECONDCHECK_FIXTURE=1 npm start`
- **Windows PowerShell:** `$env:SECONDCHECK_FIXTURE='1'; npm start`

Open [127.0.0.1:4173](http://127.0.0.1:4173). The header should say **Fixture mode · not live Hindsight**.

1. **Check new invoice without memory.** Note the freight and the review ID.
2. **Save reviewer’s exception.** Read the note from **DP-1017 / PO-7811**, a different invoice.
3. **Check again with memory.** Look for the same **DP-1048**, a new review ID and the source citation. Expand **Technical receipt** for the returned identifiers.

### Try a counterexample

Select **Changed bank**. The freight is still in scope, but the result becomes **Hold for review** and the trace says **Recall not run**. The earlier review cannot override that check.

| Another case to select | Expected outcome | What it tests |
| :--- | :--- | :--- |
| Duplicate | Hold for review | A register match blocks recall. |
| Other vendor | Needs review | The route alone is insufficient. |
| Above cap | Needs review | ₹1,400 exceeds the ₹1,200 limit. |

**New demo** starts a fresh scope without deleting the earlier records.

## Verify the result

Run `npm test` for the **eight automated tests**. With the app running, `npm run smoke` tests the HTTP flow. To rule out simulated memory, follow the [live setup and strict smoke test](docs/setup.md#live-hindsight). Live mode never silently falls back to the fixture.

The [technical report](REPORT.md#what-ran) separates **live Hindsight on Linux** from **fixture testing on Windows**. The [saved result](docs/evidence/hindsight-smoke.json) comes from the live test, with per-run identifiers omitted.

## Explore the code

| Question | Start here |
| :--- | :--- |
| What can the reviewer see? | [Workbench](workbench.mjs) · [Layout](index.html) · [Styles](theme.css) · [Offline exporter](preview.mjs) |
| Which invoices are compared? | [Synthetic cases and source note](fixtures.mjs) |
| What blocks or explains a charge? | [Checks and evidence matching](review.mjs) |
| How does the app access memory? | [Server API](server.mjs) · [Hindsight and fixture adapters](memory.mjs) |
| How do I verify the behavior? | [Automated tests](secondcheck.test.mjs) · [HTTP comparison](smoke.mjs) · [Setup guide](docs/setup.md) |

**Scope:** Local, single-user prototype. Use synthetic data only. There is no payment or invoice-approval endpoint.
