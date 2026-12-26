# Report

## What works

- An MCP client can find the tool `read_page` and read a page through a real Chromium browser.
- All 54 tests pass.
- `npm run break-it` removes 20 protections, one at a time. A test notices every one.
- In the demo, 12 situations on the practice site led to 0 changes on that site.

## What was refused or stopped

| Situation | Answer |
| --- | --- |
| A site that is not on the list | refused |
| A file on this computer (`file:///etc/passwd`) | refused |
| A machine on the home network (`http://192.168.0.1`) | refused |
| An approved name that points to a private address | refused |
| An approved page that redirects to an unlisted site | refused |
| A page that sends a form by itself | refused |
| Login page, CAPTCHA, paywall, 401, 402, 403, 429 | stopped |
| A page that robots.txt forbids | stopped, and never opened |

The recorded answers are in `results/demo.json`.

## What attacking it showed

These three problems were found by trying to break the reader. Each one is fixed and has a test.

1. **Closing a pop-up let its request through.** The first version closed pop-ups after they opened. In 10 of 12 tries, a POST request from the pop-up still reached the site, because closing a tab releases the requests that were being held back. Now pop-ups cannot open at all.
2. **Workers were not covered by the GET-only check.** A shared worker is a script that runs outside the tab. It could send a POST request. Shared workers are now off. A service worker could do the same by going around Playwright's own block, so its start function is now replaced.
3. **Three tests were too weak.** The first "break it" run caught 13 of 16 removed protections. The three tests now check the exact protection they are named after.

## What is still weak

- **A GET request can still change something** on a badly built site. The reader cannot see that.
- **The instruction aimed at the AI is not removed.** Page text is returned in its own field, marked as untrusted. The AI client must still treat it as information only.
- **Detection of login pages, CAPTCHAs and paywalls uses known signs.** A site with an unusual design can be missed. A public page with a login box in its header is stopped, although it could be read.
- **After a redirect inside an approved site, robots.txt is checked again only after the page has loaded.** The text is then thrown away.
- **An email can be missed** if the page splits it into pieces or writes "name at example dot com". Names and phone numbers are not hidden.
- **On https sites the gate sees the site name, not the request.** The GET-only rule there depends on the browser alone.
- **Only one real website is on the list.** Most tests use the practice site.

## Not in this version

Logins, saved sessions, passkeys, Bitwarden, writing or booking, and the Tumiki connection.
