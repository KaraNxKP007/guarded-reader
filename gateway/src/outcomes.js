// Every way a request can end without a full answer, in words a person can use.
//   state   how the screen shows it: needs-you, stopped or partial
//   status  what the AI agent receives
//   what    what happened          next   what the person can do
export const OUTCOMES = {
  // Rules
  unknown_agent: { state: 'stopped', status: 'refused', what: 'An unknown program tried to connect', why: 'It did not have the key of a connected agent.', next: 'If this was your agent, connect it again on the Agents page.' },
  not_approved: { state: 'stopped', status: 'refused', what: 'This address is not allowed', why: 'Genkan only opens sites on its approved list.', next: 'Nothing was opened. Add the site to the list only after you have read its terms.' },

  // Sign-in, seen from the agent's question
  no_login: { state: 'needs-you', status: 'sign_in_required', what: 'You need to sign in first', why: 'This agent has no saved login for the site.', next: 'Open the link the agent gives you.' },
  login_expired: { state: 'needs-you', status: 'sign_in_required', what: 'The saved login is too old', why: 'A saved login is kept for 7 days at most.', next: 'Sign in again with the link the agent gives you.' },
  signed_out: { state: 'needs-you', status: 'sign_in_required', what: 'The website ended the login', why: 'It showed its login page instead of the rooms.', next: 'Sign in again with the link the agent gives you.' },
  revoked: { state: 'stopped', status: 'refused', what: 'You removed this login while the page was being read', why: 'The page had arrived, but Genkan threw it away.', next: 'Ask again and sign in if you want the agent to read it.' },

  // Sign-in, seen from the person's side
  you_refused: { state: 'stopped', status: 'refused', what: 'You refused this request', why: 'You pressed Refuse on the sign-in page.', next: 'Nothing was opened. The agent has to ask again.' },
  link_expired: { state: 'stopped', status: 'expired', what: 'Nobody answered the sign-in link in time', why: 'A link works for 10 minutes.', next: 'Ask the agent again to get a new link.' },
  wrong_password: { state: 'stopped', status: 'failed', what: 'The website did not accept the login', why: 'It returned to its login page. Genkan tries only once.', next: 'Ask the agent again and check the email and password.' },
  needs_code: { state: 'stopped', status: 'failed', what: 'The website asked for a one-time code', why: 'Genkan cannot handle a second sign-in step yet, so it stopped.', next: 'Use an account without a one-time code.' },
  login_page_changed: { state: 'stopped', status: 'failed', what: 'The login page looks different', why: 'Genkan could not find one email field, one password field and one button.', next: 'The password was not sent. The site definition needs an update.' },

  // Browser
  too_slow: { state: 'stopped', status: 'unknown', what: 'The website did not answer in time', why: 'Genkan waits 15 seconds, then gives up.', next: 'Try again later.' },
  unreachable: { state: 'stopped', status: 'unknown', what: 'The website could not be opened', why: 'The connection failed.', next: 'Check that the site is running.' },
  site_error: { state: 'stopped', status: 'unknown', what: 'The website answered with an error', why: 'The page may look empty, but it is an error page, not an empty schedule.', next: 'Try again later.' },
  site_refused: { state: 'stopped', status: 'stopped', what: 'The website said no', why: 'It refused access. Genkan does not try to get around that.', next: 'Ask the owner of the site.' },

  // Page check
  no_table: { state: 'stopped', status: 'unknown', what: 'The bookings table is missing', why: 'The page opened, but it is not the page Genkan knows. The site may have a new design.', next: 'The site definition needs an update.' },
  empty_table: { state: 'stopped', status: 'unknown', what: 'The bookings table has no rows', why: 'The page says it lists rooms, but none arrived. That does not mean every room is free.', next: 'Try again. If it stays empty, tell the owner of the site.' },
  wrong_day: { state: 'stopped', status: 'unknown', what: 'The page shows another day', why: 'The date above the table is not the date the agent asked for.', next: 'Try again.' },
  some_rooms_unclear: { state: 'partial', status: 'partial', what: 'Some rooms could not be read', why: 'A blank or unclear cell does not mean the room is free.', next: 'The clear rooms were answered. The others are marked unknown.' },

  could_not_read: { state: 'stopped', status: 'unknown', what: 'The page could not be read', why: 'The reader stopped before it had a safe answer.', next: 'Try again later.' },
  own_error: { state: 'stopped', status: 'unknown', what: 'Something went wrong inside Genkan', why: 'This is a fault in Genkan, not in the website.', next: 'Look at the terminal window where Genkan runs.' },
};
