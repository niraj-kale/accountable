# Accounts

- **AUTH-1** People sign in with an email and password, through Supabase Auth. There's no sign-up page: people are added in Supabase's dashboard, and sign-up is turned off there too, so nobody can create an account by calling Supabase directly.
- **AUTH-2** Signed out, every address shows the sign-in screen and every API route refuses. Signing in opens the address that was asked for. A wrong email or password gets one message, which doesn't say which was wrong. If Supabase can't be reached, or refuses for another reason such as too many tries, the screen says sign-in can't be reached.
- **AUTH-3** A browser stays signed in, across reloads and restarts, until the person signs out. If a sign-in stops being valid while the app is open, the sign-in screen covers the page, and what was typed is still there after the same person signs in again. Signing out in one tab covers the other open tabs the same way. The cover lifts by itself if the sign-in is renewed. A different person signing in gets a fresh app. If Supabase can't be reached to renew a sign-in, nothing is sent and the app says so, and the person stays signed in. Reloaded then, the app shows only that sign-in can't be reached, and opens by itself once the sign-in is renewed.
- **AUTH-4** A person is shown by the name set on their user in Supabase's dashboard. Without one, their email is shown. Initials are the first letters of the first and last words of the name, or of the parts of the email before the `@`, split at dots.
- **AUTH-5** A button with the person's initials, at the right of the top bar, opens a menu with their name and email (the email once, if they have no name), the theme (GEN-12) and "Sign out". Signing out affects this browser only, asks first if something typed would be lost (GEN-9), and drops the records the app had loaded.
- **AUTH-6** Each organization, contact, deal and activity records who added it and who last changed it. A record's page shows both, such as "Added by Sam Reed. Last changed by Jo Park." Timeline entries, stage changes included, show who made them.
- **AUTH-7** A change is any edit someone makes to that record: a form, a stage button, moving a card, marking a follow-up done or Undo. A contact made a customer by a win is changed by whoever moved the deal. Unlinking done by a delete doesn't count.
- **AUTH-8** Sample records show no person. One that someone changes then shows who last changed it.
- **AUTH-9** Someone removed in Supabase's dashboard can't sign in again, and loses access when their current sign-in token runs out, within an hour by default. Their name stays on the records.

## Screen

The sign-in screen is a panel in the middle of the page, with the logo, "Email", "Password" and a "Sign in" button. It has no navigation or top bar.
