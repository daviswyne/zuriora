# Test checklist (do this once, in order)

Work on one step at a time. Write down anything that looks wrong and send it back. Do not run `npm audit fix --force`.

## A. Get the code running
1. Open PowerShell and go to the project folder (the one that contains `package.json`).
2. `npm install`
3. `npm run build`  (this has not been run since Phase 1, so an error here is useful news. Send me the whole message.)
4. In the Supabase SQL Editor, open each file in Notepad, copy all, paste, Run. In this order:
   * `supabase/migrations/20261101000000_phase2_library.sql`
   * `supabase/migrations/20261102000000_phase3_learning.sql`
   * `supabase/migrations/20261103000000_phase4_community.sql`
   * `supabase/migrations/20261104000000_phase5_ai.sql`
   (Phase 1 is already done.)
5. `npm run dev`, open http://localhost:3000

## B. Make an administrator
Run in the SQL Editor, with your own email (see README).

## C. Accounts (use a different email for each; plus-addressing like you+teacher@gmail.com works)
Register: a teacher, an institution, a publisher, and two students. Your first student already exists.

## D. Walk through each role
**Institution:** create the institution, copy the join code.
**Teacher + students:** join with the code, approve them as the institution.
**Teacher:** Classes -> new class -> add the students. Quizzes -> paste a 3-question quiz -> assign it to the class. Start a competition.
**Student:** Learn -> do the assignment, check the result page shows explanations. Make a practice quiz. Take it badly three times and see Strict Class appear (the wording should be firm but kind). Create a flashcard deck and study it. Check Rewards shows points.
**Messages:** teacher writes to a student; the student replies. Try block and report. Confirm a student cannot start a chat with another student.
**Publisher:** My books -> add a book, upload a small PDF, submit. **Admin:** approve it. **Student:** open it in the Library.
**AI helper:** ask a question. You should see "Demo answer" (no key). Do NOT add a key until everything else works.

## E. Things I especially want checked
* Does any page show an error or look broken on a phone-sized window?
* Can a student see an answer before submitting? (They must not.)
* Does the Bible verse stay hidden until turned on in Rewards?
* After a student leaves the class, does the teacher stop seeing their quiz results?

Send me what you find, one problem per message if you can.

## F. Premium plan
1. As the administrator, open **Admin** and use **Premium members** to give Premium to one of your test accounts (use its email, 30 days).
2. Sign in as that person. The menu should say **Premium ✓** and the **Premium** page should show the end date.
3. With a free account, open the **AI helper** and ask 4 questions in a row. The 4th should say the free hourly limit is used and mention Premium. With the Premium account, it should keep working.
4. As a free teacher, open a class: the class list works, but progress and topics show a Premium notice. After giving that teacher (or their institution) Premium, the progress table appears.
5. Upload a book as **Paid**, approve it, then open it with a free account (preview only) and with a Premium account (full book).
6. In **Admin**, press **End Premium** and check the person goes back to the free limits.


## G. v8 checks (tick each in a real browser)
- [ ] Home page: click "Kiswahili", the page changes language; click "English" to go back.
- [ ] Sign in and Register show in Kiswahili; the Terms checkboxes still work.
- [ ] First sign-in shows the welcome box once; "Got it" hides it for good.
- [ ] Profile page: "Download my data" saves a JSON file with only your own details.
- [ ] Profile page: deleting a throwaway student account needs the word DELETE, then signs you out.
- [ ] Admin gives a test user Premium for 30 days; their Premium page shows the end date.
- [ ] "Report a problem" opens the Contact page.
- [ ] Disclaimer and Contact pages open from the footer.
