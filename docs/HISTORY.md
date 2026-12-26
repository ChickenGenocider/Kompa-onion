# History

Everything below happened on 23 December 2026. Newest last.

## 1. The chrysalis
The first idea was a 3D chrysalis that opens into a human every hour, following the real clock. It then became a desktop companion in the spirit of Clippy: see-through, always on top, with a speech bubble. It was dropped the same day in favour of a skull clock.
Kept in `archive/chrysalis.html`. Its floating mode still has the dark box problem described below.

## 2. The realistic skull
Hours in one eye socket, minutes in the other, poke reactions, and a scream made in code, at a chosen interval.
- **Problem:** a dark box behind the floating skull. **Cause:** the page was marked as dark. **Fixed.**

Kept in `archive/realistic-skull.html`, as it was after that fix.

## 3. The sugar skull
The realistic one felt too detailed, so it became a cute painted sugar skull: big head, small jaw, glossy white, flowers and hearts. The painting is original, in the folk style. The scream became higher and the slime became confetti.
- **Teeth:** the first ones looked like floating pills. Rebuilt as fitted teeth set in gums, with a slight overbite.
- **Problem:** it grew while being dragged. **Fix:** the size is now sent with every move.
- **Added:** sizes from the menu, the scroll wheel, and small plus and minus buttons.

## 4. More characters
Pig, alien and robot, each with its own look, background and voice. The robot is an original wind-up tin toy, chosen over copying a film character.

## 5. An app without Claude
It began as a Claude artifact, which floats only for people who have the Claude desktop app. The Electron project was added so anyone can run it.
- The first GitHub run built Windows straight away. The Mac half waited 15 minutes for a free machine and was cancelled, then passed on a retry.
- A second full run lost its Mac half the same way, so the Mac job moved to Intel machines.
- The third run passed for both.

## 6. Help with the screen
The first step from the roadmap towards a helper. The right-click menu can summarise the screen, explain it, or define a copied word, and the answer appears in a speech bubble.
- **Choice of AI:** Claude, Gemini, OpenRouter, any other online service with an OpenAI-compatible address, or a model on the same computer through Ollama or LM Studio. Switching is one click in the menu.
- **Problem:** "Define copied word" failed at first. **Cause:** reading the clipboard now has to be waited for in this Electron version. **Fixed.**
- **Problem:** on one real Windows PC, "Summarise my screen" showed nothing at all. **Cause:** not confirmed. The same steps worked on GitHub's Windows machine. Two suspects are known Electron problems: taking the picture can hang, and a see-through window can fail to draw. **Changed in 1.2.1:** the bubble is no longer see-through, a stuck picture gives up after 10 seconds, and every failure shows a message. After that it worked on the same PC.
- **Problem:** a chat summary credited a message to the wrong person. **Changed after 1.2.1:** the instructions now say how to tell whose message is whose. Not yet tried with a real AI.

## 7. Saving and history
"Save this" from the roadmap, but kept inside the app instead of in a loose notes file. A new window shows saved items, AI answers, and interactions with the character, each in its own view.
- **Counted as an interaction:** pokes, screams and changes of character. Dragging and resizing are not. The same thing several times in a row on one day is one line with a count.
- **Privacy:** it all stays on the computer, screen pictures sent to an AI are not kept, and history is deleted after 30 days unless the person picks another time.

## 8. The nosy character
It notices which app is in front, for how long, frequent switching and breaks, and jokes about them in the character's own voice. No AI.
- **It asks first,** because the app gets passed on to people who would not expect it to notice anything.
- **Windows** is asked directly through its own functions, using the `koffi` package. **A Mac** is asked with its built-in `lsappinfo` command, which needs no permission.
- **Quiet** during full screen, games and presentations on Windows. Remarks are left out of shared screens where the system supports that.

## 9. Buttons under an answer
After a summary or explanation, the bubble can offer to open a link, start an email, search Google, or put a table in Excel or Google Sheets.
- **One question, not two:** the AI gives its suggestions in the same answer, as plain lines. Small models often get JSON wrong.
- **Checked first:** links and emails are shown in full and can be corrected before they open, because an AI can misread a letter or pick the wrong person. Emails are only drafts.
- **A real Excel file instead of a .csv,** so that text from the screen can never run as a formula, and phone numbers stay whole.

## 10. Two screens (24 December 2026)
- **Problem:** with two screens, the character could look away from the mouse. **Cause:** it remembered where it was, and did not notice when something other than the app moved its window. **Fixed:** it now asks for its real place every time it checks the mouse. In version 1.5.1. A person confirmed it on a real Windows PC with two screens.
- **Added in 1.6.0:** "Move to the other screen" in the menus, because the character can open on a screen nobody is looking at. It is not "bring it to the screen with the mouse": Windows shows the tray icon on the main screen only, so that could never bring it anywhere else.

