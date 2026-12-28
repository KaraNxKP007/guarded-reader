// [2] Browser: a real Chromium that can only read.
import { chromium } from 'playwright';

export class CannotStart extends Error {}

let browser;
export async function closeBrowser() { const b = browser; browser = undefined; await (await b)?.close(); }

function launch() {
  browser ??= chromium.launch({
    // Chromium's own protection against harmful pages. Playwright leaves it off by default, so we ask for it.
    // Some containers cannot start it. Only there, set GUARDED_READER_NO_SANDBOX=1.
    chromiumSandbox: process.env.GUARDED_READER_NO_SANDBOX !== '1',
    args: [
      // No pop-ups at all. Closing them after they open is not safe: closing a tab lets go of the requests we were holding back.
      '--block-new-web-contents',
      // Shared workers are scripts that run outside the tab, so our GET-only check does not see their requests.
      '--disable-shared-workers',
      // Video calls may not go around the gate.
      '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
    ],
  }).catch((e) => {
    browser = undefined;
    console.error(e.message.split('Call log:')[0]);     // for the person at the keyboard. The AI gets only the short reason.
    throw new CannotStart();
  });
  return browser;
}

function removeServiceWorkers() {
  if (!self.ServiceWorkerContainer) return;
  Object.defineProperty(ServiceWorkerContainer.prototype, 'register', { value: () => Promise.reject(new Error('blocked')) });
}

// A new, empty browser profile for every read: no cookies or logins from an earlier page.
export const openReadOnlyTab = (gateAddress) => openTab(gateAddress);

// The gateway needs two more things. The guarded reader never uses them:
//   savedLogin  cookies from an earlier sign-in
//   maySend     which requests other than GET may leave. Only the sign-in step gives this.
export async function openTab(gateAddress, { savedLogin, maySend = () => false } = {}) {
  const context = await (await launch()).newContext({
    proxy: { server: gateAddress },
    userAgent: 'GuardedReader/0.1 (learning project)',     // says honestly what it is
    acceptDownloads: false,
    serviceWorkers: 'block',
    storageState: savedLogin,
  });
  // Service workers also run outside the tab. Playwright's 'block' can be bypassed by a page that calls the original function,
  // so we replace the original in every page and frame before the page's own scripts run.
  await context.addInitScript(removeServiceWorkers);
  // Anything that is not GET (sending a form, changing or deleting something) stops here.
  await context.route('**/*', (route) => (route.request().method() === 'GET' || maySend(route.request()) ? route.continue() : route.abort()));
  await context.routeWebSocket('**/*', (socket) => socket.close());
  const page = await context.newPage();
  return { context, page };
}
