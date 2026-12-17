# SecondCheck

A ₹1,200 freight charge can be familiar without being valid. SecondCheck gives an accounts-payable reviewer the earlier decision that explains a charge, and shows when that decision does not apply.

The workbench compares the **same new invoice** with memory off and on. [Hindsight](https://github.com/vectorize-io/hindsight) retrieves an explanation previously recorded against a **different, reviewed invoice**. SecondCheck checks the scope and shows the source. It never approves invoices, changes payment details, or sends money. All data is synthetic.

## Run the workbench

Use **Node.js 22.13 or newer**. There are no npm dependencies to install.

```bash
git clone https://github.com/HIDORAKAI002/secondcheck.git
cd secondcheck
```

| Mode | Choose it for | Memory |
| --- | --- | --- |
| **Live Hindsight** | Review the actual integration | Hindsight retains and retrieves the precedent |
| **Offline fixture** | Open the UI quickly or run without Python or a network | Local JSON simulation; no Hindsight calls |

### Live Hindsight, without a cloud key

In the source directory, start Hindsight in one terminal. Use Python 3.12 or a newer version supported by the pinned package. The first startup needs network access to obtain dependencies, embedded PostgreSQL, and the multilingual E5 ONNX model. Allow 4 GB free for a fresh local setup. The service runs on CPU without a generative API key.

**Linux/macOS**

```bash
python3 -m venv .venv
.venv/bin/python -m pip install 'hindsight-api-slim[embedded-db,local-onnx]==1.3.2'
HINDSIGHT_API_DATABASE_URL=pg0 HINDSIGHT_API_LLM_PROVIDER=none \
  HINDSIGHT_API_EMBEDDINGS_PROVIDER=onnx HINDSIGHT_API_RERANKER_PROVIDER=rrf \
  HINDSIGHT_API_MCP_ENABLED=false \
  .venv/bin/hindsight-api --host 127.0.0.1 --port 8888
```

**Windows PowerShell** (live setup instructions; Windows reproduction verified the fixture, not a native Hindsight installation)

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install "hindsight-api-slim[embedded-db,local-onnx]==1.3.2"
$env:HINDSIGHT_API_DATABASE_URL = 'pg0'
$env:HINDSIGHT_API_LLM_PROVIDER = 'none'
$env:HINDSIGHT_API_EMBEDDINGS_PROVIDER = 'onnx'
$env:HINDSIGHT_API_RERANKER_PROVIDER = 'rrf'
$env:HINDSIGHT_API_MCP_ENABLED = 'false'
.\.venv\Scripts\hindsight-api.exe --host 127.0.0.1 --port 8888
```

Wait for Hindsight to report startup complete. In a second terminal in the same source directory, run `npm start`. Open [http://127.0.0.1:4173](http://127.0.0.1:4173) and confirm the header says **Hindsight memory**.

To use an existing service instead, copy [`.env.example`](.env.example) to `.env`, set `HINDSIGHT_BASE_URL` to the service origin and `HINDSIGHT_BANK` to a dedicated bank, and supply `HINDSIGHT_API_KEY` if required. For non-loopback services, use HTTPS and no path in the origin. Keep the key local. Start the app with `node --env-file=.env server.mjs`.

### Offline fixture

```bash
SECONDCHECK_FIXTURE=1 npm start
```

```powershell
$env:SECONDCHECK_FIXTURE = '1'
npm start
```

Open the same local URL. The header says **Fixture mode · not live Hindsight**. To switch back to live, stop the server, clear `SECONDCHECK_FIXTURE` (`unset SECONDCHECK_FIXTURE` in Bash, or `Remove-Item Env:SECONDCHECK_FIXTURE` in PowerShell) and restart. Live mode never falls back to the fixture.

## Try the comparison

1. **Check new invoice without memory.** DP-1048 / PO-7842 shows ₹48,000 in goods and ₹1,200 in itemized freight. Result: **Needs review**.
2. **Save reviewer’s exception.** The historical case is DP-1017 / PO-7811. Its freight addendum covers Deccan Paper Co. on route HYD-LM17, under FCA HYD terms, up to ₹1,200.
3. **Check again with memory.** The invoice stays unchanged and the server issues a new review ID. Result: **Freight explained** with a citation to the historical case. Expand **Technical receipt** to see the document, memory result and chunk fields.
4. **Stress-test the controls.** Changed bank and duplicate cases stay on hold without recall. A different supplier or ₹1,400 freight stays **Needs review**.

**New demo** starts a fresh run scope. It does not delete earlier records.

## Verify the result

```bash
npm test
REQUIRE_HINDSIGHT=1 npm run smoke
```

Use `$env:REQUIRE_HINDSIGHT='1'; npm run smoke` in PowerShell. Start the live app and Hindsight before running the second command. The smoke test fails if the provider is the fixture, compares the same invoice payload before/after retain, and confirms the holds and rejected lookalikes. Run `npm run smoke` without the requirement flag if you deliberately want to check the fixture instead.

**Verified:** 8/8 tests on a clean Windows checkout and the Linux source package. The Windows fixture smoke passed and the live-only check rejected fixture mode. Separate Linux API and Chromium checks passed against an actual Hindsight OSS 1.3.2 service; the cold/warm comparison and receipt were visible in the browser. See [REPORT.md](REPORT.md) for the evidence and test boundaries.

### If setup blocks you

- **Wrong mode or memory unavailable:** Check the app and Hindsight are running independently, on different ports. Check the origin and bank settings (and access to the bank for a hosted service). An unavailable provider leaves the case with the reviewer.
- **First-run download:** Let Hindsight finish installing PostgreSQL and caching the ONNX model. See [installation](https://hindsight.ai/oss/developer/installation) and [configuration](https://hindsight.ai/oss/developer/configuration) for supported Python, model, and database variants.
- **Restricted cloud hosts only:** If a forced SOCKS proxy causes a missing-`socksio` error, install `socksio==1.0.0` in the Hindsight virtual environment. If your Linux environment disallows Unix sockets, an embedded PostgreSQL setting that worked in our restricted environment was `HINDSIGHT_API_DATABASE_URL='pg0://secondcheck-clean:55439?unix_socket_directories=%27%27&listen_addresses=%27127.0.0.1%27'`. Use a free port. Neither workaround is required by the app or a normal installation.

## Repository map

| Files | Responsibility |
| --- | --- |
| `index.html`, `theme.css`, `workbench.mjs` | Guided comparison, case controls, source and receipt display |
| `fixtures.mjs`, `review.mjs` | Synthetic cases and deterministic decisions |
| `memory.mjs`, `server.mjs` | Server-side retain/recall, explicit fixture, loopback API |
| `secondcheck.test.mjs`, `smoke.mjs` | Automated tests and end-to-end smoke |
| `preview.mjs` | Standalone simulated HTML export, with no network calls |

The runtime consists of the local workbench, Node.js, and Hindsight in live mode. This is a local, single-user prototype. Do not enter real supplier, invoice, or bank details.