## 11. Reminders (24 December 2026)
A note after 10, 20, 45 or 90 minutes or at a set time, once or repeating, shown in the bubble.
- **A little alarm, not the scream,** because a reminder can come during a call. Every character plays the same alarm-clock rhythm in its own voice, for about 4 seconds, quieter than its scream. Softer sounds came first, and were too easy to miss.
- **Repeats count from "Done",** so nobody comes back to a pile of them.
- **No notifications from Windows or the Mac:** they are easy to miss, and lose the character.
- Checked with a pretend clock, and in the running app on Windows. In version 1.6.0.

## 12. A new alien (24 December 2026)
The smooth green alien became a golden one with purple spots and hair, one sleepy eyelid, a big grin, and a feeler with a glowing ball. It follows a picture the owner supplied. It keeps the alien's voice, jokes and place in the menu. A blue, worried one came first and was turned down.
- **White eyes, with the time for pupils.** The numbers are dark ink instead of light, because light does not show on white. They turn red in a scream.
- **Equal eyes and only a head.** The picture has one small eye, one large, a neck and a jacket. That made the hour hard to read and the face small.
- **Eyes at uneven places.** A character can now have `eyes`, one entry for each. The others still have a mirrored pair.
- **No split jaw.** The skin is one piece, and the shader pulls the chin down with the jaw, so the grin has no seam.
- Checked in the real floating window on Windows: blinking, looking around, screaming, and a click on every part. In version 1.6.0.

## 13. Slow computers, settings and an installer (25 December 2026)
**Measured first,** on a PC with a good graphics card, then the same PC with the graphics card turned off.

| | 1.6.0 | 1.7.0 |
|---|---|---|
| First start | about 10 seconds | about 1 second |
| Changing character | 1 to 2 seconds, with freezes | about 0.1 seconds |
| Sharpness after changing character three times | 184 dots wide instead of 300 | 300 |
| Without a graphics card, while moving | 10 to 16 pictures a second | about 19 |
| Without a graphics card, at rest | about 6 processor cores busy | about 0.3 of one |

- **Problem:** the picture got blurrier with every change of character, on every computer. **Cause:** building a character made it think the computer was slow, and it never went back up. **Fixed:** it leaves such pauses out, and tries the better picture again later.
- **Shapes come ready-made.** They were worked out on the person's computer at every start. Each character also has its own shader now, instead of one holding the paint of all four.
- **Light mode,** with a quarter of the detail. It comes on by itself.
- **Plain numbers,** the owner's idea: the painted ones are a smudge at a small size. They are drawn last, at the full sharpness of the screen, even when the head is not.
- **Problem:** after a restart of the graphics driver the character was gone for good. **Fixed:** it starts itself again.
- **The number font is inside the app.** It came from Google at every start, so without internet the numbers looked different.
- **One settings window,** which the AI settings became a part of.
- **An installer,** because the single file unpacks itself at every start. Both are still made.
- In version 1.7.0.

## 14. Livelier characters (25 December 2026)
The owner asked what could be better about the characters, and chose all six suggestions.
- **A dog instead of the pig.** Floppy ears, a patch over one eye, a tuft of hair, and a mouth that opens from a closed smile to a wide grin with its tongue out. It barks, howls and pants, and the mouth moves with each sound. Anyone who had the pig gets the dog.
- The dog first had real fur, made of see-through layers. At the size of the app it looked like fuzz, so it became smooth.
- **Real blinks:** eyelids for the dog and alien, shutters for the robot, and a flicker for the skull.
- **Moods:** sleepy, cross, pleased, curious and thinking. The first version was too faint to notice, so it was made bolder.
- **Talking:** the mouth moves for about as long as the text takes to say, at most 14 seconds. It stops when the bubble closes.
- **Small parts:** the robot's antenna and the alien's hair and feeler swing, and the robot's lights run while it waits for the AI.
- **Numbers stay inside the eyes** when the head turns far, and stay whole.
- **Problem:** without a graphics card it used 1.2 processor cores after a joke. **Cause:** talking kept it moving. **Fixed:** there it talks for 4 seconds at most and blinks half as often. At rest it uses about 0.05 to 0.45 of a core, depending on blinking and what else the computer is doing.
- **Problem:** without a graphics card it could take over half a second to react. **Fixed:** it no longer waits for its next picture.
- **Problem:** the Windows build failed, because the question "May I be nosy?" never came. **Cause:** an answer from the AI that arrived while the question was up made it disappear until the next start. This was so before 1.8.0 too. **Fixed:** it comes back until there is a reply.
- Drawing one picture takes up to about a third longer than in 1.7.0, depending on the character.
- In version 1.8.0.

