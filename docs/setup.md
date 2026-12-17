# Run SecondCheck

[Overview](../README.md) · [Live Hindsight](#live-hindsight) · [Offline fixture](#offline-fixture) · [Check the results](#check-the-results) · [Troubleshooting](#troubleshooting)

This is a **local, single-user prototype**. Use the supplied synthetic examples. Do not enter real invoice, supplier or bank information.

## Get the source

Use **Node.js 22.13 or newer**. There are no npm dependencies to install.

```bash
git clone https://github.com/HIDORAKAI002/secondcheck.git
cd secondcheck
```

| Mode | Choose it for | Memory |
| --- | --- | --- |
| **Live Hindsight** | Review the actual integration | Hindsight retains and retrieves the precedent |
| **Offline fixture** | Open the UI quickly or run without Python or a network | Local JSON simulation; no Hindsight calls |

## Live Hindsight

The real integration needs both the memory service and the app. If you already ran the fixture, stop it with Ctrl+C and open a fresh shell without `SECONDCHECK_FIXTURE`. Live mode never switches to the fixture on its own.

### 1. Start a local memory service

In the source directory, start Hindsight in one terminal. Use Python 3.12 or a newer version supported by the pinned package. The first startup needs network access to obtain dependencies, embedded PostgreSQL, and the multilingual E5 ONNX model. Allow 4 GB free for a fresh local setup. The service runs on CPU without a generative API key.

**Linux / macOS** (verified on Linux)

```bash
python3 -m venv .venv
.venv/bin/python -m pip install 'hindsight-api-slim[embedded-db,local-onnx]==1.3.2'
HINDSIGHT_API_DATABASE_URL=pg0 HINDSIGHT_API_LLM_PROVIDER=none \
  HINDSIGHT_API_EMBEDDINGS_PROVIDER=onnx HINDSIGHT_API_RERANKER_PROVIDER=rrf \
  HINDSIGHT_API_MCP_ENABLED=false \
  .venv/bin/hindsight-api --host 127.0.0.1 --port 8888
```

**Windows PowerShell** (the Windows fixture was verified; native Hindsight was not)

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

### 2. Start the workbench

Wait for Hindsight to report startup complete. In a second terminal in the same source directory, run:

```bash
npm start
```

Open [127.0.0.1:4173](http://127.0.0.1:4173). The header should say **Hindsight memory**. This label identifies the configured provider. Confirm successful retrieval with the [strict smoke test](#check-the-results) and the source receipt, not just the header.

**Using an existing service?** Skip the local install. Copy [`.env.example`](../.env.example) to `.env`, set `HINDSIGHT_BASE_URL` to the service origin and `HINDSIGHT_BANK` to a dedicated bank. Supply `HINDSIGHT_API_KEY` if required. Use HTTPS and no path for non-loopback services. Keep the key local. Instead of `npm start`, use `node --env-file=.env server.mjs`.

## Offline fixture

This option simulates memory with a local JSON file and does not call Hindsight. Choose the command for your shell.

**macOS / Linux**

```bash
SECONDCHECK_FIXTURE=1 npm start
```

**Windows PowerShell**

```powershell
$env:SECONDCHECK_FIXTURE = '1'
npm start
```

Open [127.0.0.1:4173](http://127.0.0.1:4173) and check for **Fixture mode · not live Hindsight**. Follow the [three-button walkthrough](../README.md#try-it-locally). To switch to live mode, stop the server, clear `SECONDCHECK_FIXTURE` (`unset SECONDCHECK_FIXTURE` in Bash or `Remove-Item Env:SECONDCHECK_FIXTURE` in PowerShell) and restart.

## Check the results

From the project directory, run `npm test` for the unit, adapter and local HTTP tests. These do not require a running Hindsight service.

For an independent **live** check, leave Hindsight and the workbench running. In another terminal, use one of the commands below. The test writes a synthetic review into a fresh run scope in the configured bank. Use a dedicated demo bank.

**macOS / Linux**

```bash
REQUIRE_HINDSIGHT=1 npm run smoke
```

**Windows PowerShell**

```powershell
$env:REQUIRE_HINDSIGHT = '1'
npm run smoke
```

Expect exit code 0, `"provider": "hindsight"`, **Needs review** before retain and **Freight explained** after. The output includes document, memory and chunk fields. Compare the stable fields with the [recorded live result](evidence/hindsight-smoke.json). Run-specific identifiers vary and are omitted from the saved example.

The [smoke test](../smoke.mjs) checks an empty recall **before** saving the exception, equal invoice data before and after, a matching source document and different review IDs. It also checks both hard holds, wrong vendor, above-cap freight and run isolation. A fixture must fail the live-only check. For the fixture alone, run `npm run smoke` in a shell **without** `REQUIRE_HINDSIGHT`.

## Troubleshooting

- **Wrong mode or memory unavailable:** Check the app and Hindsight are running independently, on different ports. Check the origin and bank settings (and access to the bank for a hosted service). An unavailable provider leaves the case with the reviewer.
- **First-run download:** Let Hindsight finish installing PostgreSQL and caching the ONNX model. See [installation](https://hindsight.ai/oss/developer/installation) and [configuration](https://hindsight.ai/oss/developer/configuration) for supported Python, model, and database variants.
- **Restricted cloud hosts only:** If a forced SOCKS proxy causes a missing-`socksio` error, install `socksio==1.0.0` in the Hindsight virtual environment. If your Linux environment disallows Unix sockets, an embedded PostgreSQL setting that worked in our restricted environment was `HINDSIGHT_API_DATABASE_URL='pg0://secondcheck-clean:55439?unix_socket_directories=%27%27&listen_addresses=%27127.0.0.1%27'`. Use a free port. Neither workaround is required by the app or a normal installation.

[Technical report and limitations](../REPORT.md) · [Return to the workbench walkthrough](../README.md#try-it-locally)
