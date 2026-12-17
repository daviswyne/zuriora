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

## H. Account types (v10)
1. Register with Student: no school fields needed, you land on the student dashboard.
2. Register with Teacher and leave the school empty: you are told the school is required.
3. Register with Teacher plus a school: you are a Student, a blue banner says the request is waiting.
4. Open `/dashboard/teacher` as that account: you must be sent away. No class or quiz tools appear.
5. Sign in as administrator: Admin shows the request with school, email and phone.
6. Reject without a reason: refused. Reject with a reason: the person sees it on `/dashboard/apply`.
7. Approve: the person signs in again and now has the Teacher dashboard.
8. As a student, open `/dashboard/apply` and ask again: works only when nothing is pending.

## I. Trust and safety (v13), click through in a browser
1. Register a student and tick "I am under 18". Open Messages: a blue notice says a teacher must confirm you.
2. As that student's teacher (in a class that includes them), open the teacher dashboard: the student is listed under "Students under 18 waiting for you". Press Confirm. The student can now message the teacher.
3. Register a teacher naming a school that has an institution account. Sign in as that institution: "People who say they teach at your school" lists them. Press "I know this teacher". In the admin queue the request shows "Vouched for by ...".
4. Admin: add your school's email domain under "Approved school email domains" (not gmail.com: it must refuse). Register a teacher with an address on that domain, confirm the email from the inbox: the account becomes a Teacher by itself.
5. Check that a teacher registering with a Gmail address is NOT approved automatically.

## J. KSEF projects (v15), click through in a browser
1. As a student: Projects, create a project (try JSS plus "Physics": it must refuse). Open it, write the Abstract, tick done, Save.
2. Score yourself: pick some marks, Save: the total shows.
3. As the teacher of a class that includes the student: Projects lists it. Open it: you can read, not edit. Score it, add feedback. The student sees your total and feedback.
4. As another student or unrelated teacher: the project link shows "not found".
