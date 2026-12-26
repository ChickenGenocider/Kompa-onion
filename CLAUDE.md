# Kompa-onion: context for whoever works on this next

A small see-through desktop companion for Windows and Mac. A 3D head floats on top of other windows, shows the hours in one eye and the minutes in the other, reacts when poked, and screams every hour or at a chosen interval. When asked, it looks at the screen and summarises or explains it, or defines a copied word. Characters: sugar skull, dog, alien, robot.

The name in the menus and file names is still "Skull Clock". The repository is "Kompa-onion".

Read `docs/HISTORY.md` for how it got here and `docs/ROADMAP.md` for what is next.

## Files
| File | What it is |
|---|---|
| `skull.html` | The whole character: shapes, shaders, sounds, behaviour, settings. **The single source of the page.** |
| `main.js` | Electron main process: the floating window, the tray icon, and the short list of things the page may ask for |
| `preload.js` | The bridge. Imitates the desktop part of Claude's artifact API, so the same page runs in both places |
| `ai.js` | Sends a question, with or without a picture, to the chosen AI service. No window code, so `npm test` can check it alone |
| `helper.js` | Main-process half of the screen help: the menu entries, the screenshot, the AI settings and keys, the bubble |
| `actions.js` | The buttons under an answer: what the AI may suggest, reading its suggestions, and checking addresses. No window code, so `npm test` can check it |
| `sheet.js` | Turns a table into an `.xlsx` file, or into text to paste in Google Sheets |
| `helper-preload.js` | The bridge for the bubble |
| `bubble.html` | The answer bubble |
| `settings.js`, `settings.html`, `settings-preload.js` | The settings window. It keeps nothing itself: each part of the app keeps its own settings |
| `nosy.js` | The nosy half: which app is in front and for how long, when to speak, and its menu. The dials are at the top |
| `reminders.js` | Reminders: when they are due, what is left after an answer, their file and their menu. The dials are at the top |
| `jokes.js` | Everything it says, per character and kind of app, and which app is which kind |
| `.github/workflows/build.yml` | Builds the `.exe` and `.dmg` on GitHub |
| `build-windows.bat` | Builds both `.exe` files on a Windows PC |
| `build/installer.nsh` | What the Windows installer does besides the usual steps |
| `faces/` | Small pictures of the characters for the settings window, made by `tools/faces.js` |
| `shapes/` | The characters' shapes, worked out ahead of time by `tools/shapes.js`. Not in git: `npm start` and the builds make them |
| `journal.js` | What the app remembers: saved items and history, as files on the computer. No Electron in it, so `npm test` can check it |
| `history.js`, `history.html`, `history-preload.js` | "Save what I copied", "Save a picture of my screen", and the "Saved and history" window |
| `tools/build_web.py` | Makes the browser and Claude artifact versions from `skull.html` |
| `tools/preview.py` | Renders each character to an image for checking |
| `tools/test_ai.js` | `npm test`: checks what is sent to each AI service |
| `tools/test_actions.js` | `npm test`: checks the buttons under an answer |
| `tools/smoke.js` | Runs the real app through everything. The Windows build runs it on the installed app. **It takes pictures of the whole screen**, so do not run it on someone's own computer |
| `tools/try-installer.ps1` | The Windows build installs and removes the app with it |
| `tools/test_shapes.js` | `npm test`: checks the ready-made shapes, and that every file the app needs is packed |
| `archive/` | Earlier designs, kept for reference. Not part of the app |

