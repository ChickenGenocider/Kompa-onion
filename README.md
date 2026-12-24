# Kompa-onion

A floating sugar skull, robot, pig or alien that tells the time and screams. No Claude needed.

## Build the Windows app on a Windows PC
1. Install Node.js LTS from nodejs.org.
2. Double-click `build-windows.bat`.
3. Share the `.exe` from the `dist` folder. It runs without installing.

## Build Windows and Mac together, without a Mac
1. Open the Actions tab, choose "Build apps", then "Run workflow".
2. When it finishes, download the `.exe` and `.dmg` from the bottom of the run's page.

On a Mac you can also run `npm install` and then `npm run mac`.

## What people see the first time
The app is not signed with a paid certificate, so both systems warn about it.
- Windows: "More info", then "Run anyway".
- Mac: open it once, then System Settings > Privacy & Security > "Open Anyway".

## Using it
Drag to move, scroll to resize, right-click for character, scream timing, volume and size.
With more than one screen, "Move to the other screen" in the same menu takes it across, and it opens there next time. The tray or menu bar icon has this too, in case you cannot see the character.
The tray or menu bar icon also has "Start with this computer" and "Quit".

### Reminders
Right-click > Reminders, and choose 10, 20, 45 or 90 minutes, or "At a time…". Type a note, and choose whether it repeats.
- When it is due, the character rings like a little alarm clock, in its own voice, and shows your note until you answer: "Done", "In 10 minutes", or "Stop repeating".
- A repeating one counts from when you choose "Done", so they do not pile up while you are away. "Every day" keeps its time.
- The app has to be running. If it was closed, it shows the reminder when it next opens and says when it was due.
- If you are reading an answer from the AI, you hear the sound at once and see the note when you close the answer.
- To cancel one, click it in the Reminders menu. Mute also silences reminders, but the note still shows.
- Notes are kept in an ordinary, unencrypted file on your computer until you are done with them. They are never sent to the AI.

### The nosy character
Soon after it starts, it asks whether it may be nosy. If you say yes, it notices which app you are in, for how long, and when you come back from a break, and jokes about it. Each character has its own jokes.
- It sees the app's name only: no window titles, web addresses or pictures. It never sends the name anywhere, or to the AI.
- Right-click > Nosy: turn it on or off, choose how often it speaks, or pick "Never notice" for the app you were just using.
- It never notices password managers. On Windows it stays quiet during full screen, games and presentations.
- Its remarks are kept under "Saved and history", unless you turn history off there.
- "What am I up to?" gets you a joke straight away.
- To change the jokes, edit `jokes.js`.

### Help with your screen
Right-click and pick "Summarise my screen", "Explain my screen" or "Define copied word". The first time, choose an AI in the settings window:
- **Claude, Gemini or OpenRouter:** paste your own key. You pay that service for what you use.
- **Other online service:** any service with an OpenAI-compatible address.
- **On this computer:** a model in Ollama or LM Studio. Nothing leaves your computer.

"Find models" lists what you can choose. For screen questions, pick a model that can read pictures. Switch any time from the "AI" menu.
It takes one picture of the screen, only when you ask, and sends it to the AI you chose. Keys are stored encrypted on your computer.

Under a summary or explanation you may also get buttons, when they fit what is on the screen:
- **Open link:** shows the whole address first, so you can check and correct it.
- **Email them:** shows the address, subject and message, then opens them as a draft in Gmail or your mail app. You send it yourself.
- **Search Google:** searches for the words shown beside it.
- **Excel** or **Google Sheets:** for a table on the screen. Excel gets a file in your Downloads folder. For Google Sheets the table is copied, and you paste it into the new sheet.

The AI reads all of this from a picture, so check addresses and numbers. Small models may suggest less, or nothing.

### Saving and history
Right-click and pick "Save what I copied" (text or a picture) or "Save a picture of my screen". "Saved and history…" opens a window with three views:
- **Saved:** stays until you delete it.
- **AI help:** what you asked and what the AI answered. The pictures it looked at are not kept.
- **Interactions:** pokes, screams and character changes.

History is deleted after 30 days. You can pick another time, or turn it off. All of it is ordinary, unencrypted files on your own computer.

## More
- [CLAUDE.md](CLAUDE.md): how the project works, and the rules to follow when changing it
- [docs/HISTORY.md](docs/HISTORY.md): how it got here
- [docs/ROADMAP.md](docs/ROADMAP.md): what is next
