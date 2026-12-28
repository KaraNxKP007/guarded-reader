# Genkan

A browser gateway for AI agents. An agent asks a question, Genkan opens the website for it, and you watch every step on a live screen.

A genkan is the entrance of a Japanese house: every visitor stops there first. The name is a working name.

![The live screen after a correct answer](docs/answer.png)

This is a learning project by an intern, built with AI help. It is not RAYVEN's Browser Gateway, and it contains none of its code. The website, its people and its bookings are made up.

## How it works

```mermaid
flowchart TD
    A["AI agent<br>Claude Code or Claude Desktop"] -->|"MCP: which rooms are free tomorrow?"| R
    subgraph Genkan
      R["1. Rules<br>known agent, approved site"] --> L["2. Login<br>is there a saved login for this agent?"]
      L -->|yes| B["3. Browser<br>real Chromium, can only read"]
      B --> C["4. Page check<br>right day, every room, no gaps"]
      C --> S["5. Answer<br>only room and free times"]
    end
    L -->|no| P["You: passkey, then sign in<br>on a private page"]
    P --> L
    B <--> W["Room Board<br>our mock website"]
    S --> A
    Genkan -.->|every step| V["Live screen"]
```

![A request that stopped at the page check](docs/stopped.png)

If any step fails, Genkan stops there. The screen shows the step in red with the reason, and the agent is told that the answer is unknown.

## Start it

You need [Node.js](https://nodejs.org) 22 or newer. Run this in the project folder, the one above `gateway`:

```
npm install
npm run setup
npm run gateway
```

1. Open the setup link from the terminal and create your passkey. You do this once.
2. Open **Agents**, press **Create a key**, and paste the command for Claude Code into a second terminal. For Claude Desktop, copy the other text into `claude_desktop_config.json` and restart the app.
3. Ask Claude: "Which meeting rooms are free tomorrow?"
4. Open the link it gives you, approve, and use the practice account.

Lost your passkey, or want to start again? Stop Genkan and delete the folder `gateway/.data`.

## What the agent can do

| Tool | What it does |
| --- | --- |
| `check_rooms` | When each room is free, today or tomorrow |
| `wait_for_sign_in` | Waits until you have signed in |
| `read_page` | Reads one public page from the approved list (the guarded reader) |

Nothing in this list can book, change or send anything.

## Where to look in the code

| File | Job |
| --- | --- |
| `src/tools.js` | The three tools, and the five steps in order. Start reading here. |
| `src/signin.js` | Your private sign-in page |
| `src/site-browser.js` | Signs in once, and reads with a saved login |
| `src/rooms.js` | The page check: what may be believed |
| `src/vault.js`, `src/agents.js`, `src/owner.js` | Saved logins, agent keys, your passkey |
| `src/log.js`, `src/outcomes.js` | The record of every step, and every way a request can end |
| `src/server.js`, `src/api.js`, `web/` | The addresses and the live screen |
| `site/` | Room Board, the mock website, and the ways to break it |

Genkan reuses the guarded reader's browser and gate from `../src`.

## Tests

| Command | What it does | Result on 2026-12-28 |
| --- | --- | --- |
| `npm run gateway:test` | All tests | 36 of 36 passed |
| `npm run gateway:measure` | 20 situations, five times each | 100 of 100 correct, 0 bookings reached the site |
| `npm run gateway:break-it` | Removes one protection at a time and checks that a test notices | 18 of 18 noticed |

The numbers for each situation are in [results/measure.json](results/measure.json). Model tokens were not measured, so they are written as "unknown". The robot agent in the tests has no language model.

## What this does not prove

- **Real websites with a login.** Only our own mock site is used.
- **A real passkey device.** The tests use Chromium's virtual one.
- **One-time codes, Bitwarden and other second steps.** Genkan stops when a site asks for a code.
- **Many users.** Genkan runs on one computer for one owner. Several agents can connect, and each has its own login.

## Known weak points

- The key that locks the saved logins sits beside them on the same disk. A program with full access to your computer could read both. A real service needs a key management service.
- Your password passes through Genkan's memory while it signs in. It is not saved, logged or sent to the agent.
- The reading browser sends only GET requests. A badly built site could still change something on a GET request.
- The page check knows one website. Each new site needs its own definition.
