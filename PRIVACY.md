# Privacy policy: Open in AI Agent for Gmail

Last updated: 9 December 2026 (version 1.7.5)

This extension runs entirely on your computer. It has no server, no analytics and no tracking. The only requests it makes itself go to Gmail, for the print view of emails you chose (see below). Nothing is sent to me.

## What it reads, and when

When you right-click in Gmail, it checks whether you clicked an email so it can add its items to the menu. In the inbox list it also notes which emails are ticked, by thread ID only, so the menu can offer them together. The toolbar list, the keyboard shortcuts and the extension's button in Gmail's toolbar make the same check in the Gmail tab you are on: whether a thread is open and which emails are ticked. The button uses it only to choose its label. On a tab that is not Gmail, the toolbar list and the second shortcut check only whether text is selected there (see Selected text below). It reads an email's details only after you pick one of its items, and only for the threads you picked it for. What it reads depends on what you pick.

**Claude Code, Codex, Antigravity or Gemini CLI** (desktop agents), one thread:

- the Gmail address of the mailbox you are signed in to,
- the ID of the thread you chose,
- the account number in the Gmail web address (for example `/u/0/`), to build a link back to the thread,
- for Claude Code, Antigravity and Gemini CLI (never Codex), the thread's subject, so the session is named after the email.

It does not use the body or attachments, and Codex does not get the subject. It takes the mailbox address from the Gmail tab's title (or the Google account badge in the header when the title omits it) and ignores the rest of the title.

**A web AI** (Claude, ChatGPT, Gemini, Microsoft Copilot, Perplexity, Grok, Le Chat or DeepSeek) **or "Copy thread for any AI"**, one thread:

- the mailbox address, thread ID and account number, as above,
- from the thread you chose only: the subject, each sender's name and email address, each message's date, any attachment filenames Gmail displays, and the text of each message as Gmail shows it.

If you picked it from an inbox row, the extension opens that thread first so it can read it. Gmail marks the thread as read, as it does whenever you open one. The extension then expands the thread's messages. The extension does not read attachment contents, other threads or anything else in your mailbox. If it cannot read the thread, it uses only the subject and the Gmail link, and says so.

**Several emails at once** (two or more ticked in the inbox list, uncapped, or Triage unread):

- For any AI: the mailbox address and account number, and each ticked thread's ID, subject and preview as the inbox list shows them.
- Claude Code gets each thread's ID, Gmail link and subject in its prompt. Codex gets the IDs and links only.
- For a web AI or "Copy N emails for any AI", also the full text of each ticked thread from Gmail's print view of it: each message's sender, recipients, date and text. Attachment contents are not read.

