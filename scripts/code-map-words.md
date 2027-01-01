## How it fits together

- **Making it:** Containerfile takes Bazzite (Fedora with games and the Nvidia driver) and runs build/build.sh. That copies in files/, home/ and link/. image-check then stops the build if anything is missing or unsafe.
- **Every upload to main** is built and started on GitHub in a practice computer (tests/vm-test.py). Only if everything passes does scripts/save.sh save it and have GitHub vouch for it. The laptop refuses any version without that.
- **Putting it on a drive:** scripts/make-disk.sh asks scripts/look-at-drive.py if the drive is safe to wipe, then lays it out, encrypts it and installs. From the Mac, mac/hand-over gives one whole drive to a small Linux that runs it.
- **On the laptop:** home/main.js opens home/index.html. The page can only ask for what is listed in home/preload.js. home/system.js does the laptop things (WiFi, battery, keyboard light, lock, open apps).
- **Talking:** home/talk.js decides whose turn it is. home/ears.js listens and home/mouth.js speaks, each in its own process. home/words.js knows the names and how to say things.
- **Who answers:** home/assistants.js lists them. home/brain.js is Claude (Jarvis, Friday, Karen, Edith). home/vision.js is the offline one. Ultron and the Mac's tools come from the Mac's own laptop app.
- **The Mac:** home/maclink.js links up. The Mac then sends its own signed laptop app, which is never in this project, and link/main.js opens it.

- **Files and backup:** home/courier.js keeps a line open to the Mac (home/line.js), with the key link/key.js hands it. home/backup.js locks his files and sends them down it. home/panels.js draws those pages.
- **Fixing things:** home/doctor.js looks, and holds the only list of fixes it may run. home/game.js is game mode. home/intro.js is the start-up film.
- **Good night and Two Chairs:** home/night.js is the wind-down (windows out one by one, Tommy asleep, tomorrow's weather, then sleep), started by saying good night, from Turn off or from the sofa. home/chairs.js remembers who's on the sofa: what each person played and watched, and how far through a film. The second chair keeps its own saves for his own games in own-games/saves-2. The other person's name is only ever kept on the drive.
- **The film maker:** home/film-maker.js is the page (pick who's in it, say what happens, watch it, keep it). Jarvis writes the story as plain data through brain.once, which has no tools and no notes. home/film-script.js checks that data line by line and works out who's where and when; it also has little stories of its own for no internet. home/film-stage.js draws any second of it and plays the tune. home/film-kit.js is the people and the places, from the Rooftop film. Films are kept by films.js in Videos, Our films.
- **Rooftops and the brain:** home/lights.js decides which windows are lit, only from things really checked. home/motion.js is the smoke and Tommy's tail, off in Game mode and battery saver. home/notes.js copies the brain from the Mac, read only, and picks the notes that fit a question. home/roof.js and home/roof-panel.js are The Rooftop, the Claudes' group chat, read from the Mac over the same line. home/homes.js is the four home screens he can switch between (Rooftops, Aurora, Fireside, The Orwell), with the keys and games controller; home/scenes.js draws the moving pictures behind them. home/scribble.js is the drawing window (from Pictures); home/album.js saves what's drawn as a new picture. home/sky.js is the real sky behind Rooftops, home/tommy.js is the little Tommy on the roof, home/sofa.js is the big screen for a controller and its film player, and home/films.js finds the films. home/games.js finds the installed Steam games and their covers, and home/games-panel.js is the Games page. home/own-games.js finds his own one-page games (in Games or From Mac), playOwn in home/main.js opens one shut off from the internet and files, and home/game-window.js is the way out. home/weather-panel.js draws the weather on the Today page (press the clock). home/shelf.js is the pocket library (books from Kiwix, fetched, checked, searched and opened in a window that can't reach the internet); home/album.js is what the pictures page may see; home/library-panel.js draws both. The Sweep Book tile finds its link in the brain note, through links() in home/system.js. home/glow.js makes the keyboard lights match whoever is answering, then goes back to cyan. home/reminders.js understands and keeps timers, alarms and reminders, for all six assistants, before anything goes to Claude. The My picture home screen is in home/homes.js, with the picture itself kept by home/album.js. Vision looks things up through Shelf.read in home/shelf.js. home/music.js shows and controls whatever's playing, through playerctl; home/festive.js is the New Year fireworks. home/commands.js understands "open the library", "switch to Fireside", "brief me" and the like, for all six; home.js (order) carries them out, and the What you can say page is in home/panels.js.
- **Windows and the web browser:** files/usr/lib/jarvis-os/windows/gtk.css is the red, amber and green buttons, browser/look.css beside it is the browser's look (loaded by lib64/firefox/jarvis-os.cfg). The desktop add-on home@jarvis-os shows a button for each window that is tucked away.

## Want to change...

- a tile or button: home/index.html, then home/home.js, and home/home.css for looks
- what a button may do on the laptop: home/preload.js, home/main.js and home/system.js, all three
- an assistant's name, colour, model or voice: home/assistants.js; how a name is heard: home/words.js
- what Vision can do: TOOLS and "do" in home/vision.js. Never deleting, sending or buying
- the check-up: home/checkup.js (what is checked) and home/checkup-screen.js (the page)
- which drives can be wiped: scripts/look-at-drive.py, then add a case to tests/make-disk.test.sh for it
- a desktop setting: files/etc/dconf/...; an app built in: build/build.sh
- how updates are checked: files/usr/libexec/jarvis-os/update and scripts/save.sh, together

## Traps

- Windows' drive is locked in three places: the udev rule, guard-drive and the installer. Never loosen one because another is there.
- Secure Boot stays on. The trust key is added by hand on the first start.
- The voice engines and models are pinned by fingerprint (build/build.sh, home/parts.js). A new version needs a new fingerprint.
- The installer has to be for the laptop's chip even when it runs on the Mac, so the Mac's small Linux imitates it. That needs a new imitator (QEMU 10; version 8 crashed) and its own /dev/shm.
- No battery, WiFi, Bluetooth or Nvidia card exists in the practice computer. Only the check-up on the real laptop can prove those.
- A full test run takes about 50 minutes, and a new upload stops the one before it.