## How the page works
- No 3D library and no sound or image files. Raw WebGL 2, and Web Audio for every sound.
- Each character is a distance field (a formula for its shape) turned into a mesh in the browser by `nets()` and `finish()`. This takes a few seconds, so the app comes with the results in `shapes/`. The web versions still do it in the browser, the first time a character is chosen.
- `LEVEL` holds how good the picture is: full, fewer dots, or light. `judge()` moves between them when the setting is "auto". `plain()` says whether the numbers are plain. After changing what either depends on, call `restyle()`.
- Each character has its own shader program: `who` is written into it, not sent to it.
- `AV` holds one entry per character: shapes, eye position, jaw hinge, colours, poke zones, tongue, and its mesh jobs. `SOUND` holds its six sounds: `scream`, `eye`, `nose`, `teeth`, `knock`, and `remind`, which is for reminders: a little alarm made with `alarm()`, easy to notice but quieter than the scream.
- `who` in the shaders picks the paint: 0 skull, 1 dog, 2 alien, 3 robot.
- The alien is built differently: `eyes` gives each eye its own place and size, `ink` writes the time in dark instead of light, and its skin is a `soft` part. `droop` makes its left eye the lazy one. The shape of its mouth, `grin`, and the size and place of its eyes are written in both the script and the shader, so change both.
- **The mouth of the alien and the dog** is modelled wide open. `speak()` in the shader makes every other mouth of it: it closes, smiles, frowns, wobbles, and gets small by shutting its corners. Do not squeeze the skin sideways instead: next to the eyes it folds. Both share `MOUTH` and `SPEAK`, and `DOGGY` marks the numbers that are the dog's. `LIP` is the edge of the upper lip. `FACE` is how far forward a face is. For the dog it is a table that `FACES()` works out from `dogBody`; for the alien it is a formula that must follow `alBody`. The alien's teeth are a part called `fang` and go back behind the lip as the mouth shuts, because the owner wants no tooth to show then. The dog has no teeth.
- **Eyelids:** in `AV`, `hole` is the opening of an eye: its kind (0 round hole, 1 square with shutters, 2 ball with lids) and size. `lid` and `lidCol` are the lids' shape and colour. The skull has no lids, so its numbers flicker instead.
- **The face:** `MOODS` holds the moods, and `held` is the face right now, on its way to one. `feel(mood, seconds)` sets a mood, `talk(letters)` moves the mouth for as long as a text takes to say, `hush()` stops it, and `think(true)` shows that it waits for the AI, and `joke(letters)` talks and then laughs. `main.js` passes them on with `act()`. The page is told how long a text is, never the text.
- Sleepy comes by itself from 23:00 to 6:00, cross from too many pokes, surprised from a poke in the eye or while it is sleepy, dizzy from being carried to and fro (`shaken()`), sad when the AI could not answer.
- **A mood's mouth** is `gape` (open), `wide`, `curl` (above 0 a smile, below 0 a frown) and `wave`. Each character shows them its own way: the alien and the dog with their lips, the robot with its row of lights (`lamp()`), and the skull by bending its teeth. `skew` slides the jaw of the skull and the robot to the side.
- **The dog** is a corgi, made after a drawing the owner shared, and simple on purpose. No fur, no teeth. Two earlier dogs with fur looked like fuzz at this size, so keep it smooth.
- **Its measurements are in `CORGI`**, near the top of the script, and nowhere else: the script builds the shape from them and writes them into the shaders. They were measured on the owner's drawing with a grid, and fitted to its outlines. The front and back are close. The three-quarter and side views are not: there the far eye and ear are more hidden and the open mouth has a ragged edge. The floating dog follows the mouse by at most 21 degrees, so this shows only in the web versions, where a person can turn it all the way. A first corgi made by eye did not look like the drawing. To change its look, measure first, then lay the result over the drawing from every side.
- **Its paint** is `clay()`: one colour in the shade, one in the light, and a bright edge all round. The colours are as they appear on the screen, because `raw()` undoes what `tone()` does later. The glow is off for the dog.
- **Its eyes** are a piece of the head itself, `dogEyes`, inside the outline `dogEgg()`. The lids are painted on them by `white()`, so nothing can stick out. The dark outline is a thin ring, `dogRims()`, and is also painted, for light mode. `speak()` keeps the skin round the eyes still, or a frown smears the paint.
- **Its ears** are eggs, sliced in front and scooped out. `EAR()` paints the inside pink.
- **`lens`** in `AV` shows a character from further away with a longer lens, so it looks flat, as in a drawing. Only the dog has it. In the app it turns less far than the others, so that both numbers stay whole.
- **The dog's nose sticks out,** so it hides the numbers when the head tilts back. That is why the dog tilts back less than the others, also in its moods. `barks()` opens its mouth in time with each sound.
- Parts called `mast`, `hair` and `feel` swing with the head.
- `mini` is true when it floats. `boot()` sets that up through `claude.use('desktop')`, which `preload.js` provides in the packaged app.
- Settings live in localStorage under `skull.`: `who`, `every`, `vol`, `h24`, `w` (width), `pos`, `smooth`, `digit`, `level`. The settings window reads them with `prefs()` and changes them through `change`.
- `window.skull` is a handle for testing: `render(t)`, `halt()`, `avatar(name)`, `poke(zone,x,y)`, `shriek()`, `late(true)` for night, and `pose({…})` for a still picture of a mood or a blink.

### Saved items and history
- To add a line to the history from anywhere in the app: `require('./journal').add(view, { title, text, who })`. `view` is `ai` for anything an AI answered, or `touch` for anything between the person and the character. It never throws.
- The page reports pokes and screams with `did(what)`. `history.js` holds the list of names it may use, so the page cannot write its own text into the history.
- Everything is in the `history` folder inside the app's own data folder (`%APPDATA%\Skull Clock` on Windows). History is deleted after 30 days unless the person picks another time. Saved items stay until deleted.
- **Renaming the app moves its data folder.** Set the old folder with `app.setPath('userData', …)` or move it, or people lose their saved items, history and AI settings.

