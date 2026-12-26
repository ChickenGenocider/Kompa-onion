# Roadmap

## Next up
1. **Try version 1.9.0 for real:** the moods, the new mouths and talking, light mode on a slow PC, reminders over a normal day, the buttons under an answer with a real AI, Gmail, Excel and Google Sheets, then models on the same computer, saving, history and the nosy character.
2. **Choose the app's name.** Kompa is the working favourite, but it is not decided, and nobody has checked whether it is free to use. Before renaming, read the note about the data folder in `CLAUDE.md`.
3. **A public download page** on GitHub Releases, so people can download the apps without an account.

## Basic checks
The app runs on a real Windows PC, but nobody has written down which of these were checked there. Open the `.exe` and check that it:
1. floats with no box behind it
2. screams from the right-click menu
3. stays the same size when dragged
4. switches between all four characters
5. quits from the tray icon

Then try the `.dmg` on a Mac.

## Next idea: characters that know what you are doing
**Status: "Nosy" and "Sidekick" are built, and "Eyes" for summaries, explanations and word definitions. "Always watching" is not.**

| Level | What it does | Needs AI |
|---|---|---|
| 1. Nosy | Knows which app is open, for how long, and when you are idle. Makes jokes about it | No |
| 2. Sidekick | "Save this" keeps copied text or a screenshot inside the app | No |
| 3. Eyes | When clicked, looks at the screen, then explains, jokes or offers to save details | Yes |
| 4. Always watching | Looks by itself and speaks up | Yes, constantly |

**Next:** level 4 as a setting that starts off, with the list of apps it must never look at. It needs care: it can be annoying, and it is the worst for privacy.

**Decided**
- Jokes are about the app, the time spent and the hour. Never the person's looks, health, money, work or the people around them. About every 20 minutes by default, or hourly, or every 5 minutes.
- It asks before it starts being nosy, and only ever sees app names.
- The person can switch between Claude, Gemini, OpenRouter, other online services and models on their own computer.

**Proposed ground rules**
- It looks only when asked, unless the person turns level 4 on, and shows clearly when it is looking.
- A list of apps it must never look at.
- Each person uses their own AI key. No key ships with the app.
- Macs will ask for screen recording permission.

## Smaller ideas
- Hats or outfits for special days, other colours, or a fifth character.
- More buttons under an answer: add to calendar, or a reminder.
- Bring the chrysalis or the realistic skull back as characters.
- Sign the apps, so the first-run warnings go away. This usually costs money.
