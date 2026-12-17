# SecondCheck technical report

[Overview](README.md) · [Reproduce the run](docs/setup.md#live-hindsight) · [Live test output](docs/evidence/hindsight-smoke.json)

## What the test isolates

A freight explanation should carry across invoices without carrying over permission to pay. SecondCheck holds **DP-1048 / PO-7842** constant: ₹48,000 of goods and ₹1,200 of itemized freight. A cold check finds the unexplained variance. The reviewer then records an explanation from **DP-1017 / PO-7811**, a different synthetic case with freight addendum FR-17. A new review request checks the unchanged DP-1048 and cites the earlier case when its scope matches.

The first and last requests have different review IDs. They share the same invoice and demo run scope, not a prior response or transcript. The [HTTP test](smoke.mjs#L10-L26) also asks for evidence before saving anything. Even with memory enabled, that request finds no match. Only the historical case is saved.

## How it works

The reviewer saves DP-1017 through `POST /api/retain`. On a new `POST /api/review`, the [Node API](server.mjs) follows this path:

```mermaid
flowchart TD
    A["Invoice under review"] --> B{"Duplicate, bank or arithmetic issue?"}
    B -->|Yes| C["Hold for review · skip recall"]
    B -->|No| D{"Memory on and eligible freight?"}
    D -->|No| E["Needs review"]
    D -->|Yes| F["Recall from Hindsight"]
    F -->|Unavailable| E
    F -->|Response| G{"Valid source and scope match?"}
    G -->|No| E
    G -->|Yes| H["Freight explained · cite earlier review"]
```

- **Retain:** [`review.mjs`](review.mjs) binds editable reviewer rationale to a fixed source invoice, PO, reviewer and addendum. It includes the vendor ID, route HYD-LM17, term FCA HYD, cap in integer paise and demo scope. [`memory.mjs`](memory.mjs) requests synchronous retain and requires a successful receipt for one item.
- **Recall:** The query uses the current vendor, route, term and freight. Strict Hindsight tags scope candidates to the demo run, vendor and freight type. The verified local configuration used Hindsight OSS 1.3.2, PostgreSQL with pgvector and multilingual E5 ONNX embeddings. It stores and retrieves chunks; no generative extraction, Reflect or model training occurs in that configuration.
- **Decision:** The app checks duplicates, missing or changed remittance details, and inconsistent arithmetic **before** recall. The matcher independently validates vendor, route, term, scope, historical source and reviewer metadata, a distinct prior invoice, and the itemized amount against the cap. If the result passes, the workbench shows the rationale and returned identifiers. If a lookup fails, it says **Memory unavailable** and sends the case to review. A genuine miss is shown separately. There is no payment or approval endpoint.

## What ran

The [live HTTP result](docs/evidence/hindsight-smoke.json) preserves the stable fields from a clean Linux run against [the tested source](https://github.com/HIDORAKAI002/secondcheck/tree/58ac5efcbd24f74df497e181f79328379d83e14b). Only the run-specific review, memory, chunk and document identifiers have been omitted. The [workbench screenshot](docs/evidence/workbench.png) shows a separate live browser session.

| Verification | Result |
| --- | --- |
| Clean Windows checkout (Node 26.13.0) | 8/8 automated tests; fixture HTTP smoke passed; requiring Hindsight correctly failed in fixture mode |
| Linux source package (Node 24.24.0, Python 3.12.16) | 8/8 automated tests; integrated HTTP smoke passed using an independently installed Hindsight OSS 1.3.2 service |
| Chromium against live Hindsight | Cold review, historical retain and warm review completed; distinct review IDs, unchanged invoice, and visible source receipt; all five cases, new-demo reset and narrow viewport checked |
| Separate synthetic persistence check | Direct Hindsight retain/recall returned the same stored result after restarting Hindsight and its local database |

| Synthetic input | Observed outcome | Evidence behavior |
| --- | --- | --- |
| DP-1048, memory off | **Needs review** | Recall not requested |
| Same DP-1048, memory on before retain | **Needs review** | No applicable precedent in this run |
| Same DP-1048, after retain | **Freight explained** | Retained document cited; DP-1017 / PO-7811 and a real Hindsight memory result returned |
| Duplicate or changed bank | **Hold for review** | Hard check prevents recall |
| Different vendor on same route | **Needs review** | No applicable precedent |
| Same vendor, ₹1,400 itemized freight | **Needs review** | Outside the ₹1,200 cap |
| Fresh demo run, no retained record | **Needs review** | No carryover from the prior run |

A separate Band Desktop review reran the same eight tests and checked the duplicate, changed-bank and other-vendor cases. Band was used for development review, not as a runtime dependency.

[Unit and contract tests](secondcheck.test.mjs) also cover wrong scope, invalid evidence, unknown remittance details, lookup failures, and the explicit fixture. HTTP adapter stubs in the suite verify the request contract; the real Linux integration is a separate test. These checks establish behavior on synthetic cases, not performance, production readiness, or live Windows Hindsight support. See the [reproduction steps](docs/setup.md#check-the-results).

## Boundaries and next test

The app listens on loopback and keeps provider credentials on the server. Demo scope separates runs but is not authentication or tenant isolation. There is no bank or accounting integration, file ingestion, verified reviewer login or payment action. Do not expose this version publicly as a service or enter real data.

A production evaluation would need independently labeled historical exceptions, authenticated reviewer provenance, tenant-scoped storage, and controls for expiring or withdrawing old precedents. Compare against an exact vendor/route/term lookup as well as memory off. Measure correct evidence surfaced, wrong citations and missed holds before claiming any savings.