### Reminders
- They are kept in `reminders.json` in the app's data folder, and never go in the history, a log or to the AI.
- A reminder leaves the file only when the person answers or cancels it. Being shown is not enough: something else can take the bubble, and then it comes back.
- There is one bubble for everything. A reminder may replace a joke, but waits for an answer from the AI to be closed.

### Adding a character
1. Write its shape functions near the others and add an entry to `AV`, with its eye openings and lids.
2. Add its voice to `SOUND`, with all six sounds.
3. Add its paint to `others()` in the shader with a new `who` number.
4. Add its jokes to `LINES` in `jokes.js`, for every occasion. `npm test` checks that none is missing.
5. Add an `<option>` to `#who`. The right-click menu reads its list from there. Add its name to `NAMES` in `history.js`.
6. Run `tools/preview.py` and look at the result. Then run `npx electron tools/faces.js` for its picture in the settings.

## How the screen help works
- It exists only in the packaged app, not in the browser or Claude artifact versions. `skull.html` knows nothing about it.
- `JOBS` in `helper.js` holds the menu entries and their questions. `SERVICES` in `ai.js` holds the AI services.
- Claude goes through Anthropic's own library. Every other service uses the shared "chat completions" format, so a new one is usually one line in `SERVICES`.
- It takes one picture, only when the person picks a menu entry, of the screen the character is on. Nothing is saved to disk.
- Settings live in `ai.json` in the app's data folder. Keys are encrypted by the operating system and are never sent back to a page.
- **Buttons under an answer:** the summary and explanation also ask the AI for next steps, as plain lines after the word NEXT. `read()` in `actions.js` splits them off. Anything it cannot read is dropped and the answer stays. To add a kind of button: a line in `ASK`, an entry in `READ` and in `face()`, and what it does in `WAYS` in `helper.js`.
- **Never trust a suggestion.** It comes from a picture of whatever was on the screen. Nothing opens without a click, links and emails are shown in full first, only `http` and `https` links open, and an email is only ever a draft.
- `helper-log.txt` in the same folder lists the steps of the last request, for finding out what went wrong. It never holds what was on the screen or the answer.
- A new file must also be added to `build.files` in `package.json`, or the packaged app will not contain it.

## Rules learned the hard way
- **Always send width and height when moving the window.** Position alone made it grow while being dragged. The likely cause is Windows display scaling.
- **Ask where the window is, never remember it.** Windows and other programs can move it. A remembered place made the character look the wrong way on two screens, and jump back when resized.
- **Never set a dark `color-scheme` on the floating page.** Inside Claude's window it painted a solid dark box behind the character. `:root.mini{color-scheme:normal}` prevents it.
- **Measure slowness against how long a picture should take, and leave out pauses.** Counting the pause of building a character made the picture blurrier every time.
- **Do not make the character breathe without a graphics card.** The processor then draws every picture, and it kept six cores busy all day.
- **Anything that moves by itself must also stop.** `busy()` says whether it is moving. With talking for a whole joke, a computer without a graphics card used 1.2 processor cores, so there it talks for 4 seconds at most and blinks half as often.
- **The time must stay readable in every mood.** Lids push the numbers aside and shrink them, and never rest on top of them.
- **Do not place an opaque bar over the canvas.** In testing, Chrome dropped a strip of the picture.
- **Do not take surface bumps from `dFdx`/`dFdy`.** They came out blocky. Calculate them from the shape instead.
- **Keep different material numbers in separate meshes.** Blending between two numbers passes through the ones in between.
- **The nosy half knows app names only.** Never read window titles, never write app names to a log, and never pass them to the AI.
- **Use original characters only.** No film, game or brand characters.
- **Browsers block sound until the first click.** The packaged app is allowed to skip that, which is why it calls `wake()`.

## Changing and releasing
1. Edit the files.
2. Run `python3 tools/preview.py`, `npm test`, and `npm install` then `npm start` to try the app.
3. Raise the version in `package.json` and push to `main`.
4. On GitHub: Actions > Build apps > Run workflow. Both files appear under Artifacts on that run's page.
5. For the web versions, run `python3 tools/build_web.py`.

Mac builds use `macos-15-intel` because the Apple Silicon runners were twice unavailable. The `.dmg` is universal, so it covers both kinds of Mac. If a Mac job is cancelled while waiting, start a fresh run: rerunning only the failed half hides the other file from the run's page.

## Working agreements
- **This repository is public.** No real names, employers, clients, private links or keys in code, docs or commits.
- An API key must never be put inside the app, because anyone could take it out.
- Keep `docs/HISTORY.md` and `docs/ROADMAP.md` up to date when something changes.
- Prefer the simple solution.
