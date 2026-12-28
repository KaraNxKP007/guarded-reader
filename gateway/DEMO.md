# Five-minute demo

## Before you start

- `npm run gateway` is running and your passkey exists.
- Claude Code is connected. `claude mcp list` shows `genkan` as connected.
- On **Agents**, press **Remove login** if there is one, so the demo starts from zero.
- On **Test lab**, "Working normally" is chosen.
- Put Claude on the left half of the screen and Genkan's **Live** page on the right half.

## The demo

| Time | You do | You say |
| --- | --- | --- |
| 0:00 | Show the empty Live page | "Many company sites have no connection for AI. Genkan lets an AI agent read them, without giving it the password. Each door is one check." |
| 0:30 | Ask Claude: **Which meeting rooms are free tomorrow?** | "The second door is blue. The agent has no login, so it needs me." |
| 1:00 | Open the link, approve with the passkey, fill in the practice account | "I approve on a private page. The agent never sees this page or my password." |
| 1:45 | Go back to Claude. It answers. | "On the right you see both sides. The browser saw names and meeting titles. The agent received only rooms and times." |
| 2:15 | Point at Room C in the picture | "This meeting title tries to give orders to the AI. It never reached the agent." |
| 2:30 | Ask again: **And which are free from 9 to 10?** | "No new sign-in. The saved login was used again." |
| 3:00 | **Test lab**, choose **New design**, ask again | "I broke the website. The red door shows where it stopped and why. The agent says it does not know. It does not guess." |
| 3:45 | **Agents**, press **Remove login**, ask again | "I can take the access back at any time. The next read is refused." |
| 4:15 | **Test lab**, point at the counter | "Zero bookings reached the site. We ran 20 situations five times each, and all 100 were correct." |
| 4:40 | Finish | "This is a mock site on one computer. One-time codes and real sites are not covered yet." |

Set the website back to "Working normally" afterwards.

## If something goes wrong

| Problem | Do this |
| --- | --- |
| Claude says it cannot reach Genkan | Check that `npm run gateway` is still running, then restart Claude |
| Claude answers without asking Genkan | Say: "Use genkan to check it again" |
| The passkey window does not open | Use Chrome or Edge, and the address `localhost`, not `127.0.0.1` |
| "Port 4800 is already in use" | Genkan is already running in another terminal |

## Questions you may get

**Why not give the AI the password?**
Then the password is in the chat, and any page the AI reads could try to trick it out of the AI. Here the AI receives only an answer.

**What is saved after the sign-in?**
The website's cookie, which means "this browser is signed in". It is locked with a key, belongs to one agent, and is kept for 7 days at most.

**What happens if two agents ask?**
Each has its own key and its own login. A login for one never works for the other. There is a test for it.

**How do you know that it cannot book?**
The reading browser lets only GET requests out. In the test lab, a page tries to book by itself, and the counter stays at 0.

**Why is an empty table not "all rooms are free"?**
An error page can look exactly like an empty schedule. Genkan checks the status, the date and the number of rooms. Only the words "No bookings" count as free.

**How is this different from the company's Browser Gateway?**
It is a small model to understand the idea and try out ways to show and test it. The company's gateway serves many users in the cloud and already handles more.

**What would you do next?**
Handle a one-time code, add a second website with a different login form, and discuss which test cases are useful for the company's gateway.

## Check yourself

1. The agent has the sign-in link. Why can it still not sign in?
2. You remove the login while the page is loading. What does the agent get, and why?

<details><summary>Answers</summary>

1. The link alone does nothing. The page needs your passkey, and only the browser that approved may type the login.
2. Nothing. Genkan checks that the login still exists before it answers, and throws the page away.

</details>