## 15. A dog like the picture (26 December 2026)
The owner shared a drawing of a puppy's head from all sides and asked for the dog to look like it.
- **New dog:** tall upright ears with pink insides, orange fur with a cream stripe, muzzle and back of the head, thick eyebrows, cheek tufts, a swept tuft of hair and small fangs. It keeps its smooth finish, its voice and its moods.
- **Problem:** the longer nose hid the numbers when the dog looked up or howled. **Fixed:** it tilts back less than the others.
- **Problem:** the first ears were cut off at the edge of the picture from the side. **Fixed:** the dog is a little smaller and sits lower.
- Drawing it takes at most about a sixth longer than the dog in 1.8.0.
- In version 1.8.1.

## 16. Mouths that close, and four new emotions (26 December 2026)
Only the dog could shut its mouth. The alien grinned even when it was cross, and the mouths of the skull and the robot never changed.
- **The alien** closes its mouth to a clean, crooked smile, and has a different mouth for every mood. The first version had a tooth poking out, which the owner did not want.
- **The robot's** chin shuts tight, and its row of lights is now its mouth: a smile, a frown, a wave or a ring.
- **The skull** has no lips, so its teeth bend and its jaw drops or slides to the side.
- **The dog** can frown, and its ears go down with it.
- **New emotions:** surprised, sad, laughing and dizzy.
- **Problem:** the alien's left eye blinked badly. **Cause:** it had two eyelids, one carved into the head and one that moved. **Fixed:** it has one, which rests a little lower.
- **Problem:** eyelids left gaps at the corners when shut, and the alien's eyebrows sank into its head. **Fixed.**
- Drawing it takes as long as in 1.8.1 with a graphics card, and at most a tenth longer without one.
- In version 1.9.0.

## 17. A simple corgi (26 December 2026)
The owner asked for a complete redesign of the dog. A German shepherd with a mane and locks of fur came first and was turned down. Then the owner shared a drawing of a corgi from all sides and asked for that: simpler, with less that can go wrong.
- **First corgi, turned down:** it was made by eye and looked like a knock-off of the drawing: the head too narrow, the ears too small, the eyes like goggles.
- **Second corgi:** measured on the drawing with a grid. The head, snout and ears were fitted to the outlines from the front, the side, behind and in between, and the colours were taken from the drawing. Measured afterwards, the edges are on average 1 to 1.5% of the head's height away from the drawing in front and behind, 3 to 4% from the side, and 6% in the three-quarter view.
- **Look:** a wide orange and cream head, big ears with pink insides, a cream tuft, thick eyebrows and big white eyes. Matt like clay, with a bright edge all round. No fur and no teeth. Its voice and its jokes stay the same.
- **Its mouth** works like the alien's and shares its code: one skin, modelled with the mouth open, which the graphics card shuts, bends and wobbles.
- **Flatter:** it is shown through a longer lens than the others, because the drawing has almost no perspective.
- **Problem:** the eyelids stuck out of the head, and the dark rims smeared in a frown. **Fixed:** the lids are painted on the eyes, and the skin round the eyes stays still.
- **Problem:** each number was written in several places, so the shape and the paint could differ. **Fixed:** they are all in one list, `CORGI`.
- In the web versions it takes about 3 seconds to build the first time. The shepherd took 11. Without a graphics card it draws a little faster than the dog of 1.8.1. With one it takes about 3 thousandths of a second, as long as the skull.
- Also in version 1.9.0.

## Where it stands
- App version 1.9.0, which gives every character a mouth that follows its mood, and has a new dog.
- A person has clicked through the Windows installer of 1.7.0, and it worked.
- Light mode was checked on one fast PC made to act like a slow one. Nobody has tried it on a real slow PC.
- The buttons are checked with a pretend AI service only. Not yet tried with a real one, or with the real Excel, Gmail and Google Sheets.
- Saving and history are checked in the running app on Linux. Not yet tried by a person on Windows or a Mac.
- The nosy character is checked on every Windows build. Not yet tried by a person on Windows or a Mac.
- The screen help is checked on every Windows build against a pretend AI service. Claude has been confirmed on a real Windows PC. The other services, and the screen help on a Mac, have not.
- The Windows app runs on a real PC: the character floats and "Summarise my screen" works with Claude. That was version 1.2.1. Of the parts added since, a person has tried two screens, the sound of a reminder, the new alien and the corgi there.
- The Mac app has built without errors before, but has never been opened on a real Mac.
- Checked with a pretend mouse on a real Windows PC with two screens: dragging, resizing and which way the character looks.
- Checked in a simulated desktop only: sound starting.
- The Claude artifact version has been seen floating on a real Windows laptop.
- The apps are not signed, so Windows and Mac show a warning the first time.
