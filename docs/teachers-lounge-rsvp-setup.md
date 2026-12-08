# Teachers’ Lounge RSVP setup

The form is `teachers-lounge.html`. Netlify stores verified submissions even if Google Sheets synchronization fails. The sync is not connected until the steps below are completed.

1. Create a blank Google Sheet called **Teachers’ Lounge RSVPs**. Keep it private to the people who need the contact details.
2. In the Sheet, open **Extensions > Apps Script**. Replace the starter code with `apps-script/BWU_Teachers_Lounge_RSVP.gs` from this repository. Save it.
3. In **Project Settings > Script Properties**, add `RSVP_SECRET` with a long random private value. Do not place this value in the site code or share it with attendees.
4. In the script editor, select `setup` and run it. Approve the Google permissions. This creates the RSVPs tab and remembers the sheet ID.
5. Select **Deploy > New deployment > Web app**. Set **Execute as** to yourself and access to **Anyone**, then deploy. The secret protects writes to the script. Copy the `/exec` URL; keep it private.
6. In the Netlify project's environment variables, add `LOUNGE_RSVP_SCRIPT_URL` as the web app URL and `LOUNGE_RSVP_SECRET` as the same private value from step 3. Limit both to production Functions. Deploy the site again after setting them.
7. Ensure Netlify Forms detection is enabled. Deploy the site, verify the **teachers-lounge-rsvp** form appears in Netlify Forms, and submit one clearly identified test RSVP from the deployed page. Confirm the submission appears in both Netlify Forms and the Google Sheet. Check Netlify's spam list and function logs if it does not. Do not distribute the page until this end-to-end check passes.

The Google Sheets relay is asynchronous, so the thank-you page confirms Netlify received a form; it does not guarantee the sheet has updated. Failed sync attempts should be reconciled from Netlify Forms. A random submission key prevents a repeated relay of the same modern-browser submission from creating a duplicate row.
