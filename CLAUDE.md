# Kompa-onion: context for whoever works on this next

A small see-through desktop companion for Windows and Mac. A 3D head floats on top of other windows, shows the hours in one eye and the minutes in the other, reacts when poked, and screams every hour or at a chosen interval. Characters: sugar skull, pig, alien, robot.

The name in the menus and file names is still "Skull Clock". The repository is "Kompa-onion".

Read `docs/HISTORY.md` for how it got here and `docs/ROADMAP.md` for what is next.

## Files
| File | What it is |
|---|---|
| `skull.html` | The whole character: shapes, shaders, sounds, behaviour, settings. **The single source of the page.** |
| `main.js` | Electron main process: the floating window, the tray icon, and the short list of things the page may ask for |
| `preload.js` | The bridge. Imitates the desktop part of Claude's artifact API, so the same page runs in both places |
| `.github/workflows/build.yml` | Builds the `.exe` and `.dmg` on GitHub |
| `build-windows.bat` | Builds the `.exe` on a Windows PC |
| `tools/build_web.py` | Makes the browser and Claude artifact versions from `skull.html` |
| `tools/preview.py` | Renders each character to an image for checking |
| `archive/` | Earlier designs, kept for reference. Not part of the app |

## How the page works
- No 3D library and no sound or image files. Raw WebGL 2, and Web Audio for every sound.
- Each character is a distance field (a formula for its shape) turned into a mesh in the browser by `nets()` and `finish()`. This happens the first time a character is chosen and takes a few seconds.
- `AV` holds one entry per character: shapes, eye position, jaw hinge, colours, poke zones, tongue, and its mesh jobs. `SOUND` holds its five sounds: `scream`, `eye`, `nose`, `teeth`, `knock`.
- `who` in the shaders picks the paint: 0 skull, 1 pig, 2 alien, 3 robot.
- `mini` is true when it floats. `boot()` sets that up through `claude.use('desktop')`, which `preload.js` provides in the packaged app.
- Settings live in localStorage under `skull.`: `who`, `every`, `vol`, `h24`, `w` (width), `pos`.
- `window.skull` is a handle for testing: `render(t)`, `halt()`, `avatar(name)`, `poke(zone,x,y)`, `shriek()`.

### Adding a character
1. Write its shape functions near the others and add an entry to `AV`.
2. Add its voice to `SOUND`, with all five sounds.
3. Add its paint to `others()` in the shader with a new `who` number.
4. Add an `<option>` to `#who`. The right-click menu reads its list from there.
5. Run `tools/preview.py` and look at the result.

## Rules learned the hard way
- **Always send width and height when moving the window.** Position alone made it grow while being dragged. The likely cause is Windows display scaling.
- **Never set a dark `color-scheme` on the floating page.** Inside Claude's window it painted a solid dark box behind the character. `:root.mini{color-scheme:normal}` prevents it.
- **Do not place an opaque bar over the canvas.** In testing, Chrome dropped a strip of the picture.
- **Do not take surface bumps from `dFdx`/`dFdy`.** They came out blocky. Calculate them from the shape instead.
- **Keep different material numbers in separate meshes.** Blending between two numbers passes through the ones in between.
- **Use original characters only.** No film, game or brand characters.
- **Browsers block sound until the first click.** The packaged app is allowed to skip that, which is why it calls `wake()`.

## Changing and releasing
1. Edit `skull.html`, `main.js` or `preload.js`.
2. Run `python3 tools/preview.py`, and `npm install` then `npm start` to try the app.
3. Raise the version in `package.json` and push to `main`.
4. On GitHub: Actions > Build apps > Run workflow. Both files appear under Artifacts on that run's page.
5. For the web versions, run `python3 tools/build_web.py`.

Mac builds use `macos-15-intel` because the Apple Silicon runners were twice unavailable. The `.dmg` is universal, so it covers both kinds of Mac. If a Mac job is cancelled while waiting, start a fresh run: rerunning only the failed half hides the other file from the run's page.

## Working agreements
- **This repository is public.** No real names, employers, clients, private links or keys in code, docs or commits.
- An API key must never be put inside the app, because anyone could take it out.
- Keep `docs/HISTORY.md` and `docs/ROADMAP.md` up to date when something changes.
- Prefer the simple solution.