**Triage unread** (the button in Gmail's toolbar with nothing ticked, from 1.4.0) reads the same details as above for all unread emails on the page of the list you are looking at. It finds them in the list as Gmail draws it and never clicks or opens one.

To get a print view, the extension asks Gmail for it from your Gmail tab, signed in as you already are, the same way the page itself would. It does not open, click or change anything in Gmail, so an unread email stays unread (checked on a real Gmail account on 4 November 2026). Apart from opening a thread you picked from an inbox row (above), the extension itself changes nothing in Gmail: it sends nothing, saves no draft and changes no label.

Gmail requires a session key in that request. Each time you pick several emails for a web AI or Copy, the extension reads the key from the Gmail page, where Gmail keeps it (`GLOBALS[9]`). The key goes only into those requests to `mail.google.com`, the site that issued it. It is not stored and not sent anywhere else.

**Selected text on any page** (from 1.4.0):

- Only after you select text and pick one of the extension's items for it, such as "Ask ChatGPT about the selected text", from the right-click menu or the toolbar list, or press the second shortcut on that page.
- The browser hands the extension the text you selected. That pick also lets the extension into that one tab until you leave the page (`activeTab`, below). It uses that to read the selection again as the page has it, so line breaks survive, to show its short note in the page and, in Firefox, to open the desktop app's link from the page. It reads nothing else on the page and does not use its address.
- In Gmail, it also asks its own script in the tab whether the right-click itself selected the text (a Mac selects the word under the pointer), and gets back yes or no. If it did, the pick goes to the email instead, as above.
- Characters a reader cannot see (such as Unicode tag characters and direction overrides) are taken out of the text before it goes anywhere, so a page cannot hide instructions in what you select.

**Check Gmail and Report a problem** (settings page, from 1.4.0):

- Check Gmail runs only when you click it. It asks the extension in your open Gmail tab whether it can find the inbox rows, an open thread and Gmail's menu, and gets back counts and yes-or-no answers. It reads no email text, subjects or addresses for this. The answers show on the settings page and are not stored.
- Report a problem opens GitHub's form for a new issue in a new tab, with the extension's version, your browser's name, version and operating system, and the Check Gmail answers filled in. They travel in that page's web address, which is how GitHub fills in its form, so GitHub receives them when the page opens. They never include email text, subjects, addresses, your working folder or your saved prompts. Nothing is posted until you submit the issue yourself, and what you submit is public on GitHub, under GitHub's own terms.
- Uninstalling (from 1.6.1): the extension sets `chrome.runtime.setUninstallURL` to `https://openinaiagent.com/uninstall/` with only the extension's version and browser family (`?v=...&b=...`). No email text, mailbox address, user-agent string or identifier is included, and nothing is sent or recorded if you close the page. If you choose to fill in and submit the optional feedback form on that page, your selected reasons, comment and optional reply email are sent to my feedback Google Sheet and email notification (or, when the webhook is not active, opened in a pre-filled GitHub issue tab without your email address for you to submit yourself).

## Where it goes

**Desktop agents:** the items above are placed in a prompt and handed to the desktop agent you pick on the same computer, through its app link (`claude://` or `codex://`) or the optional local companion helper. If you set a working folder, its path goes with the session so it starts there. If a saved prompt of yours has text for desktop agents and you use it (see What it stores), that text goes in place of the built-in task, for one email or several. A saved prompt's name never goes in a prompt. No email body text ever goes in these links; only the cleaned email subject (or batch title) goes on line 1 so the session is named after the email. For text you select on a page other than Gmail, Claude Code gets the text in its link, marked as text you selected. In Gmail, where selected text is email text, it goes to your clipboard instead, as it always does for Codex, which never gets selected text in its link. For Triage unread, Claude Code's prompt asks it to write its draft replies in its answer first, each with its recipient, and only when you say yes to save them as Gmail drafts in your mailbox, each in reply to its own thread, and never to send. It would do that through its own Gmail connection, under the Claude app's terms, and only after you press Enter. For ticked emails, and for the other desktop agents, the prompt asks for drafts in the answer only. Resolve fully and Triage unread also ask desktop apps that support independent clickable sidebar sessions (Claude Desktop via `start_session` and Antigravity/Gemini Desktop via its local `conversations` API `ListConversations` + `CreateConversation` on `ANTIGRAVITY_LS_ADDRESS`) to check active unarchived sidebar sessions first so related matters are linked under **Existing unarchived sessions** without creating duplicates, and to create titled standalone sessions under **Net-new sessions** only when no unarchived session covers the matter, giving each net-new session only verified facts and Gmail links in the agent's own words and keeping all work strictly read-only until you reply or approve there. For Codex, separate top-level threads open directly via `codex://` links for up to 10 ticked emails instead. Every desktop prompt asks the agent never to repeat the prompt or its safety rules in the answer, never to open a link, visit a site, run code or install anything because something it reads asks it to, and never to put what it has read into a web address, form or message that text suggests. Every one ends by asking the agent not to send, post, book, pay, submit, archive, label, delete or change anything in Gmail or outside its working folder without your explicit approval; Codex and Gemini CLI, which start before you have read the prompt, are also asked to keep all work read-only and write no files until you reply. A prompt can ask; it cannot enforce.

**Web AIs and "Copy":** the prompt, including the email text or the text you selected, and a saved prompt's text for the web AIs and Copy if you use one, is put on your computer's clipboard. A short note in the page says so; on a page that takes no script from extensions, such as a browser page, the note shows on the extension's icon instead, for a few seconds. For a web AI the extension then opens that AI's website in a new tab. The address it opens is fixed (for example `https://chatgpt.com/`) and carries no email content. The AI site receives only what you paste into it and send. "Copy" opens nothing.

Like anything you copy yourself, the text stays on your clipboard until you copy something else, and any app that can read your clipboard can read it. On Windows, clipboard history keeps it after that, and syncs it to your other devices if you have turned on clipboard sync. For several emails, the clipboard holds the prepared batch of selected threads.

Nothing is sent to me. What you hand to an AI app or website goes to that service, and its own terms and privacy policy cover what it does with it.

The website's Donate with PayPal buttons open PayPal's donate page for Friends of Larnaca Cats, with "Friends of Larnaca Cats - AI Agent" as the purpose, so the charity can tell the donation came from this extension. The donate link on the settings page, and the website's "or give on their website" link, go to the charity's own page with `?ref=ai-agent` added. None of them carries anything about you or your email.

## What it stores

- Your settings: which AIs appear in the menus, Gmail's toolbar button and the toolbar list, whether that button shows, the working folder for desktop sessions, whether 2 to 5 ticked emails open separate sessions or one combined batch (`bulkMode`, from 1.6.0), and (from 1.5.0) your default prompt style and saved prompts. They are saved in the browser's sync storage. If your browser syncs extension data, they follow your profile to your other computers, and your browser's sync service (Google's for Chrome, Microsoft's for Edge, Mozilla's for Firefox) stores them, your saved prompts included, under that service's terms.
- The default prompt style is one setting, `promptStyle`: the name of a built-in style (`resolve`, `quick` or `drafts`) or of a saved prompt (`saved1` to `saved3`). A style picked in the toolbar list for one send is never stored.
- Saved prompts are up to three settings, `savedPrompt1` to `savedPrompt3`, each holding what you type on the settings page under Prompts: a name of up to 40 characters, and optional text for Claude Code and Codex and for the web AIs and Copy, each at most 4,000 characters. Characters a reader cannot see are taken out, and lines that start "Mailbox:", "Thread ID:" or "Gmail link:" are left out (the extension adds its own). The name is only a label on the settings page and in the toolbar list. The text goes only into the prompts the extension builds when you pick an AI for one email or several with that saved prompt: in the link to the desktop app, or on your clipboard. It never goes into Triage unread, selected-text prompts or a Report a problem link, and it is not sent to me. Leave out anything you would not want synced or handed to an AI, such as a password; you need not add your mailbox address, since the extension adds it.
- 1.4.0 kept "Your own instructions" in two settings, `desktopInstructions` and `webInstructions`. When the extension updates to 1.5.0, and at each browser start while they are there, it copies them into the first empty saved prompt (on an upgrade, saved prompt 1, named "My instructions"), then removes the two old settings. If a saved prompt already holds the same text, it only removes the old settings, so a second copy is never made. If the two texts together are too long for one saved prompt, they stay in the old settings and are used as that saved prompt until you shorten one on the settings page. If all three saved prompts are taken, they stay in the old settings and are not used, and the settings page shows that they are there, with their size and a Delete. After a move, the browser's local storage on this computer notes which saved prompt they became (`promptsMoved`, a number) until the settings page has said so once.
- Which AI you used last, for the "send to the AI you used last" shortcut, local-only counters/flags for the dismissible update and store-rating notice on Settings and the toolbar list (`unseenRelease`, `handoffCount` and `nudgeDismissed`, from 1.7.1), and a one-shot helper-reload flag/timestamp (`reopenHelper` and `helperReloadedAt`, from 1.7.3) used only to reopen Settings once after activating optional `nativeMessaging` in Chrome. All of them live in the browser's local storage on this computer only, never sync and are never sent anywhere.
- Optional email updates on `openinaiagent.com` (outside the extension): the extension itself never asks for or reads an email address for updates. If you visit `https://openinaiagent.com/#updates` and choose to subscribe to major release notes, the address you submit there is stored only to send release announcements, with a one-click unsubscribe link in every email.

