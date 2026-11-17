# Changelog

What changed in Activity Builder, newest first, one section per day. Each entry is a commit's subject. Entries before 2026-10-30 were generated from the git history; from then on every commit adds its own line here (see CLAUDE.md, "Changelog").

## 2026-11-17
- Claude doc updated: the questions-from-type, improve-content, study plan assistant (intake-agent) and chat-assistant flows and the AI flows diagrams for the ready-to-draft step (the Study Plan shows no questions; prepareStudy drafts the interview once the researcher says they are ready) and the chat's languages section (filled only when a translation exists or is on screen).
- The builder's chat no longer talks about a version of the study in another language unless a translation was actually made: the Autotranslate setting every study gets by default no longer counts as one.
- The New study chat can edit a plan that already has more than 15 open-ended questions (it refused every change before); only a change that adds an open-ended question past 15 is held back, as a recommendation rather than a platform limit, and one past 40 questions as the platform's limit.
- Start from an idea: the Study Plan shows only the research goal, learning objectives, audience and study details (no questions, research method or Build study); once the plan is complete the chat asks "Ready for me to draft the interview?" with Draft the interview and Add or change something (a typed yes works too), and the questions are drafted once, then the builder opens. After "Improve it, or build it as written?" the interview is drafted at once. The clarifying questions' choices say "Or type your own answer below."
- The start options read Start from an idea, Start from a file, Start from scratch; every chat box has "AI can make mistakes. Check its answers before you accept them." under it; and the chat review's Improve it button says Accept (Accepted once done).
- Deleting a question or description that has text asks first ("Delete question 3?", no checkbox), and a blank one is deleted at once; a delete no longer shows an Undo message, since the first release won't have undo.

