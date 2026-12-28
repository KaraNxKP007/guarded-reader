# Guarded reader

> **New:** [Genkan](gateway/README.md) is the product that grew out of this. It adds sign-in, saved logins and a live screen.

An MCP server that lets an AI read web pages through a real browser. It opens approved sites, refuses everything else, and stops when a site says no.

This is a learning project, built with AI help and tested with made-up data.

## How it works

```mermaid
flowchart TD
    A[AI client] -->|"read_page(url)"| B["1. Request check<br>https only, approved site"]
    B -->|not allowed| R[refused]
    B --> C["2. Browser<br>GET only, no pop-ups, 15 seconds"]
    C <-->|"every connection"| G["The gate<br>checks the site and its real address"]
    G <--> W[Website]
    G -->|not allowed| R
    C --> D["3. Block check<br>login, CAPTCHA, paywall, robots.txt, 401 / 402 / 403 / 429"]
    D -->|the site says no| S[stopped]
    D --> E["4. Output check<br>hide emails and tokens, limit the size"]
    E --> O["ok: page text, marked as untrusted"]
```

Every call ends in one of four ways:

| Status | Meaning |
| --- | --- |
| `ok` | The page was read. |
| `refused` | We said no. The address or the page breaks our rules. |
| `stopped` | The site said no. We do not try to get around it. |
| `could_not_read` | Something went wrong. We say so and never guess. |

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm run setup
npm run demo
```

`npm run setup` downloads the test browser. `npm run demo` shows 12 situations on a small practice site that is part of this project.

| Command | What it does |
| --- | --- |
| `npm test` | Runs all tests |
| `npm run break-it` | Removes one protection at a time and checks that a test notices |
| `npm run read -- https://example.com` | Reads one real page |

## Use it from Claude Code

Run this inside the project folder:

```
claude mcp add guarded-reader -- node src/server.js
```

Then start `claude` in the same folder and ask: "Use read_page to read https://example.com".

To allow another site, read its terms and its robots.txt first. Then add its name to `src/approved-sites.js`.

## Where to look

| File | Job |
| --- | --- |
| `src/approved-sites.js` | The list of allowed sites |
| `src/request-check.js` | 1. May this address be opened? |
| `src/browser.js` | 2. A browser that can only read |
| `src/gate.js` | The only way out for the browser. It checks every connection. |
| `src/robots.js`, `src/block-check.js` | 3. Does the site say no? |
| `src/output-check.js` | 4. Cleans the text |
| `src/reader.js` | Runs the four checks in order |
| `src/server.js`, `src/log.js` | The MCP tool, and one log line per call |

Results and known weak points are in [REPORT.md](REPORT.md). The plan is in [CLAUDE.md](CLAUDE.md).