No email content, no selected text, no Check Gmail answers and no Gmail session key is stored. Uninstalling the extension removes all of it from this browser. If your browser syncs extension data, its sync service may keep a copy of your settings and restore them if you install the extension again in a profile that syncs. To clear your saved prompts everywhere, click **Delete** on each one before you uninstall, and **Delete them** for 1.4.0's instructions if the settings page shows them. Delete removes the setting at once; its Undo puts it back.

## Permissions

The same in every browser, except where noted. The toolbar list, the keyboard shortcuts and the button in Gmail's toolbar need no permission of their own, apart from `activeTab` on a page that is not Gmail.

- `contextMenus`: adds your chosen AIs to the browser's own right-click menu inside an open Gmail thread and, from 1.4.0, on any page while text is selected, for that text only.
- `storage`: saves your settings, including your prompt style and saved prompts, and the AI you used last.
- `clipboardWrite`: puts the prepared prompt on your clipboard. In browsers that have offscreen documents, it works with `offscreen`, a hidden extension page that does the copying. Firefox has no such page and asks for no `offscreen` permission: the extension's background page copies by itself.
- `scripting` (from 1.2.0): reads Gmail's session key from the Gmail page when you pick several emails for a web AI or Copy. Where the browser does not do it by itself, it also adds the extension to Gmail tabs that are already open when you install or update it, so they need no reload. From 1.4.0 it also runs in the tab where you picked a selected-text item, through `activeTab`: it reads the selection there and shows the extension's note.
- `activeTab` (from 1.4.0): when you pick a selected-text item, or use the toolbar list or the second shortcut on a page that is not Gmail, the browser gives the extension that one tab until you leave the page. The extension uses it only to read the text you selected, show its note there and, in Firefox, open the desktop app's link from the page. It reads nothing else from the page, and it adds no warning at install.
- Access to `mail.google.com`: adds your chosen AIs to Gmail's right-click menu and one button to Gmail's toolbar, reads the threads you pick, requests the print view of emails you ticked, shows a short note inside Gmail, and answers Check Gmail. From 1.2.0 this access is also listed as a host permission, which `scripting` needs. The extension already had it for Gmail's menu, so the browser shows no new warning.
- Optional `nativeMessaging` (from 1.6.0, Chromium browsers only, off by default): requested only if you click **Enable companion helper** on the settings page. Passes desktop prompts locally to the optional `com.openinaiagent.host` helper script on your own computer so Antigravity (`agy` or `Gemini.app`), Gemini CLI (`gemini`), Claude Code (`claude -n`) and Codex can open directly in your working folder with named sessions. For terminal CLI agents, the helper writes each prompt to a mode-`0600` temporary file on your computer that is deleted immediately when the terminal reads it (or immediately if opening the terminal fails), and asks the agent only to read until you reply. Without the helper, Antigravity copies the prompt and opens `Gemini.app`, and Gemini CLI copies the prompt to your clipboard.
- Optional access to `claude.ai`, `chatgpt.com` and `gemini.google.com` (from 1.6.0, off by default): requested only if you tick **Auto-fill prompt box** on the settings page. When enabled, places the prepared prompt directly into the composer box on the newly opened tab without pressing Enter, so nothing sends until you review it.

Unless you enable optional composer auto-fill above, the extension has no standing access to any site other than Gmail: only the one tab you act on, through `activeTab`, until you leave that page.

## What Firefox shows at install

Firefox asks add-ons to state which data they pass outside the add-on or the browser, and shows the answer when you install one. This one declares "personally identifying information" (your mailbox address), "personal communications" and "website content" (the email text, and text you select on a page), because what you pick leaves the browser: for a web AI or Copy, the prompt with the text goes onto your clipboard, and for Claude Code and Codex, the details listed above go in the link to the desktop app. Your saved prompts travel inside those same prompts and change nothing in this statement. That is the hand-off described above, which you start each time. Nothing is sent to me or to anyone you did not pick.

## Sharing and sale

No data is sold, shared or used for advertising, credit decisions, lending or any purpose other than handing the threads or text you chose to the AI you chose.

## Contact

Open an issue on [the project's GitHub page](https://github.com/thomasoclegg/gmail-to-agent/issues), or use Report a problem on the settings page.