## 2026-11-16
- **Deployed** deploy-2026-11-16-4: 2006071 to https://activity-builder-blush.vercel.app, 29 commits since the last deploy tag
- Prompts intake-agent, questions-from-type and chat-assistant saved in Braintrust after the deploy (study details and url fields, no language check, one question list, descriptions); models unchanged (gpt-6.1-terra low, gpt-6-sol low, gpt-6.1-terra low); flow sync recorded; Claude doc updated.
- A finished review in the chat says "Improved" (and "Added" for a question added) next to the steps where Improve it (Add it) was chosen.
- The "Missing Context for AI" message on a question has no button; the chat review now has a step for each question with probes and no Context for AI, showing a recommended Context for AI (written by rules from the question and the goal) that Improve it fills in.
- Only probes with no Context for AI count as an error (it blocks launch): it shows under the question's probes badge as "Missing Context for AI" with Add context, instead of an error badge in the card header. Every other rule is no longer an error or a warning on the canvas or in the Outline; it is offered as an improvement in the chat review.
- The Outline hides while a review is open in the chat (the sidebar chat takes its width) and comes back as it was when the review is done or skipped.
- While a review waits in the chat, questions can't be selected on the canvas or in the Outline, so a stray click doesn't swap the chat for a question's settings; the review's caret is replaced by Skip review, which closes it with nothing changed and frees the canvas.
- In the chat review, one row under each step holds the back and next icons around the counter on the left and the answers as buttons on the right (Dismiss ghost, Improve it outline, pressed when chosen), with Done on the last step.
- When the AI is busy, "Review my questions" still opens the review steps, from the built-in checks, and says the AI was busy; before, it only gave a count of notes "shown on your cards", which the cards no longer show.
- In the chat review, a line sits above the first answer and under the Back / counter / Next row.
- The chat review waits for answers in the chat box, like the setup's questions: one step per question (its notes combined into one recommendation, named by number only) and per question to add, answered Improve it (Add it) or Dismiss, with Back, the counter and Next or Done; the question is centered and highlighted on the canvas while its step is open, a chosen Improve it shows selected on return, and Dismiss or Next change nothing. Done applies exact rewordings and asks the chat to rewrite the other questions from their notes. Claude doc updated.
- The researcher's own messages sit on the right of the chat. The chat's review steps are laid out like Claude asks several questions before acting: a chip per step (a check once answered) and a Review chip, each step in the same choice list as the setup's questions (with the caret that hides it, the suggestion as plain text, the answers as rows), Back on the left and Next, then "Review answers", on the right; Review lists every answer and Done applies them.
- With the Outline collapsed, the sidebar chat widens into the space it freed (and gives it back when the Outline opens or a question's settings take the column); the floating chat keeps its size.
- The Study Plan has no Cancel button; Build study is its only action.
- The confirmation for deleting the consent form, a background document or a question's image or video has no support text under its title; its body names what is deleted and says it can't be undone, and Delete is enabled only once "I understand this can't be undone" is ticked.
- Deleting a question or a description happens at once, with Undo in the message that follows, as study builders do it; the confirmation stays for removing the consent form, a background document or a question's image or video.
- The delete confirmation and the "Question deleted" message follow the design system: the dialog keeps the Dialog's own width, and the message is the design system's persistent message (ToastInline, info variant) on one line with Dismiss and Undo, at the bottom center (clear of Ask AI), closing after 8 seconds.
- The Start from an idea card ends with "Best if you'd like help figuring out the details."
- A question that is still empty, an empty answer option, or a new choice question whose options are still empty no longer shows an error on its card or in the Outline; other missing required fields are still called out, and an empty question still keeps the study from launching.
- The Start from a file card says it uses AI ("Upload your discussion guide and AI turns it into a study you can edit."), since the AI writes the name, goal, audience and objectives the file does not state.
- On the start cards the "Best if…" sentence is semibold, the only emphasis on each card, so the four ways can be compared at a glance.
- The Start from an idea card reads "Tell AI what you want to learn…" (no "the").
- Start from a file opens the file picker straight from its card, with no page of its own: once a discussion guide is picked, a "Building your study…" screen with a spinner shows while it is read, then the builder opens with its name, goal, audience, objectives and questions (a file with no readable text returns to the cards with a note).
- The New study screen offers four ways in, in one row on a wide screen (two columns, then one, on narrower ones), each named for what you start from: Start from an idea (the AI-guided setup, best if you don't have all the details yet), Start from scratch (best if you want to create your study yourself: name, goal and audience, then a blank builder, no upload), Start from a file (best if you already have a discussion guide: upload your discussion guide first; name, goal and audience are optional and filled in from the file) and Start from a copy (coming soon).
- The "AI-guided setup" card is now "Plan with AI".
- The coming-soon "Import from project" card is now "Copy a study" with a copy icon ("Coming soon. Start from a copy of a study in another project."), so it no longer reads as uploading a file.
- The "How do you want to create your study?" cards say what each way does, then who it is for, without pushing AI on researchers who don't want it: Create from scratch starts in the builder "with optional AI help. Best if you know what you want."; AI-guided setup shapes the study with the AI first, "Best if you want help planning."
- The chat's Attach button sits at the left of the message box, inside its row, as tall as Send (40px) with its proportions kept and fully rounded like Send, with Send on the right (the New activity screen, the setup chat and the builder chat).
- Create from scratch puts the upload below the name, goal and audience; a Description element (text respondents read, with a Description badge, no data collection settings, not counted or checked as a question) can be added from the builder or the type menu; the setup assistant writes study details (links, wording to test, stimuli, task length, device) in their own fields, shown in the Study Plan and read by questions-from-type, so the goal no longer gets a length sentence; screen recording questions carry their link in a url field; the setup assistant no longer checks languages, adds a new set of questions to the one list unless told to replace it, and accepts only 3- or 5-point scales. Prompts intake-agent, questions-from-type and chat-assistant edited in Braintrust; Claude doc updated.
- **Deployed** deploy-2026-11-16-3: 970d18f to https://activity-builder-blush.vercel.app, 2 commits since the last deploy tag
- When the plan shows, the assistant's own "A draft to review comes next" line is dropped, so the reply ends with "Review the plan on the right and click Build study". After "Cut to N questions", the assistant also rewrites the learning objectives so each one still has a question, and says which it dropped. Claude doc updated.
- **Deployed** deploy-2026-11-16-2: 8644a8d to https://activity-builder-blush.vercel.app, 4 commits since the last deploy tag
- Deleting a question, removing a question's image or video, the consent form or a background document now asks first; deleting or duplicating a question shows "Question 3 deleted" or "Question 3 duplicated" with Undo. The chat's attach button is a paperclip with "Attach" beside Send (nobody clicked the "+"); Build study shows a full screen while the study is set up; the question settings no longer show "Back to chat" or the question type; the left panel has an Outline heading instead of a single tab; the card tooltips say Duplicate, Delete, Preview and Ask AI without repeating "question".
- The length conflict is explained in the chat reply (the length asked for, how long the questions take, and both ways out), and the title over the choices is short ("Keep all 12 questions or cut to 5 questions?", every number with its unit) with "About N minutes" under each; the reply no longer says a draft comes next while it waits for the answer. Claude doc updated.
- A stated interview length now shapes the questions the chat drafts too (the assistant is told how many fit, as Build study already was), the latest length the researcher states counts, and a length their own questions or file run over is explained ("You asked for a 10-minute interview, but these 12 questions take about 21 minutes…") with Keep all or Cut to N as buttons; with no length stated, the usual sizing applies. Claude doc updated.
- **Deployed** deploy-2026-11-16: c14590c to https://activity-builder-blush.vercel.app, 4 commits since the last deploy tag
- The New activity chat stops asking when the researcher says so in their own words ("skip the questions", "just build it", "use your best guess") and fills in the rest, saying what it assumed; "not sure" or "you pick" leaves one question to the AI. "What do you want to learn with this study?" is asked only when the researcher has not said what they want to learn, and a skip while it is shown keeps every objective. Zolin's extra questions for what a study needs (links, tagline wording) can now be asked (the code allowed only three). Inferred tags show only in the Study Plan, not in the builder. A screen recording question sets the study to desktop only, and mobile comes back when the last one goes. Prompt intake-agent edited in Braintrust: skip in any words, extra questions only when needed, learning_stated, a one-sentence note when a data collection mode is not available, no research type named, desktop set automatically; model gpt-6.1-terra, effort low. Claude doc updated.
- Claude doc updated, synced from Braintrust: intake-agent (Zolin's 2026-11-14 version: works out the research type and objectives itself, asks for what the type needs, 3 or 5 rating points, a Guide the researcher section) and questions-from-type (Zolin's 2026-11-13 version: Custom studies, one screen-recording question per link, quoted taglines, products on camera); Needs review notes added to their Flow tables.
- Claude doc brought up to date where Zolin reads the flow: the AI flows tab's New activity text describes the current setup (clarifying questions first, "What do you want to learn with this study?", the list of changes and the build question last, the plan not mentioned before it shows), its part 2 diagram is redrawn and part 1's labels fixed, the Sync log has rows for 2026-11-13 and 2026-11-14, and the Study plan assistant tab notes Zolin's 2026-11-14 version and its conflict with the objectives question.

## 2026-11-14
- **Deployed** deploy-2026-11-14: 240a698 to https://activity-builder-blush.vercel.app, 2 commits since the last deploy tag
- A researcher who says to build as written before the build question is asked (in the first message, or in a plain "as written" later) gets the clarifying questions and then the Study Plan, with no list of changes and no build question; the chat now says to review the plan and click Build study whenever the plan appears. Claude doc updated.
- Claude doc updated with the Nov 13 work: a 2026-11-13 brief under Daily sync (the setup step by step, how the chat writes, the Study Plan and builder changes, fixes, and the prompt edits saved in Braintrust to validate), with a section for Zolin on why "What do you want to learn with this study?" is back; item 16 on the Prompt edits for Zolin tab points to it; the Chat quality review and Chat assistant tabs have their current Braintrust text and a dated note.

## 2026-11-13
- **Deployed** deploy-2026-11-13-17: 0113b34 to https://activity-builder-blush.vercel.app, 1 commit since the last deploy tag
- A research goal and audience stated under their labels in a message or file are kept word for word (read by rules with the questions, and put back if the assistant rewrote them), and the setup's replies no longer end with empty lines like "You can continue to the next step." Prompt intake-agent edited in Braintrust; model gpt-6.1-terra, effort low. Claude doc updated.
- **Deployed** deploy-2026-11-13-16: 367d832 to https://activity-builder-blush.vercel.app, 1 commit since the last deploy tag
- The list of suggested changes opens with a transition: "Before I set up the study, I checked your questions against how an AI interview works. Here are the changes I'd suggest for 2 of the 3. Nothing changes unless you say so." (or that they're ready as they are), and a heading reads "and don't assume" instead of "and does not assume".
- **Deployed** deploy-2026-11-13-15: 23305b9 to https://activity-builder-blush.vercel.app, 1 commit since the last deploy tag
- The setup no longer says "Got it": each reply opens with what the answer adds (after the focus, what the study centres on; after the purpose, what the findings will help decide; after the audience, who you'll hear from), the objectives pick is answered with how many things the study covers and how many stay out, and a question with nothing to add before it is shown on its own. Prompt intake-agent edited in Braintrust; model gpt-6.1-terra, effort low. Claude doc updated.
- **Deployed** deploy-2026-11-13-14: db50858 to https://activity-builder-blush.vercel.app, 1 commit since the last deploy tag
- The setup doesn't mention the study plan before it is generated: while the plan is hidden, each assistant turn is told not to talk about the plan or what it added to it (it says what it understood instead), and the app's own lines no longer refer to the plan ("Got it: the study will focus on those.", "Before I set up your study, I need a bit more context."). Claude doc updated.
- **Deployed** deploy-2026-11-13-13: 788b7ec to https://activity-builder-blush.vercel.app, 1 commit since the last deploy tag
- The Study Plan's audience profile no longer carries an Inferred tag: the clarifying questions settle it with the researcher.
- **Deployed** deploy-2026-11-13-12: 7ecf223 to https://activity-builder-blush.vercel.app, 3 commits since the last deploy tag
- The setup's audience question collects what an audience profile needs (role or behaviour and a screening criterion, offered as concrete groups) and the profile it writes follows the audience checklist (market and language when they matter, conflicts of interest kept out); in the Study Plan a question's type is a plain tag, changed by asking the chat. Prompt intake-agent edited in Braintrust; model gpt-6.1-terra, effort low. Claude doc updated.
- Before each clarifying question the setup sums up in a sentence or two what it understood so far, and the message ends with the question itself (the same one the choices show); the Study Plan no longer tags its questions or research goal Inferred (the changes are listed in the chat before the choice, and the goal comes from the clarifying questions), and the line after Improve it says the changes can be undone in the builder. Prompt intake-agent edited in Braintrust; model gpt-6.1-terra, effort low. Claude doc updated.
- **Deployed** deploy-2026-11-13-11: 25f4a25 to https://activity-builder-blush.vercel.app, 1 commit since the last deploy tag
- The list before the build question has a heading per question that says what the changes do, as an instruction ("Question 2: Set a timeframe and make the answer options distinct."), and a bullet per change that starts with a verb (Reword to …, Change answer options to …, Add answer options …, Split into …).
- **Deployed** deploy-2026-11-13-10: 1e2ea7b to https://activity-builder-blush.vercel.app, 1 commit since the last deploy tag
- The list before the build question shows each change itself: the new wording in quotes, the new answer options, or the split, with a short Why under it and a blank line between questions, instead of generic reasons.
- **Deployed** deploy-2026-11-13-9: 2d5d9ab to https://activity-builder-blush.vercel.app, 3 commits since the last deploy tag
- The list before the build question reads as changes to make ("Here’s what I’d change so your questions work in an AI interview: Question 3: replace an unclear timeframe…") and the question after it is "Do you want me to make these improvements, or build it as written?"; typing "make these improvements" counts as Improve it.
- The note the assistant gets when the researcher types instead of sending the ticked objectives no longer mentions a Use the selected button.
- **Deployed** deploy-2026-11-13-8: 108f301 to https://activity-builder-blush.vercel.app, 4 commits since the last deploy tag
- "All of the above" sits under the last learning objective and ticks them all and sends; the "N selected" tag is gone, and ticking one objective still turns on the send button.
- "What do you want to learn with this study?" has no buttons under it (None of the above, Use the selected): ticking at least one objective turns on the chat's send button (the box shows "N selected"), and sending with nothing typed sends the ticked ones; typing your own still works.
- "What do you want to learn with this study?" starts with no objective ticked and has no Select all: the researcher ticks the ones they want.
- **Deployed** deploy-2026-11-13-7: 8b74a5f to https://activity-builder-blush.vercel.app, 4 commits since the last deploy tag
- The setup's last clarifying question is "What do you want to learn with this study?", with the learning objectives to pick one or several (or type their own), when the researcher didn't state them; the pick gets a short acknowledgement, the improvements preview lists each question once, and the reply before the question no longer says to click Build study. Claude doc updated.
- Prompt intake-agent edited in Braintrust: before a question, its reply says only what it understood ("Got it: …") and never why it is asking (it wrote "Understanding what decision the research will inform will help narrow the goal."); model gpt-6.1-terra, effort low. Claude doc updated.
- The setup asks about a purpose or audience a file or message leaves unclear instead of assuming it (one question each, at most 3), as the document reading did before files went to the assistant, and a survey's instruction line ("Please answer the following questions.") is no longer read in as a question. Prompt intake-agent edited in Braintrust; model gpt-6.1-terra, effort low. Claude doc updated.
- **Deployed** deploy-2026-11-13-6: 952926a to https://activity-builder-blush.vercel.app, 2 commits since the last deploy tag
- Before asking "Improve it, or build it as written?", the setup says what it would improve in the researcher's questions and why (or that it found nothing), so the choice is informed; nothing is changed until they choose. Claude doc updated.
- A file sent in the setup, with or without a message, goes to the assistant, which says what it found in it (what it is about, the goal and audience if stated, how many questions, what is missing) before asking for anything; the file's questions are read into the plan word for word. A scanned PDF still goes to the document reading. Claude doc updated.
- **Deployed** deploy-2026-11-13-5: 07ce6b3 to https://activity-builder-blush.vercel.app, 2 commits since the last deploy tag
- "Improve it, or build it as written?" is now the last step before the Study Plan: a file or questions go straight into the conversation with their wording kept, the researcher can talk things through and make changes, and once the plan is ready the chat asks how to generate it; anything else typed while it waits is handled and the question comes back. Prompt intake-agent edited in Braintrust: it no longer asks this itself and doesn't say whether the questions stay as written before the choice; model gpt-6.1-terra, effort low. Claude doc updated.
- A short English message is no longer taken for French (or another language) in the setup: a sentence full of English function words (I, you, why, would, the…) reads as English whatever the letter-pattern detector scores, and French, German and Spanish are still recognized.
- **Deployed** deploy-2026-11-13-4: 78de888 to https://activity-builder-blush.vercel.app, 1 commit since the last deploy tag
- Improve it keeps what the researcher's questions ask: a question is no longer reworded only because an earlier one may cover the same topic (it turned "How would you rate the coffee you received?" into a question about flavor against expectations), and the setup's reply reads as one message: the line on what was improved sits before the call to action to click Build study, the leftover AI-led interview and project settings notes are gone, and the objectives line is reworded. Claude doc updated.
- **Deployed** deploy-2026-11-13-3: c32ec8a to https://activity-builder-blush.vercel.app, 3 commits since the last deploy tag
- With Improve it, the setup's reply no longer says the questions stayed as written when the improvement then reworded them: a line under the reply now says which questions were improved or added (or that their wording was kept), worked out from what changed. Prompt intake-agent edited in Braintrust: in Improve it it leaves the questions' wording to the app's improvement step and never says whether they were kept or changed; model gpt-6.1-terra, effort low. Claude doc updated.
- The AI-guided setup no longer says what it is about to do while it works: choosing Improve it or Build it as written, or picking the improvements, adds no "I will…" reply, and the assistant's reply waits until the questions are drafted, improved or updated, so only the working indicator shows meanwhile.
- **Deployed** deploy-2026-11-13-2: bd14ffb to https://activity-builder-blush.vercel.app, 4 commits since the last deploy tag
- Adopted @discuss-ds/ui 0.37.0 to 0.38.0: the new `QuestionNumberTag` lets the Study Plan number its questions with the same "Question N" tag as the builder.
- Prompts chat-quality-review, intake-agent and chat-assistant edited in Braintrust: the review flags only what breaks an AI interview (assumptions, references to earlier answers or unseen lists, a pick with no options, overlapping questions or options) and never puts answer options in a suggested wording; the two assistants reply in at most about 60 words, ending with one next step, and intake-agent no longer mentions the research method step; models unchanged (gpt-6.1-terra, low). Claude doc needs update.
- The rest of the Nov 13 to-do: the Study Plan numbers its questions with the builder's "Question N" tag (`QuestionNumberTag`, design system 0.38.0, waiting to be adopted); a question's settings offer "Back to chat" and closing them brings the chat back; the right column can be resized from its edge (360 to 640 px) and the floating chat dragged by its header, both kept for this viewer; each study has one chat (no New chat or switcher); a stated length the questions don't fit gets one question to keep them all or cut; a typed "review my questions" runs the review stepper, which now also lists the built-in checks' notes; "Screen recorded study" reads "Screen recording"; the question type is changed only from its tag on the card. Claude doc needs update (review now includes the built-in checks).
- The prototype is scoped down (Tamy and Zolin, Nov 13): the research method is no longer asked or shown (every study is Custom), the Optimize tab and Run quality check are hidden (an error badge says what is wrong on hover), learning objectives are written into the Study Plan and explained in the chat instead of offered as checkboxes, and questions have no objective dropdown; a review asked for in the chat ("Review my questions") and the suggested improvements are answered one finding at a time in a stepper (Back, Next, Done), with the accepted ones applied together. Each part is behind a flag in `src/features.ts`. Claude doc needs update (the method ranking no longer runs, objectives are no longer offered, the review is answered in a stepper).
- **Deployed** deploy-2026-11-13: 28020d2 to https://activity-builder-blush.vercel.app, 2 commits since the last deploy tag
- With Improve it, the AI-guided setup improves the researcher's questions before showing the Study Plan (the chat says "Improving your questions…"): the improvement step, then the quality check's question pass, and a rating whose end labels do not fit its wording gets fitting ones; each changed question is tagged Inferred in the plan, Build study builds exactly that, and in the builder its tag can revert to the original. Claude doc needs update (improve-content now runs in the setup).

## 2026-11-12
- **Deployed** deploy-2026-11-12-2: 23214dd to https://activity-builder-blush.vercel.app, 22 commits since the last deploy tag
- Run quality check no longer judges with AI what the AI wrote and nobody has edited (its questions, and a goal, audience, objectives, welcome or goodbye the AI or the app wrote): no AI notes show on it and no AI review is spent on it, the chat's reply leaves it out, and the chat's own reading is saved and reused while the study is unchanged; the built-in checks still read everything, and an edit brings the AI review back for that part. Claude doc updated.
- Prompts questions-from-type, learning-objectives, intake-agent and populate-repair edited in Braintrust: what they write now meets the quality check's own criteria (the objectives check's standard; one focus not drawn out by an earlier question; options that leave out no obvious choice; no assumptions; never referring to earlier answers); models unchanged. Claude doc updated.
- The AI-guided setup shows the Study Plan only once the AI has written the questions; meanwhile the chat says "Drafting your questions…" ("Updating your questions…" after a change), and the plan no longer shows a checking line.
- With no AI model, the setup's drafted questions are shown at once (only the built-in checks' fixes) instead of the review retrying for minutes while Build study waits.
- The question type badge on a builder card has a down chevron that opens the types to change it, and the Study Plan's question list shows the same type dropdown (instead of the icon) with the Inferred tag beside it; a type changed in the plan goes to the chat, which also writes a choice question's options.
- The AI-guided setup reviews again any drafted question the chat changes (only the changed ones; the others keep their reviewed wording) before Build study, ends the draft review with a saved reading of the questions as they will land, and the builder reads the saved reviews fresh on every run, so Run quality check shows the same question notes the study landed with instead of reading every question again. Claude doc updated.
- In the AI-guided setup, the drafted questions are put in the Study Plan itself once reviewed, so a thumbs down on one (or a request in the chat) changes it; a Custom study with no AI model starts from the template of the closest method, so the Study Plan always has a question list. Claude doc updated.
- When no AI model answers, the AI-guided setup's Study Plan no longer stays on "Drafting the questions…" with Build study disabled: it shows none and Build study works (a draft that failed at once was mistaken for an outdated one).
- Prompt repeated-questions edited in Braintrust: a same-topic suggestion now takes a different angle on what the question is meant to learn and never refers to the respondent's earlier answers ("beyond what you've already shared"); model gpt-6.1-terra, effort low. Claude doc updated.
- The questions the AI writes get up to two repair requests instead of one, a rewrite that points back at earlier answers is never taken (now also "other than what you said", "thinking beyond"), an AI note whose suggested wording is already the text no longer shows, and "since …" counts as a timeframe for the vague-timeframe check. Claude doc updated.
- At Build study in the AI-guided setup, the welcome and goodbye the app wrote get the quality check's message review, and its rewording is taken when the built-in checks agree; the researcher's own messages are not touched. Claude doc updated.
- The questions the AI-guided setup drafts are reviewed against best practices (objective coverage, wording, repeats, the built-in checks' fixes) before Build study is offered; they show at once with "Checking the questions against best practices…", and a rewording that points back at earlier answers is never taken. Claude doc updated.
- The AI-guided setup drafts the study's questions as soon as the research method is settled, so the Study Plan's Question list shows them before Build study (which uses the same ones); a Custom study (method skipped or none fitting) now gets AI-written questions from its goal, audience and objectives instead of none; every question the AI wrote carries its own Inferred tag, in the Study Plan and on its card in the builder. Claude doc updated.
- In Create from scratch's upload zone, "click to upload" turns the accent colour on hover.
- In Create from scratch's upload zone, "click to upload" uses the ghost button's label style.
- Create from scratch's upload zone now says "Drag a brief or discussion guide here, or click to upload", so it is clear a file can be dropped on it.
- The app opens on the New study screen (how do you want to create your study?) instead of the last study; existing studies are still a pick away in the study menu.
- In the AI-guided setup, hovering or focusing the chat box's + button shows an "Add" tooltip, and the button's label is now "Add" (an app-side workaround until the design system's ChatInput has one).
- In the AI-guided setup, a file can be dragged onto the chat box to attach it: the box highlights while the file is over it, and a file of another type says it can't be attached.
- The AI-guided setup's instruction now reads "Get started by attaching a discussion guide, or by describing what you want to learn."
- The AI-guided setup's first screen names the file option first ("Attach a brief or discussion guide, or describe what you want to learn.") and its message box shows an example goal instead of repeating the instruction.
- The Optimize tab's count badge border uses the same soft red as the error badge on question cards, in place of the strong red.
- The count badge on the Optimize tab has a red (destructive) border.
- The left bar's Outline and Optimize tabs have icons (a clipboard and a sparkle), drawn as lines and filled on the selected tab.
- **Deployed** deploy-2026-11-12: c916d44 to https://activity-builder-blush.vercel.app, 10 commits since the last deploy tag
- The AI-guided setup's first screen has the same Back button as Create from scratch (outline, "Back") in place of the small "Back to the ways to start" link button.
- In Create from scratch, the Study name and Research goal labels end with a red asterisk to show they are required, and the Audience profile label no longer says "(optional)".
- In Create from scratch, the file upload is now at the top, above the study name, without the "Import a file (optional)" label.
- The Create from scratch page title is aligned to the left, with no support text under it.
- In Create from scratch, Create study stays disabled until the study name and research goal are filled in, also with a file attached; the file adds its questions, the learning objectives and, when left empty, the audience, and never changes the name or goal typed. Claude doc updated.
- In Create from scratch, an attached file is now analyzed when the researcher clicks Create study, not as soon as it is attached: the study opens in the builder with the file's questions and what the AI read from it, and with a file the name and goal can be left empty (they come from the file). Claude doc updated.
- Create from scratch is now a single page whose button always reads Create study: a file is analyzed as soon as it is attached (the empty fields fill in and its questions are counted), and Create study opens the builder with the file's questions, the learning objectives and audience the AI read from it, and the Custom research method; the learning objectives and research method steps are gone. Claude doc updated.
- Analyze in Create from scratch no longer puts a file's whole first paragraph in the research goal: when the file does not label its goal, the AI writes it from the text, and with no model the rules leave out a "Who:" audience line and words that introduce the questions ("Some questions I had in mind:"); a "Who:" line is read as the audience. Found with the Harbor Bean notes of the usability test script. Claude doc updated.
- Create from scratch now starts on one page with the study name and research goal (required), the audience profile (optional) and a file to import (optional): with no file, Create study opens the builder straight away; with a file, Analyze fills in what was left empty, and the learning objectives and research method steps that follow can both be skipped (a skipped method is Custom). From Zolin's feedback in the 2026-11-10 meeting. Claude doc updated.

## 2026-11-10
- **Deployed** deploy-2026-11-10-11: 29c8de3 to https://activity-builder-blush.vercel.app, 2 commits since the last deploy tag
- The welcome the app writes ends a shortened topic at a clause break ("…using its mobile order-ahead app", not "…its mobile order-ahead"), and the goodbye thanks respondents for a thing in every research method ("We really appreciate your honest views", not "appreciate sharing your habits and views"). Found while checking the new usability test script in the Claude doc (Usability test: AI-guided setup, with two example documents).
- **Deployed** deploy-2026-11-10-10: 5dc07bf to https://activity-builder-blush.vercel.app, 2 commits since the last deploy tag
- In the New study chat, the recommended research method shows Recommended as a tag beside its name, as on the Create from scratch cards, instead of starting its support text with "Recommended.".
- **Deployed** deploy-2026-11-10-9: 4de4469 to https://activity-builder-blush.vercel.app, 3 commits since the last deploy tag
- After Build as written, the New study assistant no longer asks how to handle a question (split it or keep it): a rating that came with its answers listed but no scale takes them as its scale, and the prompt never suggests or asks about rewording, splitting or retyping the researcher's questions. Prompt intake-agent edited in Braintrust; model gpt-6.1-terra, effort low.
- A diary study request goes ahead as an AI Interview with the Diary Study method instead of being declined. Prompts intake-agent, intake-clarify and intake-conversation edited in Braintrust; models unchanged.
- The AI sets a research method without asking only when the study is what the method is about: a borderline match is recommended, not set. Prompt research-type-ranking edited in Braintrust; model gpt-6-luna, effort none. All four prompt changes are listed for Zolin in the Claude doc (Braintrust > Prompt edits for Zolin, items 10 to 13). Claude doc updated.
- The welcome the app writes no longer drops the last word when it shortens the topic at a word boundary ("…perceive Northwind." is now "…perceive Northwind Bank."), and the goodbye no longer copies a pronoun from the research goal that points at nothing ("help us inform its brand positioning" is now "help us inform the brand positioning"; with "it" or "they" it says the topic instead). Found in an end-to-end test of Brand Perception.
- **Deployed** deploy-2026-11-10-8: fda980c to https://activity-builder-blush.vercel.app, 4 commits since the last deploy tag
- A brand or product name the study uses is no longer marked as a possible typo: a capitalised word written the same way in two or more of the study's texts, or in its name, is read as a name (a Brand Perception test had 13 "Possible typo" notes for the bank's name); a misspelling of the name, and grammar marks, still show.
- The New study chat no longer says diary studies are unavailable, now that Diary Study is a research method; found in an end-to-end test of the new methods.
- The researcher always gets a recommended research method: when no method clearly fits the study, the AI now recommends the closest one and says it is the closest (it never sets it on its own). Prompt research-type-ranking edited in Braintrust (the list is never empty; the reason says why the first is the closest); model gpt-6-luna, effort none. Claude doc updated.
- **Deployed** deploy-2026-11-10-7: 2ea05a2 to https://activity-builder-blush.vercel.app, 2 commits since the last deploy tag
- Nine research methods were added for AI Interviews, each with its template questions, starting settings, welcome and goodbye wording and rules fallback: Brand Perception, Pricing / Value, Diary Study, Customer Journey / Path to Purchase, Win / Loss Interviews, Employee Experience, Usage & Attitudes, Card Sorting and Co-creation / Ideation. The research method list in Settings now scrolls instead of running off the screen. Prompt research-type-ranking edited in Braintrust: its no-fit example is now museum wayfinding instead of employee wellbeing; model gpt-6-luna, effort none. Claude doc updated.
- **Deployed** deploy-2026-11-10-6: dbec101 to https://activity-builder-blush.vercel.app, 2 commits since the last deploy tag
- When Braintrust fails for a moment (it answered 502 on and off today), the server asks again twice and uses the last copy of the prompt it read, instead of failing every call to that prompt for a minute; when it still can't reach Braintrust the researcher is told the AI is busy, not that it isn't set up (no API key). Claude doc updated.
- **Deployed** deploy-2026-11-10-5: 3e8b2b9 to https://activity-builder-blush.vercel.app, 2 commits since the last deploy tag
- A survey document laid out with "Question N" labels and wrapped lines is read as its questions with their options (it came out as fragments and section headings), and when the rules still misread a document in Improve it, the AI reads it instead; a split choice question asks its second part openly instead of copying the first one's options. Claude doc updated.
- **Deployed** deploy-2026-11-10-4: 0b6885d to https://activity-builder-blush.vercel.app, 2 commits since the last deploy tag
- Building as written now keeps every pasted question: a first message's questions are read into the plan by rules even when the assistant makes no tool call (it once fell back to the template), a numbered list typed on one line is read with its inline options, the goal no longer ends with "Here are my questions:", a scale with no stated ends gets ends from its wording, and the app-written welcome keeps how the interview is structured. Claude doc updated.
- **Deployed** deploy-2026-11-10-3: e1863eb to https://activity-builder-blush.vercel.app, 3 commits since the last deploy tag
- Prompt improve-content edited in Braintrust: it never cuts a question to one of its parts, and gives a two-in-one question as "split" (two questions) or keeps the main one with the others as "probes"; improve-repair never drops part of what a question asks; model gpt-6-sol, effort low. The repair request no longer rewrites a question whose change waits for the researcher (in a live test it overwrote the split), and a lead-in that is a sentence of its own ("Now let's move on to delivery.") is dropped whole. Claude doc updated.
- When the AI improves a question that asks two things, nothing is dropped any more: "X and what Y?" becomes two questions, and a text with several questions keeps the main one with the others added to its Context for AI for the moderator to ask; a rewrite that would drop one of them is not used, and the cleanup before landing does the same.
- **Deployed** deploy-2026-11-10-2: 55f9485 to https://activity-builder-blush.vercel.app, 3 commits since the last deploy tag
- The cleanup before landing now also runs when the researcher picks "Build with these improvements" (only "Build as written" keeps their text), and a scale it resizes has its "1 to 10" wording changed to match; found in a live test of the New study chat. Claude doc updated.
- A study the AI built or improved ("Improve it") now lands with the built-in checks' mechanical fixes already made (unsupported or repeated options, scale size and ends, probes on closed questions, lead-ins, a way out, two-in-one questions, the welcome basics, the length, Computer for screen recording), with no extra model call; the AI never writes "Other, please specify", and in a study built as written it is an error that blocks launch. Claude doc updated.
- **Deployed** deploy-2026-11-10: 96f822a to https://activity-builder-blush.vercel.app, 2 commit since the last deploy tag

## 2026-11-09
- In Create from scratch, the title and the step's intro text are now centred above the Stepper.
- **Deployed** deploy-2026-11-09-8: 2d4e739 to https://activity-builder-blush.vercel.app, 2 commit since the last deploy tag
- Adopted @discuss-ds/ui 0.36.0 to 0.37.0: Create from scratch now shows its four steps with the design system's new Stepper (done, current and upcoming steps, joined by a line) in place of the progress bar.
- **Deployed** deploy-2026-11-09-7: f6ab01d to https://activity-builder-blush.vercel.app, 2 commits since the last deploy tag
- In Create from scratch, the research method step now shows at most three methods as cards, ranked by the AI from the confirmed name, goal, audience, objectives and the file's questions; the first is marked Recommended with the AI's reason and chosen. Analyze no longer picks the method. Claude doc updated.
- **Deployed** deploy-2026-11-09-6: a525a6e to https://activity-builder-blush.vercel.app, 2 commits since the last deploy tag
- Create from scratch now has four steps: import a file, study details (name, research goal and audience profile as a text box, all required), learning objectives drafted by the AI from the confirmed goal, audience and file (edit them and click Next), then the research method. Claude doc updated.
- **Deployed** deploy-2026-11-09-5: a6a02b6 to https://activity-builder-blush.vercel.app, 3 commits since the last deploy tag
- In Create from scratch, the audience profile now sits under the research goal in the details step, the research method has its own last step, and the buttons that remove a learning objective are destructive (red).
- Prompts study-naming and document-read edited in Braintrust: the naming rule now says to name the behaviour with the business's term (abandonment for a checkout, churn for a subscription, conversion for a funnel), never a metric word that does not fit, and to pair a metric word with "reasons", "drivers" or "barriers"; model gpt-6-luna, effort none. Claude doc updated.
- **Deployed** deploy-2026-11-09-4: df3efef to https://activity-builder-blush.vercel.app, 4 commits since the last deploy tag
- Study names now follow one Topic + angle rule from research-ops naming practice (a 2 to 6 word noun phrase, method only when it is the point, no filler, dates or codes, neutral, different from the project's other studies): prompts study-naming and document-read edited in Braintrust with the same rule (model gpt-6-luna, effort none), both are told the project's study names, and the rules' fallback name stops before the goal's reason and never ends on a small word. Claude doc updated.
- In Create from scratch, Skip is now an outline button (Analyze, Next and Create study stay primary), Cancel is gone, and Back on the first step returns to the ways to create a study.
- Create from scratch now starts with only a file import: Skip with no file, Analyze once one is attached (it shows the questions found in the builder's stat cards), then Next. The second step takes the study name, research goal, learning objectives and research method (a dropdown), pre-filled from the file; the third the audience; the file's questions land in the study as written. Claude doc updated.
- **Deployed** deploy-2026-11-09-3: 0b4f8a1 to https://activity-builder-blush.vercel.app, 6 commits since the last deploy tag
- The Create from scratch steps have more room between the heading, the fields and the buttons, and between the objectives, audiences and research methods in their lists.
- In the Create from scratch steps, a selected field's focus outline is no longer cut off at the edges.
- The Create from scratch steps now have Back on the left (outline, with a left arrow, from the second step), Cancel in the middle (back to the ways to create a study) and Next on the right with a right arrow.
- The Create from scratch steps now sit in the middle of the screen with Back and Next right under the fields; the long research method list scrolls with the buttons still in view.
- Create from scratch no longer shows a Study Plan beside the steps: the steps sit in one centred column, and Create study opens the builder with everything already in the study.
- **Deployed** deploy-2026-11-09-2: a7f1943 to https://activity-builder-blush.vercel.app, 2 commits since the last deploy tag
- Create from scratch is now a step-by-step setup: study name (with an optional file to import), research goal, learning objectives, audience profile and research method, with a Study Plan beside the steps that fills in as you go; the goal, objectives and audience can be skipped, and the study opens in the builder with everything filled in.
- **Deployed** deploy-2026-11-09: 480b2d3 to https://activity-builder-blush.vercel.app, 9 commits since the last deploy tag
- The Research method card in the Study Plan no longer lists the question order among the settings the method sets.
- The New study chat no longer asks which language to translate from when everything was written in English: only the researcher's own questions and files are read for the language, and only a mix of supported languages (English and Spanish) asks. Claude doc updated.
- The Study Plan's subtitle now says to review the plan, keep refining it with the AI in the chat, and click Build study to keep refining in the builder; the note under the question counts is gone.
- In the New study chat, a message typed while the learning objectives are offered now keeps the ticked ones (no need to click Use the selected) and the assistant does what the message asks; a message that turns them down gets different ones to pick, like None of the above. Claude doc updated.
- The research method question in the New study chat now asks "Which research method fits your study? Pick one, or skip for now." instead of saying it recommends one (the Recommended option already says so).
- In the New study chat, a request typed while the learning objectives are offered ("Let's draft the questions") now goes to the assistant, which does it and offers the objectives again, instead of answering "I couldn't use that." Claude doc updated.
- Questions the AI drafts in the New study chat are no longer reviewed again when the study is built (no "I reviewed what you wrote" suggestions on them, nor on objectives picked from the AI's draft); the assistant now rewords its drafted questions in the same turn when the built-in checks mark them, and the checks flag a question with several question marks as several questions in one. Claude doc updated.

## 2026-11-06
- Claude doc updated for Zolin: a "Changes since the review" section on the 2026-11-06 sync tab (prompt changes, the Study Plan, the Optimize-only notes, the new overlay token), plus the Research type choice and ranking flow rows.
- **Deployed** deploy-2026-11-06-3: 2659e12 to https://activity-builder-blush.vercel.app, 8 commits since deploy-2026-11-06-2
- When the AI cannot tell which research method fits (Improve it), the chat now asks, showing the methods that work with the data collection mode; only Skip leaves the Research method card out of the Study Plan. Claude doc updated.
- The Study Plan in the New study chat now appears only once the Build study button does (it stays after that), and the Inferred tag on the Research method card has its thumbs up and down again.
- The Research method card is titled with the method's name, and the chat no longer shows the "Review the study plan on the right, then click Build study" box (nor its "Choose a different research method" button; the Inferred thumbs down on the card does that).
- Study Plan in the New study chat: the questions are always shown (no Show/Hide button); the Setup card is now a Research method card (what the method is about and the settings it sets automatically) that appears once a method is chosen or inferred; the plan is shown only once the Build study button appears.
- Fixed the New study chat failing with "I couldn't reach the AI service" after the learning objectives step: a question linked to an objective number past the drafted list crashed the turn; that question now simply keeps no objective.
- Prompts intake-agent and intake-clarify edited in Braintrust: the question is as short as possible without losing information and never lists the choices (the buttons already show them), so a question like "Which area do you most want to understand: A, B or C?" becomes "Which area matters most to you?"; models unchanged (gpt-6.1-terra low, gpt-6-luna low); Claude doc updated.
- Added a back arrow icon to the "Back to the ways to start" button in the New study chat.
- **Deployed** deploy-2026-11-06-2: be4fef6 to https://activity-builder-blush.vercel.app, 38 commits since deploy-2026-11-06
- Adopted @discuss-ds/ui 0.35.0 to 0.36.0 and @discuss-ds/tokens 0.3.0 to 0.4.0: a new overlay (destructive text coral at 20%) for hovering components with the destructive soft background; the error badge on question cards uses it on hover.
- The error badge on a question card takes the design system's dark overlay on hover.
- The question type badge shows the default cursor, not the hand, since it is no longer clickable.
- Removed the hover pop-up from the error badge on question cards; clicking the badge still opens the question's note in Optimize.
- The Optimize card for a group of errors has the same header as its row ("Question 3 · 2 errors") with no repeated title; the fix for "Other, please specify" on a closed question is now to turn it into "None of the above" (blank options in the same group are dropped too), with no AI call; the note now says so ("… isn’t supported on closed questions. Change it to “None of the above”.").
- In Optimize, a card with more than one error is one row ("Question 3 · 2 errors") whose card lists them and has one Fix; other notes are unchanged.
- A question with errors shows a red badge reading "1 error", "10 errors" beside its type tag (errors only); clicking it opens that question's note in the Optimize tab. The "Question N" tag is back to a plain drag handle with no error state.
- Removed the AI notes and the Quality check bar from the research goal, audience profile, learning objectives, consent, welcome and goodbye cards too (notes are only in the Optimize tab); docs updated, Claude doc needs update.
- Removed the AI notes and the Quality check bar from the question cards: notes are now handled only in the Optimize tab.
- Moved the "Question is blank" note off the question card: it now appears only in the Optimize tab, with its Write the question and Remove actions.
- Removed the hover pop-up from the Expected completion time card in the Summary; it still turns yellow when the interview is too long, and "Shorten the interview" stays in the Optimize tab.

- Prompt intake-clarify edited in Braintrust: it now gives a `reason` (what it noticed and why the focus, purpose or audience stayed unclear), which the chat shows before "Before I draft your study plan, I need a bit more context to get started."; model gpt-6-luna, effort low; Claude doc updated.
- The New study chat's message box points at the options when a question has some ("Select one of the options above or describe the focus of your new study" for a focus question, otherwise "…or type your own answer").
- When a researcher has not said what to study, the New study chat can offer topics from the project's other studies as choices, the question stays "Which is the focus of your research?" and the assistant's lead-in says "Expanding on your previous studies in <project>. Here are a few possible directions."; Claude doc updated.
- When a study names a country the project is not set up for, the chat offers two choices: the project's market, or adding the named country to the project, which keeps it as written.
- The New study cards' hover border is the design system's accent (orchid 500) instead of the primary purple.
- The New study cards show a drop shadow on hover.
- The New study card "Import a study" is now called "Import from project".
- The three ways to create a study show each card's icon above its heading.
- Optimize's Apply all button has a check-circle icon.
- The question type tag on the card only shows the type again, with no dropdown; the type is changed in the question's settings.
- The Errors and Quality cards in Optimize no longer open a pop up on hover.
- Removed the tooltip from the Run quality check button. Claude doc needs update.
- Run quality check moved from the Summary to the Optimize tab, under the Errors and Quality cards. Claude doc needs update.
- The text under Run quality check is now the button's tooltip, without the sentence about built-in checks. Claude doc needs update.
- Optimize's filter now picks a type of note (Must fix, Recommendation, Advisory, Suggested improvement, New question, Possible typo) instead of a question or card. Claude doc needs update.
- The AI's notes no longer show on the question, goal, audience, objectives and message cards; they are listed only in the Optimize tab. Claude doc needs update.
- Recorded the rule that Optimize lists every note a card shows (goal, audience, objectives included) and never the Inferred tags; no app change. Claude doc needs update.
- Claude doc updated, synced from Braintrust: platform-facts (saved by Zolin, v2, gpt-6-luna) recorded as a baseline; its Platform facts tab already matched, and a Sync log row was added.
- **Deployed** deploy-2026-11-06: 4f0b04d to https://activity-builder-blush.vercel.app, 2 commits since deploy-2026-11-05-10 (no app changes, a sync-log entry and the deploy record)

## 2026-11-05

- **Deployed** deploy-2026-11-05-10: 1c606b4 to https://activity-builder-blush.vercel.app, 11 commits since deploy-2026-11-05-9 (Kirsten's guided setup feedback and the card, Optimize and Summary follow-ups)
- A note shows every action it offers, on the canvas card and in Optimize: Link to objective beside Remove for a question not linked to an objective, Write the question beside Remove for a blank question, Write it yourself beside Add context; Optimize's completion-time note has Shorten the interview.
- The type tag on a question card has a caret that opens the list of question types, so the type can be changed from the card as well as from the question's settings.
- Optimize lists the notes about the interview as a whole, the research goal, the audience profile and the learning objectives first, above the welcome screen's; the tabs row keeps its height when Optimize has no Apply all.
- The Errors and Quality cards moved from the Summary to the top of the Optimize tab, above its filter; the Summary shows Open-ends and Closed-ends cards, the number of open-ended and of other questions.
- Question types read Open end and Select multiple (were Open ended response and Select all that apply); a question card no longer shows the Must fix tag: with a Blocking note its Question N tag takes the destructive tag colours and shows the error icon, with the drag grip back on hover.
- Every icon button on the question and message cards (Duplicate, Delete, Preview, Ask AI, Move up, Move down, Add a question below) has a tooltip; the eye is back as Preview question (coming soon); the question, welcome and goodbye cards show the pointer, since a click opens their settings.
- The Question N tag on a card shows the drag grip all the time in place of the type icon (the type and its icon are the tag beside it).
- A question card's type tag shows the type's icon and the same name as the Question type selector.
- A question card's number of probes sits at the bottom of the card, on the left; the type stays in the header.
- The learning objectives question is one short line ("Keep the learning objectives you want, or type your own."), and Build study moved to the Study Plan, right of Cancel; the chat says to click it there.
- From Kirsten Nantz's guided setup feedback: question cards show their type and number of probes; a new question starts open-ended and shows no errors until written; deleting a question, and every Fix, Apply, Remove or Combine, shows a toast naming what changed with Undo; the card's eye icon (it did nothing) is gone; note buttons say Apply and Apply all throughout; an out-of-scope question says it is not linked to a learning objective and offers Link to objective; Context for AI notes name the question's settings; the Quality card opens over the page (no longer cut off) and its questions are links; the Summary explains Run quality check and that the time includes probes; in the setup chat, Use the selected and Build study are buttons, the Study Plan's questions are hidden behind Show the questions with a line that they are edited in the builder, the plan stacks in one column when narrow, Closed-ends is spelled right, the goal, audience and objectives start with a capital, a long pasted brief starts collapsed, and Build it as written offers to ask questions written about respondents (they) as you. Claude doc updated.
- **Deployed** deploy-2026-11-05-9: edf3442 to https://activity-builder-blush.vercel.app, 2 commits since deploy-2026-11-05-8 (the Optimize count colour)
- The number on the Optimize tab uses the destructive colour tokens (the soft red fill, border and text the design system uses for red tags and cards).
- **Deployed** deploy-2026-11-05-8: bf58a44 to https://activity-builder-blush.vercel.app, 1 commit since deploy-2026-11-05-7 (the design-system update; shipped alone because it touches package.json)
- Adopted @discuss-ds/ui 0.34.0 to 0.35.0: the Outline marks a question with an error by the exclamation circle in the error colour and one with a warning by the exclamation triangle in the warning colour (hover fill and selected border follow), the same icons as in Optimize.
- **Deployed** deploy-2026-11-05-7: f9eea79 to https://activity-builder-blush.vercel.app, 13 commits since deploy-2026-11-05-6 (the Optimize tab's flat list, filter, card, typos and new questions, the scrollbar, and the prompt follow-ups)
- Prompts improve-content and chat-assistant edited in Braintrust, following Zolin's size definition: dropping or replacing an unsupported answer option and adding the second learning objective are minor changes (what an option means, and objectives beyond two, stay major), and chat-assistant undoes the last change on request with undo_last_change. Claude doc updated.
- Test fix: the prompt check test expects new-activity-intake to read only the inferred field (the previous commit left it expecting as_written).
- Prompt welcome-goodbye-review edited in Braintrust: the welcome paragraph limit is 2,000 characters (it said 500; the goodbye stays 800), as decided with Zolin; the as_written field is no longer expected from new-activity-intake, so its false warning is gone. Claude doc updated.
- Optimize also lists the questions the AI recommends adding (from the learning objectives or the chat), each labelled New question above the question it would go before, with Create adding it at that place; the left bar's lists scroll without a visible scrollbar.
- A selected warning row in Optimize takes its border in the same colour as its icon.
- In Optimize, a typo inside the words an AI rewording replaces is already fixed in that rewording and has no row of its own; Apply writes the corrected text.
- In Optimize an error shows the exclamation circle in the error colour and a warning the exclamation triangle in the warning colour (they were both triangles).
- Optimize lists the notes in the order of the questions on the canvas, not by severity; the canvas no longer highlights the words of an AI rewording or shows its card on hover (only typo underlines stay), so a rewording is shown only from the Optimize tab.
- The buttons on every Optimize card sit at its right edge, Dismiss then the main button.
- In Optimize, a rewording opens right below the card it is about, as wide as that card, and follows it while the canvas scrolls; other notes still open beside the list.
- The Optimize card is redesigned after Grammarly's: a coloured strip with the note's icon, kind and where it is, then the title, the change with the old words struck in grey and the new ones highlighted in the success colour, the explanation, and the main button with Dismiss beside it.
- The Optimize list is one flat list with no headings per question or card (Must fix first, each row says where it is), and a dropdown under the tabs filters it by question or card; Apply all applies what the filter shows.
- **Deployed** deploy-2026-11-05-6: ed8b8f2 to https://activity-builder-blush.vercel.app, 2 commits since deploy-2026-11-05-5 (typos and severity icons in the Optimize tab)
- The Optimize tab lists typos too, each with its correction to Fix or Dismiss (Apply all fixes them first), and its rows look like the Outline's question rows: a warning triangle in red for Must fix and amber for warnings and typos, an info mark for advisory notes and the AI sparkle for suggested improvements, in place of the coloured dots.
- **Deployed** deploy-2026-11-05-5: 3104017 to https://activity-builder-blush.vercel.app, 3 commits since deploy-2026-11-05-4 (thumbs up and down to Braintrust; shipped alone because it touches api/)
- A thumbs up or down on a reply in the New study chat or the builder chat is saved in Braintrust on the logged call that wrote it (user_rating 1 or 0); a thumbs down asks what went wrong, with reasons to pick and a box for more. Claude doc updated.
- Prompts intake-agent and chat-assistant edited in Braintrust: a question about what the platform can do beyond their short facts now goes to check_platform, whose answer they pass on (they say they can't confirm only when it can't); model gpt-6.1-terra, effort low. Claude doc updated.
- **Deployed** deploy-2026-11-05-4: bc2e5f8 to https://activity-builder-blush.vercel.app, 2 commits since deploy-2026-11-05-3 (chat polish and the check_platform tool)
- The New study chat and the builder chat can look up what AI Interviews support: a check_platform tool asks the platform-facts prompt the researcher's question and passes its answer on, or says it can't confirm when no model answers. Claude doc updated.
- The New study chat's option lists can be collapsed from their header; the suggested improvements before building show as cards with the change struck and bold; the research method in the Study Plan explains itself on hover; and the button that opens the chat is raised and says Ask AI.
- **Deployed** deploy-2026-11-05-3: 10b5c22 to https://activity-builder-blush.vercel.app, 2 commits since deploy-2026-11-05-2 (the Optimize tab; shipped alone because it touches src/state)
- The left bar has an Optimize tab beside Outline: every note on the study (built-in checks, AI notes and suggested improvements) in one list, Must fix first and then by question, with a card beside the list that shows the change and applies or dismisses it; the header button becomes Apply all there when more than one note can be applied. The notes on the canvas are unchanged.
- **Deployed** deploy-2026-11-05-2: 8b35231 to https://activity-builder-blush.vercel.app, 2 commits since deploy-2026-11-05 (the New study cards and Create from scratch)
- New study now opens on three cards: Create from scratch (a study name and a research method, then a blank study in the builder), Import a study (coming soon) and AI-guided setup (the chat as before).
- **Deployed** deploy-2026-11-05: 6a78d52 to https://activity-builder-blush.vercel.app, 4 commits since deploy-2026-11-04-8 (the Daily sync tab, the Study Plan layout, and batch 1 of the Nov 5 meeting)
- From the Nov 5 Design alignment meeting: Customer Satisfaction is a research method again (Zolin kept it); the welcome screen may be up to 2,000 characters and the goodbye up to 800, and "Welcome message" is now "Welcome screen"; the learning objectives come all ticked with Select all, Use the selected and None of the above always shown, and a question that reads as a check of the objectives from the goal; the status says "Checking what I need to know..." while the AI decides what to ask; a document or questions that don't say what the study is for get the goal question with choices (intake-clarify asked once more); after Improve it the suggestions are applied before landing and can be reverted from the Inferred tag; every clickable element shows the pointer. Claude doc updated (New activity (intake), AI flows, Daily sync, Code changes for Tamy).
- The Study Plan shows the Learning Objectives under the Research Goal (in the side column, above the Audience Profile), and the Question list no longer has a collapse button.
- Claude doc updated, synced from Braintrust: chat-assistant (randomization fact), intake-agent (objectives only through update_plan, one thing per question, product facts and countries from chat-assistant) and research-type-ranking (reason every time a method is listed); text copies already matched, Decision rows flagged for review and three Sync log rows added.
- The Claude doc has a Daily sync tab with one brief per weekday for the Tamy and Zolin alignment (what went live, what to decide, what to agree on, and an Outcome for each item), starting with Nov 5; docs/workflows.md says how each day's brief is made. Claude doc updated.

## 2026-11-04

- **Deployed** deploy-2026-11-04-8: b4e5e50 to https://activity-builder-blush.vercel.app, 3 commits since deploy-2026-11-04-7 (Batch E: three rounds and the as-written lock, rules first, the writing model per call; touches api/chat.ts, shipped as one batch with the two app-only commits of the same request)
- The server can ask a prompt's writing model (`writing_model` and `writing_effort` in its Braintrust metadata) for the calls that write plan content, and the study plan assistant says so for its turns that write the goal, objectives or questions, so the saved model can be a cheaper default; nothing changes until Zolin adds the metadata, and a prompt save through the script keeps it. Claude doc updated (Study plan assistant, Code changes for Tamy); Claude doc needs update (the prompts-in-braintrust skill, Skills tab).
- The New study chat reads more of what you type by rules, with no assistant call: the first message of questions you chose to build as written, and your answers to the questions the rules ask (a rating's scale, a choice's options, the goal, the audience, typed objectives); the assistant takes what the rules cannot read and everything in Improve it. Claude doc updated (Study plan assistant, Code changes for Tamy).
- The study plan assistant takes at most three model rounds per typed turn (it was six) and, when you chose Build it as written, can no longer reword, retype or remove your questions on its own: it shows the change in its reply and makes it when you ask; their scale, options and single or multiple choice still fill in. Claude doc updated (Study plan assistant, Code changes for Tamy).
- **Deployed** deploy-2026-11-04-7: e053a77 to https://activity-builder-blush.vercel.app, 1 commit since deploy-2026-11-04-6 (attached files stay with the study and go with every assistant turn; shipped alone because it touches src/state)
- The files you attach in the New study chat now stay with the study: the study plan assistant, the conversation reply and the builder chat assistant get all of them (a second upload is added alongside the first, up to 20,000 characters in all) on every turn, so you can refer to a document long after attaching it; a file attached in the builder chat is kept the same way, and a file can be removed on the Background context card. Claude doc updated (Chat assistant, Study plan assistant, Conversation (intake), Code changes for Tamy).
- **Deployed** deploy-2026-11-04-6: dbb6c08 to https://activity-builder-blush.vercel.app, 1 commit since deploy-2026-11-04-5 (the research method step: skip, a recommended method with three alternatives, typed skip / you pick)
- The research method step of Manual gets a way out and fewer options: "Not sure, skip for now" leaves the method as Custom (a general open-ended interview, to pick later in Settings); outside a clear fit it shows the first ranked method as Recommended with the AI's reason, the next three, Show all methods and the skip, and the full list only on request; typed "skip", "don't know", "not sure" skip and "you pick", "whatever you suggest" take the top-ranked method, read by rules with no model call. Claude doc updated (Research type ranking, Priority rows 15 and 16, Code changes for Tamy).
- **Deployed** deploy-2026-11-04-5: 10f6d56 to https://activity-builder-blush.vercel.app, 1 commit since deploy-2026-11-04-4 (Customer Satisfaction removed as a research method)
- Customer Satisfaction is no longer a research method (it is not one of the 17 study types): a satisfaction study gets the ranked list or Custom, the AI no longer sets a method for it on its own, and a study saved with it loads as Custom; the ranking prompt's fallback example is now gym members leaving, as in Braintrust. Claude doc updated (Research type ranking, Open decisions, Code changes for Tamy).
- **Deployed** deploy-2026-11-04-4: 0be4876 to https://activity-builder-blush.vercel.app, 1 commit since deploy-2026-11-04-3 (the attached file reaches the study plan assistant and the conversation reply, the assistant's own improve-or-as-written answer sets the mode, the method reason shows with Improve it, option changes from improve-content apply, the prompt checks cover inferred and as_written)
- The New study chat now uses the file you attached on later turns: the study plan assistant gets it with every call (once per call, not kept in its history) and so does the reply when you talk to the assistant at a waiting step, so "analyze the doc" is answered from the document instead of asking you to share it; answering the assistant's own "build as written or improve?" sets the mode as the buttons do; with Improve it the chat says why it set the research method (research-type-choice's reason); improve-content suggestions that drop or add an answer option are no longer thrown away (they follow their size); and the prompt checks warn if a Braintrust edit drops the inferred or as_written reply fields. Claude doc updated (Conversation (intake), Study plan assistant (intake), Research type choice, Improve content, and the Code changes for Tamy items).
- **Deployed** deploy-2026-11-04-3: 3ced1b4 to https://activity-builder-blush.vercel.app, 6 commits since the last deploy tag
- Fix: with Improve it, the Study Plan's Setup now shows the research method the AI set (tagged Inferred), and the objectives the AI wrote from a text document are asked about whatever the model's inferred list says.
- Improve it now also asks you to pick the learning objectives (checkboxes, None of the above, or typed) instead of writing them. Claude doc needs update (Researcher control rows say Improve it asks nothing).
- After "Improve it" or "Build it as written", the first clarifying question now follows in the same message ("I will improve what you brought… Before I draft your study plan, I need a bit more context to get started.") instead of a second one. Claude doc needs update (intake-clarify intro).
- The learning objectives choice has a "None of the above" row (while nothing is ticked) that makes the AI propose different objectives, and the study plan shows only after the objectives are chosen or typed. Claude doc needs update (document-read: asked again with the rejected objectives; AI flows).
- Fix: the learning objectives are now offered as checkboxes even when the study plan assistant wrote them in a turn that also asked you something (they were put in the plan unasked).
- **Deployed** deploy-2026-11-04-2: 9a8ed6a to https://activity-builder-blush.vercel.app, 2 commits since the last deploy tag
- After the AI's clarifying questions (and after the study plan assistant drafts the plan), Keep as is asks what you are trying to learn: pick one or more drafted learning objectives as checkboxes, or type your own. Claude doc updated (AI flows tab); the Error checks tab still needs the 4,000-character update.
- **Deployed** deploy-2026-11-04: 648e7e3 to https://activity-builder-blush.vercel.app, 28 commits since the last deploy tag
- Adopted @discuss-ds/ui 0.33.0 to 0.34.0: character counts on question titles, option labels, captions and the goal, audience, welcome and goodbye fields now show only when the text is too short or too long; it also brings the new DataTable component.
- The welcome and goodbye paragraphs have a minimum of 20 characters (and maximums of 4,000 instead of 500 and 800) and their headers a maximum of 250, with the character count shown only when out of range. Claude doc needs update (the Error checks tab still says 500 and 800).
- The question label's character count in the edit panel shows only when it is over the maximum. The design-system counters follow in PR 134 (not released yet).
- The AI's clarifying question about what was brought no longer says "about this survey", so it reads for any document or list of questions.
- The research method pick no longer says "Each one comes with a template of questions."
- Keep as is: the AI infers the research goal first and the study plan shows once it has one; the learning objectives the document does not state are asked as checkboxes (one or more) or typed. Claude doc updated.
- Questions or a file that read like a survey are no longer met with "I set up AI Interviews. Would you like one?": the AI asks what is missing, with choices to pick or type your own. Claude doc updated.
- The AI now asks for clarification also when the first message comes with questions or a file, when what was brought is not enough to draft from. Claude doc updated.
- The Study Plan's questions card is titled Question list.
- The gap between the Study Plan question cards is 8px.
- The Study Plan's questions card carries the Inferred tag, with thumbs, instead of the question count when the AI improved what the researcher brought or wrote the questions itself.
- The Study Plan question cards take the outline question card's padding and corner radius.
- The answers, rating boxes and scale labels in a Study Plan question card line up with the question text.
- A Study Plan question card shows its type name as a tooltip while hovered, and its options and rating labels use the support text style.
- The Study Plan question cards show the type icon and the wording on one line in the base text style, as questions do in the outline.
- A question that wraps over two lines in what the researcher pastes or attaches is read as one question, not split into two cards in the Study Plan.
- The Study Plan shows each question as its own card, as in the design review: its type, wording, answers or rating boxes; the card collapses and carries the question count.
- The Study Plan shows the Research Goal in the side column, above the Audience Profile.
- The Inferred badge takes the hover colours while the pointer is on it or its popover is open.
- The Study Plan card headers wrap when narrow so the title, Inferred tag and thumbs are never cut off, and the Open-ends and Close-ends counts now sit inside the Questions card.
- Choosing Improve it now shows the Study Plan and waits for Build study, instead of building the study straight after the research method.
- The Study Plan shows the Audience Profile in the side column, above the Setup card.
- Claude doc updated, synced from Braintrust: chat-assistant (big changes proposed first, product rules and facts, attached file, research-partner voice), intake-agent (question count and mix, researchers' questions kept, attached documents), intake-conversation (attached document never asked for again), research-type-ranking (strongFit false on a tie, new reason example) and research-type-choice (new reason field); models unchanged; the code-dependent rows are flagged for review

## 2026-11-03

- **Deployed** deploy-2026-11-03-2: e007bb7 to https://activity-builder-blush.vercel.app, 13 commits since the last deploy tag
- The Inferred tag of the Study Plan's Setup sits beside the Setup title (shown when at least one setting was chosen by the AI) instead of beside Research Method, and wraps under the title when the column is narrow
- The study plan assistant asks what it is the first time the researcher mentions their service, app, brand, platform, feature or another generic word without naming it, as it already did for a product; the method ranking's examples no longer steer satisfaction studies away from Customer Satisfaction, in Braintrust and in the code's fallback (prompts intake-agent and research-type-ranking edited in Braintrust; models unchanged); Claude doc updated
- The study plan assistant explains what it changed and why (what it comes from, what it assumed, why a question has its type), and when the chat moves on to the research method by itself it says so in the same message instead of a second one; a method the AI sets comes with its reason (prompts intake-agent and research-type-ranking edited in Braintrust; models unchanged); Claude doc updated
- A research method the AI set itself shows Inferred in the Study Plan's Setup, with thumbs up to keep it and thumbs down to choose another; the study plan assistant types each question by its answer and fills the scale or options of the questions it writes, so they show as bullets, and its question tools flag an open-ended question worded as a rating or a choice (prompt intake-agent edited in Braintrust; model gpt-6.1-terra, effort low); Claude doc updated
- When the AI says a research method plainly fits the study, the New study chat sets it without showing the list, says so, and offers Choose a different research method beside Build study; otherwise, or with no model, the list shows as before (prompt research-type-ranking edited in Braintrust: a strongFit field; model gpt-6-luna, effort none); Claude doc updated
- A research method called Customer Satisfaction is in the list: current customers say how satisfied they are, what drives it and what would make it better; it has its own template (an overall 5-point satisfaction rating and five open-ended questions), welcome copy and settings (40 respondents, no video), and is suggested for briefs about satisfaction, CSAT or NPS
- Prompt intake-agent edited in Braintrust: the first time the researcher mentions their product without saying what it is, the assistant asks what the product is (its name and what it does) before anything else; model gpt-6.1-terra, effort low; Claude doc updated
- Options or a scale written after a question's question mark ("Which plan? (2 meals, 3 meals)", "How satisfied? 1-5, 1 = Poor, 5 = Great") become the question's options or scale and are dropped from its text, also when the study plan assistant adds or changes the question
- The Study Plan lists a choice question's options, and a rating's scale points with the labels at its ends, as bullets under the question
- The New study screen no longer lists ways to start: the researcher types or attaches a file and the assistant works out from that whether to brainstorm, draft the questions, or read their questions or document
- The New study chat is a conversation with an assistant that fills the study plan beside it in any order: it brainstorms angles before writing anything when asked for help, writes the goal, audience and objectives, takes the researcher's questions word for word, suggests or drafts questions and adds the ones they agree to (tagged Inferred), asks at most three questions before writing the plan, and the chat goes on to the research method only when nothing is missing (new prompt intake-agent, saved in Braintrust on gpt-6.1-terra, effort low); the Study Plan lists the questions; the language guardrail no longer reads short English messages as French; Claude doc updated
- The New study chat talks with the researcher: they can ask it something, ask for ideas or brainstorm at any step and it replies without moving on (new prompt intake-conversation, saved in Braintrust on gpt-6.1-terra, effort low), a reply that points back at its ideas is understood, and the New study screen offers four ways to start (shape the research with the AI, have it draft the questions, bring questions, use a document); Claude doc updated
- **Deployed** deploy-2026-11-03: 2cc750b to https://activity-builder-blush.vercel.app, 4 commits since the last deploy tag

## 2026-11-02

- The New activity chat no longer asks the next question before the researcher answers the first: the automatic AI-interview step and the research method pick wait while a question about their questions (a rating scale, answer options) is still waiting for its answer
- The Claude doc is brought fully up to date with the intake: the part 1 diagram also shows the improve-or-as-written question, the intake tab's "both modes" wording follows the new answer, the update_question tab has the placeholder guard and the Overview lists what changed today; "Claude doc updated"
- The Claude doc is brought up to date with the intake (no mode question, the improve-or-as-written question, the diagram "New activity chat, part 2"), the Background context line in the inputs of six prompts, the update_question placeholder guard and the rules written for the background context; "Claude doc updated". The brief's closing line no longer tells the researcher to choose a data collection mode
- **Deployed** deploy-2026-11-02-4: 6f507f4 to https://activity-builder-blush.vercel.app, 9 commits since the last deploy tag
- When the first message brings questions or a file, the New activity chat asks "Do you want me to improve what you brought, or build it as written?" (two choices, or typed words) before reading it, replacing the Auto / Manual switch; a description alone is not asked about. Claude doc needs update
- The "Edited … ago" time in the top bar of the Design tab shows from an 800px-wide window instead of 1100px (it was hidden in a narrower one); it stays hidden on Launch
- An Inferred background context is written again from the research goal, the audience and the learning objectives whenever any of them changes (for example when the AI rewrites the goal), and it now also lists the objectives; once the researcher edits or confirms it, it stays as theirs
- The Background context card saves its text without leading or trailing spaces
- The Add text content pop-up opens with the cursor in the text box instead of the optional title, and the chat hook lists setMessages in its dependencies (six fewer lint warnings, no change in behaviour)
- A first message that says "Use the attached notes." or "Audience: …" no longer puts those sentences in the research goal (so the welcome and goodbye no longer read "about use the attached notes"), and a short English sentence the language detector reads as Romanian no longer makes the chat ask which language to translate from
- The chat assistant can edit a question again when the model fills every field of the update with zeros (a 0 video length or time is now read as nothing to change), instead of failing with "the update failed" and leaving the question as it was; a new study also starts with its own inferred background context, not the sample's Meal Kit text and PDF
- The New activity chat no longer sends the "I will set this up as an AI-led interview" statement as a separate message: it opens the next message ("Almost there!") so the assistant replies once instead of twice in a row
- **Deployed** deploy-2026-11-02-3: ea796d2 to https://activity-builder-blush.vercel.app, 18 commits since the last deploy tag
- The Launch tab shows a placeholder Distributions table, empty, for the email invitations and screeners to come; nothing on it works yet. On Launch the top bar shows a + Create button instead of Preview and hides the Edited time
- The Export button is hidden from the top bar for the first release
- The documents in the Background context card are square cards in a two-column grid, like Claude's project files: the name, a glimpse of the text and the type, with the remove button on hover
- Write text on the Background context card opens an Add text content pop-up (a title and a large text box to paste into) instead of a form inside the card
- The plus button on the Background context card opens a menu with Upload from computer and Write text; a written text is kept as a document (a TXT thumbnail) the AI reads like the uploaded ones
- The Background context card has a plus button at the right of its label line instead of the Upload documents button
- The uploaded documents (thumbnails) and the Upload button now sit inside the Background context card, under its text
- The Background context is now a card like the research goal (label and Inferred tag with thumbs up and down, click anywhere to edit, character counter, spelling marks); a thumbs down asks what they want and puts that text in the card; Claude doc needs update
- Only AI interview studies are listed now (the other data collection modes are hidden in the first release), and every AI interview lands with Background context already filled in from its brief and tagged Inferred (a thumbs up or an edit makes it the researcher's own); uploaded documents show as thumbnails, and the Decision Drivers sample has an example document; Claude doc needs update
- The Background context card also lists the files attached while the study was created, above the ones uploaded in the card
- The audience profile is now a text card in the Summary, like the research goal, and the audience dropdown is gone from Settings; the Preview button stays in the header but shows nothing for the first release; the AI Moderator tab has a Background context card below the voice (a text box and the documents uploaded for it) that the AI reads as study-level context in the same places it reads the research goal; the new study chat no longer asks for the data collection mode: it sets up an AI-led interview and says that surveys, diary studies, focus groups and live interviews run by a person are not available yet; Claude doc needs update (the mode step and the intake flow)
- The AI no longer proposes a research method of its own in the new study chat: it only orders the templates that clearly fit and marks the first as most relevant, and when none fits the complete list of templates is shown unordered (a method the researcher defines themselves stays possible)
- The new study chat now asks only for the research method, picked from the templates (ordered by relevance; the AI no longer proposes a method of its own and there is no skip), and the one message that listed the method, the language and the recording is gone: the language to translate from is read from the messages or the document and asked only when there is more than one, and the video recording follows from the research method; Claude doc needs update (the intake settings steps)
- **Redeployed** without the Gemini, Groq and OpenRouter keys (deleted from Vercel production by Tamy, same code as deploy-2026-11-02-2): only BRAINTRUST_API_KEY is set, and a PDF is read through Braintrust in about 20 seconds
- **Deployed** deploy-2026-11-02-2: 4662cca to https://activity-builder-blush.vercel.app, 29 commits since the last deploy tag
- Claude doc updated for the intake changes (the one-message setup, the link step, improvements asked before building, replies read by rules, the size decided by who wrote the text, the Inferred list rules): the AI flows tab and its Sync log, the New activity (intake), Improve content and Document read tabs, and three Production to-do statuses; the diagrams got label changes only; this settles the "Claude doc needs update" notes of the intake commits above
- A research method that tests a site or prototype (Usability Testing, Prototype Testing, Digital Shop-along) now asks for the link before the study is built, unless the researcher already gave one: they paste it or choose Skip, and the link goes on the screen recording questions of the study; the other things a method may need (stimuli, task length, sessions) are still not asked; Claude doc needs update (the intake: link step)
- The new study chat understands more of a reply to the question it is waiting on, by rules: a question about what is asked ("what is a scale?", "why do you need this?") is explained and the question stays, "change the goal to ..." is made while another question waits, "you decide" or "skip" uses a standard 5-point scale or standard options, and an answer that also gives the audience or listed learning objectives is read whole; anything else still gets "I couldn't use that" and the same question; Claude doc needs update (the intake reply handling)
- The new study chat now lists how it would set the study up in one message (the research method most relevant to what was written, the language it translates from) with OK, use these settings and Change a setting, instead of asking each setting in turn; Change goes through them one at a time as before; Claude doc needs update (the intake settings steps)
- In the new study chat, when the AI has suggestions for what the researcher brought, it now lists them before building anything and asks whether to build as written or with the improvements (options, or their own words such as "only 1 and 3" or "all except 2", read by rules); the study is then built with what they chose and the conversation is kept with it; an unrelated reply gets a short "I could not tell which you want"; the AI always writes the missing second learning objective instead of suggesting it; the landing message no longer says the questions stay exactly as written; Claude doc needs update (the intake flow: improvements asked before building)
- The model's own `inferred` list is now also read from the reply that reads an attached file (new-activity-intake): when it gives one, it decides whether the learning objectives read from a PDF are tagged Inferred, while the goal and the audience the AI wrote stay always tagged; without a list nothing changes; no prompt change
- improve-content's size is now decided by who wrote the text: a change to anything the AI wrote and the researcher has not edited or confirmed (the goal, audience, objectives, the welcome and goodbye it wrote, a question it wrote) is applied as a minor one, and a change to a welcome or goodbye the researcher gave is held as a major one, whatever size the model returned; no prompt change
- The list of what the AI wrote and the researcher has not edited or confirmed is now one field on the study (`Activity.inferred`, was `inferredBrief`) and can also name the welcome and goodbye messages; studies saved with the old name are read as before
- A research goal the AI wrote because the researcher left it open is tagged Inferred again, whatever the model's own `inferred` list says (the list had left it out when the model counted the goal as put together from what the researcher said); the list now decides only the learning objectives
- The Manual / Auto switch is hidden from the new study box, the new study chat and the builder chat, and the language dropdown at the top of the Summary is hidden; the "Default language" setting is now "Translate from" and "Autotranslate" is now "Autotranslate to", in Settings, the study plan (which now shows the one language it translates from), the chat's questions and the messages that name them
- In the new study chat, once everything is collected, building the study is an option like the others (Build study, under the header "Review the study plan on the right, then build your study when you're ready.") instead of a button in the study plan, which keeps only Cancel; and an audience profile the AI wrote is always tagged Inferred for now, whatever the model's own list says, because there are no project settings to take it from yet
- The audience profile the AI takes from an attached file is now tagged Inferred in the new study chat and the Study Plan: a PDF cannot be checked against the researcher's words, and from a text document it is tagged unless the audience is in the document word for word
- Claude doc updated for the Braintrust-only change: the AI flows tab (fallback-chain pattern, the overview diagram redrawn without Gemini, Groq and OpenRouter, a Sync log row), the Translation fallback, Chat assistant and Wording review tabs; this settles the "Claude doc needs update" note of the previous Braintrust-only commit
- The AI now runs only through Braintrust: the Gemini, Groq and OpenRouter fallbacks and their daily-limit handling are removed from the server, the dev server and the tests, a PDF or image the researcher attaches is sent to the Braintrust model as a file instead of only to Gemini (a 127 KB PDF was read into a 19-question study in 25 seconds), a call that fails now says the AI is busy and a prompt with no saved model says it is not configured, and a model gets up to 60 seconds to answer; Claude doc needs update (the fallback chain)
- Claude doc updated for today's code changes (no creation-time quality reads, three clarifying questions and the other-format stop, the Inferred list, Assistant-asked lines, brief-review skip, kinds and target_count values, improvements suggested and held, the 17 types, Expected completion time and Shorten, three new chat tools): the prompt tabs and their Flow tables, the AI flows tab and its Sync log, the Skills tabs and the Overview; this settles the "Claude doc needs update" notes of the commits above
- When the researcher brings questions, the AI now suggests improvements to what they wrote instead of changing it: in Auto minor fixes are applied and major changes wait, in Manual every change waits, and nothing is suggested when they said to build it as written (read from their words, or the `as_written` field of new-activity-intake when it gives one); the suggestions are listed in the builder chat with Apply all and Keep as I wrote it, the assistant can apply the ones the researcher names (`apply_improvements`, `dismiss_improvements`) and the landing message says how many wait and that nothing changes until they answer; Claude doc needs update (new-activity-intake as_written, chat tools)
- The landing message says in the chat which parts of the brief the AI assumed (the goal, audience profile or learning objectives tagged Inferred) and asks the researcher to say if any is wrong
- Replaced the research methods with the 17 study types (Concept Testing to Churn / Exit Interviews), all for AI Interview only, each with its device, what it needs from the researcher, settings, welcome and goodbye copy, and a structured template of 8 questions (text, question type, options, rating scale); earlier saved studies are dropped. Claude doc needs update (research types)
- improve-content's changes now carry the size the model gives them: in Auto a minor change to the researcher's words is applied (with its original kept) and a major one waits for their answer, any change can be held as a suggestion on the study (`suggestedChanges`, applied or dropped by the new `APPLY_SUGGESTIONS` and `DISMISS_SUGGESTIONS`, never over text the researcher has since changed), and two of the researcher's questions that ask for the same thing are suggested as one combined question; the code's copy of improve-content matches the saved Braintrust version; Claude doc needs update (improve-content: size and combine read by the app)
- The builder's chat assistant can undo the last change that can be undone (deleting, moving or retyping a question) with a new `undo_last_change` tool, says what it took back, and says so when the last change was of another kind; Claude doc needs update (chat tools)
- The completion time is now labelled "Expected completion time" with an estimate note in its tooltip, and for an AI Interview it is the larger of the probes' total and 1.5 minutes per open-ended question (plus 25 seconds per closed question and 2 minutes for the introduction and goodbye); Shorten the interview removes the last questions when lowering probes cannot bring the time under 30 minutes, keeping the only question of a learning objective while another can go
- A blank study's questions are no longer limited to 8: the model sizes the interview to the learning objectives (3 to 4 questions each, 14 at most), and a length the researcher states ("a 20-minute interview") sets the total through `target_count` ((minutes minus 2) divided by 1.5, rounded down, at most 15), with the minutes per question kept as one constant; the code's copy of questions-from-type now matches the saved Braintrust version; Claude doc needs update (questions-from-type: value target_count)
- new-activity-intake now receives the question types an AI Interview can run as a value (`kinds`: open-end, screen-recording, rating, select-multiple, select-one) instead of a fixed list in the code's copy of its text, so Braintrust's text can use `{{{kinds}}}`; ranking and upload are no longer offered; Claude doc needs update (new value for new-activity-intake)
- brief-review no longer runs when a study is created if the goal is still exactly what the AI wrote; a goal the researcher typed, or an AI goal they edited, is still reviewed, and later edits are reviewed on the next Run quality check; Claude doc needs update (brief-review flow)
- The goal, audience and objectives are written from the researcher's messages with each clarifying question they answered placed before its answer as an "Assistant asked:" line, so a short answer like "Not sure" keeps its meaning; Claude doc needs update (document-read input)
- The audience profile is tagged Inferred when the AI wrote it (in the new study chat, in the built study's Settings with thumbs up and down, and it survives a reload), and which of the goal, audience and learning objectives are tagged now follows the model's own `inferred` list when it gives one (a goal built from what the researcher said counts as stated); the rules decide only when it gives none; Claude doc needs update (the audience is no longer never Inferred)
- The new study chat asks at most three clarifying questions (was five), and when the first message asks only for another format (a survey, a diary study, a focus group, a live interview) or is not research, it says so, drafts nothing and does not count it as one of the three: the next message starts a new request; the code's copy of the intake-clarify prompt now matches the saved Braintrust version (it reads `format`); Claude doc needs update (intake-clarify: 3 rounds and the stop)
- No AI quality-check read runs before the researcher lands in the builder any more: creating a study no longer runs the coverage, chat review, repeats, wording and message reads, the landing no longer starts the first quality check, and coverage runs only when the researcher clicks Run quality check (not when a study is opened or after an edit); Claude doc needs update (the creation flow diagram)
- **Deployed** deploy-2026-11-02: c85cbbb to https://activity-builder-blush.vercel.app, 4 commits since the last deploy tag
- Claude doc updated, synced from Braintrust: new-activity-intake (question types limited to five, scales 3 or 5, inferred field), intake-clarify (format field, at most 3 questions), document-read (reads the chat too, inferred field), improve-content (size and combine) and questions-from-type (question count scaled to the objectives); rows that depend on the code are marked Needs review, and the target_count WARNING is logged
- Added a one-call check that the chat assistant answers with tool calls from Braintrust's model alone (scripts/check-chat-tools.test.ts), run before the Gemini, Groq and OpenRouter keys are removed so Braintrust is the only provider

## 2026-10-30

- The daily rhythm of the prompt work is written down (Claude doc updated): Zolin edits in Braintrust before 10:00 with his notes, the weekday sync starts at 10:00 and brings the doc up to date, and Tamy starts at 10:30 to find the Sync log and any warnings waiting; documented in docs/workflows.md

- **Deployed** deploy-2026-10-30-6: 0ef3aac to https://activity-builder-blush.vercel.app, 3 commits since deploy-2026-10-30-5 (the prompt save guard and attribution, the reply-field check fix, the Zolin set-up; nothing changes how the app runs)

- The collaboration set-up now reflects that Zolin works only in Braintrust, through Claude (not Claude Code), and never commits (Claude doc updated): a Braintrust save the prompts script did not make is reported as Zolin's, the weekday sync reads his one-line reasons from a Notes from editors table, and the Working together tab was rewritten around what he does (a paste-ready check before saving, the rules he follows, the contract tables) with Tamy's skills and rules kept for reference

- The check for a dropped reply field now ignores capitalised example words in a prompt (it had listed "Price" in the wording review as a field), and the Claude doc's table of reply fields was corrected to match (Claude doc updated)

- Two people can now edit the prompts in Braintrust without overwriting each other (Claude doc updated): saving a prompt through the script needs the version that was read and refuses when someone saved since, records who saved and why, and the weekday sync reports who changed what and warns when a saved text would break the app (a value the code does not give, stray braces, a dropped reply field), checked by the new src/ai/promptChecks.ts; the Claude doc's Braintrust tab has a section on what must not break, with each prompt's values and reply fields

- **Deployed** deploy-2026-10-30-5: 9362e82 to https://activity-builder-blush.vercel.app, 3 commits since deploy-2026-10-30-4 (the flow registry and its test, the weekday sync and its docs, the 10:00 time; nothing changes how the app runs)

- The weekday sync of the Claude doc with Braintrust now runs at 10:00 (it was set for 8:00), and the docs and the Claude doc say so

- A weekday sync now keeps the Claude doc equal to Braintrust (Claude doc updated): a local scheduled task runs the new sync-flow-from-braintrust skill every weekday at 10:00, a free check (scripts/flow-sync.test.ts against docs/ai-flow-sync.json) stops it when no prompt changed, and for a Braintrust-only edit the AI updates that prompt's tab, its Flow table, the diagram if a step changed and a Sync log row on the AI flows tab, marking code-dependent rows for review; documented in docs/workflows.md

- Every prompt now has a documented flow (Claude doc updated: a Flow table on each of the 20 prompt tabs and a new AI flows tab with the legend, an overview and eight journey diagrams, in eight named patterns); a change to a prompt, or to how it is called, now updates that flow in the same piece of work (CLAUDE.md, the prompts-in-braintrust and keep-docs-lean skills, a pre-commit check on the changelog bullet, and src/ai/promptFlows.ts with a test that fails until every prompt has a flow and its template fingerprint is current)

- **Deployed** deploy-2026-10-30-4: ea4ea76 to https://activity-builder-blush.vercel.app, 1 commit since deploy-2026-10-30-3 (token counts in the call log, deployed alone because it touches api/); 3 live calls afterwards, all logged with their tokens

- The Braintrust log of each AI call now carries the tokens the answering model reported (prompt, completion, total, and the cached and reasoning counts when given), for the proxy, Groq, OpenRouter and Gemini alike. Touches api/chat.ts (risky path): deploy alone

- **Deployed** deploy-2026-10-30-3: 47fef3a to https://activity-builder-blush.vercel.app, 1 commit since deploy-2026-10-30-2 (AI call logging, deployed alone because it touches api/); 6 live calls afterwards, all written to the Braintrust project logs

- Every AI call is now logged in the Braintrust project that holds the prompts, whichever model answered (the proxy, Gemini, Groq or OpenRouter), with the full input, the answer, the prompt slug, the models tried and, for a failed call, the error; BRAINTRUST_LOGS=off stops it, and a log that cannot be written never changes the answer. Touches api/chat.ts (risky path): deploy alone
- **Deployed** deploy-2026-10-30-2: 686dedf to https://activity-builder-blush.vercel.app, 3 commits since deploy-2026-10-30 (the QLT-RTM label, the research-method docs, the second-objective backfill)
- A study with questions and only one learning objective now gets a second one written by the AI (the backfill also runs for fewer than two, an answer with fewer than two objectives is never used, and the researcher's own single objective is kept word for word); the QLT-OBJ and CNT-6 code comments were corrected, and the Claude doc's Learning objectives tab was updated to match (not in git)
- The research-method notes in docs/architecture were brought in line with the code (a study that starts from questions is still given a method, Manual always asks it, Custom replaces Not sure, the setup step lists every method of the mode); the Claude doc was verified against the code tab by tab (not in git): wrong or stale lines corrected on the intake, wording, welcome review, Fix, Shorten, objectives, chat review, translation, Audience profile, Quality checks and tool tabs
- The unused QLT-RTM label now reads "Research method not available for this data collection mode." (nothing produces it); the Claude doc was updated to match (not in git): chat-tool tabs gained the randomize error, the two-objective minimum and the translation routing, prompt tabs were diffed against Braintrust (all 22 identical) with drifted line numbers corrected, and the Braintrust, Comparison, Merge, Open decisions and Priority tabs were brought up to date
- **Deployed** deploy-2026-10-30: 108e8c0 to https://activity-builder-blush.vercel.app (first deploy tag, so no previous count; includes the changelog, docs split, hook and Claude-doc commits)
- The Claude doc's prompt tabs hold the text saved in Braintrust on 2026-10-30 (the source of truth; all 22 saved prompts matched the code) with slug and model; the intake tab's usage text and the update_summary tool text were corrected; the one-question wording tab holds the code's text. The QLT-MERGE comment in quality.ts now says Combine (low impact). The prompt-text change flag ("Claude doc needs update") now covers a changed prompt text, not only a model.
- The Claude doc's Rules and chat-tool tabs were compared with the code and refreshed (not in git): the wording rules now say "research study"; QLT-MERGE is described as a low-impact "Combine Questions N and M." recommendation and QLT-OBJSPLIT has its comment; the review-and-improve, checklist (G7) and chat-tool descriptions and line references match the code; the prompt-rule tabs say their text is managed in Braintrust. The Overview date is 2026-10-30. Comparison, Merge, Open decisions and Priority are left as the historical 2026-10-28 record.
- The Claude doc "Activity Builder: AI prompts, rules and skills" was updated (not in git): prompt tabs now give slug, model and purpose instead of copied text, with a 22-row index; the Skills tab lists all 7 project skills; the Overview and Braintrust tabs are corrected. New rule: a change to a skill, rule, prompt model or chat tool adds "Claude doc needs update" to its changelog bullet. Fixed the prompt count in docs/architecture/ai-pipeline.md (21 to 22).
- docs/build-list.md: every built item now has a "Done in:" line with the commits that built it, and building an item must add one (rule in CLAUDE.md and /keep-docs-lean). Items 8 and 9 still read Recommended although the repetition guardrails of item 9 were built; to confirm.
- CLAUDE.md is now 6.6k characters instead of 58.9k: the detail moved verbatim into docs/architecture/, docs/shipping.md and docs/workflows.md, with a size limit (10k for CLAUDE.md, 35k per docs file) checked by .claude/scripts/check-doc-size.sh and a pre-commit hook; new /keep-docs-lean skill.
- The pre-commit hook (.githooks, enabled with `git config core.hooksPath .githooks`) also blocks a commit that doesn't stage a CHANGELOG.md entry.
- Deploys are tagged (deploy-YYYY-MM-DD) and recorded here by deploy-app; prompt edits in Braintrust and design-system adoptions add their own changelog line; docs/decisions.md records why decisions were made.
- Added this changelog; from now on every commit adds its own entry here.

## 2026-10-29

- In Auto, moving on past the goal, audience and objectives cards confirms them (no Inferred tag in the builder); written silently they stay tagged (40f2b56)
- Intake guardrails: an unreadable file format, an unsupported language or a country outside the project's markets is named and asked about once, before anything is built (bb21786)
- The settings steps no longer reset when a pick adds messages to the chat (c13a8af)
- A message with no questions always goes to the AI to judge whether it is enough; a one-line topic is not, and the goal is written again from everything said (1bc3dcc)
- A study filled from its template is checked and fixed by the AI quality review before the researcher lands: wording, repeats, objective coverage and messages; the question prompt's fallback text matches the improved one in Braintrust (23b8356)
- Each pick in the settings steps reads as a message the researcher sent, with the assistant's reply; a skipped step says nothing (0acfeb5)
- The skip option reads Skip to language selection (ff1ffa1)
- The research method list ends with Skip instead of Custom and keeps its header visible while it scrolls (6230fb1)
- The research method step lists every method of the chosen data collection mode, the most relevant first, with the list's own descriptions (fc5b5d6)
- Manual always asks the research method, even with questions, and Custom is always a choice; Auto still infers it (c28b1c3)
- A message that says too little gets clarifying questions from the AI, one at a time, until it has enough to draft the goal, audience and objectives (Manual and Auto) (e9221aa)
- The audience profile carries the Inferred tag in the chat and no longer says it is an assumption (a188d51)
- The Auto cards carry the Inferred tag with thumbs, and the Add context option is gone: more context is given with the thumbs down (69f019f)
- The respondent limit is multiplied by the number of audience profiles the study targets (f1604d3)
- Auto with no questions given shows the goal, audience and objectives as cards in the message, in a conversational reply, for the researcher to confirm; the study plan panel is for Manual (1c8d8eb)
- A change of the respondent limit counts as touching the method's settings (6125103)
- Respondent limits by method: default caps and recommended ranges, 20% over-recruiting for live interviews, an always-on limit-free churn and transactional; a limit outside the range makes the method Custom (c297145)
- Changing the settings so they no longer suit the assigned research method makes it Custom (9cbe762)
- The research method is always assigned (by the AI when none is picked, even with questions), Custom replaces Not sure, the field is shown again in Settings, and the reviewed matrix adjustments are applied (7b1fbfc)
- Each research method sets the study's end, recording, randomizing and devices from the configuration matrix; the intake skips the video question when the method sets it (bcdfabf)
- Settings hides the Research method field when the study has none (Not sure) (215b9ec)
- The research method list is replaced: 16 methods, each offered only with its data collection mode; a study that starts from questions is not asked for one (b2f9755)
- Terminology: research method is now data collection mode (AI-led interview, Live interview, Self-paced activity), research type is research method, and activity is study everywhere it is shown, except self-paced activity (414ab2a)
- The adjustment option is Add context, with copy to match; the Auto question count says only what was found (11ad454)
- Auto says how many questions it found (open and closed), asks only for the method and offers adjustments; it no longer announces a drafted goal, audience and objectives (bff530c)
- Auto builds the study straight after the method again (the Build Study button lives in the plan panel, which Auto does not show) (5667e77)
- The method list asks to choose the research method, without the conditional (d251b7b)
- The method choices and Ask for adjustments are one list: picking a method confirms the brief, so the Continue to method selection step is gone (ed28319)
- The open and closed question counts are the design system's StatCards in Setup (c595ae9)
- The reply points to the Study Plan instead of cards in the message; the goal and objectives are inferred unless the researcher's words are really in the message or document; the Setup card shows the open and closed question counts before the method (d49dd27)
- The study plan fills in as the researcher confirms each setting; the goal and objectives the AI wrote carry the Inferred tag with thumbs up and down (380bf5b)
- The study plan has a 16px top margin (7d2f5f4)
- The always-on notice about AI usage limits is gone; only the daily-limit warning remains (46a5ff3)
- Setup lists every language, the default first with its tag (7ba62d5)
- The audience profile is a card below the research goal in the study plan, not a field of Setup (00a5a38)
- The Default tag is the design system's Badge, as the Inferred tag is (7447ef8)
- The Default tag sits 8px from the language (e8fec5c)
- The study plan fills the screen beside the chat: 80px from the conversation, 16px from the right edge (d212089)
- The Study Plan is a panel beside the chat that fills in as the chat collects it; Build Study shows once everything is collected, Cancel returns to the first intake screen (4987266)
- Once everything is collected a Study Plan dialog shows the goal, objectives and setup at a glance with Build Study; Cancel returns to the first intake screen (f7f48ee)
- The goal, audience and objectives sit in a document beside the chat; Build study appears once everything is collected; the drafting line shows at least 3 seconds (c1dd824)
- The research type step waits for the AI to order the types (and propose a new one): only the thinking line shows until then, with no message or options (27af61b)
- While the AI works on an answer the options leave the chat box and it looks as it does with none offered (beaa1c2)
- The loading line says Drafting your research goal; what was read of the questions only opens the reply (9121e73)
- The note on vague text no longer quotes it; what the system read of the questions is shown with the status and opens its reply, so no two assistant messages follow each other (c273bf2)
- A document is read in two AI steps: the questions first (confirmed in the chat), then the goal, audience and objectives it doesn't state (0bccdaa)
- Reading a document or pasted questions is its own step: the chat says it is reading, confirms the questions, then drafts the goal; a question that needs a scale or options is asked first (c5dd01c)
- A skill and a script to change prompts directly in Braintrust; the push no longer overwrites what was edited there (92dec8a)
- Each prompt is saved in Braintrust with its model: Terra for the quality checks, Sol for what writes the questions, Luna for the rest; a check that every managed prompt answers (a7d40cc)
- A script that runs the app's own AI functions on candidate models and scores them with checks the task can state (6218e5e)
- Prompts are managed in Braintrust: a registry of the 21 prompts as templates, a script that pushes them, and the server reads the saved prompt and its model by slug, with the code's text as the fallback (f47e295)
- Braintrust's models answer first when set up: light and writing tiers over its proxy, off by default; api/chat.ts stays the entry point (15d7003)
- Probes go up to 5 (Discuss supports 5, confirmed by Zolin): MAX_FOLLOW_UPS 5, ERR-8 range and tests, build list (dd56919)

## 2026-10-28

- The cards of the Inferred tag follow it when the page scrolls instead of sticking to the screen (67b1904)
- The improved-content card shows the AI's text in orchid beside the struck original; the tag has the thumbs down (what do you want instead); its boxes float over the page (7811166)
- The improved-content card shows the original in red, struck through, with no label (66a3023)
- Decision Drivers question 8 shows an Auto improvement; the Inferred tag's card opens on hover (e67dd1e)
- Auto: the first improvement answer is checked again: goal against the checklist, flagged questions repaired, a second objective always written (db5759e)
- Content is improved before the researcher lands: AI-written goal and objectives in any mode, the researcher's own in Auto with an Inferred tag, original and Revert; added questions improved in Auto; two objectives at least (3386fa2)
- A study has at least two learning objectives (1a119cb)
- Nothing to reword on arrival: rating scale ends from the question, welcome and goodbye rewritten once the questions exist, topic never cut mid-phrase, None of these in Auto; tested by playing the model (3aa1212)
- Populate prompt asks for correct spelling, American for English (be7551a)
- Questions the AI writes for a blank study need no rewording: prompt lists the checks, a repair pass, None of these, clean templates (09da76c)
- The AI names a study nobody named, instead of the first words of the goal (af05555)
- Not sure is the last research type choice (1892434)
- Research type message names the AI assistant (b415fe7)
- Research type message reads as conversation (c4e4703)
- The message before the research type choices explains what a research type is and what it is used for (f44dedc)

## 2026-10-27

- When no research type fits, the AI proposes a new one and it is offered first; test of the ranking prompt's answers (6864da6)
- Research type step lists only the types that fit, with Show all types; AI ranking limited to clearly fitting types (9bafff2)
- The assistant answers 'Continue to method selection' by asking for the method, so two messages of the researcher never follow each other (dba5ab7)
- Every research type is available for every method; options ordered by relevance with a way to define a new type; a blank study is filled from its type as a template (38fc936)
- No hardcoded project audience profiles: the list holds only the audiences the AI inferred or the samples declare (38d7f57)
- Until the project has settings the AI infers the audience and offers it in the selection as a profile of the project (not tagged Inferred) (7c564c5)
- The audience profile is never Inferred; no description under Research type; shorter Autotranslate line (40b92f6)
- Typo cards offer the best correction with Apply, consistent with the other cards (00fbddd)
- AI notes bar becomes Quality check with Fix all (AI notes and built-in checks, not the ones that remove the card); repeated spaces get one correction with an Apply (98eaafd)
- The buttons of a highlight's card are always aligned to the right (efb3458)
- The issues sample is named Subscriber Study (no Needs Review label), saved copies too (78274e0)
- A chat always ends with the assistant: the reconstructed and saved creation conversations end with what it built (51a0799)
- Clicked AI actions show in the chat as the researcher's message with the assistant's summary and a Restore this version button; the chat does not open for them (64d2a7e)
- Shorten the interview: rules first, the AI only where rules cannot (combined wording when none was written, which questions to probe less); change summary helper (8947bc9)
- Shorten the interview works by rules (remove, combine with the wording the quality check wrote, then probes); the overlap check writes the combined question (4bd8807)
- Shorten the interview removes blank and out-of-scope questions and combines the recommended ones (probe depth only when there is none) (e2af91e)
- A highlight is removed when its text is edited, until Run quality check finds something in the new version (a5b86ce)
- Highlights are hidden while the text is being edited (f6fcab2)
- Highlight cards (recommendations and typos) open on hover (ffe0641)
- Combine notes (questions, options, objectives) are recommendations, not warnings (fca71ac)
- Audience profile is a field of General in Settings, below research type (1c9a3ce)
- Audience profile moved from the Summary to the top of Settings (492dd65)
- Combine notes: the reason says only what the two have in common (no 'a single question can…'); the combined wording follows it (b34f0ad)
- Quality card: no numbers, still ordered by impact (994f8e1)
- Quality stat: the highlight's card listing what lowers the score, most first (2c83cd9)
- Errors stat: the highlight's card with the rationale and a Fix all errors button (27cf1fa)
- Completion time pop up is the highlight's card: the rationale and the Shorten the interview button (882b825)
- Completion time pop up has a Shorten the interview button (AI lowers probe depth); questions with a length, reading or skip-logic note are read for a rewrite on opening (aadc9c9)
- The too-long interview note is the completion time's tooltip, not a card (ec46c3b)
- Double-barrelled question: the card shows the two questions with Apply, which splits the card into two (0000efc)
- Skip-logic wording is a mark on the words (warning); no check for a Context for AI that is too short (02fea81)
- Question is blank / Option is blank; standard demographic questions are always in scope (308d6d8)
- Repeated options follow the combine pattern: warning card, 'Combine Options 1 and 2.', Dismiss and Combine (5b08647)
- An empty question hides the Context for AI notes; the context error's button says Add context (d845533)
- An empty question has only its own error, with a Remove button that removes it; no out-of-scope note for it (52d183a)
- Out-of-scope questions: 'Remove out-of-scope question.' with a short reason from the learning objectives, Dismiss or Remove (520bf96)
- A study opened with unlinked questions gets them linked by the AI without the button; only hand-added questions wait for Run quality check (2431826)
- Context for AI in the question settings uses the research goal's card (f293bec)
- AI notes bar counts what the researcher sees (cards and highlights, merged notes as one): one highlight alone shows no bar (840e4aa)
- Length and reading-level notes are marks on the question text; the wording review gets a hint so its rewrite fixes them (b516177)
- Overlapping questions: one recommendation (combine), on both question cards, button Combine; applying from either merges the later into the earlier (45f1a95)
- No note asks the researcher to link a question to an objective: Run quality check has the AI link them (or leave an out-of-scope question unlinked) (ea84fd2)
- Combine-questions note leads with the question numbers, and its button says Combine (8a08cd1)
- One-job notes carry the question rewritten with one focus (rewording and Apply in the card); the scripted lead-in is a mark on the lead-in (b040bd0)
- One-job, scope and same-topic notes are marks on the question text, with the note in the card on it (05a8ee4)
- Audience profile dropdown allows multiple selection when the project has more than two profiles; the yes/no opener is a mark on the words (92d1063)
- An objective with no question gets the AI's recommended question automatically; the plain note shows only when no model could answer (ad548aa)
- Welcome basics popup always has a rewrite that fits 500 characters: the AI's, else the writer's text plus the missing sentences, else the template welcome (7649cc1)
- Chat review notes are matched to their question by the words the AI echoed; unverified saved notes are dropped (a note about 'Ours' sat on the blank question) (fb0a2ce)
- Recommended questions are rooted in unaddressed learning objectives; AI notes on how an objective is written; goal rewrites must meet the builder's requirements (a0279a6)
- AI suggestions are tidied (no stray spaces) and never offered over the field's character limit; prompts require correct grammar and the limit, with one retry when too long (6f847da)
- Clicking a highlight selects the card it is on (6d47fbf)
- A card on a marked text closes when anything outside it is clicked (8bdbf3f)
- Long mark cards are as wide as the question or message card they belong to (9a6ce29)
- Whole-text card offers the text with typos corrected; the AI's message rewrite also fixes slips and never keeps placeholders like [brand] or {product} (7b389d9)
- Long notes (over 140 characters) go on the text, in the card on its words, instead of the list: the welcome basics note (edabf7a)
- AI note cards: buttons beside the text when the card is wider than 466px, under it at 466px or narrower (e96ec11)

## 2026-10-26

- Audience profile is chosen from the project's profiles (all or one), never written: a select in the Summary and a choice step in the setup chat with no AI call; learning objectives written under rules (1 to 5) (3804b49)
- Wording rewrites are shown only on the text (a warning mark with its card), not also as AI notes: question text, answer options, message paragraphs and the research goal; a whole-text rewrite marks the whole text (0ba40e8)
- Learning objectives: a note when several objectives are typed on one line, recommending to split them into separate objectives with Apply; the editor accepts long lines so this can happen (2cb80cb)
- Recommended question note opens with the learning objective that is not addressed yet, without saying that no question asks about the topic (4e03ebb)
- Recommended question row: the explanation names the learning objective, so the separate Learning objective line is removed (dcb352e)
- Recommended question notes explain why the AI recommends it and which learning objective is not addressed yet, instead of describing the question (082581f)
- AI notes bar: label and Apply all on any card with more than one AI note; the learning objectives text hovers like every inline editor (bg-secondary) (fe08907)
- Recommendation rows on the learning objectives show their buttons under the text; the chat keeps them beside it (f73fe33)
- Learning objectives: each topic with no question is its own recommendation row (the chat's component) with the question to add, Create and Dismiss; creating one keeps the AI's reading for the other topics (c02f349)
- Learning objectives: one AI note card per recommendation instead of one that says several things to improve (70d336c)
- Learning objectives notes: recommend combining two questions when an objective has more than it needs (Apply merges them), and Apply on a topic with no question adds the recommended question linked to the objective (18d1e49)
- Learning objectives card: one line per objective in the same editor and range as the audience profile, check mark for a covered objective and a bullet otherwise, no buttons or counts; LineListEdit as a local component; a reworded line keeps its objective and links (1058d80)
- Every study without learning objectives gets the ones the AI writes, in either mode (tagged Inferred, questions linked); Summary and setup chat order: goal, audience profile, learning objectives; leftover Target audience wording removed (e54adb7)
- Audience profile replaces target audience (Voyage design review, Oct 23); Run quality check has the AI read the questions against the learning objectives to find topics no question covers, by meaning; the objectives are for the quality check, not the moderator (8c38e7d)
- Learning objectives are shown as bullets (Summary, setup chat, question setting); the no-question finding quotes the objective instead of its number (0753e3e)
- Learning objectives: a third part of the brief with the goal and the audience. One research goal, one or more objectives, each question linked to the one it serves; own card in the setup chat and the Summary, written by the AI at creation (asked in Manual only when no model can), Fix and chat tools, and suggestions only (none, not linked, no question serves one); the wording review and repeats call read them (37df4fb)
- Goal checklist: one goal per study with one or several learning objectives (G3 allows several under one goal; G8 asks for the objectives and, when there are several, their order) (ce37446)
- Guardrails against repetitive interviews: one job per question, observation tasks, narrow Context for AI, same-topic questions that invite new detail, order of topics in the goal checklist, how the interview is structured in the welcome; pre-check test with hand-written model answers (e9aa09c)
- Comparison script says when the repeats call fails or finds nothing instead of leaving the batched column silently empty (9307171)
- Repeated questions are found by their own request over the whole study, not as one of the judgements in each wording batch (the batch missed a semantic repeat in 3 of 3 runs) (6336758)
- Groq asked for validated JSON on JSON requests; comparison script recovers from unreadable replies like the app (d6adf56)
- Fallback: Groq as a second provider asked before OpenRouter; OpenRouter models asked for no reasoning on JSON requests (cuts latency from tens of seconds to a few); wording batches of 8, split on unreadable replies, prompt text capped, opt-in live comparison (5e92e0d)
- Wording review reads all uncached questions in one request (up to 20 per call) instead of one call per question; a reply that skips a question is retried once for those only, then the local model (45e2c73)
- Wording recommendations sit on the words they are about: a warning mark in the question or option text, with its reason and replacement in a card (Dismiss, Apply); notes from the wording check and the quality check on the same words give one mark (063b98d)
- Update @discuss-ds/ui to 0.33.0 and @discuss-ds/tokens to 0.3.0 (warning marks with a highlight and a rationale in their card, marks stay while editing, warning-background-highlight token) (68f92a5)

## 2026-10-23

- Spellcheck also underlines grammar mistakes (agreement, 'more better', 'a apple', confused words) with a Grammar label, since the AI no longer reports them (567dab1)
- Recommendation headers say what to change (the AI writes one with each note, brief practices have their own); spelling and grammar are left to the spellcheck, never a recommendation (75d5440)
- Header: a long activity name is cut with … instead of running under the Design/Launch tabs; Edited and the button labels hide when there is no room (5812ce1)
- Activity name is 3 to 50 characters: the field shows the limits, and the reducer, the chat tool and the creation flow keep to them (cb7c044)

## 2026-10-22

- Update @discuss-ds/ui to 0.32.0 (message buttons under the text, an icon of its own for each upload type) (aef7766)

## 2026-10-21

- Settings: Not sure is the first option of the Research type dropdown too (55128da)
- Research type step: Not sure is the first choice, then what was read from the brief (b083ae9)
- Manual runs on rules: the AI writes the goal and audience, reads documents (questions, welcome, goodbye), and nothing else (9ee774f)
- Self-paced Settings: remove the duplicate Research type (the old activity label setting is off) (0f9736f)
- Research type fit by method, built in full (build-list item 13): every method has a type, Auto names it after the method pick, QLT-RTM (2eb2378)
- Research type fit by method (build-list item 13, the AI interview part): the notes show in the Manual step and the Settings dropdown (22a0730)
- Settings: Research type is always above Default language, in a self-paced activity too (0621748)
- Every AI interview has a research type: the samples and activities saved before it are Not sure; the self-paced Research type setting starts as Not sure (0c32652)
- Summary: the Questions and Completion time cards have a border and no background; Run quality check is the subtle button (9d1fdfd)
- Summary: the findings about the size of the activity (completion time, too many open-ended questions, the question limit) show under the metric cards, above Run quality check (d3ff4b0)
- Summary: the Questions card is the plain total number of questions, for every method (8d9e0a0)
- Questions card: the small texts read Open-ends and Close ends (8bb1cc6)
- Summary: one Questions card for the AI interview and self-paced, with open-ended (n/15) and closed-ended (n/40) in the size of a value (61a2225)
- Needs Review sample: the four questions I added had an id another question already used (i16); unique ids now, with a test for every sample (fb8d93d)
- Summary: the Blocking stat is labelled Errors again, with its tooltip in the same words (915cc15)
- Self-paced Settings: Activity label is now Research type, with plainer helper text (1a0d4c2)
- Question cards complete: maximum video length for video uploads, rules typing of upload and screen recording requests (235d2be)
- Uploads count like a single choice question in the time estimate (documented and tested) (ab0c14b)
- Welcome and goodbye at creation follow the research type when the researcher gave none (064f979)
- Target audience assumes the project market (the United States) (dfc9f44)
- Research type is mandatory when creating an AI interview (9c2ed6f)
- The device restriction reason is a tooltip on the disabled checkbox, not a line of text (c059f0b)
- Summary language selector shows only when Autotranslate is on; turning it off returns from a translation to the default language (0de2d83)
- Settings copy: Default language has no helper line; Translate into is Autotranslate with shorter, plainer text (3547ef8)
- Written in is Default language; translating is on by default into the second language (554618c)
- Research type moves from the Summary to Settings, above Written in (d96d1d3)

## 2026-10-19

- Research type (build list item 7, the parts the table decides) (7c1551e)
- No severity label on feedback messages: colour and the card's header tag say it (38edbf5)
- Warning messages carry no tag either (colour and the card's High impact tag say it); only Advisory is labelled (b9a5a57)
- Blocking messages carry no tag: the card header already says Must fix (c94d5bb)
- Launch tab can't be opened while a Blocking finding is open: it stays in Design and selects the first blocker (6b7fea9)
- Launch tab is enabled but shows a blank page; blockers live in Design only (17e066f)
- Revert "Launch tab: a go/no-go gate on Blocking findings only" (ff5582b)
- Launch tab: a go/no-go gate on Blocking findings only (1eec5e1)
- Build list batch 2: Blocking / Warning / Advisory severity and the as-written exception; build list marks done items (d84d317)
- Build list batch 1: probes 0 to 3, repetition never blocks, length 30 min and 15 open-ended, welcome 500 / goodbye 800 limits, Preview docs fix (ec09784)

## 2026-10-16

- The Ask AI box's send button is round, as in the design (rounded here until the design system does it) (0a1f80f)
- The Inferred thumbs-down box is the design system's Ask AI input (Figma Ask AI: pill with Ask for changes and a round send button), kept inside its panel (390b739)
- The Inferred thumbs-down box stays inside the window (shifted left when it would be cut off) and its button reads Ask AI (7763a5f)
- Auto mode's inferred goal and audience carry Inferred tags (new Activity.inferredBrief, cleared on edit or with a thumbs up/down in the Summary); Decision Drivers shows them with its inferred question label, type, follow-ups and Context for AI (64e44e7)
- On landing in the builder the AI says what it created from the first input (and, in Auto mode, what it filled in and from where); the message is kept in the creation conversation and shown in Decision Drivers (b71da17)
- Auto mode asks for no input while creating an activity, only for the method (a goal alone is enough: the AI writes the audience and suggests questions); documented in CLAUDE.md (e6d91d4)
- Auto mode goes straight from the inferred goal and audience to method selection: no cards, no confirmation (they are in the Summary); Decision Drivers' history shows it (eb3cfc0)
- Auto mode asks only for the question list (or what the study is about) and the method: the AI writes the goal and audience, and the project's settings fill in language and recording; Decision Drivers shows it in its chat history; creation chats get a title written from the research goal instead of the activity's name (2ae8320)
- Every activity has the conversation that led to it in the shared chat: the real one is saved with an activity made in the New activity chat, a reconstructed one is added to the samples and to activities saved before, the chat lists them all and opening an activity selects its own (1a7d080)
- A small sentence-embedding model stands in for the AI's reading of repeated questions, options that mean the same and off-topic questions when no model can answer (thresholds measured on the real model); no AI retries once the daily limit is out (2db53cb)
- Hotfix: the readability check crashed the page on load (the quality context evaluates a bare activity with no settings); a bare activity is read as English, with a test (c07d59b)
- Fix a type the Vercel compile flagged in the fallback result (no behaviour change) (ca454f8)
- Rules are the fallback: Context for AI, splitting a question, the welcome basics and answer options go to the AI first and use rules only when no model answers; the brief's pattern notes show until the AI has reviewed the current text; only mechanical fixes run on rules first (09fc5cf)
- More by rules: a Context for AI written from how each question is asked and what the goal is about, standard answer options for age, gender, income, how often and the like (the AI only proposes study-specific ones), an internal label for each question, and a readability check for hard-to-read English questions (text-readability) (55261c6)
- More by rules, less by AI: welcome and goodbye messages from a best-practice template in the words of the study (at creation, Fix and the chat), a question that asks two is split by rules, more of the research brief checklist by pattern (447e5ec)
- Rules for what needs no AI: Fix and Apply carry out a ready suggestion, option cleanup, None of these, scale ends and the standard welcome sentences by rules and ask the AI only when the fix takes inferring; chat commands for duplicating a question, adding, removing and reordering choices, randomization, the context for AI and the welcome and goodbye title and paragraph (4ae61c5)
- Open-source stand-ins instead of services: in-browser spell checking (nspell with English and Spanish dictionaries) when LanguageTool can't answer, a local double-negative wording check, number words in the chat commands (f277c36)
- Rules stand in when no AI model can answer: plain-English chat commands, documents read by rules (goal, audience and name as the document states them), generic options in Auto mode, rule-based Fix for context, welcome/goodbye and option lists, the built-in checks for the quality check; PDFs read locally with PDF.js; none of it announced in the UI (9cb6c06)
- Daily limit: when Gemini and the free models are all out for the day the usage notice becomes a warning saying when AI is available again (reset time read from the providers, kept across reloads); the notice is its own bar above the canvas column (bd62798)
- Usage notice: in the activity builder it sits at the top of the canvas (above the activity name), still under the top bar on the New activity screen (3cf82e5)
- Usage notice: say which AI features have limits (chat, quality checks) and drop the claim about what keeps working (13d424c)
- Usage notice under the top bar on every screen: the design system's Info inline message says AI features have daily usage limits, with a close button that is remembered (f9f1a6b)
- CLAUDE.md: the fallback is free OpenRouter models only (b95f9b0)
- Fallback to free OpenRouter models only: OPENROUTER_API_KEY and OPENROUTER_MODELS (tried in order, paid ids ignored, older QWEN_* names still work); module renamed to server/openrouter.ts (471c210)
- New activity chat: remove the question-details confirmation step (label, follow-ups, context for AI); the activity is built with the AI's defaults for them (38054f1)
- New activity chat: the message list scrolls across the full width so its scrollbar sits at the right edge of the screen (ab1fdf5)
- Language step wording: 'Please confirm the default language' for Self-Paced, with 'to improve text and transcript processing' for AI and Live Interview; no separate multiple-languages notice (a840f6e)
- New activity chat: the default language is read from the questions in the message and from the attached document with a rule-based detector (franc-min, no AI); one language sets it, more than one (or an unsupported one) asks the researcher; the language step is skipped when it is known (ab14eaa)
- New activity chat: when the AI wrote the goal or audience (from a document or its own reading), the researcher confirms them first (ask for adjustments or continue, each sent as a message) and then chooses the method; skipped when they wrote both (b3d86ec)
- New activity chat: the language step is one sentence in the message box title, and the languages are listed as options (no dropdown); picking one confirms it (3b46d65)
- New activity chat: after the method the AI replies in the conversation, then the settings are asked one input at a time in the message box (default language, then record video as options); method and multiple-choice options no longer show a radio button (7e29c40)
- New activity chat: picking the research method reads as a message the researcher sent, a written message can still change it until the activity is created, and the settings to confirm sit in the message box like the method and scale choices (29e79c0)
- CLAUDE.md: Vercel function gotchas (.js imports, --force after import fixes, runtime logs) (7ee45c7)
- Fix production /api/chat crash: import the Qwen fallback as .js so the Vercel function loads (ea24736)
- Update @discuss-ds/ui to 0.31.0 (question type icon on the tag, text underline marks for typos) (a5cbfc8)
- CLAUDE.md: design-system CI gotchas (required checks, release PR approval, changeset step) (732d6dc)
- Fix asks the AI to rewrite blank or repeated options; the code-only cleanup is now the fallback when the AI can't answer (9b287d3)

## 2026-10-15

- Inline proofreading and quality: typos, punctuation, placeholders, sentence case and extra spaces underlined in every text field with a click card; research goal and audience checked against a built-in checklist; first quality check runs on creation; chat name fits the sidebar; recommendation cards trimmed (84d5a5b)
- Translation with a free service (not AI): the first switch into a language translates everything, later switches only show it, and what changed in the written language is translated on request per question or message; AI fallback when the free quota runs out (9ecd51a)
- New activity: a blank start, and the system (not the AI) handles the routine steps. It reads the goal, audience, questions and settings by rules, asks for what is missing in the AI's voice, and calls the AI only to read a document (one read for goal, audience and name), to propose options in Auto mode, and for free-form changes (bb90a54)
- Fallback when Gemini can't answer: the same request goes to a Qwen model over an OpenAI-compatible API (on only with QWEN_API_KEY and QWEN_MODEL) (f4a6a1c)
- The missing-option recommendation suggests only 'None of these': 'Other, please specify' isn't supported (5efc184)
- Remove the explanatory caption under Run quality check (525e3b1)
- The AI reads a study once when it is first created, then only when asked: Run quality check re-reads the canvas (wording, welcome and goodbye, and missing questions in the chat); the Check as I edit switch is gone (360cef4)
- Say plainly when the AI service can't answer (busy, rate limited, not set up, unreachable) and that editing, the checks and the score keep working (41cb760)
- Fix and Apply resolve blank or repeated options and formatting slips or scripted lead-ins in code, with no AI call (fe43053)
- Six wording checks run locally with no AI call (two questions in one, leading wording, select-multiple with no Other/None, unnamed scale ends, vague timeframe, unexplained abbreviation); the AI prompts no longer ask for them (6bd42a4)
- AI wording and message reviews run only when asked: a Check wording with AI button on the Summary tab, plus a Check as I edit switch (off by default) (77e31b1)
- Auto/Manual intake (FR-2): Auto tags what the AI inferred as Inferred; Manual asks the researcher to confirm label, follow-ups and Context for AI in the intake chat so nothing is tagged; rating scales offer only 3 or 5 points; intake learns from thumbs feedback; default Context for AI says what to listen for (69671a4)

## 2026-10-14

- Hold the Auto/Manual Inferred-tag work (FR-2) out of this release: it is unverified end to end (79dafef)
- New AI chat opens with 'How can I help you today?' at the bottom left and one option per line (Fix all issues, Incorporate all recommendations) that the AI carries out message by message; the impact tag on a question header shows only for errors and high impact (4a16726)
- Fix and Apply make the AI rewrite what the message is about (question text, options, Context for AI, welcome and goodbye text, the goal), falling back to the ready suggestion or the field; overlapping questions get a merge-or-rephrase recommendation the AI carries out case by case, overlapping options are merged or rephrased (d88c1a5)
- Within one message the best-practice recommendations come first, then the specific fixes (placeholders, lead-ins, formatting) (65dec2e)
- Inferred tags: kept unless the saved value really differs; a thumbs up confirms the inference (the tag goes) and a thumbs down opens a box for what the researcher wants instead, sent to the AI chat as their message (the tag goes); both are remembered and fed back to the AI's inferences (8890c1b)
- Welcome message recommendation is solution focused: 'Tell them what the activity is about, how long it takes…' instead of listing what is missing (61153cb)
- Context for AI is saved when the question settings are closed (or another question is selected), not on every keystroke; the field says so and shows the 20-character minimum (0a16012)
- Welcome message basics from market research practice (topic, time, privacy and use of answers, voluntary participation, recording, AI moderator): a recommendation lists what is missing and the AI writes a version of the current message that includes them; Context for AI under 20 characters is an error (68c69da)
- Context for AI is judged by what it says, not its length: the word-count rule is gone and the AI recommends a context that is generic enough for any follow-up yet names what to listen for and to probe when the answer lacks it (with a rewrite to apply) (1dc00cf)
- One more recommendation per question card: when the AI finds a question addresses neither the research goal nor the target audience it says so (Align with the research goal); questions that fit get no feedback (7f3eb65)
- Recommendations always say Apply (55486ba)
- AI recommendations that suit the research goal, target audience and the study's content: question text, choices, and the welcome and goodbye headers and paragraphs get engagement rewrites (low impact, applied on request); recommendations offer Apply instead of Fix; a rate limit pauses all AI reviews for a minute (07201a4)
- Recommendations lead with a verb (Avoid, Replace, Use, Keep, Drop) instead of 'Best practice is…'; the AI is asked for verb-led notes (fcec2ad)
- Recommendations are framed as best practice with an example (Improve title formatting. Best practice for titles is …), their first sentences as things to improve; errors keep issue wording (0053e31)
- Recommendations are worded as recommendations after the summary sentence (Consider…, Replace…), issues stay worded as issues; the AI is asked for recommendation-style notes and says nothing about a blank option (3fd3df7)
- AI wording review reads every question when an activity opens (queued one at a time, remembered across visits) and when edited wording is saved; it also flags a question that asks the same thing as an earlier one as a repeated-question error (3eabe56)
- New errors: a repeated question (same words or the same options as an earlier one) and an open-ended question worded as pick-from-a-list; the clean sample's role and retention questions reworded; both cases added to the Needs Review sample (e7683d0)
- Anything that can break data gathering is a must-fix error: skip logic (Skip logic not available), overlapping options, references to an earlier answer or to a question that doesn't exist; best practice and wording stay recommendations (a821ffb)
- Answer options: one message per option; a problem between options (repeated or overlapping) stays one combined message (c3597ac)
- Update @discuss-ds/ui to 0.30.1; long questions are a recommendation (QLT-14 aloud in an AI interview, QLT-LONG over 200 characters otherwise); messages follow the order of their components, open with one short summary sentence in the label style and never repeat it in the text (55639ba)
- One recommendation per component: findings about the same part of a card (welcome or goodbye header, paragraph, question text, options…) are read together in one message; Dismiss clears the group, Fix applies its first suggestion (7546f26)
- Skip-logic wording ('If you answered…') is a medium quality recommendation, not an error: the activity still runs (83cf626)
- AI wording check: when the researcher saves new question or option wording, the AI reads it once (cached by wording, retried when busy) and a confusing or badly written question or choice gets a grey recommendation with a rewording to apply; medium impact (8b4134d)
- Update @discuss-ds/ui to 0.30.0 (long question titles): question text up to 4,000 characters; past 200 it drops to 16px regular with a recommendation to avoid long questions (f49d09c)
- Question text minimum is 20 characters (5f5ddf1)
- Option text maximum is 250 characters (4909c19)
- Update @discuss-ds/ui to 0.29.1 (option helper line aligns with the text, icon stays centred) (8ee7eea)
- Update @discuss-ds/ui to 0.29.0 (text guardrails): question text 10-500 characters, option text 1-100, helper line while editing, placeholders in the regular text colour; Needs Review sample has a goal (0869d39)
- Update @discuss-ds/ui to 0.28.0 (title and option placeholders): a new multiple-choice question starts with empty options showing Option 1, Option 2 … and the title placeholder 'This is a checkbox question type' (d7b2ea0)
- Placeholder text (TBD, [brand]) uses the info look: amber is only for high-impact content mistakes (0b0209d)
- Low-impact content mistakes (typos, formatting, scripted lead-ins) use the info look instead of the warning (08164e4)
- Welcome and goodbye cards: padding and tag-to-header gap match the question cards (the card's own padding was stacking on the body's) (5be0c42)
- Needs Review sample: only the problems the editor can still produce (no too few/many options, no bad rating scale, no probes on closed questions) (0177aa5)
- Rating scale setting offers only 3 or 5 points (b40b6c9)
- Update @discuss-ds/ui to 0.27.0 (QuestionOptionEditor removeDisabled/addDisabled): choice questions can't go below 2 or above 20 options (c2fb1f9)
- AI moderator section only for questions the AI probes; welcome and goodbye cards use the question card's bottom feedback strip (019dd6a)
- Update @discuss-ds/ui to 0.26.0 (ToastInline actions + neutral variant): errors, content mistakes and suggestions show as Persistent Messages with Dismiss and Fix (4d4ae62)
- Sample activity with deliberate issues (Needs Review: Subscriber Study) to see errors, content mistakes and quality issues on the cards and Summary (96e4a2d)
- Summary: Quality shows High, Medium or Low (a708104)
- Summary: Completion time label and All good for no errors; open errors, more than 20 questions and over 20 minutes now lower the quality score (8e9b962)
- Completion time follows FR-8: worst case at 45 s per open answer, 25 s per probe, 25 s per closed question, plus 2 min intro/outro; Summary labels it Worst-case time (dfb9227)
- Update @discuss-ds/ui to 0.25.0 (TabNavigation sliding indicator): the Summary / Settings / AI Moderator tabs slide their selected background (5311791)
- Summary: Quality shows High or Low only (no score number) (f8159d2)

## 2026-10-13

- Question-card feedback: Must fix / Check this / Could improve with Edit, Dismiss and one-click suggestions; worst-impact tag on each card; findings on the welcome and goodbye cards and the research goal; Summary shows the error count and the 0-100 quality score; default Context for AI is a short phrase (832d722)
- Quality rules engine: errors, content mistakes and quality issues as pure rules (src/quality), 0-100 score with bands, dismissal actions; seeds, intake and chat tools no longer produce probes on closed questions or Context for AI over 15 words (f35e6c4)
- Update @discuss-ds/ui to 0.24.1 (InlineEdit text cursor); editable text shows the text cursor: summary cards and the minutes editor too (f787be9)
- Summary: Research goal and Target audience are cards; clicking anywhere on a card opens its inline editor (accent border while editing) (34ba9d4)
- Summary stat cards: regular-weight state icons (0143b49)
- Summary stat cards: check icon on None/High, error icon on Issues, warning icon on yellow cards (0964171)
- Summary: Quality shows High (none flagged) or Low (any best-practice suggestion) (3faae11)
- Summary: Quality card (questions that work but carry a best-practice suggestion); the four stat cards sit in two rows (questions and time, issues and quality) (1732cc3)
- Update @discuss-ds/ui to 0.24.0 (StatCard success/destructive); Summary gets an Issues card (questions in error, green when none) and warns when questions (over 20) or completion time (over 20 minutes) is high (dd91af5)
- Summary: the Language label is hidden (the dropdown keeps it as its accessible name) (e978cec)
- Update @discuss-ds/ui to 0.23.0 (hovered); outline rows and canvas cards share hover the way they share selection; disabled move arrows are hidden unless the card is hovered (36f6b8c)
- Update @discuss-ds/ui to 0.22.0 (InlineEdit showLimits, submitOnEnter); Research goal and Target audience show the length range and a live counter while editing, and Enter saves (ae9d2b1)
- Update @discuss-ds/ui to 0.20.0 (InlineEdit minLength/validate); Research goal and Target audience use the inline editor: goal 150-500 characters, audience 150-1000, an invalid edit is refused with a message (65dc85e)
- Chat header: small + and minus buttons (minus hides in every layout), tooltips on every header button, layout switch is the same 32px height (8415e14)
- Floating chat uses the question card's corner radius (rounded-xl) (d903113)
- AI chat has three layouts like Notion AI (floating, sidebar, full screen) chosen from the layout button; the header actions and the input are in all three; the expand mode is gone (28822a2)
- AI chat: layout button (view-switcher tab) left of + expands the chat to a wider layout and back (a742a8c)
- AI chat: double-caret button closes the chat (like an X); the top right toggle only hides and shows the column, keeping the chat as its content (7fd187c)
- Panel toggles move to the top bar: outline toggle replaces the back arrow, the project name is Back to project, the right panel toggle follows Preview; in-panel and floating collapse buttons removed (09ead3c)
- Side panel slide is 0.5s; the show-panel buttons appear only once the panel has finished sliding out (8ea48cd)
- Hiding or showing a side panel slides it to its screen edge over 1 second (outline and right column) (7b04b38)
- AI chat header: conversation name with a switcher on the left; new chat and collapse on the right (X removed); closing the chat returns to the previous right-column view (04ccea5)
- AI chat: + button attaches a file (as on the new-activity screen); the AI reads it with the request (0415dab)
- Update @discuss-ds/ui to 0.19.1 (ChatInput send button is round) (7f75ecb)
- Mode menu: shorter descriptions (4446d4b)
- Mode picker trigger is the design system's tab item (selected look) (7761da8)
- Auto / Manual picker is a compact tag with a Mode menu, like Claude's mode picker (cd9c79c)
- Missing-input dropdown is Auto / Manual in the sidebar chat and on the new-activity screen (replaces Program as written / Review and improve there) (06653bc)
- AI chat: dropdown beside send chooses whether the AI asks the researcher or infers what a request leaves out (default: ask) (3ca8950)
- Intake chat input uses the design system ChatInput (add, mode pill, send) with ChatChoices/ChatOption for questions and research method (54ed58e)

## 2026-10-09

- AI chat moves to the right column, in place of the activity panel (the outline stays on the left); opening it closes a question's settings, selecting a question closes it (c042168)
- Question cards are never shorter than the controls beside them (152px), so the move, Ask AI and add buttons stay inside a short card (9a08924)
- Collapsed panels leave no strip: their expand buttons float at the canvas's top corners (sticky, inside the scroll area, so the scrollbar is beyond the right one) (36d5652)
- Header: back arrow replaces the sidebar toggle; collapse buttons move into the panels (left of Outline, and at the right end of the activity panel's title row) with a thin rail to expand a collapsed panel (3e7a4b5)
- Question cards: up and down arrow buttons in the hover column, grouped with an 8px gap and centred vertically, to move a question one place (disabled at the ends, hidden in a translation) (3ad6d76)
- AI button back at the bottom right of the screen (39dc6dc)
- Swap the sides: outline (or AI chat) on the left, the activity panel on the right, with question and goodbye settings on the right too; the AI button moves to the bottom left (e1c6e0e)
- Adopt @discuss-ds/ui 0.19.0 and @discuss-ds/tokens 0.2.0: input fields use the input-muted border (plum-muted-300); checkbox and radio keep input (4fa02ba)
- New layout from Figma: left panel (Summary, Settings, AI Moderator tabs; voice moved to AI Moderator), canvas, and a right panel with the outline or the AI chat (floating AI button opens it); header with Design and Launch tabs; stat cards and the AI button use the secondary background; adopt @discuss-ds/ui 0.18.1 (046376d)
- Vite dev server: use the port the preview tool assigns through PORT (plain pnpm dev keeps 5173) (bb3e351)
- Chat is global: Apply and Create work in a translated view. Edits the translated view blocks are made in the default language version, wording edits go to the translation, and the assistant always says which language version each change was made in (and the Apply and Create replies do too); translation edits now merge instead of overwriting each other (605c2ec)
- Translated view: no drag grips on question cards and outline rows (adopt @discuss-ds/ui 0.17.0); the chat assistant can only reword text there: structure tools are not offered or run, settings and choice changes are refused, and the Apply and Create buttons on suggestions are locked (49e849b)
- Translation: only what changed is translated again. Each translation remembers the wording it was made from; new or changed text goes to the AI, unchanged and moved options and anything edited by hand do not (0daf244)
- Translated view is locked: no reordering, duplicating, deleting or adding questions or choices, no question settings; only text (and a consent form per language) can be edited; adopt @discuss-ds/ui 0.16.0 (d5622de)
- Language selector in the activity summary views the content in another language: English stays the written default, Spanish shows an AI translation of the respondent-facing text that can be edited; questions, order and settings are shared (04e5920)
- Activity summary: the language selector is always shown (English, Spanish) and sets the activity's language; the settings sidebar one stays for now (6d86b40)
- Language selectors offer English and Spanish only (intake confirmation, activity settings, translation); the chat history shows Default language: English (5d2ef7d)
- Option drag: each option keeps its own id as it moves, so the dragged copy lands on the option's new place when dropped instead of flying back to where it started (e86deb4)
- Reorder options by dragging their grip (multiple choice, single choice, ranking) and the outline rows, with the same ghost as dragged question cards; adopt @discuss-ds/ui 0.15.0 (aaa1226)
- Adopt @discuss-ds/ui 0.14.1: the AI mark is drawn along its own path while the AI is busy (1dda1a7)
- Program as written: scales and options the AI filled in but the researcher never wrote are taken back out and asked about, checked against everything typed or attached (b362dfb)
- New activity: Program as written asks for every missing input; Review and improve infers them and moves on; the goal and audience message says how many questions were found; a 2 second Building your activity pause before the builder opens (acb07bf)
- New activity: the AI asks for one missing input at a time, shown as the Figma confirm card: the question as its header and each likely answer as a row (e.g. 5 points, 1 = Poor, 5 = Excellent) that sends the answer when picked (7ab03f4)
- New activity: every question in the typed text or the attached file is checked for type, choice options and rating scale before the goal and audience are confirmed, with a code-side guard; generic messages still read the file; Word files and PDFs up to 2.5 MB are read (f1be5ca)
- Builder chat history: the settings confirmed before the builder opened appear as the researcher's own message, one bullet each (default language, audio and video or audio only) (f339112)
- Gemini: give up on a slow or overloaded model after 15 s and fall back to the next (3.8, 3.6, 3.5) instead of waiting minutes or failing (7fb8b62)

## 2026-10-08

- Adopt @discuss-ds/ui 0.14.0: the AI mark draws itself on while the AI is busy (2452062)
- New activity: the AI's reading is never faked. When Gemini can't answer, the chat says so and offers Try again (no canned goal and audience); the method picker waits for a real answer (c4c2a19)
- New activity: before confirming goal and audience, the AI checks the researcher's questions for missing format details (type, scale points, options) and asks instead of inferring (438bffc)
- Settings panels no longer hide the outline: it stays visible and narrows to make room (0e01fb0)
- Question panel: rename the Question Settings section to General (0c5f8fb)
- New activity flow: describe or attach, AI confirms research goal and audience in chat, choose method, confirm language and video, then the builder opens with the chat as a sidebar that reports type errors, quality notes and missing questions; Inferred tags and an always-filled context for AI; Program as written / Review and improve; chat stays open beside settings panels (b739c45)
- New activity: a fourth entry in the breadcrumb dropdown that shows the Figma start screen (prompt box with attached file, project selector, send) (796b359)
- Settings General: restore the Written in label and its helper text (20ab062)
- Voice dropdown: inset the checkmark and play button from the row's right edge (2796a77)
- AI moderator: the profile is a select (name, characteristics); its dropdown rows have the checkmark on the right, with a play button replacing it on hover; no play button on the select itself (eeb229b)
- Settings: General above AI moderator; the moderator shows as a profile (name, characteristics) with a Change interviewer dropdown whose rows reveal a small outline play button on hover (browser speech preview) (5c93c78)
- Settings General: Written in becomes Default language (no helper); Translate into is a toggle that reveals the language dropdown (6771cc1)
- Summary card: default language dropdown above the metrics, shown only when the activity exists in more than one language (dd0c115)
- Settings sidebar: language settings and the activity label move into a General section above the end settings (c4c469d)
- Settings sidebar: titled [Method] Settings; remove the Project field (75e74b7)
- Activity settings: AI moderator heading, unlabelled respondent number field, Randomize questions toggle with helper text (replaces question order radios) (40196dd)
- Settings opens an Activity Settings sidebar (replacing the dialog): language, end date and respondent limit for every method; AI interviewer voice, record video, question order and devices for AI Interview; one-at-a-time, randomize and activity label for Self-Paced (20e3980)
- Outline: consent form row uses a duotone clipboard icon; without an AI moderator (Self-Paced, Live) a question's stimulus shows as the media preview instead of the AI Moderator card (2841093)
- Consent form: an Add consent form button above the welcome message that becomes a (non-movable) stimulus-style card with the file's name and image; delete turns it back into the button (8abb82c)
- Goodbye settings: redirect has no toggle; entering a URL in the Redirect to URL field activates it (80b64e5)
- Goodbye settings: drop the word Recommended from the availability message (5fa49af)
- Goodbye settings: Collect interest toggle with helper text and the availability recommendation, AI Interview only (replaces the availability toggle) (6e2994b)
- Goodbye message settings sidebar: redirect to URL, and candidate availability collection (live interview) with its recommendation (0658a59)
- Minutes control uses the inline-edit hover look at the tag's height; add an Export button (downloads the activity as JSON) left of Preview (895add0)
- Live Interview: time in minutes beside each card's tag (welcome, questions, goodbye), click to edit with a stepper; completion time includes them; update @discuss-ds/ui to 0.13.0 (513b476)
- Live Interview sample: the opening three questions (thank you, purpose, recording consent) now live in the welcome message (91c4aaf)
- Breadcrumb activity switcher: one sample activity per research method (AI Interview, Self-Paced, Live Interview), each saved separately (de4c14f)
- Self-Paced upload question types: Video, Photo and PDF/PPTX/DOCX (design-system upload zone and file row; interactive in the respondent preview) (297771d)
- Flag questions whose type the research method doesn't offer (warning icon in the outline, short inline error on the card); update @discuss-ds/ui to 0.12.0 (31f11f4)
- Research methods drive question types and look: per-method type lists and labels, answer field only in Self-Paced, AI follow-ups only for AI Interview open-ended types, per-question time in Live Interview; AI chat follows the method (ace5854)
- Research method titles the summary card (AI Interview / Live Interview / Self-Paced, set in Settings); Settings moves into the summary header; section titles use the section text style; update @discuss-ds/ui to 0.11.0 (ad5325d)
- Update @discuss-ds/ui to 0.10.1 (video camera icon for the screen recording question type) (2aa12c9)
- Add the Screen recording question type (URL setting + Copy link button); update @discuss-ds/ui to 0.10.0 (442f065)
- Shipping policy: size-aware deploy trigger via deploy-backlog.sh (9895152)
- Question card: remove the Inferred note section (1a85643)
- Shipping policy: commit locally, deploy only on a trigger (ship it, 3+ commits or a day old, risky change, wrap-up) (be625c4)
- Edit Question: move Follow-up Questions into the AI moderator section, above Context for AI (12846d0)

## 2026-10-07

- Cleanup: move the API test out of api/ (it was deployed as an endpoint) and declare Node types so Vercel's type-check is clean (d5dd474)
- Gemini calls go through a server function (api/chat.ts) so the API key never reaches the browser; move to gemini-3.8-flash (2.5-flash is closed to new users); retry temporary 503s (f9db7f4)
- Update @discuss-ds/ui to 0.9.2 (stimulus card minimum height, stable between default and selected) (29bcc3c)
- Update @discuss-ds/ui to 0.9.1 (image preview hugs the image) (1a8db9f)
- Update @discuss-ds/ui to 0.9.0 (responsive stimulus card) and add the stimulus caption character counter (035d033)
- Update @discuss-ds/ui to 0.8.2 (stimulus card height hugs its content) (a1a6ad3)
- Update @discuss-ds/ui to 0.8.1 (stimulus caption editor fills the card width) (67add4a)
- Stimulus: staged upload in the sidebar (3 s uploading, 1 s complete, then the media preview) and the new Stimulus Card on the question card (@discuss-ds/ui 0.8.0) (25be96e)
- Update @discuss-ds/ui to 0.7.1 (file upload status tag beside the file size) (c07d56a)
- Stimulus: the uploaded image or video shows on the question card, between the question text and the choices (and in the preview) (f28edeb)
- Update @discuss-ds/ui to 0.7.0: ranking options become the editor on hover; stimulus upload shows an image icon (1d173f9)
- Outline: the welcome/goodbye icon takes the accent colour when selected, like question rows (1caa169)
- Drag and drop: the dropped question becomes the selected one (18428d1)
- Revert "Drag and drop: release focus after a pointer drop so the card doesn't stay in its hover state" (b1dcfd9)
- Drag and drop: release focus after a pointer drop so the card doesn't stay in its hover state (fa8e79f)
- Update @discuss-ds/ui to 0.6.3 (question card hover activates the number tag) (ea00f8e)
- Update @discuss-ds/ui to 0.6.2 (question card hover reveals the header actions) (e2c5703)
- Rating high label: pencil on the left so the text aligns with the last point (4198fa0)
- Rating labels editable on the card (removed from the panel); question type icons in the selector (8ddacf4)
- Edit Question panel: drop the Context for AI helper text; character counters use secondary foreground (cb4605e)
- Cards: the plus button sits at the bottom of the card, in the same column as the Ask AI toggle (3d85c2f)
- Welcome card: hover plus button below the Ask AI toggle adds a question first (2879285)
- Outline: Add question is a regular-size outline button (7d14810)
- Update @discuss-ds/ui to 0.6.1 (Add choice is an outline button with a label) (a8c9983)
- Question cards: hover plus button below the Ask AI toggle adds a question right below that card (0b41513)
- Activity title uses the question-text InlineEdit variant, keeping its title text style (d946e6e)
- deploy-app skill: check commit author email and BLOCKED status before treating a deploy as stuck (b9e0d1d)
- Deploy: welcome/goodbye header and hover actions (earlier commits had an unverified author email) (2def0a3)
- Welcome and goodbye cards: hover preview (eye) button and Ask AI toggle, like question cards (230a2d8)
- Welcome and goodbye cards get an editable header in the question-text style, with the message as a paragraph (16fcc69)

## 2026-10-06

- Research Goal and Target Audience in their own widgets; update @discuss-ds/ui to 0.6.0 (7a00976)
- Add a Goodbye Message card after the last question (4ece798)
- Remove the activity name dropdown; make the welcome message selectable with an active state (1b8f5cb)
- Skills: how to test pointer drag and drop reliably (3ce175b)
- Drag to reorder questions, AI moderator section, n/20 choices, matching radii; update @discuss-ds/ui to 0.5.0 (6e59973)
- Add @dnd-kit packages for question reordering (920b0cc)
- Policy: additive backward-compatible minor releases ship automatically; don't stash around local installs (c27e44d)
- Update @discuss-ds/ui to 0.4.2 (summary card without border); hide tag management for now (f493531)
- Update @discuss-ds/ui to 0.4.1 (option rows keep their border at rest) (1e6b009)
- Update @discuss-ds/ui to 0.4.0 (option rows: quiet at rest, editor on hover) (4218141)
- Choice questions use hover-reveal option rows (needs @discuss-ds/ui with QuestionOptionEditor kind) (0448191)
- Shipping policy: batch per request and ship at the end without asking; wildcard release-age exclusion (015fbe6)
- Skills: batch design-system changes into one release; stuck-deploy recovery; valid hover readings (a6eae04)
- Preview button, outline Add question, edit-panel text and number input; update @discuss-ds/ui to 0.3.5 (eaacdce)
- Update @discuss-ds/ui to 0.3.4 (outline row hover keeps default border unless selected) (124895f)
- Update @discuss-ds/ui to 0.3.3 (outline icons muted, accent when selected) (f6bed99)
- Skills: record the standing rule for merging low-risk design-system releases (a815f70)
- Skills: allow model invocation; require an explicit request and confirm on status-only triggers (00fd9a5)
- Update @discuss-ds/ui to 0.3.2 (question underline: 1px on hover, 2px when selected) (c9be00a)
- Skills: resolve the design-system checkout per machine; safe prepare script (6f858dc)
- Add project skills and scripts for the design-system change/release/deploy loop (1b153b7)
- Update @discuss-ds/ui to 0.3.1 (question underline: input border on hover, accent when selected) (be20e3e)
- Update @discuss-ds/ui to 0.3.0 (InlineEdit question variant) (05c0e04)
- Use design system InlineEdit only; align its inset with card content (6440cea)
- Update @discuss-ds/ui to 0.2.0; adopt Badge and InlineEdit (e197940)
- Allow multiple Ask AI toggles active at once (e3c1680)
- Add accent-soft hover to editable text; keep card widths aligned (d49c1ce)
- Make question Ask AI a persistent toggle (c53e9b3)
- Align welcome card width with question cards (87d01ef)
- Match Figma Inferred note; add primary-role open-end to sample (355e17f)
- Match Figma welcome message badge and card (ab14d5a)
- Ignore .vercel (d46d42c)
- Scaffold Activity Builder core prototype (30a9125)
