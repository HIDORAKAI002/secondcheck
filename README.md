# SecondCheck

SecondCheck helps an accounts-payable reviewer explain an itemized freight variance without turning a past exception into payment authority. It uses [Vectorize Hindsight](https://github.com/vectorize-io/hindsight) to retain a verified source note and return it as evidence in a later, independent review. All examples, people and references are synthetic.

## Watch the workflow

1. **Check new invoice without memory.** DP-1048 / PO-7842 contains ₹48,000 of goods and ₹1,200 in itemized freight. SecondCheck cannot explain the extra charge from the invoice alone.
2. **Save reviewer’s exception.** Use a different invoice, DP-1017 / PO-7811, on which A. Rao (demo) reviewed freight addendum FR-17. Save the note as reusable evidence scoped to Deccan Paper Co., HYD-LM17, FCA HYD, separately itemized freight up to ₹1,200.
3. **Check again with memory.** The exact same DP-1048 goes through a fresh isolated review request. A matching Hindsight result becomes a cited explanation, not an approval. Open **Technical receipt** to inspect document, memory and chunk identifiers.
4. **Stress-test the controls.** Try an already logged invoice, a changed bank, a different supplier, and above-cap freight. Duplicates and bank changes stop before recall. Lookalikes and out-of-scope amounts still need human review.

The two checks share a demonstration scope but have different review identifiers. The warm check does not reuse its cold response or pass a chat transcript. **New demo** starts a different scope and does not delete the old note.

## Start locally, without a Hindsight Cloud key

Use **Node.js 22.13+** and **Python 3.12+**. The application itself has no npm dependencies. First startup of the official memory service downloads embedded PostgreSQL and a public multilingual E5 ONNX model; allow about 500 MB for the model plus the Python environment/database. It runs on CPU. Once cached, no third-party inference endpoint is required. The settings below use Hindsight's chunk retention and actual hybrid retrieval; they do not enable Hindsight Reflect, generative extraction, or consolidated observations.

**Windows PowerShell, terminal 1** (in this source folder):

    py -3.12 -m venv .venv
    .\.venv\Scripts\python.exe -m pip install "hindsight-api-slim[embedded-db,local-onnx]==1.3.2"
    $env:HINDSIGHT_API_DATABASE_URL = "pg0"
    $env:HINDSIGHT_API_LLM_PROVIDER = "none"
    $env:HINDSIGHT_API_EMBEDDINGS_PROVIDER = "onnx"
    $env:HINDSIGHT_API_RERANKER_PROVIDER = "rrf"
    $env:HINDSIGHT_API_MCP_ENABLED = "false"
    .\.venv\Scripts\hindsight-api.exe --host 127.0.0.1 --port 8888

**Linux/macOS, terminal 1**:

    python3 -m venv .venv
    .venv/bin/python -m pip install "hindsight-api-slim[embedded-db,local-onnx]==1.3.2"
    HINDSIGHT_API_DATABASE_URL=pg0 HINDSIGHT_API_LLM_PROVIDER=none \
      HINDSIGHT_API_EMBEDDINGS_PROVIDER=onnx HINDSIGHT_API_RERANKER_PROVIDER=rrf \
      HINDSIGHT_API_MCP_ENABLED=false \
      .venv/bin/hindsight-api --host 127.0.0.1 --port 8888

Keep terminal 1 open until Hindsight reports startup complete. Open a **second terminal** in the source folder, run **npm start**, then open **http://127.0.0.1:4173**. The default SecondCheck bank is created for synthetic demo use as needed. For a different accessible bank or an existing Hindsight service, use the configuration below.

If Python 3.12 isn't registered under that exact launcher version, create the environment with an installed supported Python. See [official Hindsight installation](https://hindsight.ai/oss/developer/installation) and [configuration](https://hindsight.ai/oss/developer/configuration) for native dependencies, external PostgreSQL and server variants. Hindsight setup was tested on Linux; the Windows steps are provided for reproduction and were not run against a Windows installation.

## Alternative: existing Hindsight endpoint

Copy **.env.example** to **.env** and set the HTTPS service origin plus a dedicated bank. If the service requires a key, set **HINDSIGHT_API_KEY** in the local environment or private **.env**. Start with **node --env-file=.env server.mjs**. Do not put credentials into the repository, browser or demo video. A review error is reported explicitly and defaults to human review; live mode never silently switches to a simulated backend.

For a deliberate offline simulation only, set **SECONDCHECK_FIXTURE=1** and run **npm start**. The UI displays **Fixture mode · not live Hindsight**. This path stores synthetic notes in a small local JSON file and does not demonstrate Hindsight. A separately exported interactive HTML preview (**node preview.mjs**), if used, is also a simulation and does not make network calls.

## Tests

Run **npm test** for rule, miniature API, fixture persistence and Hindsight adapter contract tests. The latter use an injected HTTP stub and are not proof that Hindsight is running. With both live services started, run **npm run smoke** (set **REQUIRE_HINDSIGHT=1** to fail if the app is in fixture mode). The smoke test exercises the web app API with a fresh run, rejects out-of-scope cases and prints real result IDs in live mode.

## Where it lives

| File | Responsibility |
| --- | --- |
| **index.html**, **theme.css**, **workbench.mjs** | Guided cold → retain → warm comparison, scope controls, technical receipt |
| **fixtures.mjs** | One previously reviewed invoice and five synthetic current-case variations |
| **review.mjs** | Review rules, scope checks and citation assembly |
| **memory.mjs** | Server-side Hindsight retain/recall adapter; explicit fixture for offline smoke |
| **server.mjs** | Loopback HTTP app; fixed routes and assets, no exposed key or server source |
| **secondcheck.test.mjs**, **smoke.mjs** | Scoped automated tests and live end-to-end API checks |

The server sends a synchronous retain to the bank and filters recall by run and vendor tags. It then checks scope and source metadata separately from ranking. A note can explain only an itemized freight difference with a matching source, vendor, route, term and amount. Duplicate and remittance checks stay outside memory. Numerical rules work in integer paise. There is no payments integration, file upload, production OCR, generative adjudication, or claim that an invoice is approved.

This is a local single-user demo. Random run scopes prevent accidental carryover, not access by hostile users. Before real use, add authentication, separate tenant banks, verified reviewer identity, policy versioning, deletion and audit workflows. Never enter real invoice details in this version.
