# Prompts

Every prompt entered in this project, oldest first, for documentation and for
looking up how something was done before. New ones go at the end, under their day.
(Bare commands such as `/model` or `/clear` are left out; `[Image #n]` stands for a
pasted image.)

## 2026-09-28

- 14:21 the first gameplayStart event needs to be postponed after the player has interacted with the window, its a Poki requirement
- 14:25 the games music is a bit too loud for a first-time player and can become a bit annoying with the low amount of variation and 8 bit sounds. Add 2 more sound tracks with different themes of ~1min lenght, than the game can rotate through the 3 background songs, otherwise the music will be turned off instantly or people drop off. Also add a special more dramatic boss fight song.
- 15:07 the mobile version has no attack and charge button if not enemy is close and auto aim is off(that way a mobile player cant destroy crates and barrels without an enemy close and perfect positioning). The mobile version shows the mouse if the mouse is used. its hard to grasp the mobile controls as the virtual joystick is only shown when the player drags the left side of the screen, but I think a very low opacity joystick should always be shown on the mobile version in the bottom right corner(a bit of movement space away from the borders, so the player does not slip of with the finger). Dont print file edits in this project or any web-game project.
- 15:24 there are some warnings in the sass files: More info and automated migrator: https://sass-lang.com/d/import

     ╷
  10 │     --glow: #{nth($c, 3)}
     │               ^^^^^^^^^^
     ╵
      src\components\modals\LevelUpModal.vue 10:15  root stylesheet
- 15:26 Add a tap cord for 20 consecutive clicks on the screws badge in the UI(without pointerlock) to trigger a hidden interstitial ad, this feature can ship to production, as its not hurting the player.
- 15:35 Improve beam down cutscene by showing Flux first with the camera and then upon landing going to first-person view
- 15:48 new found items should show a icon and be more prevalently visible on the screen, when looting it from bosses
  from chests, otherwise it goes under, maybe even show if the new item is a
  real upgrade by showing the stat increases/descreases.
- 15:52 dont print file code deletions or editions in the claude code session window, I dont need to see it and it wastes tokens
- 15:53 I also dont need to see your search requests  like the pyhton or grep
- 16:00 the elite guarddroid has no ranged attack or dash at all, which is boring to fight against, as there is no threat
- 16:04 Key rebinding in Settings Menu tab. Auto-detect noon-QWERTZ keyboards on desktop
  and adjust keybindings and UI elements like the tutorial WASD keys. Check with a websearch how
   other games handle this. After successful implementation create user-level skill that automatically activates
  in games that have WASD movement and applies the auto-detected keybindings to the game. This should be a toggleable option in the settings menu.
  add the skill to the playbook.
  Add the Poki deploy script to the weg-game-playbook as skill.
- 16:08 replace "Save & close" with "Close" in the SettingsMenu. your still printing file changes, I asked you not to do this.
- 16:27 use the art generation pipeline to create 800x800.webp, 800x1200.webp, 1920x1080.webp, 1080x1920.jpg Ultra-High-CTR (20%+) cover images for web-game platforms and put the images in C:\Users\konst\Documents\__p\mega-droid\src\assets\promotion. do the screen reader fix first. Save the logo and "Mega Droid" word logo from FlogoProgress as a logo_512x512.png, logo_256x256.webp and logo_192x192.png under public/images/logo
- 16:29 send the product feedback
- 16:45 The active game on Playgama.ai shows this in the console: "Unrecognized feature: 'speaker-selection'.
  hnwxhldhrw:393 Unrecognized feature: 'attribution-reporting'.
  hnwxhldhrw:393 Unrecognized feature: 'browsing-topics'.
  about:blank:1 An iframe which has both allow-scripts and allow-same-origin for its sandbox attribute can escape its sandboxing.
  index.html?platform_id=playgama_sandbox&csp=sandbox&public_token=[left out] Loading the script 'https://www.youtube.com/game_api/v1' violates the following Content Security Policy directive: "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' data: blob: https://playgama.com https://*.playgama.com https://playgama.net https://*.playgama.net". Note that 'script-src-elem' was not explicitly set, so 'script-src' is used as a fallback. The action has been blocked.
  playgama-bridge-CG4OyEiI.js:1  PlaygamaBridge v2.2.0 initialized.
  playgamaPlugin-DrD5Npaz.js:1 [playgama] Bridge v2.2.0 initialized — platform.id: playgama_sandbox
  playgamaPlugin-DrD5Npaz.js:1 [playgama] portal language: de-DE → de
  boot-BirpGCZP.js:1 Canvas2D: Multiple readback operations using getImageData are faster with the willReadFrequently attribute set to true. See: https://html.spec.whatwg.org/multipage/canvas.html#concept-canvas-will-read-frequently" Run the code in this session, not in a subagent unless I say so. Currently the game does not show the cooldown on the dash button, but just gets disabled, this is hard to read for the player, improve this in a way that also lets mobile players not oversee the cooldown, same as desktop players.
- 16:53 how can I use "Credits für Cloud-Sitzungen" which I have 250$ of, but dont know how to use it, or is it solely for Github operations?
- 16:56 I closed the chrome window of the gemini
- 16:59 i signed in the gemini
- 17:13 no thats fine
- 17:29 so where are the charged shot changes?
- 17:58 exit

## 2026-09-30

- 21:37 I want to try a new working approach with Claude:
  Don't spawn new subagents to change code, only for research or collection task (that should prevent multiple merges and too many resource heavy unit and end2end test runs in my theory and reduce the tokens[Pasted text #1 +7 lines]
- 21:38 if necessary clean up your context of information not needed for the future or near future of the current implementatino step
- 22:50 open the report form e
- 23:10 D39, I mean the skyline space ship flying up, its body is rotated by ~15 degree instead of pointing up with the nose. Update the kill-cam task, the kill-cam needs to be toggleable in the SettingsMenu(default on), player can click a special toggle button(or F4 shortcut, only during the kill-cam available and active) during a kill cam to turn off kill cams until enabled in the SettinsMenu under Gameplay Tab, move other potential gameplay related setting to the gameplay tab. The rest of the defaults are good.
- 23:12 Start the implementation and continuously go ahead, after finishing a Chunk/step, commit and continue with the next step, dont wait for my approval, make decisions upcoming like in the planning phase for the implementation plan.
- 23:12 not chunk/step but Phase I meant

## 2026-10-01

- 10:36 yes, please harvest the new appraoch(which seem to work well) as a standalone sequential-worker-playbook
- 10:38 Please include and try to solve, build the left out/ abandoned ideas as new bullet points in cybercity-story.md: " Questions raised while drafting the docs:
      - Some of the new Masters' colours in the docs clash with colours that were
        freed up.
      - New Game+ has no level room left above 40.
      - The new weakness ring mostly pays off in rematches.
    - Not built (deferred):
      - Crumbling slabs in the old stages.
      - The Scrapper's magnet crane.
      - Core Descent's roof fight followed by a fall; the fortress has a single arena
        instead.
      - Neon's blackout pulses.
      - Drill's mine cart.            "
- 10:58 /btw what are you doing and whats the estimated time
- 11:00 I didnt want you to start on the new bullet points added to the cybercity-story.md, i just wanted them to be remembered
- 11:01 1
- 11:02 tick them off in the file after your done
- 11:10 dont mind the comic, it was an experiment, not a product to ship.
- 11:11 No weak spot visible. Move
- 12:32 run in  sequential-worker-playbook style and do #100 - #112 in the optimal order.
- 12:44 try to do #113 first, as it reduces friction for other tasks
- 13:53 recheck with the new items 113-115. Use default answers on the decisions
- 17:47 I tried the IOS version on playgama.ai without your new fixes and it feels good to play on my Iphone Air... . If its not breaking anything rename Apere Valley to Cyber City everywhere.
- 17:53 update the bullet point list in roadmap.md.
- 19:16 do #116
- 20:51 is anything outstanding here?
- 20:58 harvest into skills
- 21:11 run in  sequential-worker-playbook style and do #117 in the optimal
    order.
- 21:54 2. ignore for now, mark for later to include a format that is small and decodes everywhere. 3. ok, 4. i dont understand the question. 1. I will provide a key, is a UI usage possible too?
- 21:59 you'll have to drive the hyperg8 window to create the api key for gemini, build the UI usage as alternative anyways
- 22:00 2 versions of one vo is enough, I dont really want to do manual comparison of the production vos, the 3 samples were only for the model comparisons
- 22:02 use the generated vos
- 22:02 my recoded one also never played in game
- 22:18 use my brave debugging tools to lead me to the api key creation for my logged in user [email] in brave, i tested the gemini speech here, and its great result so far: https://cloud.google.com/text-to-speech
- 22:34 we got the api key already no?
- 22:41 /btw how long htill we have the test results from all 4
    approaches?
- 23:05 reopen the chrome window
- 23:06 done

## 2026-10-02

- 00:05 ok, i rated them all
- 00:08 Ok, I rated them, but I didnt like the crisping in the robot voice of the flame master
- 00:17 ok, but note down the Gemini-flash-lite for later, I just want to test the game with full VO first, before I commit to a paid model.
- 00:17 so keep the Gemini path
- 01:18 /btw what is left, how long
- 01:20 ok, lets pause here, I need to relogin with another claude account as this account runs out of rate limit soon.
- 01:23 login
- 01:24 login
- 01:24 exit
- 01:24 continue
- 01:29 /btw do you need my input?
- 02:13 /btw what is outstanding
- 11:16 wire in the remaining Atlas lines. Then build the elevenlabs route via the UI(for testing outputs right now, https://elevenlabs.io/app/speech-synthesis/text-to-speech, I will log you in with Google SSO). merge then into main, build the skill now
- 11:21 done, I'm logged in
- 11:39 I answered the report
- 12:15 continue, when your done do #118 and #119
- 13:11 /btw whats the progress
- 13:43 the debriefs should play again on New Game+, just like the intro and Outro, so just delete the persistent flags on those cutscene when the New Game+ has started.
- 13:48 is something holding resources in this project? I tried copy this project files to another folder and both copy operations stopped at 92%
- 13:59 wranger?
- 13:59 wrangler maybe?[Image #1]
- 14:22 do #121 while I test
- 14:37 when done do #120 and #122
- 14:53 continue with #123 when done
- 18:38 "Kern online, guten Morgen Flux" is not VOed. In the intro cutscene Flus is using a much less impressive Shield design, reuse the ingame shader one, same for the charged shot in the Intro. If the player didnt click into the games window before the Intro starts, the Intro is fully silenced and switches to voiced and has music once the player clicks in, this is bad UX, please add an overlay fitting to the game saying "Click to Start"/"Tap to Start" so this the silenced start can never happen.
- 19:35 I think the Intro is part of the gameplay, no? Cant we gameplayStart on the Intro start? Prevent another gameplayStart on the first level entry then.
- 20:39 remove the unit tests tracking the promotion folder, I didnt need all the image files.
- 21:34 The slide tutorial is not teaching any automated execution(it should show Flux dodging away from the enemy when Player enter the room first, then the player has seen it an can replicate, no Keyboard and mobile button highlight is given too, so its hard to learn the slide/dodge)
- 21:48 On the first gap in the Flame Master level, I ran over the droppable platform and then ran into it, my Flux didnt jump and I fell infinetely showing an unimmersive map[Image #2], no Atlas came to save me[Image #3] [Image #4]. there was no debrief cutscene after FLame Master, I like the overall style and length and content of the first debrief cutscene, have I missed something or is it due to the forge tutorial that the debrief not started?
- 21:50 The flame attack doesnt seem to do anything, just a shot blop sound, which even sounds bad, but also doesnt fire anything, should it be emitting fire flames for a nice melee range damage?
- 22:02 this room has falling icicles, which is cool, but they spawn unimmersively from the ceiling where there is no ceiling, add a roof in this area[Image #5]. There should be Spikes visible down there [Image #6] and the pit ground should never be collisionless to avoid falling through. In Volt Masters tower I also fell through the ground instead of hitting spikes and get rescued by Atlas.
- 23:39 I also didnt see a debriefing cutscene after VoltTower. Some texts dont fit the Mission cards [Image #7].

## 2026-10-03

- 02:25 run in  sequential-worker-playbook style
- 02:26 the open chest button on IOS has a white rectengular outline, remove this
- 02:26 almost like a focus outline
- 03:07 on mobile landscape the Flux tab has serious layout issues. In general the room is very full on mobile landscape, move the level badge in the lab to the bottom right corner, so there is more room for the tab content.
- 11:01 summarize context
- 12:23 I need you to first remove the Atlas hints that now dont play anymore from the code. Then remove the chatterbox VOs to that texts. Then start a full translation with the elevenlabs UI, I can log you in right now, so you can work later if needed
- 12:24 if you hit a rate limit tell me and wait for me to login in to another accoutn
- 13:06 lets go with english first, skip german for now
- 14:28 reopen the elevenlabs window please
- 14:29 pip voice is great
- 14:30 I logged in
- 14:59 the elevenlabs window shows to buy an account, can you open the elevenlabs window in opera?
- 15:06 lets continue with the opena elevenlabs login for the remaining english files
- 15:07 i meant opera
- 15:08 open an incognito chrome window for elevenlabs please, let me try
- 15:10 are the elevenlabs files marked somehow clearly? then move all chatterbox VOs to a backup folder for now.
- 15:15 also the german ones
- 15:27 ok, give me the chrome window then, I purchase the starter plana
- 15:31 ready
- 15:35 refresh hard or let me relog into the [email] account that has the starter plan
- 15:42 relogged
- 16:37 why are the German files less than the english ones? Did you removed the unused Atlas hints VOs and text?
- 17:27 whats the progress on the  VOs now
- 17:38 go with the German lines next
- 19:30 a lot of the german Atlas lines didnt play, especially the first tutorial lines, is it a loading issue or are the just not wired? All sound files should now be wired
- 21:38 reorganize the VO files entries so that there is one source of truth knowing about all possible VOs addable, that should eleviate the problems we had before or a memory that automatically add new text lines of characters to the vo-todo.md, this needs to be included in the voice-over-pipeline to be reusable. Do all the remaining bullet points from the roadmap.md
- 23:14 D1: yes
- 23:15 D9 yes
- 23:15 D12 yes, glide button gets 3 fancy yellow arrows pinpointing the button use and gets and attention bounce until pressed(for all forced button uses)
- 23:16 D16 yes
- 23:17 D22, see new items on the roadmap, yes build new level rooms for the special weapon lesson and exit pedestal to avoid B usage (B usage is possible too). D23 yes
- 23:20 do also the other bullet points from the roadmap.md and check all bullet points marked once done
- 23:30 I added more points you have to do

## 2026-10-04

- 00:14 /rename mega-droid-sequential
- 00:14 run in  sequential-worker-playbook style and do the outstanding bullet points in roadmap.md
- 00:15 run in  sequential-worker-playbook style and do the outstanding bullet points in roadmap.md and tick them off
- 00:47 The charge tutorial holograms charged bullet is on at the tip of the holograms arm.
- 02:26 do #105 too
- 13:36 I entered the second room in the tutorial lesson and its about teaching the player the shield, but the screen show also the shoot button click, why? this makes no sense [Image #1], both the shield hold mouse icon is shown and the attack mouse button. This shield tutorial also has no hologram teaching the shield usagage as asked. the third rooms perfect block tutorial hologram does not show the bullet bouncing off and hitting and hurting the guard droid, the hologram guard droid should show the hit animation by flinging visibly due to the damage received. After shooting the chest with my blaster in the chest tutorial (hologram visuals are missing how to shoot a chest to open it), the mouse left button click is still shown on the screen indicating I still have to shoot something even though there are no threats and no closed chests nearby anymore, remove that helper after the chest was opened. I asked you to freeze the game when the slide/dodge tutorial enemy jumps and is mid-air, so the player is forced to dodge once and use Spacebar/mobile slide button (the hologram does it right, but should show the same dodge animation as in the intro action scene). I got damaged during the slide tutorial and got to the red zone and the healing button shows on screen, I was not sure if that is intended to happen in this room, but I also could not leave the room even though all enemies were dead in the slide tutorial room, so I used the Heal button "H"(I as the developer thought its the heal tutorial but mistaken it for the normal heal).
    But I still could not exit the slide tutorial room after killing the Stomper and after I learnt the slide, the tutorial checklist also shows the slide tutorial lesson is checked off, so why does the door not open? The player should also be able to open a door by shooting at it when nearby and the gate is not locked on purpose.
- 13:38 The next door in the slide/dodge tutorial room then finally opened after I went back to the other closed door I came in, this is bullshit and frustrating to the player, the door should open when the slide tutorial is successfully done, if the player kills the Stomper too early, before he could learn the slide, repawn the Stomper, same for the other tutorial lessons helper enemies.
- 13:41 exiting the slide tutorial room there are 2 rotor drones and the UI still shows to use left click to kill them, this helper is annoying by that time, as the player already learned to shoot and kill things, but even worse, the helper stays on screen even after the rotor drone enemies were already killed and that makes no sense to show the shoot left mouse button click UI helper when there are no enemies close by to shoot at.[Image #2]
- 14:10 this model shows Flux with a Blaster Weapon on the left hand[Image #4], but in the cover images and the actual gameplay the Blaster is on the right side (right arm), so there is a disconnect and thats very unprofessional, note this down in this project.
- 14:11 do #109 till 113 in optimal order next
- 16:46 elevenlabs is open now
- 16:48 is 107-108 done?
- 17:36 do #106 and mark it done
- 20:08 regarding that undone: "The shoot hint can still come back in a plain fighting room after 7 s without
    firing. That's the existing "stuck" rule, and there it points at the right
    button.", the "stuck" shoot hint is not needed if no enemies or chest is around to hit, it does not make sense sometimes, keep it to the lesson timeframes
- 20:08 fix "On short landscape phones the compass overlapped the objective card before this
    work and still does; the boss bar now sits clear of it."
- 23:13 do #114
- 23:16 then do #115
- 23:29 do #124 till #126 and #116-117 next

## 2026-10-06

- 00:30 run in  sequential-worker-playbook style and do #X1
- 00:37 go
- 01:58 /btw whats the estimated time
- 02:00 please pause the rendering and wait for the machine to be less busy ,rewake yourself every 30 minutes to check if you can comfortably continue.
- 03:19 the machine seems quiet, continue the last task
- 04:01 do #123
- 13:49 I think its best not to play english VOs to players from languages that have no VO, that could be a disconnect, at least we need to ask the player first in a Modal with a question if he/she does want to hear english VOs, before playing them in game, the player needs a toggle to turn them off in the Settings->Gameplay tab if he wants too. Show the Dialog (not closable by clicking outside only by clicking on "X" or "Okay" or "No english Voice-Over") right after the player has landed in the first tutorial room, before the first tutorial starts
- 14:22 do the German recordings with elevenlabs for the missing german files
- 15:26 yes, do the English Pip line with elevenlabs too
- 18:01 continue
- 18:07 Harvest the lessons learnt. Where do we stand on this project? I guess we just need to playtest and see what errors come up, VOs are done, levels built, Intro and outro done. Let's start with a 3 headed chrome playtest that play the game blind and try to get as far as possible, noting down on bugs, fun factor(when it appears and if at all, where it drops), if the balancing feels right, if the world is fancy enought, if the traps are challenging enough (I dont think they are too hard and solvable), if the player understands UI, if the players are engaged to navigate the Lab UI. Before the Playtest, check several smaller screen sizes e.g. on mobile, if all the UI elements fit the screen and if its easy enough to navigate there, if not, fix the layouts of these lower viewport sized by using % values for sizing, so even a player on an old phone with a small screen can comfortably play the game even if his text becomes smaller that way, try to fit especially the Lab UI in the screen well.
- 19:07 is it your headless browser catching the pointerlock? thats frustrating and interrupts my desktop work, make the pointerlock not influece me in playtests
- 19:09 okay, tell me when the playtest reports are in
- 20:26 start fixing the gel lesson blocker now. adn tell tester a to finish and write his report than close himself after transfering
- 20:49 show me the structured browser report
- 22:41 work through the priority list in order, this all needs to be fixed in a good way so every player can easily solve the tutorial level. reduce damage output by tutorial enemies by 66%. Do also #118

## 2026-10-07

- 01:30 yes, run the second 3-tester playtest later at 4:01
- 01:53 ok, I guess you can start directly the playtests
- 04:03 work through the priority list in order
- 04:07 increase the intensity of the objective chevrons, a lot of players dont seem to see them.
- 04:09 dont descrease the boss difficulty too much or lower the damage too much or it will feel not challenging to the core target audience, especially as the first boss, better offer a free revive if dead on the first boss.
- 13:46 On weak mobile devices the game now show 10-15 fps("WebGL Renderer
  Mali-G52 MC2
  navigator.hardwareConcurrency
  8
  window.devicePixelRatio
  2
  User Agent
  Mozilla/5.0 (Linux; Android 14; 2409BRN2CL Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/153.0.8010.36 Mobile Safari/537.36"), this his bad. We need to reduce the amount of draw calls by batching static meshes into as few draw calls as possible, also for weak mobile phones, reduce the amount of dynamic skyline movement, so its less under strain.
- 14:35 continue and add #120 and #121
- 16:06 harvest the learnings about draw call optimizations to a 3d-game-optimizations skill
- 16:41 do #119
- 16:46 also do #127
- 16:50 also do #128
- 16:52 also do #129
- 17:02 also do #129 - #130
- 17:08 also do #131
- 17:29 also do #119
- 19:14 The crate charged shot hologram needs to disappear after the crate was destroyed with the charged shot, same for the gel lesson hologram after the gel usage etc.,same for the chest lesson hologram and the jump lesson hologram, the perfect block lesson hologram stays. The chest and the crate model need to be the same in the hologram version as in the normal game(otherwise there is a disconnect between teaching and reality)
- 19:20 There are still people on mobile that continue to shoot the rotor drone in the perfect block room, lets just make the block tutorial lesson pass after the player used the shield once and killed the guard and 1 rotor drone in that room, otherwise its too frustrating to the players
- 19:26 Add a frozen time event for the first shot that the guard droid fires at the player in the perfect block tutorial room at exactly the point that is needed to make a perfect block, the players block button then gets the yellow hint arrow with an attention bounce animation, so he needs to press it and sees the perfect block play out with the bullet getting reflected. Add the same emphasis for the desktop version with a mouse right button previewer, that the player has to press at the frozen moment.
- 22:33 there are still players not understanding the charged mechanic, therefore right after landing in the first room of the tutorial level, the player automatically charges a shot to full and kills one of the blue rotor drones, remove the circle that they have around them and show the key/button the player has to press and hold to make the charged shot.
- 22:59 one issue I see consistently is, the hologram is placed at one point, but the real objective is either on the other side of the room during the lessons or simply the hologram is hard to see. In the first room position the hologram perpendicular to the blue rotor drones behind him, so the player sees the charged shot at the blue rotor drones immediately and does not have to turn left to see them. In the guard droid block tutorial room, place the guard droid 2 meters left of the hologram guard droid, so the player naturally sees him, when the crate is then dropped by the scrapeyard robot arm, it should land in front of the exit hallways in this room, so the player cant miss it after fighting the rotor drones and seeing the hologram crate.
- 23:00 * does not have to turn right to see the charged shot tutorial
- 23:08 the forced block button usage does not work as intended, the block shield only flickers shortly(as all player only hit it once, show an arrow with a bar below the arrow indicating a button press) and yes it does reflect one bullet, but the player does not see it as 2 other bullets hit him and they are quite bright. Instead if the first bullet is a perfect block the other 3 should also be perfectly blocked automatically and the shield shader stays up for 0.5 seconds to show that each got reflected during the perfect block tutorial(the guard droid should be destroyed by this 3 bullet volley and fall to pieces as if he got killed normally. When a perfect block happens the shield shader is push a bit forward indicating Flux used his shield to hit the bullet back to reflect the bullet projectiles of the guard droid

## 2026-10-08

- 00:51 the jump tutorial is a dead end, if the player kills the jumper before  he come close enough to jump on Flux and force the dash, if that happens, show a big fat yellow arrow on the dash button (on mobile and tablet) and on Space key pressing on screen on desktop with mouse controls
- 02:46 gale masters beam down pedastal is below ground[Image #1].
- 03:41 the palyer can also get stuck in the shield tutorial room if the kills the guard droid from afar, make him invincible to the players shots in the shield tutorial room, so the doesnt die off while trying to teach the player the perfect block.
- 13:23 do #133
- 13:31 do #134
- 13:36 do #135 too
- 13:46 do the elevenlabs recordings for english and german and chatterbox for chinese and spanish
- 13:47 also add chatterbox recordings for french
- 13:48 please also rerecord the "Ab ins Labor" german line, the "Labor" is misspronounced here.
- 14:07 Now I understand why the mobile players quit so early[Image #2], the controls are insanely bad, the button layouts shift/change if the player clicks on a spot in the world and does not use the virtual joystick to walk (well I cant reproduce it anymore, maybe a chrome test env problem, check it out please), add a virtual joystick (half transparent) that is always there on the left side for of the landscape mobile/tablet view that is used for WASD movement and turn the blaster button into a virtual-joystick-like know(similar to playstation 360deg knob). Improve the blaster button icon that is used to look around, its absolutely not readable as charged shot button [Image #3], make the full charged shot depiction and make it 100% obvious this is the main shoot button. Move the repair gel button out of the way of the blaster button as its main way to charge and look around at the same time[Image #4]
- 14:12 that magnet switch should never be hidden behind some pipe decorations or other decorations[Image #5]. All plasma like bullets should be perfectly blockable otherwise the shield tutorial was useless, only indirect mortar like shots are not blockable (I just tested with the magnet level flying drones shooting a slow bullet at the player, but after multiple tries I couldnt reflect it), add a bigger grace window for the perfect block, increase that window by another 30% for mobile players due to the harder button press mechanics.
- 14:16 do #136 when done
- 14:24 The dodge button is a bit small small on mobile and tablet, lets make it equally sized as the shield button, rearrange the special weapons buttons therefore
- 14:24 do #136 and #137 and tick them off when done
- 15:10 /btw is everything done?
- 15:17 the varying camera tilt sensibility is very annoying to the player when the right blaster joystick is used, it should have 1 fixed movement sensitivity otherwise its not controlable.
- 15:23 its really annoying that the blaster charge gets cancelled when the enemy gets out of the auto aim targetting, why? the player should also be able to charge the blaster on mobile by holding the screen in the right half(not just the blaster joypad) of the screen(currently it only allows to effectively do normal bullet attacks and only when an enemy is in auto aim targeting locked, remove the auto walk on click, this is an FPS game and player need to use both sticks to navigate)
- 15:57 /btw what the progress on the outstanding task

## 2026-10-11

- 15:15 do #138
- 17:26 Please verify that the special weapon lessons are only played in the extraction room after a boss and not also on the first room after you land in the next story mission level[Image #6], fix otherwise, it might also be some old games version on playgama I am testing.
- 18:46 for consistency reasons use [Image #7] this MovieIcon everywhere we have an rewarded ad button.
- 18:46 also do #139
- 19:45 The stone stalagmite should be hanging from the ceiling, not mid air on a fixed distance from the floor[Image #8], fix it and make it realistic
- 19:49 the stalagmite fix needs to be done for all levels with similar mechanics
- 19:54 this level design in the water world is bad, the water floats in the air[Image #9], better create a pool let into the ground, so the player has to jump in and out at the end of the room, otherwise it looks very low effort. In the gale master level, the room with the wind turbine is not preloaded early enough, from the side, it looks there is not room, then the player turns left, goes through the door and there is a new room, this is from the level performance optimization, but here it makes no sense, as that level is coming up next.
- 19:55 Same with the flood mechanic, it makes no sense, if the player entered through a door and now out of nowhere the flood is rising(it looks as if the water could easily drain through the door we just entered from, make it realistic and not so dull[Image #10])
- 19:56 This room also read like a bug[Image #11]. This water level also reads as a bug[Image #12].
- 19:58 I cant move over the last step on this drained water level room with the crate golem, Flux is not able to move upwards to the door[Image #13].
- 23:11 The F2 toggle to mute/unmute music and sounds dont work, the game keeps playing the music, it should be bullet proof as there is nothing more annoying than music that the player is sick listening too, thats a common drop of reason and we dont want that
- 23:26 do #140
- 23:43 atlas notified me saying there must be a puzzle with her hint message in the tide master level, but I went down and there is no puzzle[Image #14]. Have I overseen it?
- 23:44 ahh, its in the next room
- 23:52 the tower run and the supply runs dont scale with Fluxs equipment, chip and upgrade levels, making these levels very boring to play at higher levels, fix it and make it equally scaling according to Fluxs progress, not only Fluxs level, but also equipment quality and level and chips. Please also add an optional mini-boss with a "Challenge" label introduction similar to how bosses are introduced when entering the boss room, the mini-boss rooms are always optional from Blaze Master level and have a less scary mini-boss door, but distinctive enough to see, there is a challenge waiting. The mini-boss rewards the player with a repair gel and ~200 extra bolts(scaling with story progress)
- 23:53 The mini-boss should be a new enemy model not just reskinned boss models and should have their own attack patterns and uniqe fight styles.
- 23:55 Some mini-bosses can be visually enhanced normal enemies with new moves and higher HP of cause
- 23:57 mini-bosses can drop high value items depending on the story progress

## 2026-10-12

- 00:23 There is a switch handing in the air, so unimmersive[Image #15]. Do a full check of all levels and check if all objects, all interactables are placed in a realistic fashion or if something is in the wall or hidden by another decorations object or hanging in the air, in general the level should read as realistic.
- 00:25 From this side theere is a solid wall[Image #16], but from the previous room, the walls are see through[Image #17], I have seen this behaviour alot already, fix it everywhere.
- 00:32 2 upgrades same price[Image #18], that makes no sense, remove the weaker one when the stronger one gets available and the weaker one is out of date as the player progressed too far.
- 00:37 there are holes in the level mesh on rotor master[Image #19].
- 00:44 this fire trap in the door hallway needs to be removed in the vex fortress[Image #20].
- 00:50 fix the rotor hallway too. Also do #142 - #145 when done
- 01:18 move the decorations below the wings
- 01:19 make the wings flap of cause latest when the legs are gone
- 13:55 give the gatekeeper and twin masters 2x hp
- 13:58 /btw what is outstanding, is the subagent "Dropping Scrapyard" still needed?
- 13:58 do the new VOs too
- 13:59 Vex and the grandmaster bot could also get 1.5x hp
- 16:09 enemies can clip into the wall when knocked back or any animation state that ignores collision[Image #21]
- 16:16 The grand master bots attacks are a bit unpolished, the light beam is coming from behind the grandmaster bot piercing his body, instead of being emitted from this stomach area[Image #22]. Improve the VFX and animations of the grandmaster bot and also the overall design of it, make it look more detailed and slightly scarier as this is the prime challenge and should be an eye catcher. Also improve the Vex boss 3d model, right now it looks like an low-effort UFO, improve details please.
- 16:44 are you done?
- 18:33 do he spanish/portuguese keyboard is not correctly mapping all buttons. E.g.
    the tutorial shows pressing "X" for the burning of a cop
- 18:33 do #146

## 2026-10-13

- 15:28 do #147
- 15:46 One playtesters window is blank all the time
- 16:15 nevermind, it was just idle for a while
- 19:29 The Repair Gel lesson plate stays up through the boss fight and the weapon lesson is a false playtest related bug, the pressure plate before the scrapyard boss always bring the player to 25% and forces the player to use the repair gel, but happened due to 999999 hp test.
- 19:32 do #148 - #163
- 21:19 something plays mega droid in a headless browser with full sound on.
- 22:23 reduce the gatekeeper to 1.5x from the 2x HP
- 22:35 widen the rolling stairs gap a bit
- 23:10 is everything done?

## 2026-10-14

- 00:17 release all unused subagents
- 00:23 I copied the deploy poki scripts from chaos-machine to get the --skip-qa-testing flag, but its not working
- 14:32 The jump over the gap tutorial is too strikt, the exit gate should open, once the player is over the gap, no matter if with dash or crossing the gap on one of the sides and not the middle with "W" usage. As long as the player is over it, its fine.
- 14:35 One playtester didnt know what to do in this frozen state at the perfect block tutorial [Image #1]. Was he missing the yellow arrow? Add a lightbox highlighting the shield button.
- 15:03 create preview-gameplay videos using the pipeline

## 2026-10-16

- 00:42 do #165 then #164
- 01:03 the wall see through back side of a wall issue is still not fixed everywhere[Image #1][Image #2], fix it in every level of the part that is seen. Here the next room is not rendered, but if the player moves on and goes through the door, there is a room, this looks super weird and reads as a bug to the player, maybe in the wind level render 1 room ahead with all walls backside quad, so there is no see-through bug
- 01:10 this rotor drone in the gale masters level still clips through the floor to be at the same level as the player so it can shoot the player, enemies need to respect collision like the player character does, no wall phasing[Image #3]. here also everything is see-through[Image #4]
- 01:20 that unit is still phasing in the wall and bugged[Image #5] in the polarity plant map
- 01:23 there are still stalagmites spawning in the air instead of at the real ceiling of the room[Image #6]
- 01:46 why are there sometimes no walls in the tide masters levels, that makes no sense, its not a gale master level up in the sky[Image #7].

## 2026-10-17

- 21:23 do #176
- 22:04 I enabled pages, rerun the deploy
- 22:11 do #177, remove A, E, H from the rating
- 22:12 and D
- 22:16 create me an 8 image panel image so all covers are shown in the approximate size as in the portals dashbaord so I can attach it to the reddit post
- 22:17 I wanted B and D removed[Image #8], but you removed some others, like the ice cover the neon cover
- 23:33 no, keep all 10
- 23:34 do #167
- 23:54 do #175, #174, #172, #171, #170, #169. #168 and mark all done after finishing.

## 2026-10-18

- 01:08 make the coolant pipe breakable too
- 01:10 fix the existing z-fighting in the intro street and polish the intro scenes, e.g. also fix the weird in-place movement of Flux shortly before beaming out. Make all animations and scene transitions smoother.
- 01:39 do #173 and tick it off when done. Make it mind-blowingly good and extraordinary
- 02:54 /btw whats the estimated time?
- 03:43 do #178 and #179 and #184
- 13:41 this roller enemy has a weird move right move left animation when he is preparing to attack which looks very buggy as the wheel turn left right rapidly[Image #9]. Fix it. Also  give this machine a fast lunge attack that quickly accelerates the machine forward with a slight jump up, so the player is caught a little bit off guard. The community voting yielded this to be the absolute best performing cover art of them all[Image #10], so lets create a new version of it where Flux is facing the Blaze Master and pointing a charged shot at the Blaze Master, as right not it looks as if Flux is fleeing from the Blaze Master. Also I want the ingame 3d model of Flux to look exactly like in this [Image #11], but with the hexagon core inlet like this [Image #12]. But the head, the blaster(blaster should be in the right hand, also in the new cover art with the Blaze Master), the body proportions, the legs, the boots design, the Blaster roundness design and all other relevant 3d model design aspects from this [Image #13] cover art should be transfered to the ingame 3d model, put extra precise work into it, make it mind-blowingly great and exactly copied from the cover art. Then also create new prompts for the new cover art and run the art pipeline to get the 1920x1080.jpg and I will judge it, before we proceed.
- 15:14 yes, do the second pass on the Flux model, make it look mind-blowingly good and as told with with references. Also for the new Cover image with the blaze master, the old blaze master cover that won the rating should be used, this FLux and Blaze Master Modal look bad[Image #14], both Flux and the Blaze Master should look like in here[Image #15]
- 15:21 yes, do the three-quarter paint with both eyes and bigger charge. The Flux model should have normal chibi like big round eyes, not the angry looking from the original Blaze Master cover. also do #180
- 15:22 use the round chibi eyes on the cover too. Install an AI upscaler if it does not need any logins or credits and doesnt cost anything, compare if the AI upscaler is better than a normal upscale
- 16:03 yes, do the third pass on the Flux model. on the cover art, the hexagon core inlet is on the back of the FLux model now, dont show it in a cover art where the breast of the Flux robot is not facing towards the camera[Image #16]. ALso the fire effect on the blaster is missplaced and does not fit as the enemy (Blaze Master) is also a fire type, replace the shot charge with a normal charged shot blaster charge[Image #17]
- 16:06 The shoulder pads and the knee caps also dont match the reference, also the head is a bit too stretched, the reference has a more roundish head with with the ear extrusions.
- 16:11 yes, do the face and smoother armour pass. do #181
- 16:12 Fluxs head is a bit too big, make it 12% smaller for now.
- 16:14 very rarely destroying a level decoration should yield a healing capsule or an energy capsule (e.g. ~8-10% drop chance, and in ~1% of cases a chip can be found that way, and in ~2% of cases a repair gel can be discovered that way)
- 16:16 make the taxis bank into the turn
- 16:17 I meant skill chip, but we can use both
- 16:20 damage area previewer on the ground should disappear if the enemy that wher e to shoot the indirect fire died in the meantime and there will be no shell fired.
- 16:23 that pillar in the blaze masters boss room seems broken, check all boss rooms[Image #18], there is a yellow plane at the bottom with sticking out corners.
- 16:27 the rolling machine has visibly a head and therefore should have a weakpoint on that head model for increased damage.
- 16:40 keep the back weak spot too
- 16:42 yes, do the Flux face pass. Also create an frost master cover art with the new Flux and blaster that we have on the blaze-face.jpg onto frost-face.webp
- 16:59 yes, do the bigger face window and capsule light pass
- 17:01 Can you try to create a cover art with Flux fighting Blaze Master like in this Mega Man Manga cover art, where then both are in a jumping punch animation with the blaster arm charging[Image #19], the right robot would be the blaze master from the currently best rated blaze.webp
- 17:02 but without all the text and labels of cause and the flame scene in the background like in blaze.webp
- 17:09 yes, make the eyes bigger and retry the clash cover. the head is still not fully round on the 3d model, also the mouth part is wrong and ugly and the left hand is a ball instead of a blackish robot hand with 5 fingers.
- 17:13 for the cover art, try [Image #20] but with a angry eyes look on Flux face and with the hexagon core inlet design
- 17:15 yes, check the corridor pilaster trims too
- 17:16 also for the cover art, the Flux has to use his right hand blaster arm and both bodies need to be facing more at each other and not fully towards the camera
- 17:19 yes, widen the jaw, the eyes look a bit blurry, the outer pupil needs to have a sharp line contrasting the black screen background
- 17:20 yes, try the fresh paint with both references
- 17:21 for the cover art, try to make the Flux charged shot more epic like in here [Image #21],
- 17:32 no the vortex looks bad on that cover, the should be the charged ball at the arm blaster cannons tip plus some minor wind lines indicating the blaster is charging. here [Image #22] also the body and feed orientations are wrong and not realistic. this was the best so farblaze-clash.flux-turned-fallback.jpg, my friend commented this on flux-tuned-fallback.jpg: "Schon besser. Jetzt noch bisschen mehr kaboom und swusch"
- 17:46 the 3d models hand looks good now, but the faces is still far from it, check all characteristics of it[Image #23] and reuse the same eyes, only not in the angry pose, the eyes should have the same color transitions and colors. For the new cover, the charged blue ball is now in front of the arm cannon and is missplaced[Image #24], also remove that cyan glow on the borders of Fluxs model[Image #25] and make it more "Boom, swusch and KRANCK", so more coolness and actionness in the whole scene whithout adding blurryness like here[Image #26]
- 17:50 make the Blaze Master face Flux and show his fist
- 18:04 yes, do the angular faceplate and rounder eyes pass. for the cover art, we are close, try to use a more fitting weapon clash art style, my fried noted: "Der Stil vom Knall passt nicht zum Rest"
- 18:08 some freighters tend to clip through the buildings in the sky, choose all flight paths pre-calculated, so they never fly through buildings [Image #27]
- 18:10 now it seems the Blaze Masters fist is in front of the charged cannon ball instead of clashing with it
- 18:16 yes, raise and enlarge the faceplate. Dont you see the difference yourself?[Image #28], make the face look exactly like in the reference and just give the robot the non-angry eyes, iterate until its 9.5/10
- 18:17 let me relog you into another gemini accoutn
- 18:20 done, logged in to the new account
- 18:36 yes, add the faceplate edge lines. the cover image is still not looking fully right, first of all the Blaze Master Fist is still in fronte of the charged blue ball instead of hitting against it(some of the first must be covered by the blue ball as the Flame Master is further back in the perspective 3d scene), also remove the blue glow from the charged shot on the silouhette of Fluxs body here[Image #29] and everywhere in the image
- 18:38 please use an Fable xHigh effort model for the 3d face redesign
- 19:17 move the Blaze Master left so he isn't cut off. Rename Cinderhound to "Steel Hound" everywhere
- 19:17 do #182 and #183
- 19:18 dont do #183  yet
- 19:23 The german word "Blocke seine..." is always mispronounced in the german VOs, its pronpounced like "Bloooke" instead of the german pronounciation "Ich blocke etwas", fix all affect lines that mispronounce "Blocke"
- 19:30 thats bad UI overlap, the yellow arrow is not really visible as the direction marker, but looks like a play button here[Image #1], add some contrast by e.g. a black border outline on the arrow and the arrow needs more details to show the direction it points at. The player 3d Model now clips into the beam down pedetal [Image #2]. These computer stations need more attention and at least write come code or UI elements on the screen and some rudimentary keyboards to work at[Image #3] [Image #4], why is the screen a bit rotated and not sitting correctly on the block?. That smithy animation looks weird striking from the side instead of from above[Image #5]. After the player gets out of the debriefing room, the player should switch back into the known first person view, as its easier to move in FPV and transition back to ThirdPersonCamera if the player reenters the debriefing room.
- 19:44 yes, widen the faceplate and flatten the chin, the chin and mouth plate should look exactly as in the reference
- 19:47 when walking on any 3d pedestal in the 3d lab, the action button shows a play button and a text label, but not the "[E] ShortcutIcon" that quickly lets the desktop player accept the Call to Action button
- 19:56 I only was able to shoot down squadcopter in the scrapyard level, the yellow taxis where never hit. In the blaze Masters Level not charged shot left the level as the bullet collided with some invisible wall. Remove the invisible walls in all level, that block bullets, or make them pass it, so the player can shoot down all taxis and quadcopter if he likes.
- 19:57 I cant hit the special weapons targets after the blaze masters boss arena  with 1/Q even if I look/aim upwards, [Image #30].
- 20:02 make aiming up tilt the Flame Wave
- 20:05 the cover scene is great, only some small flaws left to clean up in [Image #31], here are some cut-offs[Image #32] and here too[Image #33] but more arcy. The rest looks good imho, redo it, then rate latest again all other covers we have in terms of ULTRA-HIGH-CTR competitiveness, also the frost versions adn the others from the 10 panel comparison
- 20:10 /btw whats the progress and show me the lastest model comparison
- 20:15 In the reference, the helm has 2 black perpendicular lines that are evenly spaced out [Image #34](basically cutting the helm in 3 parts, 2 equally small ones an 1 bigger), but in the current 3d model they are randomly placed[Image #35].
- 20:20 do #185
- 21:15 keep the 2x cap, no mouse capture in the hub. [Image #6] the lightbox flickers, which is very bad UX. Also better remove the lightbox and instead use the golden chevrons on the ground we have for guiding the player to an objective target, the lightbox can then appear once FLux is in the UI of the workbench. Flux kinda hopples, bumps up and down a bit while walking, that looks a bit weird/funny, but also buggy.
- 21:17 remove the antenna, use round eyes, move logo top left. use the design from the 3d model[Image #36]
- 21:18 its weird that the mouse doesnt pointerlock and the 3d lab first-person camera acts different from the normal mission levels.
- 21:20 that emblem is ugly, use the 3d models head instead[Image #37]
- 21:23 now in FirstPersonCamera in the lab the blaster cannon arm wobbles left and right while running (its fine that it moves, but not that rapidly as if Flux is on having a bumpy ride, use that kind of wobble during the cart rides in the mission levels, volt tower I think)
- 21:34 how does pip now provide the rewarded ad button screen?
- 21:55 that button has no cursor pointer [Image #7]
- 21:58 the logo is fine, create a 192x192.png version, a 256x256.webp (compressed and used in this project as the logo on loading screens and FLogoProgress) and a 512x512.png version.
- 21:59 yes, bind F to open Pip's dialog in the 3d lab and show the "F" Button as "[F] open" for the rewarded ad buttons modal.
- 22:04 after the logo is done, redo #120 with the new cover image we have readied, so the full cover image palette is ready for the stores into /src/assets/promotion using "C:\Users\konst\Documents\__p\mega-droid\store-art\covers\1920x1080\blaze-clash.jpg".
- 22:05 CG doesnt allow top left, so top left is never an option
- 23:05 yes, redo the tall formats like [Image #38], also in the 800x800 and 1:1 formats, Flux and Blaze Master are too small and will be barely noticable on small resolutions like 140x140 or 200x200. Make them the biggest and most notable heros that fills the most space in the scene while in the same pose and the same action heavy clash of fire fist with cannon charge and clash effect.
- 23:06 this logo without the head is better for the covers as Flux is already seen on the cover, but enlarge the logo by ~60% to make it more prominent [Image #39]
- 23:07 or this logo without the droid head on the covers [Image #40], save this logo without head into a .web file
- 23:14 whenever a decoration is destroyed or any item drops from a kill or a chest, the bolts and items always drop into the inside of the room, so they land in reach of the player to pickup, otherwise sometimes, healing items or bolt fly behind the wall and it looks like a bug that the player cant pick it up, this must work everywhere for all items that drop on the ground, only exception are rotor and other drones destroyed over gaps and lava and spikes etc.

## 2026-10-19

- 00:04 yes, check the hub and rebuild the share image. Also integrate the playgama Saas leaderboard using the user skill [Image #41]., I already added the VITE_PLAYGAMA_LEADERBOARD_ID and PLAYGAMA_SAAS_PUBLIC_TOKEN.
- 00:05 do #183 next.
- 00:32 yes, fix the icons and run the e2e test. do #Mini1 then
- 01:15 yes to all, fix the phone sharpness bug too. Show an animated hard hart pulling out a green level up icon from under his hat, if flux levels up near the top end of the screen, so the player notices it. Make an animated objective done animation where Atlas flies in towards the objective done badge and a checkmark comes out of his mouth and wanders towards the objective done badge left of the text and the checkmark bounces a little (that should be a funny ways to make the player realise he has finished the goal, so he can become more excited to finish the next objective to see the same animation again)
- 01:22 the debriefing room is missing the 2 glass tubes from the intro and the frozen Dr Gauss in the left one[Image #8], Dr Gauss must be visible through the glass and have exactly the same model as in the intro, same for the glass tubes and the one that Flux exited from.
- 03:32 yes, move the hard hat under the compass
- 03:34 the glass tubes should be right of the 2 computers, so where the other bad glass tube was,[Image #9] so Dr Gauss's Glasstube replaces the old one
- 03:35 where is the mini-game #Mini1 I asked for?
- 03:47 the switches should be placed directly at the glass wall[Image #10] like in the intro, also the 2 glass tubes of Flux and Dr Gauss need to be at the same places as in the intro, so the world feels consistent.
- 03:55 it should show on all loading screens, even if loading into the 3d lab and hub and back to any mission or supply run or challenge run, so on EVERY LOAD, including the html first cold-load
- 03:58 the clicks and any keyboard key within the whole games window should trigger the mini-games attacks
- 04:01 this scene does not look like a great above the clouds level, the clouds are just a plane, add some super low poly clouds that draw all together with the background and sky static meshes in one draw call and give the immersion this level is above the clouds, whcih is why the skyscrapers are cut off at the bottom[Image #42].
- 04:04 atlas says way too often "Walk to the edge and you'll leap across, the player has learned that in the tutorial level already, 1 mention in the gale masters level is absolutely enough.
- 04:12 do #Cheat1
- 04:16 remove the fluid tubes from both scenes, also I dont like that the glass tubes are blocking access to the debriefing table, move the glass tubes to one side, e.g. right of the right computer, so that they dont block paths. Adjust the intro cutscene and cameraworks there to make the world and cutscene consistent.[Image #11]
- 04:19 /btw whats the estimated time
- 04:19 /btw whats the estimated time
- 04:21 also ad the cheat to trigger the hard hat level up animation and the Atlas checkmark animation to the cheat panel.
- 14:56 yes, add the lab loader and do the cloud pass. the hologram in the gap jump tutorial room is sliding/glitching towards the edge right before the Flux hologram jumps over the gap, update all holograms to use the new Flux model.
- 15:27 yes, block movement and do the bluer cloud undersides. The clauds are now clipping into the sceneary skyscrapers and buildinds instead of flying in above the cloud plane, to make the world more believable, they currently wrap mostly around other buildings
- 16:16 yes, do the rolling cloud sea and neon night tint
- 16:18 the loader mini-game does only allow charging the cannon if the player holds the left mouse button inside the loader-mini-game div, not on the whole window. Try to improve the visuals of the machines and Flux and the shots more, so it looks closer to the 3d models in-game.
- 16:20 keep the cheat panel in any build. The charged shot flies slower in the loader mini-game as the normal shots, it should be the opposite, the charged shot flies 50% faster than a tap shot, the loading mini-game should also work with taps on mobile and tablet.
- 16:29 add a 1 button puzzle (very simple, player has to shoot the only button once to open the hidden door) like the other 3-5 button puzzles into the last room of the tutorial level before the scrapyard boss, so a player paying attention can get a magic/blue blaster cannon and an extra skill chip from the hidden door puzzle.
- 16:39 fluxs mouth looks weird in the loader-minigame
- 16:43 when a new story mission loads in the loading bar looks styled like the hp bar of Flux, add this type of loading bar style also to the first-load and cold-load html, so it looks consistent with the full game design (I guess its in FLogoProgress and in the html that is loaded on cold-load, so its present from the beginning and not exchanged mid-flight)
- 17:48 yes to all, scale the blaster to player level
- 17:49 also mark #187 done when ready
- 18:28 yes, add it to gitignore
- 18:29 close all subagents and their processes to release the context
- 18:32 the new 3d model of Flux is a bit too shiny, increase the roughness values of the materials so it fits the other machines and android designs
- 18:33 yeah, thats better already, thanks, is it all passed to the intro and holograms?
- 18:34 close all subagents and their processes to release the context
- 18:35 close and remove these to subagents [Image #44]
- 18:39 Flux now looks a bit muddy grey, make his metal parts look more pearl white, as in the inital 3d modal
- 18:43 after the intro the Logo is shown on a white background that is a bit off the game style, better put it on the same background that is shown when the player is loading into the players hub, with the squared background with blueish color
- 19:15 The green guard droids attack animation and hit animation in the intro is very stiff and low-effort, make it look like a real android would behave.
- 19:28 when Flux comes along the alley in the intro, he wobbles up and down too much, that looks weird, fix it please
- 20:17 the intro Flux is still very shiny and not the reduced glow version
- 20:18 especially in the glass tube
- 20:32 in the intro in the final scene, Flux uses his left hand to use or call something on the headphone or so and his hand clips into his new helmet, it was probably syncronized with the old 3d model.
- 20:44 In the first scnenes of the intro Pip is clipping in the computers, that really bad
- 21:31 commit these intro fixes

## 2026-10-20

- 00:26 the guard droid in the intro behaves more like an android now with the new animations, did the green guarddroids in the real game also get this animations and reactions updates?
- 00:26 do #189 and #188, then update the green guard droid animaitons too please
- 00:30 run them in parallel to speed it up
- 00:38 make the stalker slash and hornet dive parryable too
- 00:39 add a slight twist on head-on hits too
- 00:53 the drill master challenge mini-boss didnt hit mit with his projectile or what ever attack, no matter if I blocked or not, test that and fix it
- 00:55 it makes no sense for bosses and mini-bosses to start the charge attack if the player is out of reach in the first place an the boss has no chance of hitting with the charge attack
- 00:57 I stepped onto the ready beam out pedestal and was not beamed out after the drill master boss, thats a bug that can never happen for any level(I had killed the special weapon drones)[Image #45]
- 01:53 the tide masters challenge mini-boss is directing its spikes towards the player or the rolling direction on his attack, but that is very buggy, shouldnt the spikes stay naturally sticking out of his skin/scales? that woudl make more sense and by rolling the spikes would hit the player anyways.
- 01:59 In the neon master briefing(neon master is shown as hologram) Pips "Ich hüte das Labor" is correctly voice over, why is this dialog/monolog line voiced over multiple times, that makes no sense and wastes elevenlabs credits and time. Reuse dialog lines with exactly the same words as 1 file. In this case some other "Ich hüte das Labor" in the german VOs are incorrect, so please replace them all with the neon briefing VO one and streamline reused dialog lines.
- 02:00 yes, do both puffer follow-ups
- 02:24 do both. Also build a Voice-over check webpage that can be used to give approval/rejection on all voice-overs in english, german and russian(the languages I can understand, russian only if voiced over of cause), but generally the result is kept in a  voice-over-approvals.md which holds all approved/not-yet approved/rejected voice files, so it can be always updated with the webpage (create a script to open that dashboard webpage), then when your done update the voice-over user skill to share it with other projects.
- 02:25 do #190 in parallel
- 02:31 why is the neon master portrait missing, is it just due to not loaded in time?[Image #46].  the neon mole enemies are boring, they are a 0 threat, give them a short windup very fast lunge attack in player direction(can be parried for a stun) that does not too much damage but needs very good reaction to dodge or parry.
- 03:34 Flux is good enough do also a 9.5 out of 10 for the guard droid and the crate golem.
- 03:35 yes, all should start as not yet approved, but can be used already. Push Fluxs legs to 9.5 out of 10 too
- 03:44 THe wall climbing is one of the most fun platforming elements in this game but only exists once in the neon level. Make it a standard element in all levels (except the tutorial level) and teach it with a hologram in the blaze masters level, the climbing puzzle can lead to the temp special weapon upgrades or a repair gel or a higher value chest with a good equipment piece for example or create shortcut for e.g. a ~30% stretch of the platforming in a story mission (shortcuts only sparingly used, shortcut always lead via a hard multi enemy battle room, try to make the shortcuts, so that the existing level layouts dont need to be redesigned to fit the shortcut areas).
- 04:08 fix the grey color, keep the big guardroid
- 13:01 move the neon shortcut after that room, keep two. yes fixed shortcut routes per level, no randomness
- 13:11 Ok, please create also a replica of the hard hat and the rotor drone from the 3d version for the loader mini-game and iterate until its a 9.5 out of 10 match
- 13:12 also do the mole and the hornet for the mini-game and also the hard hat for the level up animation
- 13:28 add a sign near the shortcut exit, check the fortress test
- 16:01 take a screenshot of the neon sign in the game and open it in the image previewer
- 16:27 yes, make the arrow bigger and the post taller
- 16:30 The air quadrocopter in the "rotormeister" level that behaves like the lore-passage, is rotating really sharply and therefore not naturally/technically viable. Make the rotations smoother around corners and more pleasent to watch.
- 18:10 yes, give the arrow a flat wide head
- 18:11 !pnpm install
- 18:12 take a screenshot of the quadcopter turning a corner
- 18:15 The item popup after an items pickup from a chest should be rendered on top of the objective badge and not behind it.
- 18:18 The drone flew in and the door closed in the beam out room, now I cant finish that  level, this is a ragequite bug[Image #47]
- 18:27 The first continue Button has a misaligned button text, it should be centered vertically [Image #48]
- 18:47 Dr gauss has no collision when shes out of the glass tube in "New Game+" mode. After Vex death, nobody narates teh outro, not even the debriefing that Pip usually does (no VOs exist it seems, at least not for german, check all languages and add the missing VOs)
- 18:53 the account is wrong, I have another account with 30k+ credits in elevenlabs, but I cant switch with Google SSO, use the incognito brave tab that is signed into elevenlabs
- 19:02 use the brave incognito tab that already has a signed in user
- 19:03 I added the elevenlabs key
- 19:21 the rotod drones in the intro need to face at Flux when the shoot bullets

## 2026-10-21

- 14:01 center  the continue text vertically here[Image #49]
- 14:02 add a cheat button in the modal that allows me to jump to each of the new shortcuts and each of the new wall jump locations
- 14:54 during the  tutorials with the freezes, put a lightbox on the buttons to be pressed, so the player has no other chance as to see the button and their keyboard key

## 2026-10-23

- 17:44 do #191

## 2026-10-25

- 14:36 do #192. Recreate/improve this wall decoration, its neon-tubes are not well formed togehter to show the heart with the pink tubes[Image #50], it should be more fluent. The player character can get into a fixed walk direction(without the player inputting anything) if something happens with the browser(not sure how to reproduce, but it happens quite often, sometimes on opera swipe interactions, preferably I want all opera swipe actions to be no-ops.), that is also not fixable by pressing WASD or anything, this is clearly a bug. I think pressing any of the WASD movement keys or mouse left input should resolve the issue at the latest or pressing any other game related key like SPACE(all keys keyboard layout adjusted).
- 15:24 show me a screenshot of the new neon heart sign

## 2026-10-26

- 14:03 remove the jump over gap tutorial, it does not teach anything useful, close the gap in the tutorial level then.
- 14:21 but now we have a boring empty room? Fill it with 2 hard harts, 1 mortar, a roller machine big guarddroid.
- 16:13 do #X1
- 17:42 use adam

## 2026-10-28

- 17:40 the first scene looks artificial with the constant speed turn, replace it with a walk down the corridor with the core masters platforms and the gate to vex fortress

## 2026-11-02

- 18:00 do #193 and list all handled points as bullet points in roadmap.md as #trailer-1...XXX
- 18:20 open the window in brave to set these permissions
- 18:21 I updated the permissions of the elevenlabs keys
- 18:43 create a browser report showcasing all new elevenlabs sound effects and what they are used for with a screenshot of the situation they are used in
- 20:06 heal sound sounds ok, weapon copy sound seems to sound good enough. BeamIn is good enough. door sound seems fine. BossIntro seems good enough. BossWarn is good. Stomp and thunder are good sounds. Denied sound is good. uiClick is good, uiOpen is good. Chest open is good, loot is good enough. Parry sounds good. block sound is good enough. jump sound is good enough. hitHeavy is good enough. shoot is ok, but not great. All other sounds need to be rerolled with less synthetic sound design, right now it sounds as all come from a synthesizer, but I want cleaner and more natural sounds for the rest of the uncommented sounds. Also add a feedback textbox to the structured report and a 1-5 star rating system, that you can read out for the next round of rating on the structured browser report, so I dont have to type so much here.
- 20:16 The sound narration is better now. The game footage of the fights are still old. the crate golem is still clipping in the wall[Image #1], make new shots with more actionable situations, where no clipping happens, Flux showing of hit shield and parry 1-2 times in the trailer and all bosses using one of their key weapons or projectiles to make the bosses more exciting to watch, better cut 1-2 bosses and make the fight look cooler. There still seems to be no enemy destroyed while Flux is constantly shooting, show off the special weapons copied much better and half the boss fights with a destruction of the boss, better make less boss fights, but with a bit more time to show the action better and showing more epic situations (Flux dashing aways from incoming projectiles or mortar or dash attacks for example), right now most boss fights look the same with Flux shooting a few shots and the boss wobbling around. All Flux motion must look as if a human player controlled him and played the game while beating the bosses (dont show UI in the trailer, avoid Flux running into walls or clipping into something to look professional).
- 20:17 also do #trailer-8
- 20:58 I input feedback text and ratings for outstanding sounds. Reroll sounds with better prompts adjusted to feedback where given.
- 20:58 file:///C:/Users/konst/Documents/__p/mega-droid/preview-videos/sfx-report/index.html
- 21:00 At second 21-25 there are overlapping sound/VOs fighting for attention it seem.
- 21:00 i mean the new trailer
- 21:03 In the last scene with the Grand Master Bot (the narrater calls him Grand Master) the Flux controls look very robotic and not like a real player would move, a real player would focus the boss by facing him and walking away or at the boss while facing and looking for enemy attacks. In the temp special weapon pickup scene, Flux walks into a wall for 1 seconds, which no player would do or include in a trailer.
- 21:21 wait with the next trailer rendering until the sounds where fully decided on.
- 21:29 I rated the new sounds and gave feedback on the report, reroll everything below 8 stars with the feedback given, create  best-effort 4 sound samples I can choose from this time for each rerolled sound. below 4 stars is an rejection.
- 21:52 I rated the new sounds and picked some, reroll the rest
- 21:57 ok, picked it
- 21:57 they are good for now
- 22:17 you forgot the sound that is playing after the the shot overcharged, right now there is consistent pulsing synthesized sound, create 10 sounds for rating in the interactive report
- 22:19 I rated
- 22:21 Flux keeps the full charge holding while the frost master is attacking him, that is quite unsatisfying in the new trailer. Also Flux still never uses any of the copied special weapon projectiles in the trailer
- 22:24 I also didnt hear the new sound effects in the trailer at all
- 22:25 The charged blaster cannon shot charge up, needs escalating levels or juice(vfx is missing, sound is good now). The needs to be some plasma sparks around the cannon ball the more the charged shot is charged to make it more epic even while holding the charge and not releasing the shot.
- 23:11 login

## 2026-11-03

- 14:16 the new room with the big guard droid + 2 hard hats + 1 roller is too hard for most players, remove the roller and 1 hard hat, so players are not overwhelmed
- 14:16 I mean in the tutorial room
- 16:47 which processes are slwoing donw the machine so heavily, identify those and kill any stry processes

## 2026-11-05

- 18:03 I need you to publish the latest cinematic trailer to youtube like we did it with the "publish-trailer" script for battlecross
- 18:03 preview-videos/mega-droid-cinematic-launch-trailer-v2.mp4
- 19:13 can you put that cover art from the promotions folder onto a old NES cartridge, so it looks as if Mega Droid were a NES game? Use art desk for it

## 2026-11-06

- 14:16 the publish-trailer to publish to youtube [email] does not proceed, I have logged in on an inkognito tab
- 15:03 Please create 20 screenshots in src/assets/promotion/screens/ folder of the gameplay, showcasing some bosses, the key platforming aspects, the puzzles, the cart ride, the end boss and the 3d lab
- 15:03 using .jpg and .webp format and compressing all images
- 15:11 also extract the MegaDroid Logo and put it into src/assets/promotion/ folder as logo_512x512.jpg and logo_512x512.webp and compressed
- 15:13 redo the screens that show tutorial controls without tutorial controls hints like WASD movement.

## 2026-11-09

- 19:09 how do you estimate the chances of this game succeeding on Steam? Would it attract players or at least bring in wishlisters? Playgama showed a good amount of 7-10% returning D1 players with an average playtime of 11 minutes

## 2026-11-13

- 20:52 I want to release the game to PlayStore and AppStore, I just recently started the process for Battlecross(production access requested for PlayStore) and have fully released chaos-arena. Please prepare everything for a PlayStore release, including all the setups of rewarded ads with LevelPlay and AdMob just like we did for battlecross. Use the newly updated skills, that the battlecross session just updated.

## 2026-11-14

- 02:43 Do create a similar file like C:\Users\konst\Documents\__p\hyperg8-webpage\src\assets\documentation\rights\battlecross-privacy-policy-en.md and C:\Users\konst\Documents\__p\hyperg8-webpage\src\assets\documentation\rights\battlecross-privacy-policy-de.md to the hyperg8-webpage project.  Create the Android and IOS AdMob and Unity Ads in levelplay and everything else around ads, put the correct ids in the env files. Open the login windows for me to login into the accounts. I am logged into Google Play Console on brave, you can create the PlayStore App there.
- 03:00 also set this url for the PlayConsole data privacy policy url: https://konstantinsteinmiller.github.io/hyperg8/?megadroid-privacy-policy-en=true
- 03:33 add [email] to the googlegroups testing field on the closed test track for Mega Droid on PlayConsole.
- 03:46 whats missing for the PlayStore release? did you fill all forms? Prepare everything for IOS build pipeline too. I added https://github.com/konstantinsteinmiller/megadroid-signing repo. fill in the https://appstoreconnect.apple.com/ forms and create the app too. Also fill the repo secrets and env vars for https://github.com/konstantinsteinmiller/mega-droid. Where do I get the PlayStore link for the ClosedTestPro submission
- 03:50 do the AppStore parts in parallel
- 03:52 give me the PlayStore link to Mega Droid, so I can start the ClosedTestPro with high priority
- 14:32 here is the pat for megadroid-signing: [left out]
- 14:34 create the screenshots for the game like in src/assets/promotion/screens with the right formats for PlayStore and AppStore. save them under src/assets/promotion/screens/stores
- 14:34 yes landscape lock on IOS too. Phone number is correct
- 15:48 upload the store screens and make the IOS and Play release ready, open the page with send for review on PlayStore

## 2026-11-15

- 20:49 I relogged to App Store connect

## 2026-11-16

- 16:41 open the privacy label page pleas
- 16:44 do the AdMob consent please form e
- 16:58 add Mega Droid to the US states message too. Add my testflight user to Mega Droid, so I can do a check on my Iphone Air
- 17:00 [Image #1], add the correct mega droid icon in appleconnect
- 17:50 build a new android aab with the correct icon and upload to PlayConsole and submit the new build under the closed test track. but first open the privacy label page
- 17:51 I published the privacy label already.
- 18:04 the ios is still not showing the right logo everywhere [Image #3]
- 19:15 commit the new screenshots and push
- 19:51 check the iOS icon in App Store Connect again. [Image #4]
- 19:57 do #195
- 20:28 do #196
- 20:51 do #199
- 20:57 do #197, #198, #200
- 21:03 I picked v10 of the new bold pickup sounds
- 21:04 do #204, #203, #202 and #201
- 22:12 build the new version and update the closed test track on playconsole and ios build for testflight
- 22:25 update the poki deploy script from the skill

## 2026-11-17

- 18:45 in the  big guard droid room in the tutorial level with the scrapyard remove the hard hat too, as it seems its too hard for some players to fight 3 enemies at once.

## 2026-11-18

- 15:11 I submitted Mega Droid to Youtube Playables via the playgama build on the playgama dashboard. The QA just answered with one change request: "Please stop gameplay, rendering, sound and make buttons inactive when receiving pause from platform: https://wiki.playgama.com/playgama/sdk/api/platform#pause". Fix it.
- 15:53 the game now pauses everywhere during the QA phase on Playgama QA tool, i cant correctly test the game. Add a unpause shortcut using "Enter" while the game viewport is focused to unpause the sdk pause and button freeze.
- 15:54 or maybe just implement the unpause signal from the sdk, as it seems not to revert the pause signal actions
- 23:17 the build script says there are multiply exit keys like 'exit': 'Вийти з гри' in the localisation files, clean it up.
- 23:25 the crazygames QA consoles writes: "Missing resource detected: https://mega-droid-afu.game-files.crazygames.com/images/logo/mega-droid-emblem-512.webp"

## 2026-11-19

- 00:28 use the preview video to create a fail and success version for crazygames submission of a cool and dynamic boss fight with fluid boss and player movements, a jump attack, a player dash away, 2 full charged shots and 1 or 2 different special weapon abilities, also 1-3 short platforming passages like the pressing hammers, the cart ride and the ice pillar room. The videos should be no longer than 12 seconds, preferably 10 seconds long, video format should be the usual 720x1280.mp4, 1280x720.mp4, 1080x1620.mp4 (2:3 format). Create 2 different versions/scenarios of this videos.
- 06:51 do #206
- 21:19 yes, do #1 (do the building the tutorial in samller slices, it takes the player 3-5 minutes to finish the tutorial level, at the beginning only the first 2-3 rooms are needed - here maybe the player location is not the beam in room take that into conssideration too - , the rest can start building and loading in priority queue after the player has landed) and #2, do #3, do #4 and remove all obfuscation for production builds, do #5
- 23:49 yes, do the level mesh staging by room

## 2026-11-20

- 03:42 do #207
- 09:48 continue
- 09:50 do #207
- 18:11 yes, test it in a real browser. the bot got stuck after killing the tutorial boss and didnt keep moving to the special weapon tutorial before exiting the level, the rest worked well. Maybe the bot would be more effecient if he always used a perfectly charged shot instead of just charging until the blue progress bar is finished. Improve that and garantue the cheat bot is able to finish the level, no matter where the boss died(in my example he died mid air during a jump).
- 19:01 The game area the player lands in (e.g. tutorial level room in front of the boss level[Image #5]) can be not fully rendered, before the Loading screen or the FlogoProgress is gone. this looks really bugged and will leave a bad taste to the player. The Loading state needs to check which area the player will be placed in from the save state (if existing) and pre-build the area there, so no player lands in a game level that is not fully build around him and breaks the immersion of the player, fix it
- 19:04 The cheat bot seems to be hanging in the blaze master level in front of one of the corridors[Image #6]
- 19:52 did you disable the cheat bot for production? e.g. for crazygames build?
- 19:53 no dont do that.
- 19:56 I cant seem to trigger the cmpnc cheat on crazygames qa stage
- 20:06 yep probably the frozen master down, was able to trigger on new save

## 2026-11-21

- 00:06 do #208
- 15:17 do #205

## 2026-11-22

- 14:14 do #209
- 15:42 the shortcut badges are cut off at the bottom[Image #7], this does look bad, the text notifications[Image #10] (all such type of text messages, everywhere for a consistent look) should also have the chaos-arena UI design with like the rest of the game UI, these button renders also should have the characteristic futuristic ui design[Image #8], here too [Image #9], actually every keyboard key display. This part needs to adjust to the new UI design too [Image #11]. Clicking in this section of the X button does not close the modal [Image #12], but should as its box indicates it. Please render the Flux logo head here instead of a drawn version[Image #13]. Selecting a different equipment piece should show a color coded change in the stats in the below area with the stats, so the player can make quick decisions [Image #14]
- 16:56 do #210
- 17:17 the billboard has a black background leading to the top left corner and bottom right corner showing black[Image #15]
- 18:00 this button is still not correctly clickable[Image #16], make the click area correctly match its visual extension and dont let the click get blocked by the modal div. continue the previous task. for the feedback labels like "Perfect" / "Crank" / "Tink" etc. use the old font we had in the previous version before the UI redesign, it looked more astetically pleasing. Maybe reuse the old font everywhere, as it was better than the chaos-machine one.
- 18:33 this button is still not correctly clickable[Image #16], make the click area correctly match its visual extension and dont let the click get blocked by the modal div. continue the previous task. for the feedback labels like "Perfect" / "Crank" / "Tink" etc. use the old font we had in the previous version before the UI redesign, it looked more astetically pleasing. Maybe reuse the old font everywhere, as it was better than the chaos-machine one. continue the billboard task. The player can hit enemies through this wall pillar mesh[Image #17], which looks buggy as the shots should collide with walls, making for some unrealistic hit behaviours, test it with chrome mcp to verify the bug that I mean, then fix it. Here the old dialog box is use and not the choas-machine one [Image #18], this notification badge/card is still the old design too [Image #19], fix it everywhere. check the full ui design please, all UI elements we have in the game, make it consistent like for chaos-arena.
- 18:42 like here I can shoot through that pillar[Image #20]
- 19:24 please also update the notification badges and dialog boxes of Vex, Pip and Atlas in the Intro.
- 19:45 Also update all the dialog boxes in the debriefings and other dialog boxes, make it consistent
- 20:02 Please improve the feet and legs placement during the loader mini-game animations and idle animation, currently it looks a bit weird[Image #21].
- 20:06 1.5 seconds should be enough for holding Space to skip the Intro or the debriefings.
- 20:29 resetting the progess does not work on CrazyGames and probably also not on other platforms, use the remote saves to update the progress on remote and make the reset work.
- 20:59 in the tutorial level at the point where your forced to heal with H, the H button has a drink icon in the bottom right corner, but it is cut-off by the current UI button design fix it for this button that is displayed in view.

## 2026-11-23

- 07:26 do #212 and #211
- 08:06 here are my picks for the boss attacks #211 boss stage 2 picks (keep current stage-2 pattern: yes)
  - Scrapyard Master: A Scrap Whirlwind
  - Blaze Master: A Fire Tornado
  - Frost Master: A Absolute Zero
  - Volt Master: A Short-Circuit Teleports
  - Gale Master: A Razor Cyclone
  - Magnet Master: A Scrap Storm
  - Drill Master: A Decoy Burrow
  - Tide Master: B Flood Rise
  - Neon Master: A Afterimage Dash
  - Rotor Master: A Carpet Bombing
  - Dr. Vex Mk-I – stage 2 (reactor hall): A Master’s Medley
  - Dr. Vex Mk-I – stage 3 (Core ring): A Core Sweep
- 08:57 there seems to be a bug with normal short click attacks, sometimes no bullet comes out and looks like a bug, try to reproduce it and find out why that could happen, I just saw it myself on the cheat bot and previously on my friend playtesting the game.
- 09:42 the games boss and player health bars are not also cut off at the top left and bottom right corner with the signature ledge, but that cuts off the first and last  health block, which looks bad now, adjust the first and last health block to make it look consistent with the health bar framing of the UI. I mean all healthbars, e.g. [Image #22] [Image #23] [Image #24]
- 11:14 do #──
- 11:14 do #216
- 11:18 do #215
- 12:04 continue
- 13:20 the boss doors vex shield switches between two states[Image #25], but the planes fight z-value and create a flicker on the transition, fix it. Also you created the cliff and draw bridge well in the tutorial level, but forgot the flux hologram teaching the wall jump upwards, place him on the left side of the room showing how to jump upwards to the draw bridge platform, the animations must look good and realistic, not just a flux hologram gliding upwards, it should look like a climb by jumping of the wall like Mega Man does it e.g. in MegaMan X . When I first entered the cliff room in the tutorial level, the first blue rotor drone got teleported or disappeared and another one spawned left of it, maybe just a lag, but please verify it with chrome mcp that its not a bug.
- 13:30 The scrapyard boss never used his new whirlwind attack, are you sure you wired them for all bosses correctly? Should he do that move instantly after getting below 50% hp, the second stage?
- 14:27 the jump button is stretched, fix it [Image #26].
- 14:34 now vex door shield/face looks very dark and not so exciting[Image #27].
- 17:03 continue
- 20:52 commit all of this in logical groups
- 21:56 resetting the game progress still dont work on the remote on CrazyGames QA stage, I have not tested playgama or wavedash yet. Please fix it for good, this makes a bad impression if it does not work at all. the reset should also replay the intro again and the player lands in the "click to Play" start menu before the intro after resetting the game progress.
- 22:11 on wavedash the resetting of the progress worked and put the player right into the intro starting again, just adjust it to the per intro screen. So it must be a CG remote issue resolving saves?
- 22:59 cant you just set a flag after wiping the save that progress was reset and on save hydration consider that flag before assuming to load the remote save into the local save data?
- 23:00 that flag needs to be removed of cause after a successful reset and hydration finished with the flag on, so that the flag does not stay in localStorage  which CG QA would flag as bad.

## 2026-11-24

- 20:36 this stomper is immortal and cannot be killed with the blaster weapon, how can that be?[Image #28]
- 21:21 commit both in logical groups. what does this button/badge do[Image #29]?
- 21:23 remove that clock, nobody will understand what its for and just be puzzled
- 21:24 I mean remove the UI icon
- 21:26 do #218
- 21:43 do #219
- 23:35 do #220

## 2026-11-25

- 06:51 do #221
- 09:02 that arena does not look great[Image #30], the reddish robot character looks shit and not mind-blowing at all, the robot clips into the mini-boss and is nothing like its described in #221. Do another pass to improve the quality, animation consistencies, arena room design and coolness, reddish robot character design and polish in his visuals, dont let him use a sword like "Zero" but a charged shot blaster cannon like Flux and copied special weapon shots like Flux, make him jump around between attacks or even let him fire while the hero is mid-air to look cooler.
- 09:44 login
- 09:44 that arena does not look great[Image #30], the reddish robot character looks shit and not mind-blowing at all, the robot clips into the mini-boss and is nothing like its described in #221. Do another pass to improve the quality, animation consistencies, arena room design and coolness, reddish robot character design and polish in his visuals, dont let him use a sword like "Zero" but a charged shot blaster cannon like Flux and copied special weapon shots like Flux, make him jump around between attacks or even let him fire while the hero is mid-air to look cooler.
- 12:11 on the lore ride at the start of the  blaze master level the enemies appear way too late, making it hard to kill anything as there is no time, make the enemies in this 2 lore rooms appear from the start when first entering the room.
- 14:53 create 30 second version of the cinematic trailer in portrait mode 720x1280.mp4 for youtube shorts.
- 15:03 the flame wave of the reddish hero fighting the mini-boss-challenge should be emitted from the blaster weapon, otherwise it looks like a bug, the fight itself looks good aside from it.
- 15:13 where is the entry to the hidden path on the blaze master level
- 15:24 the jumper dodge tutorial is a big suboptimal, the jumper first gets in reach for a jump and only then jumps to trigger the time freeze, but that is bad, since the player can shoot at the jumper before that and run away from the jumper. Better make the jumper jump directly to the player with a long jump and instantly as soon as it sees the player in the corridor. That should make this passage less buggy and trigger the dodge freeze and forced dodge button press more deterministically.
- 15:29 the jumper dodge tutorial is a big suboptimal, the jumper first gets in reach for a jump and only then jumps to trigger the time freeze, but that is bad, since the player can shoot at the jumper before that and run away from the jumper. Better make the jumper jump directly to the player with a long jump and instantly as soon as it sees the player in the corridor. That should make this passage less buggy and trigger the dodge freeze and forced dodge button press more deterministically. I was not seeing the wall kick area in the pressing hammer room to the hidden path, add a wall kick area on the other side too, here[Image #1] and put an energy capsule and a heal capsule on top of the platform, so the player can see it easily with a blue rotor drone up there too, that should be enough hints to go up there.
- 15:43 /btw is the shorts trailer done?
- 15:47 is the portrait shorts trailer done?
- 18:44 put a yellow arrow obove the blue rotor drone in the tutorial level across the cliff so the player knows what to do to open the draw bridge

## 2026-11-27

- 17:36 is adblock supported like in chaos arena or merge-idle-war? I mean, on CG no ad-block modal is allowed to show and the blocked ad needs to fail gracefully as CG is handling blocked ads itself.
- 19:50 login

## 2026-11-28

- 14:29 whats missing for a full IOS app Store release? push the current version on Testflight
- 15:28 i logged into app store connnect on brave
- 16:23 do the Age rating form for me, you know the game, it should be 13+ as no direct data is collected aside from the ad networks, find out which data they collect and fill it correctly in brave, remove china mainland. do the new screenshots in the right screenshots formats for App store, save them in  src/assets/promotion/app-store and upload to app store. choose the best scenes from the game, like 1 puzzle with a crate golem in attack mode, 1 platforming level with the hammers, 1 cart ride, 2 bosses (grand master bot and blaze master) and 1 screenshot of  the show fight in the tutorial level with a big guarddroid on the side that launches a ranged attack. update the privacy answers and update
    the privacy declarations in website-hyperg8 project, the leaderboard names are all generated and never take users names (except maybe on CG). I will play the Testflight version in the meantime. Ignore MATCH_GIT_BASIC_AUTHORIZATION exposure, its not an important secret. finish also the EU trader status and the China AI-content and accessibility forms please for me.
- 17:20 push the website repo and commit the screenshots. The Testflight app is not showing any ads, why is that? can we show the test console we used for chaos arena ad testing or is some thing else wrong here?
- 17:45 The build is done, the Test Suite is showing, test ads show for ironsource and google, so it seems to work, revert the test suite launch and we can go and submit the latest version without the Test Suite to App Store finally, in case all screenshots are updated.
- 17:51 go ahead and submit when build 6 is processed

## 2026-11-29

- 16:24 is there anything open for App Store, that I can do now?
- 16:28 allow

## 2026-11-30

- 19:21 the intro is a lag-fest for weak mobile devices, please do a very small
    and short performance probe during the cold-load to determine if an intro
    showing is even realistic, otherwise skip right to the onboarding
    tutorial.

## 2026-12-01

- 16:48 fix "setItem() frequency: Could you clarify when the Data module setItem() is called? It should be called at most once every 30 seconds, so it isn't too frequent." , do a save of the player progress every 30 seconds and upon killing a boss and upon exiting a level after the special weapon tutorial. Move the Interstitial ad to the beginning of entering a new level, so e.g. if the player selects the scrapyard level in the 3d lab, or the blaze master level in the 3d lab, load the level and before starting to play, show the interstitial ad instead of right after the result screen. Do "Esc used as a functional key: Please remove Esc from the functional keys, because it's already used to exit fullscreen.", instead keep the "P" for the pause menu on desktop and remove ESC for opening the pause menu as it is needed to exit fullscreen. Adress "Default scrollbar: Please don't use[Image #1] the default browser scrollbar. Use a scrollbar that matches the game's UI.", the game should have a fully styled scrollbar that matches the rest of the UI design.
- 17:47 remove the exit game button as we have removed the "ESC" button to open the pause menu and therefore the ESC now acts as the exit game button that closes fullscreen[Image #2]. Add CG Banner ads in armory screen [Image #3] and in the upgrade smithy screen and the chip upgrade screen, just like for the armory (check visually with headed chrome mcp whether it all fits well and make the size dynamic if needed). Several items dont fit well on the Iphone landscape version[Image #4], Make all elements ~20%-30% smaller, whatever is still well readable ob mobile, this includes shrinking the font-size and lowering paddings a bit, also always show the scroll bar if the content is cut off by scollable content size - these 3 buttons [Image #5] should fit into one row on mobile landscape mode. QA marked that the Shield button is overlapped by the tutorials level checklist on mobile landscape, find a solution please [Image #6], check all visuals related issue with headed chrome mcp  and verify its well positioned on multiple viewport sizes. Broken pop-up layout on iPad: On iPad, the layout of pop-ups such as the Store and Armory looks broken[Image #7].
- 18:09 did you leave some dev servers or pages open?
- 18:14 commit this in logical groups
- 18:15 create a changelog-full-release.md of the issues we fixed today so I can submit it with the next version to crazygames.
- 19:13 why is there no banner requested and not showing in full-release CG QA stage environment?[Image #8]. move that level badge above the banner, when the banner is shown[Image #9]. Forge also not showing the banner ad[Image #10], same for chip upgrade scene[Image #12]. this message has doubled borders from two cards/badges, fix it[Image #11].
- 19:15 for the crazygames build exclude the fr and zh voice overs, as Crazygames limits the upload to 1500 files.
- 19:51 add the new changes to changelog-full-release.md. there is still no banner in the chip upgrade view[Image #13], the armory showed a responsive banner,, forge also[Image #14].
- 19:52 nevermind, on second try the chip upgrade showed a responsive banner
- 19:56 the top right buttons on a tablet are now quite small and hard to click, increase these button sizes on tablets by ~40%[Image #15].
- 20:08 that long hall corridor in the tutorials secret path[Image #16] needs some kind of enemies, e.g. 2 hard hats and  2 crates for supplies pickup
- 20:15 /btw how do I open the cheat modal with level jumps
- 21:48 whats wrong with the App store release? check in brave, I logged in brave https://appstoreconnect.apple.com/apps
- 21:50 ask for permission to open your own brave tab with debug port open, it works trust me
- 21:51 I does work, other processes did it before on the same window, ask for permission to access remote control
- 21:52 request only once please and keep the connection open, so I dont have to give you mulitple times between tasks
- 21:53 draft me the notes text and submit it when we are ready. How do I best do the recording on my iphone air with showing the gameplay and testflight opening
- 23:33 video is uploaded: https://youtu.be/WuTvuhAGTI4 , leaderboard and ATT lines are correct, fill it in. fill the youtube link and submit the form so the Game submission can proceed.
- 23:35 fix the still open
- 23:37 yes, stop the bridge
- 23:39 rebuild the current game version for Testflight/app store and for Play Store and submit to Play Store after uploading the latest aab package
- 23:45 reopen the brave bridge so you can upload the aab when ready
- 23:46 update the latest closed test version.

## 2026-12-02

- 00:03 sorry, I forgot to raise the version, the new version 1.5.0 is to be rebuilt to Testflight and Play Store closed test track

## 2026-12-03

- 01:04 fix  FAIL  bundle purity: no other portal named  9 hit(s): assets/useCrazyGames.stub-B7KeLC7u.js (file name) → CrazyGames | assets/App-WvICk_Qz.js → CrazyGames: …","./LoaderMiniG
  ame-C_yonhIl.css","./useCrazyGames.stub-B7KeLC7u.js","./useGameMute-CFzN-V… | assets/boot-CTQO335K.js → CrazyGames: ….css","./useGameMute-CFzN-V3I.js","./useCrazyGames.stub-B7K
  eLC7u.js","./MissionHud-wJ9106C… | assets/CheatLayer-FEAMxwLS.js → CrazyGames: …LoaderMiniGame-BUHiZR1U.js";import"./useCrazyGames.stub-B7KeLC7u.js";import"./useGameMute-… | as
  sets/GameScene-B4edCNwp.js → CrazyGames: …e-CU2AC4aR.js";import{r as Ja}from"./useCraz
- 01:04 for the playgama build
- 15:31 The CG QA came back with more issues to fix for a full launch: The FModal ribbon is cut-off at the top edge[Image #1], same for all other FModal Menues/Popups[Image #3], prevent that from happening on all devices. the tutorial checklist badge now overlaps the key hint pills on the buttons in the top right, give it some proper margin to prevent that while checking all viewports: mobile, tablet, landscape, portrait for consitency[Image #2][Image #8]. This menu can be made smaller e.g. on desktop and tablets[Image #4], so a full banner can be displayed below the menues e.g. here[Image #5] (check in a chrome mcp headed browsers if the banner is actually fitting there on all viewports, also check validity for mobile landscape, check all viewports carefully to prevent another round of feedback regarding that). Cut-off section on iPad: A section is cut off on iPad [Image #6], auto adjust these tiles to always fit the Card, there is enough space, also the icons are not centered fully[Image #7] in that row. Joystick follows the finger: The joystick moves along with the player's finger while it's being dragged. It should stay locked at the first touch position.
- 19:10 if there is  enough space for a full banner below the level up perks select card, show a banner below the FModal at the bottom edge[Image #9] (calculate first, e.g. tablet and desktop should have enough space, I am sure, but it should evaluate dynamically based on available viewport space)
- 19:53 remove the "Bot" label and the bot activate labels/badges and all cheat message labels when entering cheats or activating labels, those debug infos should not show in production,  but only on localhost visible.
- 20:26 right during armory access pip can say: "your weapons fall behind the machines" and that dialog box never clears and worst of all overlaps the close button, a fresh player not knowing where to close that dialog will be soft-locked in that screen forever[Image #10]. Fix that, dont allow Pip to keep that dialog open forever, it should autoclose latest after 5 seconds.

## 2026-12-04

- 02:09 do #Analytics-1, update the text first to fit it to Mega Droid as its copied from Volt Ball
- 19:27 it seem weak devices are one of the biggest quitting reasons. Can we try to make weak device gameplay even more affordable by lowering the amount of painted pixels, e.g. a lot of mobile and tablet areas are covered by UI elements, we could reduce the size of the painted pixels to the area that is not overlapped by HUD UI elements and put the UI elements on a CSS background (good contrast in Mega Droid style, e.g. the blue background with square white lines like in the loading screen). Do you think this will increase the fps significantly? I mean it could save ~20% of pixels drawn
- 19:33 go ahead, measure it on a throttled weak phone. then do a feature flag implementation SMALLER_SCREEN_WEAK_DEVICES=true in .env of my reduced playfield canvas idea for weak phones with fill-bound devices and weak gpus. then messure the reduced playfield implementation against the same setup.
- 20:06 profile the CPU side and find what eats those frames, try to minimize draw calls and merge as much static meshes as possible to minimize draw calls and maximize fps.
- 20:07 cap the device pixel ratio to 2x on weak phones
- 20:07 like processor bound weak phones
- 22:12 completely remove the decors for weak touch devices and maybe even medium touch devices and weak gpu or processor bound desktop devices. If the fps is still below 15fps with these changes on weak devices, then turn off rendering the cartoon outlines. Rerun the tests with these change, so I can see this kind of  comparison again [Image #1]
- 22:16 check on a weak device on a headed browser if the removed decor isnt breaking the level geometry.
- 22:52 profile the per-frame overhead and cut it down.
- 22:54 disable obfuscator for all builds
- 23:51 turn off the always-running HUD effects on weak devices

## 2026-12-05

- 00:02 deploy to poki
- 01:41 this player has a non-sharp viewport at 60 fps, clearly the 2x for device-2-pixel ratio should only apply to weak devices and only if the fps drops below 15 fps[Image #2]. This went overboard I guess, fix it
- 01:47 this player has 1 fps for the beam in sequence, so clearly the loading screen is removed to early, then the fps raised to 9[Image #3]. All devices seem to have degraded sharpness now [Image #4] [Image #5], dont degrade the pixel-ratio if its equal or below 2.5x [Image #6], dont automatically degrade to 1x or 2x, only if the fps cant hold above 15 fps.
- 02:07 deploy to poki
- 13:04 do #Event-Analysis
- 13:36 implement all recommendations from the report. Make the intro skippable with any button press anywhere on the screen, instead just with a space press. Keep the first room0 of the tutorial level open, so the player sees a way out without shooting down the blue rotor drone. Add events to track how long the intro was seen and how many players land in each room of the tutorial level. Do the shortened Intro with Vex red signal sweeping over the city and feature flag it as VITE_APP_SHORTENED_INTRO=TRUE. Dont do "Cut the tutorial to about 3 minutes", leave the tutorial level as is for now (except for the no wall infront of door in room0). The first death is always free and the player get a revive with a "Free" badge instead of a first rewarded ad. No interstitial ad before entering Frost Masters level. Dont do "From the tutorial's end, go straight into Blaze with a "Next: Blaze" beam and one tap. Keep the hub tour for after Blaze.". Do "Vex's ship passes overhead", but the ship must be seeable from the players viewport when the player landed in the room0 and is dooing his forced charge shot on the first blue rotor drone. do "An ambush in room 0" with each machine killable with 1 shot, those are 3 small red rotor drones, move the charged shot tutorial to the next room in between the hardhat room with the show-off fight and the new room0, so the charged tutorial is not lost, show a helper text in the quest objective to use the charged shot by holding the shoot button instead of the "beat the scrapyard boss", adjust the objectives to the current rooms requirements. do "A weapon tease" and "Background life" (let a drone crash in the first 10 seconds in the players view, so the player sees, the background is alive), try to incorporate "A visible goal from the first room" from the new room1 with the charged shot, so that the new boss arena must be adjacent to the room1 in the level design.
- 16:06 the player characters cannon arm is not visible anymore after the intro [Image #7], also the aiming is broken, you have broken the aiming system and the player behaviour, revert that to the 2.0.2 version (analyse what you changed there)
- 16:09 that scrapyard arena does not match the real boss arena, adjust the windowed arena to the real scrapyard arena design and show off the scapyard bosses attacks [Image #8]
- 16:26 then why is the player shooting to the right when the crossair is in the middle, fix it, maybe the forced charge shot after the first beam in is what broke after moving the room0 to room1[Image #9].
- 16:29 check the gameplay yourself in chrome mcp please and compare with 2.0.2 version we had before.
- 16:46 the shortened intro skip button does not show the space key as a shortcut to skip the intro. make the scrapyard boss deal 30% less damage on mobile devices, as he is quite hard on mobile to beat with the harder controls. WHen your done, deploy to poki and commit and push
- 16:55 where did that button label go, wtf?[Image #10], fix and redeploy
- 16:59 the free label is black on black border, really bad contrast and nothing like the rest of the UI [Image #11].
- 17:09 deploy to poki when done

## 2026-12-07

- 15:37 The CG QA came back with some more fixes needed, especially regarding how the banner is shown, if a banner is overlapped by another menu e.g. the Supply Drop menu(openable with F in the 3d lab hub) or the pause menu, than it needs to "Banner on the result screen: There shouldn't be a banner on the result screen because players can navigate away quickly.
  Blurred banner: The banner shouldn't be blurred. If it's covered, please hide it rather than clear it. While it's hidden:
  Pause the refresh timer, so it doesn't refresh in the background
  Continue the timer when the banner is visible again. here banner is blurred by the pause menu, but the same can happen for the Supply Drop Modal[Image #12]. Dont show a second banner in the Supply Drop Modal if there is already a banner showing in the e.g. Armory view, so if any other banner is already showing, dont show a banner in the Supply Drop Modal ([Image #13]). Remove the Result screen Banner as it can be navigated away from.
- 15:43 during the mission debriefing it does not show the space shortcut key icon for the skip button, all skip buttons should look the same as all should skip a cutscene with Space (only show space shortcut icon on desktop)
- 15:48 The player does not know how close he is to the level end goal, the boss room, show a small progress track that shows miniature Flux model that moves to the right the closer the player is to the boss and at "100%" the 2d version icon of the boss model is shown, so that the player always knows how far he is from finishing the map and does not quit too early. Put this level progress track slightly below the compass track and make it thin and minimalistic [Image #14], take inspiration from the __p/volt-ball level progress track but without a frame or anything, keep it simple and adjust to this projects UI design.
- 23:05 do #Event-Analysis
- 23:06 instead of cutting content, lets add small hooks and improve the early level attractiveness of the tutorial level to keep more players for 3+ mins and get them to the first boss fight.

## 2026-12-08

- 16:42 reduce the amount of temp special weapon uses to 5 shots, so its really a short term usage thing. move the first flame wave capsule from the room0 to room1 in tutorial level, in room 0 its a bit too overwhelming.
- 16:49 do P1-P3 from file:///C:/Users/konst/Documents/__p/mega-droid/reports/event-analysis-2.1.2.html. Make the lesson doors latest after 15 seconds in the room, so the player is not forced to do any tutorial if he does wish to or doesnt understand it (try to open in while the player is facing the exit door direction in the tutorial rooms, so he sees the opening doors and update the guidance system with the chevrons, so the player is not stuck in this room he cannot clear.). if the player looses hp too fast in the Blaze Master level, lower the damage received on Flux by 50%, gradually, e.g. if player is below 75% he looses 33% less hp from attacks or falling into the pit, if the is below 50% he looses 50% less. If the player died to the Blaze Core Master and revived within the boss arena, the boss only deals 40% of its original damage, so the player has a higher chance of killing the boss from there.
- 17:34 commit and deploy to poki
- 18:21 read the docs for the kongregate platform, I would like to add it to the platforms we support and upload Mega Droid as a testing game to see if Kongregate can provide substantial income. Please research the correct docs for integration of a sdk e.g. analytics and gameplay start, so we do a good first impression on first game upload to https://www.kongregate.com/en/developer
- 18:22 build a new .env.kongregate and build a build script in package.json for kongregate
- 18:47 continue

## 2026-12-09

- 19:07 yes add the sign-in box for the kongregate build

## 2026-12-10

- 12:35 Remove the CG banner on the Pips Supply Drop modal.

## 2026-12-12

- 16:00 I want you to do #Event-Analysis, but focus on the small things that keep more players engaged for longer in the first 3 minutes, propose interesting environmental hooks that would make the tutorial level less boring, think outside the box, study the platform/fps best-practices of game design to achieve that, In the end I need 10 high-value suggestions to go on further to get closer to the 8 minute goal we target.
- 17:17 implement the block freeze fix, Scrapper stalking and reward waves. remove the "Retreat" button in the first boss fight, instead auto-use the healing-capsule/heal-pack when the player drops below 20% or when he would die from the next attack and if the player is out of healing-packs, revive the player once with a monolog from Atlas: "Don't you die me there!" and "You get one more chance, I used a heal pack for you!", do all the voice-over work for Atlas. Remove the forced lightbox freeze block tutorial, it seems to interrupt and annoy players more than it helps, let the player find out perfect blocks themselves, instead move the hologram and the shielded guard droid perfect block tutorial to a new room accessable from the 2nd room in the tutorial level, the player needs to explicitly run into the tutorial room (shows a perfect block animation on a wall screen and therefore telling the player this is a tutorial, write in a font below the animation "Perfect block", this must be an optional door clearly visible in the same room where the perfect block shielded guard droid was before, probably to the right of the guard droid as behind the guard droid is the path forward. Make the tutorial room door stand out and clearly show its an optional tutorial teaching room), in the room after the first shielded guard droid where currently is a big guard droid, it feels like a slightly to big challenge at this point in time, so move this big guard droid to the cliff room in the tutorial level and place 2 violett ranged scap burst shot rotor drones in the room where the big guard droid was, so the player is experiencing something new (violett rotor drones try to stay at a distance to the player and shoot from a distance preferably. place the new violett rotor drone in some of the other core master levels where it fits, e.g. in the blaze master - tide master levels). In the golem crate room, if  the golem crate falls below 30% hp, spawn 1 violett rotor drone ~10 meters above the golem crate and let it sink down until it is on its normal hover height and start shooting the player then. In the cliff room off the tutorial room, add an alternative hard hat enemy on the starting cliff side, so the player is inclined to kill it and upon killing the draw bridge also activates to open the path to the boss. remove the time-freeze and lightbox on the jumpers slide tutorial room, better show it in the hologram in the level (make the holograms better recognizable, which units are exactly interacting and show the keys/buttons pressed by the holograms above their heads.). give the first level up after killing the first hard hat, the second level up should come right before the first boss if the player killed everything along the way in the tutorial level (excluding optional perfect block room enemy, also remove that perfect block enemies invicibility and make him 3x more hp instead). Do #1 and #2 and #4 and #5 and #8 and #9 of "4. Ten high-value suggestions", do also "5. Before the next Fit test"
- 17:27 continue
- 19:39 move the blaze master challenge room entry into the room with the 8 blue rotor drones, so the player can experience a challenge boss earlier and not drop off too early. then commit this and deploy to poki. the cliff halls shutter should be opened after any of the hardhat or the blue rotor drone dies.
- 21:01 hitting the charged shot blue rotor drone
  [Image #1] in the tutorial level does now show the "Tink" and "Too Weak" labels anymore that we had before and were a good player feedback. also instead of the weak shots disappearing in the air, let the small bullets bounce off  the blue rotor drone  and fly to the side to indicate the shot is too weak (do the same for other guarded units like the shielded guard droid or the hardhat that covers himself with his hat and gets higher defense.). Please readd the scapyard crane in that rooms of the tutorial level and let this charged shot crate[Image #2] drop earlier upon entering the room from the crane, that was very atmospheric for the scapyard level and should stay. also all other rooms where it was before todays changes, they were probably removed in favor of the spy drone, but the player can shoot the spy drone even if the crane exists, just prevent the spy drones to clip into the crane constructions. Also let the cranes drop supply crates with health capsules more often in the tutorial level. this animated shield[Image #3] looks very low-effort, improve the visual quality to the current games design and make the enemy shooting more like a shielded guard droid and the player executing the perfect block like the flux character model(maybe using the loader-mini-game 2d designs is enough, but also improve the rest of that animated board, also the shield is looking nothing like Flux's shader shield). in the jumper's slide lesson room the door behind me closed after the jumper jumped past me[Image #4], making it impossible to get back and killing the jumper, make the previous rooms gate door only close in the tutorial level after the current rooms objective is cleared or all enemies here are killed. the old tutorial room with the 2 red rotor drones[Image #5], after the chest room is boring after we have introduced the spy drones and the violett drones, lets improve that room with 1 red, 1 violett, 1 blue and 1 greenish construction drones(that repair/reconstruct falled rotor drones every 3 seconds by flying to the dying points and rebuilding the dead drone, therefore the player should take out the green drone first, spread these reconstruction drones in some other levels where red drones are spawned and never spawn more than 1 green drone in any room, so it's just a rarer find than other drones), in this room the rotor drones are all champion level(champion health frame, silver) and therefore have 50% more hp than then usual rotor drones of the same level. In the hidden path of the blaze master level there are the 20 weak enemies, but they red rotor drones look like normal rotor drones, make them 40% smaller as right now to indicate they are as weak as they are.
- 22:33 continue with the Still to do and unfinished work
- 23:07 yes deploy to poki
- 23:09 the supply-drop should drop the crates itself, those contain the heal and energy capsules when destroyed. check all broken tests if they are actually needed and covering a real mechanic still in use.
- 23:31 yes commit and deploy 2.2.3 to poki
- 23:47 why is there a weird yellow line on the right edge of the loader-mini-game area[Image #6]. while the bot is playing release the  players mouse screenlock and dont show the helper screen to ask the player to click into the window, the window focus should still be kept inside the game even if the bot is playing and the player exited pointerlock with "ESC" or "P". make all "small" red rotor drones small, like ~50% smaller than the normal design, not just in the hidden path in blaze masters level. [Image #7] the shielded guarddroids shield is totally misplaced, please verify with a headless browser that the shield is actually placed correctly visually and looks like a realistic shielded guarddroid. This animated shield crest[Image #8] is clipping into the wall pipe, mov the shield closer out, so it is not clipped by anything. the door behind me still closes as soon as I pass through, but the jumper got locked out again of the room[Image #9], fix that please, I cant go back to open the door and the jumper is not defeatable if I ran past it or just slided forward, stop closing door right after entering the room, only do that for challenge and boss doors. in the tutorial room limit the temp special weapon shots to 3 so it actually is quite rare, otherwise its a bit too easy to spam the scrapyard boss with the 5 ice shots.

## 2026-12-13

- 00:12 the bot view still shows the click into the window to get pointerlock mouse icon[Image #10].
- 00:18 for the [Image #11] shield animation also show the shift key as alternative on desktop for blocking an attack (especially important for mouse-less laptops like school chromebooks, a an alternative "E" keyboard key to shoot the normal shot or charged shot by holding "E" (WASD layout, adjust for others) and display it above the holograms head and everywhere where the left mouse button click icon is shows (except the pointerlock icon), so that school players that probably dont use a traditional mouse, but only a track-pad, can play the game comfortably too[Image #12] and do the same for the "Shift" key for blocking on desktop and show the keyboard shortcut along the right mouse button icon helpers everywhere and update the controls instructions modal for that [Image #13]).
- 00:21 vex ship attacks the player in the tutorial room with the 2 violett rotor drones, but there is no sound feedback, use Vexs laugther VO or cut the laughter from one of his VO recordings and play it there, also the Vex ship should stay in the sky a bit longer so that the player can notice it after clearing the room of enemies (up to 10 seconds or until the player sees the ship in the skys in its viewport) and then after 3 seconds it flies away like right now.
- 03:25 continue
- 04:27 [Image #14] the vex ship in the tutorial level has some weird red stray orb, make vex ship more detailed and way more dangerous looking, since it hovers for so long and is very visible, make it very detailed (up to 10k polys is fine, make the ship look fantastic and worthy of the endboss vex), also the ship should project and hologram of the endboss vex 3d model(the flying sourcer) below its ship as a mocking of the player. Then after finishing these tasks commit and deploy to poki
- 04:27 the vex hologram should be dark reddish
- 05:14 I just saw the first player entering the first tutorial room with the beam and running straight towards the door, he didnt see any enemies in his path, but the door did not open, he had to turn around to see any enemies, so please spawn the first 3 red rotor drones in the viewport of the player, so he is not having to puzzle why the door is not opening. the spy drones should also be early detectable.
- 05:17 deploy to poki when done.

## 2026-12-14

- 04:59 do #Event-Analysis and give non-intrusive changes to the first 3 minutes of gameplay to hold players longer and convert more players into 5+min players who at least beat the scapyard boss, dont shorten levels or walk paths as they do generate playtime, better make interesting hook moments to get players attention and keep him invested in the game, especially for players with short concentration time-spans.
- 05:01 after that run #playtest-flaws when this sessions tasks are all done
- 16:31 there seems to be a bug in how the damage for the ultra-charge(the violett charged attack version) is calculated, I noticed that in New Game Plus, e.g. entering a boss fight with a fully charged ultra-charge shot, right after the boss is not invicible anymore when the boss introduction banner dropped, I released the ultra-charge and did like 300 or so damage, even though my perfect yellowish charged shot did like 3000+ damage at that point and later in the boss fight. Please investigate why that would happen. Also the ultra-charge seems to not have a perfect release spot like the yellowish normal perfect charge shot.
- 16:48 all the charged shot targets in the tutorial level that currently are only defeatable with a charged shot should also be killable with a quick shot release(but those units take way less damage from those normal shots compared to charged shots, e.g. if a drone is killed by one perfect charge shot, than it needs 15-20 normal shots to get killed by impatient players). Fix "Spy cams can steal the lock-on". In the chest lesson room in the tutorial level, after opening the chest, spawn 1 violett and 2 reconstruction rotor drones(green ones), but they dont prevent player from exiting the room forward, spawn the violett drone near the exit door and the green drones left of the chest. do the "Fixes I'd make", the late violett release should not surpass the perfect release violett shot, but be stronger than a perfect yellow shot, as the player charged longer. make the boss be hittable after 2 seconds, instead of 2.4 (after boss entry and boss banner). From "4. What was changed" in file:///C:/Users/konst/Documents/__p/mega-droid/reports/event-analysis-2.3.1.html do 1, 2, 3 and 5 (only in tutorial level)
- 17:00 continue.
- 17:37 remove the hologram in the gel corridor in the tutorial level, it overexplains the simple H button press. reduce wall cannons damage in the Blaze Masters level by 30%. Do 1-5 from "2. Flaws, ranked" from file:///C:/Users/konst/Documents/__p/mega-droid/reports/playtest-flaws-2.3.1.html, also fix "Tablet: the Repair Gel button sits on the left edge, ~420 px above the joystick; the gel lesson's hand pulses mid-screen instead of on the button. The Flame Wave lesson (hand on the real button) is the model." and "Boss shield phases hard to read (2 of the tablet's 3 boss downs, the phone's 2): a shimmer and "Shots bounce! Dodge"." and "B beams out in the tutorial but not in Blaze." and "The first door shows "Finish the Tutorial first" with a crossed hand while the player is already in it."
- 18:27 the enemies during the blaze masters level cart ride are too tanky for the amount of time you have to shoot at them, reduce the hp off all the red rotor drones and wall cannons along the cart ride uphill and downhill by 50%, so at least half of them are killable and that is achievable, right now its too frustrating. those object 3d model design is garbadge[Image #15], improve the model to look more realistically. its also not Pip saying "they're next door!" but Atlas, as only Atlas follows the player along the missions and Pip stays in the lab only. Please do the Atlas recordings
- 22:58 One playtester video showed the player killing all 3 red drones in the first room he landed in[Image #16], but the door did not open and there was no yellow chevron guidance through the door to the next room, The player also had no chance of shooting down the spy cam as he never looked back into the room and the spy camera was hugging a wall behind the player(this is frustrating as the player has no chance to see the spy-camera), fix all of this. verify the tutorial level is finishable with a playtester with chrome mcp.

## 2026-12-15

- 02:32 remove the bonus scout drones appearing after 14s of quiet, the player should better be navigated to the next room instead with the chevrons appearing and maybe Atlas saying: "Let's go on!" after 8s of standing around without any enemy or puzzle in sight (queue this VO and record the new lines in all languages). The black spy-drones are hardly spotted by any player and therefore fail their peak and hook aspect, maybe let them fly a bit lower and give them a slowly reddish blinking camera lense flare, so they better stand out in the room and take the players attention, (design it well, so players actually try to interact with it and spend average playtime on it, if the room has a corridor like in room0 let the spy drone fly in there and stay there for 5 seconds, so a player spots it more easily on the way forward in the level, otherwise let it hover for 5 seconds over the door ledge from time to time). The shield crest on the wall with the explanation of the perfect block actually does grab the players attention and lead to the player trying out the shield himself, place such animated shields for all lesson rooms with the same level of polish and detail in the animation and 2d model design on the lesson shield, so the players learn the charged shot, the slide dodge and the wall-kick climb and the special weapon usage(post boss room, only needed for tutorial level post boss room) faster. it seems the wall-cannons are not blockable with the shield, at the very least the damage should by strongly reduced, even if its indirect fire. the robo dog that starts to follow you in the tutorial level is really weird, it always disappears below your feet and you really have to run away from it to take a glance at it, I think it does not serve the right purpose that ways, better make it stay on the right or left side in front of the players viewport, after it runs to the player and not disappear suddenly. Improve the robot dog 3d model to make it look more cute. why does the blue rotor drone attack in the 4 rotor drone room after the jump tutorial room? Blue rotor drones never attack, they are used as shoot dummies across the whole game. The supply drop crates on the scrapyard crane appear out of nowhere, bad design if the player experience the crate pop-in out of nowhere, therefore dont respawn the supply drop crate once one is dropped (only boss room crane picks up a crate from behind the walls and drops them in the boss room). the chest in the cliff room of the tutorial level is wrongly rotated and opens towards the wall. the blue rotor drones in the post-boss-room should also not attack, they are shooting dummies and would not differentiate from red rotor drones otherwise, green drones also never attack but only reconstruct fallen rotor drones in a big radius nearby by flying to the fallen drone and repairing it(repairing seems to work already). The player lands in an empty room0 in the tutorial level, this feels unsatisfying, let the 3 small red rotor drones spawn faster right after the player has control of the character.
- 04:49 the robot dog is now constantly in the players viewport, that is annoying, only make the dog stay in the players viewport the first time it comes to the player, after they it follow the player and only is visible if the player turns around to see where the robot dog is, the robot dog should not try to stay in the player viewport all the time.

## 2026-12-16

- 01:31 these bolders look so broken[Image #1], this is sooo low effort and im ashamed to ship this.
- 03:15 yes, move the golem and brute rocks too.
- 04:00 Please check todays playtests (16. Dec.), especially those with < 3 minutes playtime and analyze why players are quitting at https://app.poki.dev/hyperg8/games/9b504ac8-a798-4111-b0e5-a7c569fcec46/playtests, create a detailed structured browser report and open in brave when your done.
- 04:21 fix the measure labels first. add a stronger highlight (short yet strong aura glow and grow effect that is hard to miss in case the player does not move within the first 5 seconds of getting control of the Flux) of the WASD keys and the left virtual joystick for touch devices in the first 10 seconds or until the player has actually used the joystick or WASD keys
- 15:43 why is there a split in the magenta road, i mean the triangles are not perfectly aligned[Image #2], in general why do these timed bridges look so cheap and low-effort, please improve them, also on other levels where such mechanics are used.
- 17:43 the task objective [Image #3] is quiet redundant on avery level past the tutorial level , by the time the player killed the scrapyard boss he knows that the goal is to kill bosses at the arena, but the objective card/badge still mentions "Reach the arena, defeat..." , remove the "Reach the arena" part  from the objective badge for all levels Blaze Master and later.
- 18:38 do #223, fix "Broken analytics: lesson and dwell rows are all rejected" and "Shorten the idle nudge on the start pad to about 3 s." "Put a reward in the first doorway (a heal capsule visible from the starting beam in pad) to pull the first walk" and "Desktop with no keys: if the mouse moves but no key has been pressed 4 s after control, show the WASD keycaps big in the middle, in the player's own layout letters and in the player's language." and "Repro the camera-in-helmet by pausing during the beam-in on a 4× CPU-throttled phone, and clamp the camera to its first-person spot whenever gameplay stops." from file:///C:/Users/konst/Documents/__p/mega-droid/reports/playtest-quits-2.5.1.html
- 19:27 load that shader before the Loading screen disappears. shrink the vex ship by 10%.
- 20:33 yes split the room build into smaller slices to reduce freezes
- 21:01 no keep it like that
- 21:01 how to I search prompt history?
- 21:04 harvest the trained bot that plays this game and how the bot is activated/toggled and how its not visible to the watching user into a trained-bot user level skill that is only invocable and not usually read into the memory. In the end I want to invoke the skill to train a bot to play merge legions correctly as if it was a normal player.
- 21:52 the player can completely clip into the  crashed down ufo[Image #4] [Image #5] that drops the fire special weapon, why does it have no collision? what is this black thing[Image #6] in the tutorial level? Nothing poses any threat or does any damage to Flux in the tutorial level(we nerfed the enemies so hard to prevent the player from dying, that everything is a cake walk, lets make the normal enemies, the non-small versions do at a very minimum 1 bar of health[Image #7] damage, so the player actually have to care for his health in the tutorial level, instead of dying and showing a death modal in the tutorial level, Atlas appears in Fluxs Viewport and revives him, only in the tutorial level). The dog is hopping, but its legs are not moving while it runs away, please improve that, otherwise players quit due to this low-effort work[Image #8], make this robot dog model into a robot dog body mounted onto a tank chassie with chains on steel wheels design, so we only have to move the chains and let that robot dog drive instead of walking, it looks more interesting too[Image #9]. currently there are now in every room some 3 small red drones appearing, that gets annoying, only spawn the  3 small red drones in the room0(beam in room) from vex ship, in room1 only spawn 1, the rest of the tutorial level doesnt spawn these 3 small robot drones anymore(otherwise its super repetitive and a reason to quit). In the room with the chest tutorial place a free repair gel pack for pickup along the path to the next room, to help the player that is struggeling with damage (can go to 3 max packs after the pickup).
- 22:26 keep the damage levels, only the big guard droid and the chest golem and the shielded guard droid can do 2 segments per hit, the shielded guard droid does 1 segment per bullet. ignore the bonus wave decision, the "Double!" labels are irrelevant for the player hookiness. do #224
- 23:22 if the player is not clicking during the loading-bar mini-game for more than 3 seconds, Flux starts charging and killing enemies itself, on clicks the 3 second timeout is reset. The scrapyard boss cameo looks good mostly, only when he jumps away, he should not disappear midair, but go down in the next room (room4, so he is hidden by the walls before he disappears, just for immersion), also he should not spawn when the player enters, but be there like the shielded guard droid when the player enters, only he starts hitting the crates as soon as the player is in the room, also the supply crates should drop 1 power and 1 health capsules along with 40 bolts.

## 2026-12-17

- 16:07 do #Event-Analysis, the games median fps has deteriorated to a level that probably makes a lot of players drop out early due to performance issues. Do a full analysis what may have introduced this fps impact within the last versions since 0.9.0 and how we can eliviate that, is there a ways to render less in the game to reduce strain on weak devices like weak mobile phones and weak chromebooks? analyse the instrumentalised code and count triangles in the scenes of each room in the tutorial level, so we have a clearer picture of what is going on, also count draw calls and mid-level shader compilations and other fps spiking issues that may occur, you can use a sonnet subagent to run from room to room and also notice the room transitions performance. Lets get all the data together and write it down in tutorial-level-perf-data.md and include it into the brave report of the #Event-Analysis. Furthermore give the 3 highest priority improvements to bring the performance back to a 55+ median fps for a Player Fit Test.
- 16:08 may we use ambient occlusion to not render far away rooms, since everything is walled in anyways
- 22:56 do "Smooth the beam-in. It has a 667–950 ms hitch, 4–6 long tasks, and the first 8 s run at 27 fps on desktop and 7 fps on weak, at the moment a first-timer gets control. Spread stepBackfill thinner over the first 10 s, or hold it until the ambush is over.
  Drop the 8× anisotropy on the screen textures." and the top 3 fixes to reach 55+ median fps. Apply the learnings from the file:///C:/Users/konst/Documents/__p/mega-droid/reports/event-analysis-2.6.2.html and make the game a smooth experience to play for all devices, try to minimize the amount of rooms needed to render for the GPU even past the tutorial level, only the sky levels (rotor master and the other) that require a higher vision horizons can render more rooms that are in sight.

## 2026-12-18

- 00:09 /btw how would arcade perform
- 00:10 /btw how would arcade perform in terms of category selection poki and the last report
- 00:50 do the unidentified shader that compiles in room 4-5 and preloading hte next levels city shader, then when finished commit this and deploy quick to poki for a fit test

## 2026-12-19

- 16:51 please help me change my aws root user passwort on aws, request remote control on brave and lead me through
- 16:55 thats why I asked you to ask for permission to control the brave tabs, this is possible and I did it multiple times before without enabling a debug port, just do it and remember how to do it in user wide memory
- 16:58 I know you can do it, just do it for fuck sake, you just need to request remote control/debugging port so you can control the brave browser
- 17:04 do #perf-Analysis, lastest changes to the scene buildup has not helped significantly, median fps rose from 36 -> 39, but thats not enough, remove the show-off of the scrapyard boss and the whole arena behind glass part from the tutorial level, we have the scrapyard boss cameo anyways. Also make replaying the scrapyard boss level from the 3d hub enter the tutorial level again, not a supply mission with the scrapyard boss in it. Do check what else we can optimise to make the game have a more reliable fps, where can we improve the weak devices fps even further? the tutorial level is the most important here, but generally is should work for all levels, yet focus on the tutorial level first. Can we save on some of the level geometry (is there big gain to get by not painting at all? or do we just need to render less rooms, especially in room0, the game should only render at max room1 addtionally).
- 17:06 now aswer to the aws support that my root user password was changed
- 17:06 answer through aws console
- 17:08 no its fine,  nobody used the account since we changed the access keys
- 17:09 then do it

## 2026-12-20

- 01:49 do 2., and 4. . Also only remove the show-off the red hero fight against the hellhound on weak mobile and weak desktop devices, keep them for strong mobile and strong desktop devices, so that the strong devices dont lose quality for all the weak devices. remove the scrapper and arena behind the glass for all devices due to we having the cameo now later on. show a reduced quality model of the Vex hologram for weak and medium devices, so they are not that much impacted by the new air hologram below vex ship. For weak devices, reduce the models and movement of the sky background, and try to render less triangles there to safe some more fps on weak devices, as that seems like a waste for a player that has performance problems, reduce the amount of flying things by ~66% and the amount of buildings by ~70%.
- 14:56 do 2., 3., and 4. for weak devices. then commit and deploy quick to Poki
- 16:57 analyse the playtest videos of 2.6.4 at https://app.poki.dev/hyperg8/games/9b504ac8-a798-4111-b0e5-a7c569fcec46/playtests, why do they leave the game so early
- 17:38 open the report in brave please
- 18:02 the animated lesson boards should only play the animation if the player is in the same room and facing the board(has the board in its viewport, otherwise pause the animation and the rerendering of the boards ui on all devices). draw the animated screen boards at lesser resolutions for medium and weak devices, e.g. at 512x320 px instead of 1024 × 640 and animate at 6 times a second instead of 12 times a second for strong devices. if the player is not pressing left right keys (and especially the keyboard layouts A and D keys within 30 seconds(while pressing shoot or W button for forward movement), show the WASD keys adjusted to keyboard layout again on the screen like in the room0 of the tutorial level). Do "P1Lesson screens on weak devices without live uploads. Bake each loop once into a handful of frames (an atlas the screen steps through by UV), or show one still frame on the weak tier; at least drop the mipmaps on these textures. Measure on the throttled weak profile against the current build.
  P1The landing freeze on Mali-G52. 0–5 fps for ~4 s right after the beam-in: find what compiles or uploads there on a weak device.
  P2No up-arrow on the hidden tower in the tutorial, so it stops promising a climb nobody has been taught. The secret stays for whoever tries a slide at the wall.
  P2Losing the mouse lock shows a large "click to continue" over the game instead of the full pause menu, and the menu opens only on a second Escape.
  P2A bolder movement prompt on desktop when the camera turns but Flux does not walk: the WASD keycaps big and central, not only after 3 s." from file:///C:/Users/konst/Documents/__p/mega-droid/reports/playtest-quits-2.6.4.html
- 19:15 in the cliff room in the tutorial level, make the one side that has no Flux hologram teaching the wall kick a short ladder, so a failing player can take the other side. If the player has killed all enemies in the room, the blue rotor drone, the hardhat, the big guard droid -> then unfold a 3rd bridge in the center of the cliff that does not need the wall kick to get up on the elevated platforms.
- 19:50 commit and deploy quick to Poki. then create a youtube shorts version of the trailer v2 with max 30 seconds playtime (cut out or strip down boring movement sections and shorten fight scenes) in 9:16 format.
- 20:17 please upload the new short video to https://www.tiktok.com/tiktokstudio/upload?from=creator_center&tab=video and https://studio.youtube.com/channel/UCHwJCJfgB7AnyMiz15uisXg/videos/short?filter=%5B%5D&sort=%7B%22columnType%22%3A%22date%22%2C%22sortOrder%22%3A%22DESCENDING%22%7D and https://www.instagram.com/ as shorts, ask for 9222 permission to control my logged in brave windows(you can open new ones), fill in the perfect combination of description and all hashtags (try through as many as possible to absolutely maximize the reach of the game and the amount of search finds and the amount of natural impressions of the videos), add dominantly on the first line of the description: "Play here: https://www.crazygames.com/game/mega-droid-afu", so that all players are directed to the released game on crazygames. Add a "play on Crazygames" from second 5 till the end on the bottom with high contrast so players search for Mega droid on Crazygames(render a seperate short video with the call to action label as launch-trailer-short-crazygames_720x1280.mp4). After the successful posts, create a repeatable package.json script and harvest the full process into trailer-shorts-release user skill for claude.
- 20:41 isnt the tiktok upload finished?[Image #1]
- 20:45 dont you think there should be more hashtags? e.g. Megaman, MegamanX, RocketMan and others related to browser gaming, robots, toon look, rpg, action-rpg, platformer etc, basicly everything we know about the game from description, game content and inspiration references.
- 21:22 commit the shorts release tooling. also go through all the instagram users and first of all follow all gaming related private person accounts, then those that are in software development, then those that have any kind of reference to mobile or browser gaming or Megaman in their profile, then follow up with others (that are not companies or product accounts), the goal is to extend the reach of the instagram account by following persons and hopefully get follows back.
- 21:52 yes, do the shortlist and profile setup.
- 22:58 Several players chase Vex ship now as soon as they get controls and dont see the 3 small red rotor drones spawning, better let Vex ship fly a little bit to the right, then directly over the room1, so that the player is not chasing it, and let the vex ship start flying away 2 seconds later after the rotor drones have reached the room0 for Flux to shoot down, The goal badges should say, destroy the enemies in this room. also reduce from 3 to 2 small red rotor drones in room0 of the tutorial level. The robot dog is clipping into the first door and make it look like a visual bug, let it wait a bit further away from the door and only start leading the player as soon as the player has shot down the 2 red rotor drones, its enought to kill one red rotor drone to open the path to the room1 and update the objective badge the the task in each room, whenever the player enters the room, so the player always knows what to do.
- 23:46 commit and deploy quick to Poki

## 2026-12-21

- 03:28 /rename mega-droid-main
- 03:29 /color green
- 03:32 the last Player Fit Test yielded [Image #1] 55% engagement and 47 median fps, thats better than before, but I assume a lot of players still struggle with fps and drop out of the game due to the lags, is it possible that the lesson screens are calculated no matter if the camera can see them? what else could be taking so much fps away? I know the game was at median fps at 60 in one Player fit test, so there must be something added that clearly is draining fps heavily[Image #2] since 1.1.0 version. find it out and write it to perf-opimizations.md and open a structured browser report in brave.
- 03:33 also compare the fps on the 1.1.0 build on a 4x throttled rasterizer device and intrumentalise both builds to find out code execution slippage
- 03:57 /btw how long until the matrix is done?
- 04:33 do P1-P3 only: "P1 HUD layout event-driven everywhere. Expected −1 to −2.5 ms/frame at 4×.
  P1 Level-progress search per room change. Expected −0.7 to −1.3 ms/frame and no 9 ms spikes.
  P2 Backfill gating (hops after the hold, smaller slices on weak devices, paused in fights). Expected fewer long tasks in the first minute.
  P2 AI rate limits on the medium tier. Expected −0.5 ms/frame in fights.
  P3 Small caches. Expected −0.3 ms/frame."
- 04:38 /btw whats the estimated time left?
- 05:12 would draw call optimizations per room improve fps on weak devices e.g. by merging all static meshes in a room during quiet moments in the game? Can we not render most of the Flux body after the beam in is complete and only render the meshs arm cannon + arm and during the hit animation and during extraction beam out event? (this must never lead to invisible flux during animated states or beam in and beam out events), or is that mesh not rendered already? I think it is as its connected/merged to the cannon arm.
- 05:27 the sky city also does not need to render the full mesh, only the side of the mesh that is oriented towards the player, that might save another 40%-45% of all triangles on the sky city meshes, no? yes do cut the amount of sky city buildings and flying cars and transporters and drones in the air by 70% for weak devices in fully walled in level like level 1-4 also cut off the lower part  triangles that are blocked by the walls. Merge all static sky line into one draw call if its performant and saves time and fps. for medium devices reduce the sky city buildings by 40% and the air traffic meshes by 40% too. experiment with a baked sky city background image on the skybox and check if it deteriorates the visual quality a lot and show me multiple screenshots of real 3d sky city vs background baked one.
- 05:45 /btw whats the estimated time left?
- 06:40 do the per-room prop and door merging. dont do fill pixels below native resolution.
- 07:12 /btw whats the estimated time left?
- 07:13 commit and deploy quick to Poki
- 07:16 /btw whats the estimated time left?
- 07:19 no need to deploy to Poki anymore
- 16:54 do #225...227
- 18:11 [Image #1] the leaderboard button is not previewing the players leaderboard position like the leaderboard-badge skill does it, see Merge Legion for reference, it should show the #X /XXX position of the player and the leaderboard badge should be a bit more fancy to stand out as a leaderboard ranking. if the weak device has more than 35fps for 5+ seconds, do not hide the toon look outlines, as it gives the game a nice look and should not deteriorate the fps too much. Make the robot dog in the tutorial level walk ahead further like 8-10 meters instead of staying closeby to Flux, so that it looks like the dog leads the player, also the dog never walks backwards, only towards the next objective. there is a bit too much rotor drone repitition in the tutorial room from the hidden path entrance room over the chest tutorial room and the following 4 color rotor drone room, therefore replace the rotor drones in the hidden path entrance room (where Vex ship reappears in the sky) with 1 squishy new melee robot design that jumps at the player to get in melee range and than starts slashing with his laser saber (can be parried with a perfect block(stunning enemy) and blocked for only 20% of original damage). This melee robot should look like a black version of Flux and also appears in the Frost Master level in the ice pillar room and in Blaze Master room after the lore ride (beams down from Vex Ship  after the big guard droid was defeated in the lore exit room of Blaze Master level) and in the dig masters icicle from the ceiling room and in the tide masters level(find a good room to place him at, champion version) and in Vex Fortress level as an elite version somewhere early. Replaying the Intro from the Options is always playing the Full Intro, never the cut down intro. add a nwe reddish shielded guard droid machine unit which shoots only 1 bullet per attack but has the specialty of blocking 50% of all incoming bullets with a perfect parry and returning them to the player(75% charge to perfectly block a charged shot), making this enemy most easily beatable with special weapons  or very up close(melee range) where he does not have enough time to react to the attacks and cannot block(similar to how the crate golem cant dodge charged shots up close), place the red shielded guard droid the first time in the  chest tutorial room in the tutorial level as replacement for the rotor drones that spawn there. The red shielded guard droid appears with a lift from below ground by driving up to the ground level and appearing that way in the chest lesson room either after the player has opened the chest or the player got entering the room fully(past the entrance corridor). Also place the red shielded guard droid in the room1 of Blaze Master level replacing the wall cannon enemy and 1 in the volt master level on any of the empty platforms, in rotor masters level replace some of the red rotor drones with this new unit and 1 in each of the later stages 6-10 (mostly replacing a weaker unit like a rotor drone or a bee drone or a wall cannon).
- 19:02 commit this
- 19:17 please fix this decoration[Image #3], it looks weird, especially the 2 red bars, better show a decoration depicting Vex(low poly, low triangles count please). let the scrapyard boss open the fight with the spawn of 2 small scrapyard boss clone robots that look exactly like the boss but are as big as the red rotor drones and walk on the ground, the can only run up to Flux and attack in melee and die from one charged shot each or 10 normal attacks(they have normal collision with everything and with each other, this should spice up the scrapyard boss even more). the new red shielded guard droid should execute a parry animation when parrying any bullets back to the player.
- 19:39 the blaze masters cameo heads scratch animation looks weird[Image #4], fix it and check visually with chrome mcp, also check the frost masters cameo, also the cameo characters need to move their legs correctly when walking somewhere, not glide to the location, make them act like real androids please. make the black melee flux enemy type appear in room0 of the tutorial level as soon as the vex ship flew away and at least one of the 2 red small rotor drones were destroyed, the black Flux jumps in from behind flux into the corridor at the exit gate, then stops for 1 second and jumps over the door into the next room and then is gone after landing (reappearing as the melee FLux enemy later in the secret path entrance room, in the secret path there is another black Flux enemy, replace one of the rotor drones with him).
- 20:22 commit this
- 20:24 I destroyed the 2 rotor drones and it took like another 3 seconds for the Black Flux to trigger its cameo jump in, is it based on the vex ship flight too? do either or, either ship flew away to the other room or the player killed at least one small rotor drone in room0
- 20:31 why is the 2nd door of room1 open already? I didnt even enter it[Image #5], it also looks broken as the room2 is not rendered yet. the cameo black flux should jump in the area the player cant see, since the room0 door opens on killing 1 drone, make him jump more to the left where he can disappear behind the walls after landing.
- 21:33 commit this, then deploy quick to poki
- 22:06 vex ship in room0 must appear earlier and drop the units earlier, some players run forward directly and dont see the ship drop immediately, but have to turn around and also miss the Black Flux cameo afterwards, let the ship appear 2 seconds earlier and spawn the 2 small rotor drones 2 seconds earlier.
- 22:55 commit this, then deploy quick to poki
- 23:00 A player gave that feedback via CG feedback form, why is this happening, it seems sometimes the controls change to touch controls on desktop devices, always allow to use mouse to move camera around: "[Image #6]"
- 23:10 commit this, then deploy quick to poki
- 23:23 please redo these old neon covers "C:\Users\konst\Documents\__p\mega-droid\src\assets\promotion\old neon\cover-logo_1920x1080-logo.jpg" with the new Mega Droid logo and the current Flux 3d model from ingame, put them in src\assets\promotion\old neon
- 23:54 please create a press kit with the new neon covers, the standard covers in /src/assets/promotion and the preview videos and the lastest v2 trailer and the shorts trailers and put it under src/assets/promotion
- 23:56 include all full-hd screenshots  into the press kit
- 23:58 commit this

## 2026-12-22

- 00:28 make an ultra-high engaging short video that blasts through the roof on tiktok and youtube reusing the other video content and trimming the short to max 15 seconds and the end card ends on the big Mega Droid logo and the cta to Crazygames. do 5 different variations of this short and make it a smash-success-hit on the short form content platforms, do a web-search on how to reach the most players with such content first. do another 3 variations of spoiling some of the games story or showing the intro.
- 01:38 after gauss is released from the tank in the outro, she slides along on the walk, please make her walk correctly using her legs for a walk cycle.
- 02:03 use the logged in players user name to put on the leaderboard submission if there is a logged in user on CG, otherwise keep the current system.
- 02:38 yes commit them as three commits
- 03:23 fast-forward main to the branch
- 03:23 yes delete the branch
- 03:24 push main
- 14:22 harvest the banner placement rules and display learning for CG into the new-web-game-playbook
- 14:43 do  t
- 14:43 do #Event-Analysis
- 16:20 build the level-ups, room-clear payoffs(but only the last machine’s bolts spill as a trail toward the way on, pulled in as Flux walks it, so walking on is collecting;
  the next door opens on a teaser: the next room’s first machine steps into the doorway, or is heard behind it, and backs off as Flux comes., no star collection stamps, only the "ROOM CLEARED" banner(50% smaller than with the boss)) and "First the rows: weapon lesson done (and its seconds), beam-out start and end, results shown, debrief shown, each level pick, Lab reached, Blaze picked.". Make the Bulwark Droid 40% weaker(the shots fired back) in Blaze Masters depot level with the Blaze Master cameo in it. do "the Blaze Master on the same safety net the Scrapper has (an automatic gel and Atlas’s one save", Blaze Master does 25% less damage to first-time players on the normal game mode. do "Win back the 2.8 frame rate" and "Fix the rows that don’t arrive"
- 18:20 do a lighter Shade rig for weak devices (max 5k triangles).
- 18:51 do commit and split into gameplay, rows, Blaze, and frame rate?
- 19:09 I would like to add gamesnacks as a platform (we will harvest the platform integration later after the first successful launch/submission of this game) and get all the accounts setup,  I already logged into AdSense and GCP console in brave, debug port 9222. https://developers.google.com/gamesnacks/partner/api/get-started details the basics. Please integrate the basics and the gamesnacks SDK and follow all requirements to publish a game to Gamesnacks (also do additional web-search on official documentation and traps to avoid so we can move fast and secure). do all of this in gamesnacks-platform branch in git, so we can continue adding hot-fixes to the game on main.
- 19:53 go
- 20:00 cant I directly upload games?
- 20:04 merge into main and harvest and harvest the platform setup into a specific gamesnacks-platform-setup project skill, but dont link it to the playbook as we dont have access to publishing yet

## 2026-12-23

- 07:35 install blender mcp here
- 07:53 use Blender mcp to sculpt a higher quality model of the Blaze Master, see this image as reference [Image #1] (max 25k triangles for the whole mesh, proper texturing/vertex paint), the boss should still behave and animate the same as the current boss, in the end show me in /boss-lab the new boss model with its triangle size and all boss attack animations. Depending on the result we'll can then update the ingame model, update the intro with the new blaze master 3d model and rerender some of the screenshots and videos like the trailer and shorts, put these tasks on the roadmap.md as #3d-1...XX below #247. move the src/assets/promotion folder to /promotion.
- 08:20 wire in the new blender sculpted boss models which exist under VITE_APP_HD_BOSSES=true, so I can test the boss fights in-game quick.
- 08:42 I like the new Blaze Master design, it looks cool and maches what the covers show and is a lot more engaging than the previous, under VITE_APP_HD_BOSSES=true, lets do all the other replacements of #3d-XX that change Blaze Masters portraits everywhere(I MEAN Everywhere, dont forget anything) and everywhere that the old blaze master model was used like the Intro, replace it with the new 3d sculpted boss model.
- 08:43 dont do the video rerenders yet until we have remodeled all bosses
- 08:59 /rename mega-droid-covers
- 09:01 Please create 3 new HIGH-CTR covers for Mega Droid in promotion/hero with this type of pose for Flux shooting at the camera[Image #1]. use art-desk to paint
- 09:18 do #3d-3
- 09:23 open a structured browser report in brave that shows the new covers and give them a rating how they would perform on a web game platform like Crazygames
- 09:33 redo the cover job, this time the model must be the exact 3d ingame model on the covers, no adding of antennas or reinterpreting other body parts.
- 09:36 give gemini a better 3d model reference
- 09:37 do 1.
- 09:38 do #3d-12 in combination with #3d-10, basically repeating the whole process we did for the Blaze Master remodelling.
- 10:19 bro what is this abysmal quality?[Image #2] redo it correctly
- 10:22 for 1.) I think the ice claws on the hands are the wrong way around[Image #2], if the boss lifts his hands, the claw spike face upwards with its tips, that is wrong. do 3. from your decisions. for 2 open the cover A and B in a photo app
- 10:24 cover B is better, but needs to be painted, has the same claw spikes face upwards on the right hand of the Frost Master
- 10:31 make blender show the triangles and poly count of the scene
- 11:05 I dont like the result the Flux helmet looks so distorted and the pose look weird here. lets try this Flux pose [Image #3], but with the real 3d model rig.
- 11:09 the fire doesnt seem to come out of the Flux blaster in the cover B[Image #3], fix that. the debriefing and portraits (e.g. loading screen and debriefing) still show the old frost master model [Image #4] [Image #5]. yes, wire in the Frost Master for testing in game. absolute zero attack should emit a frost wave (frost vfx spreading outwards), the homing salvo should be icicle designed. freezeFloor attack of FrostMaster should user icicle designed mortar projectiles facing it flying direction(so facing to the ground when falling down and up when flying up and rotating fluidly when gravity takes over and the fall starts ).
- 11:10 do also #232
- 11:15 also make the logo 2x bigger on the cover
- 11:16 update file:///C:/Users/konst/Documents/__p/mega-droid/promotion/hero/report.html
- 11:17 gemini usage resets at 12:47 continue then
- 11:21 meanwhile create some reference screens of the other bosses and create Gemini prompts so I can manually create covers with bosses in the same design style as the sculpted Blaze Master and Frost Master bosses we just added. write the images and prompts to promotion/gemini/cover-prompts.md with easy to copy into clipboard sections
- 11:24 [Image #4] the feet and arm placements are not matching in the 2 images. Also add all challenge mini-bosses to the prompt job
- 11:49 the new pose is better
- 11:54 improve the walk and hit animations of the bosses, the look quite rigid, instead of moving most of the body, the walk should also allow to move backwards and forward and half sideways. yes, the boss feels good to play against. The charged blast of the Frost Master should use the same ice wave of icicles as the absoluteZero attack, also do equally for the Blaze Master, using flame particles on the outward wave attacks.
- 12:15 the Blaze master now has 2 different types of flames, the fireWave vfx looks better imho, use a similar effect for flameBurst, leapSlam and flameRing and homingSalvo and roar. yes the walk looks better now.  yes keep the cover B
- 12:19 The Blaze Master and Frost Masters hand movement during their respective cameos is not very weird as it clips into their head, check visually so it does not clip and looks good overall. do #3d-frost-6, the hand placement on the lever does not really work out, check visually with chrome mcp and make it look realistic.
- 12:59 do a weak devices tier with reduced triangle count for the Vex ship in the tutorial level to increase overall fps in the first rooms. and do #233
- 13:02 is #3d-3 done?
- 13:21 where are the covers, open the folder
- 13:24 update file:///C:/Users/konst/Documents/__p/mega-droid/promotion/hero/report.html when done and open in brave
- 13:27 remove the peek through the door effect for all rooms except for room1...4 in the tutorial level.
- 13:28 where do the triangles come from in the room0 of the tutorial level on weak devices, list all by source and size.
- 13:30 no remove the peek through the wall for the shade in the tutorial level
- 13:47 sculpt a new max 3500 triangles verion of the robo pup for the weak tier and medium devices tier while keeping the models core design, also sculpt a better looking (max 8k triangles version for strong devices) with blender mcp, make the wheels a lot simpler and remove triangles the player can never see like those on bottom of the pup, e.g. between wheels.
- 14:10 the robo dog does not need feet as it walks like a tank[Image #6], make the body set in lower into the tank casis, but dont add triangles, the model looks good that way, update the low tier model too.
- 14:14 readd the toon outline for the level mesh for the weak devices if fps is above 20fps.
- 14:18 when your done, continue with #3d-scrapper next
- 14:44 do the complex cover evaluation you had before
- 14:45 the charged shot is not very whell visible on the new covers at the tip of the Flux arm cannon.
- 14:54 yes the Scrapper is great, only the hammer is a bit weirdly rotated, that is not how someone would hold a hammer[Image #7], rotate it so the flat area is facing down in idle, here the flat area should face the camera[Image #8]. do #3d-scrapper-1...5, ignore #3d-scrapper-6...8 until all bosses and mini-bosses have been reworked.
- 15:00 in most animations the scrapper boss stands a bit too far into the ground or some of this feet do, see e.g. here[Image #9], check visually and fix
- 15:09 I dont see VITE_APP_HD_BOSSES in the .env file. did you
    forget it? the new bosses should only be used in case
    VITE_APP_HD_BOSSES=true in .env, otherwise use the code drawn one.
- 15:10 /btw whats the estimated time left
- 15:15 lets keep working on the vex image only, the charged shot ball is a bit offset from the arm cannon[Image #5], making t look weird, can we have Fluxs arm pointing a bit lower so his arm is seems behind the charged shot, also increase the charged shot by 35%
- 15:16 fix [Image #10]
- 15:38 ok, lets keep it for now.
- 15:46 yes give all bosses ankles to fix the dipping into grounds
- 15:47 do #3d-volt afterwards
- 16:12 clicking retry from checkpoint after dying to the grandmaster bot puts the player into the VEX-MK1 arena which is already dead and the player has no way to enter the grandmaster bot fight, effectively softlocking the player , he has to abondon and fully restart the vex fortress level than, dying in the grandmaster bot arena should respawn in the grandmaster bot arena through all checkpoints and revives, or auto teleport from Vex arena to grandmaster bot if Vex was already defeated during this run(e.g. new game+ or normal). All new volt master model looks good, only the blueish sparks on the hand tips and on his shoulders look bad if not animated, either animate in all animation states or remove the sparks/lightning arcs. give the volt master the same type of vfx update like the blaze master, make his projectiles act like sparking lightning orbs and his ring attacks emit lightning arcs.
- 16:13 do #3d-volt-1...5 aafterwards.
- 16:32 can you try such a pose for Flux [Image #6] shooting a fully charge shot at sideways looking Flame Master (new 3d sculpt model) and the charged shot colliding against Flame masters flame projective and bursting on impact. all of that on a simple high contrast background pops well on CG platform and stands out against other covers. paint with art-desk. put it up to detailed comparison with the other covers too on file:///C:/Users/konst/Documents/__p/mega-droid/promotion/hero/report.html.
- 16:44 the flux pose on the lastest generation looks weird
- 16:47 the background looks weird too, chose something cooler for CG platform
- 16:49 the blaze master should also be only half sideways looking, and make the feet and arm placement as cool as on the reference image I showed you
- 16:50 do #3d-gale
- 16:55 add the new image to file:///C:/Users/konst/Documents/__p/mega-droid/promotion/hero/report.html
- 17:00 aside from right leg placement of Flux and the charged shot coming out of an upwards tilted cannon[Image #7], the cover looks great.
- 17:06 the gale model is great, do #3d-gale-1...5 and apply the same projectile and wave vfx update like for blaze master and the other elemental bosses.
- 17:07 the gale model is great, do #3d-gale-1...6 and apply the same projectile and wave vfx update like for blaze master and the other elemental bosses.
- 17:11 usage limit is used up and will reset at 17:47
- 17:12 allow me to select the light version in the boss-lab too
- 17:39 do #3d-magnet
- 17:44 why are all 3d lab holograms clipping into the pedestal[Image #11], move the holograms a bit heigher, so the feet dont clip the teleport pedestal and move the hologram a bit closer to the center of the teleport pad, so the hologram is not clipping into the wall behind the pad.
- 17:50 the Shade enemy glides when moving forward instead of using his legs in a walk cycle, give the Shade character a proper walk cycle, e.g. the one the player uses in the 3rd person view in the 3d lab, also let the Shade jump at the player from further away and attack on landing with a weak attack, so only a dodge or perfect block prevents damage(even holding up the normal shield blocks 90% of the damage from that attack).
- 18:00 do #3d-magnet-1...6
- 18:15 continue the painting, the quota reseted and open the updated coparison report when done
- 18:18 one of the scrapStorm scrap projectiles clips through the magnet master when starting the attack, make it fly over its head instead.[Image #12]. do #3d-tide
- 18:45 do #3d-tide-1...6
- 19:02 do #3d-neon
- 19:06 do the scrapper attack vfx update too with small broken crates and scrap being thrown around of flying as projectiles instead of elements like for Blaze Master.
- 19:09 make Flux 20% bigger and the Blaze Master 15% smaller in that cover image while keeping the weapon orientation and shot firing, improve the impact effect, make both characters stand in a more naturally and more realistic leg and feet pose, so the game cover doesnt look off. update the comparison report when your done
- 19:20 replace Neon Masters homingSalvo attack with a quick lunge while doing a 720degree rotation with his blades out attack, after all this master is a melee specialist and should prefer to stick to the player, the Neon Master also does not use the chargedBlast attack, but instead uses quick, rotate in a line attack, like scrapper boss, but 4x faster forward movement and 2x rotation speed called whirlwindDash with his blades out for slicing up enemies. The Neon Master also has an attack where he dims the light for 5 seconds and create 2 shadow copies of himself that go in to melee range to the player and strike at the player, but do no damage as they behave like holograms slashing at the player for distraction, while the real Neon Master prepares to his whilwindDash or lunge attack or afterImage. do #3d-neon-1...6, the model is good, wire it in.
- 19:46 do #3d-rotor
- 20:07 do #3d-rotor-1...6. use the light 3d boss (and later also normal enemies and mini-boss ) models for medium devices struggling to reach 35+ fps.
- 20:42 do #3d-drill. yes check how we can reduce the rotor arena (probably most is the sky city that is fully open, so reduce the amount of buildings displayer, but dont remove all buildings, and amount of flying objects and make the clouds less detailed, especially for low tier, make a flat white plane of 2 triangles instead of reducing triangles by hand.). do the steel hound test fix
- 21:03 do #3d-drill-1...6. On the burrow and decoyBurrow the drill master should instead jump slightly up ad head dive into the earth while spinning fast(so that it looks he is using his bore head on his head to dig a hole in to the ground, leave a small dugged earth decal that disappears after 4 seconds slowly and also create the same decal upon exiting from the bottom at his target location)
- 21:05 instead of his charge attack and the chargedBlast attack he should jump forward with his head as a weapon and whirl around his own axis during flight, so it looks as if he is boring through the air and trying to nail the ememy.
- 21:32 do #3d-vex
- 21:39 use always the light model of the boss for the 3d lab hologram, the hologram cannot show too much details anyways and 10x ~25k polies is too much for weak and medium devices I think.
- 21:58 yes I like it, its great, do #3d-vex-1...6
- 22:53 do #3d-vex-7
- 23:07 do #3d-reddish-hero, #3d-flux and #3d-steel-hound one after another

## 2026-12-24

- 04:57 fix the 9 old type check errors. do #3d-reddish-hero-1...4. the fire is not correctly emitted from the mouth of the steel hound rework how the attack animations place their vfx and make it look realistic. Make the steel-hounds hind legs move correctly and bend in correctly(right now they bend backwards when going doing) and make the steelhound move more naturally like  hound and not like a rigid robot,  overhaul all animations and improve them. do #3d-steel-hound-1...5. do resculpt the flux model again doing #3d-flux and stay as close as possible to todays 3d look like here(as I like the look a lot) [Image #13] [Image #14] [Image #15] [Image #16] [Image #17] [Image #18]. Flux currently clips his right arm cannon into his head when showing the victory arm raise#3d-flux. During his walk and jog animation improve the full body movement a bit, right now it feels the torso is not moving at all and only his limbs do move, but that does not feel natural[Image #19]. I like the ear placement on the new model better[Image #20].
- 05:34 /btw whats the estimated time left
- 06:18 update the GDD.md with all the information about the Mega Droid game design in full, the platform targets and all mechanics and Story plot and execution, like cutscenes for debriefing and all, it should be very complete as I plan to pitch a story writer the GDD for a new game base on Mega Droid.
- 06:35 turn the GDD into a GDD.pdf
- 06:56 do #3d-flux-1...8, then continue #3d-icebreaker-brute.
- 08:02 please turn the shoulder caps of Blaze Master into flames like the flames on his head[Image #21]. and animate the fire in the cannon arm muzzle[Image #22] for all animations and attacks, so it looks like real fire burning in his arm cannon. for the brutes slam attack use ice particles like the Frostmaster uses them. then do #3d-icebreaker-brute-1...5
- 08:11 /btw whats the estimated time.
- 08:12 continue the accidentally interrupted task
- 08:13 write all prompts I entered from the history to a bullet list in prompts.md, write a user memory to always write prompts entered to the prompts.md for documentation and quicker lookup of previous workflow.
- 08:34 do #243
- 08:36 yes wait for the reward chest open until the mini-boss has fallen apart and another 1 second, then open it automatically. yes write a hook for the prompts.md
- 08:38 open the updated comparison report when all covers are done. you can also take inspiration from the most successful games on crazygames for the cover design, successful means more than a million of plays and rating of 9.0 and higher.
- 08:38 open the updated comparison report when all covers are done. you can also take inspiration from the most successful games on crazygames for the cover design, successful means more than a million of plays and rating of 9.0 and higher and appearing on top games pages 1 and 2
- 08:40 do #3d-arc-spider next when done with the current task.
- 08:44 add a coolness factor to the comparison of the covers
- 09:03 can you make Beam clash with the two colored areas like in Face-off and with beam class colliding in the middle, try to pose the characters in and jumping motion with cool action movement similar to blaze clashes character poses.
- 09:03 add also to the comparison report and open in brave
- 09:04 do #3d-arc-spider-1...5
- 09:37 do #3d-lodestone-golem next. no need to explain Crimson and Shade(shade is a copy of Flux that Vex assembled quickly, but Shade has no own AI, vex is "he"), the grand Master Bot is built from copies of the real Masters designs.
- 09:41 redo the Power clash version with the blaze Master 10% smaller and using the latest 3d sculpted Blaze Master model for the cover
- 09:54 Please do another new version of Power Clash with the blue and yellow backgrounds switching places, I think its better for character recognition, add it to the comparison report too when done and open in brave
- 10:09 lets go with the latest Power Clash gold, paint the other formats
- 10:13 update the neon covers with the bigger logo C:\Users\konst\Documents\__p\mega-droid\promotion\neon
- 10:15 also rate the new updated neon covers on the comparison report
- 10:16 do #3d-lodestone-golem-1...5. no keep the spoken lines( change to it)
- 10:20 yes, update the press kit and the zip too
- 10:23 add Power clash gold to the press kit and zip too
- 10:57 do #3d-burrow-wyrm next
- 11:32 do #3d-burrow-wyrm-1...5
- 11:46 do #3d-puffer-matriarch next
- 12:38 do #3d-puffer-matriarch-1...5
- 13:03 do #3d-glitch-stalker after that.
- 14:19 do #3d-glitch-stalker-1...5
- 14:23 the glitch stalker is a night unit on a mono wheel, but barely moves on it, add a circling around the player attack while it attacks the player periodically with its blades and continues circling to avoid getting hit, only dashing out should give relieve and change glitch stalkers attack pattern to another attack, during the decoy, the mini-boss does nothing, let him drive back a bit, then drive forward quickly for lightweight forward drive hit.
- 14:45 do #3d-saw-gyro when finished
- 14:58 saw-gyro looks good
- 15:02 give saw gyro a new attack that spins him in eliptical traces towards the player, cannot be stunned during that attack, make his ricochet attack move 30% faster
- 15:02 do #3d-saw-gyro-1...5
- 15:02 do #3d-sentinel-prototype when your done.
- 15:50 give the sentinel prototype another attack that are slow homing missiles aiming at the player and can only be dodged or blocked (perfect block just negates all damage).
- 16:01 do #3d-sentinel-prototype-1...5, after that wire in all sculpted mini-bosses under VITE_APP_HD_BOSSES=true with its weak tier models for weak devices.
- 16:15 do #3d-sentinel-unit afterwards and rework his attacks directly.
- 20:06 do #3d-sentinel-unit-1...4
- 20:20 do #3d-bullwark next
- 20:25 preload the Bosses new sculpted Mesh as soon as the player gets close to the Boss door the first time in the background, so there is no loading hickup upon entering the Boss room.
- 21:10 improve the plasma shot of the player, especially the charged shot and the perfect charged shot look more impactful with cooler vfx(while not going completely overboard with the fps)[Image #23], make it look like a super cool shot, especially the perfect charged goldish shot and the violet shot.
- 21:13 improve the charge animation of the charged shot along with it so it matches the epic charge up sound we have for it.
- 21:35 /btw what is the estimated time left?
- 21:35 the sentinel prototype and Bullwark sculpts look good, lets keep them. how can we improve that indicator ring[Image #24] into something artistically pleasing while keeping the cleanliness of the tell moment the white to reddish cicles give the player during play for what is coming their way? The ring itself looks low-effort nowadays. adjust all plasma shots of enemies to the flux short burst plasma shot design, so the game is consistent. Check other attacks of all enemies and bosses and mini-bosses that look like white orbs and weather they need a redesign in its quality similar to Fluxs shot or charged shot?
- 22:46 please also update the other circles that are use e.g. for the  attack area indicators[Image #28] [Image #30] and other indicators in all of the game like we did similarly for the white enemy attack indicator to make it visually pleasing(try to avoid blurs and glows and performance heavy effects for weak devices) (I mean every attack or damage indicator for a very consistent art look and looking professional), also update the charge shoot indicator[Image #25] [Image #26] to be more estetically pleasing. and also these indicators[Image #27]. in this rooms[Image #29] add a Bullwark enemy infront of the 3 bolts platform.
- 22:53 I meant to check all damage indicators, all traps, all enemies that use damage/attack indicators on the ground
- 23:15 /btw what is the estimated time left?
- 23:23 do #3d-bullwark-2...4
- 23:44 yes, give it a time limit of 8 seconds, or then the player dogdes or perfectly blocks his attack.
- 23:53 lets harvest the learnings of our indicators rework into a user-level skill called indicator polish, that automatically is liked as a phase in the new-web-game-playbook and tells claude how polished he should created the indicators in the game, so I dont have to always tell claude to polish up UI indicators and damage and attack and other indicators myself, but get a high quality version from the get go.
- 23:56 it feels like most indirect attacks e.g. the mortar attacks of bosses and wall cannons are still not corrently normally blocked(the incoming damage should be a reduced damage from the normal damage by 75%, so only 25% of the original damage passes through if the player holds up the shield and not perfectly blocks the projectiles, indirect fire cant be perfectly blocked for a returned projectiles still.)

## 2026-12-25

- 00:38 when the player is frozen show a low performance impact freeze vinette(yet astetically pleasant) on the player HUD (it should also work for low-tier devices and is only needed on the Frost Masters level and on Vex Fortress, so a precompile of shaders is not realy needed until then). these falling slaps look very low-effort[Image #31](make them estetically very pleasant please), same for all other switching planes, but check all with a similar mechanic and rework them to be more consistent with the UI and indicator design. Also rework this circle[Image #32]. rework all[Image #33] special weapon icon designs and make the look estetically pleasing please. Move the magnet master in the debriefing a bit higher, so he does not clip into the building[Image #34]. Can you make the cyber city model more estetically pleasing(without going overboard with triangle size, right now it looks low-effort, to not to increase triangle size more than 50%, but just use more efficient geometries and avoiding too many high faces spheres[Image #35]). this boss also clips into a tower[Image #36] during debriefing. improve also the chargeBlast attacks shield design and the indicator growing on the ground[Image #37]. I think all debriefing holograms are clipping into a tower or something[Image #38]. projectiles should also be reduced by 75% of the original damage when the hit a shield(not perfect block) e.g. I just got hit by a saw giro saw projectile and it did full damage even though I had a shield up, do it for all projectiles, plasma, special weapon or whatever, especially if they are parriable. here the sightcone is visibly not ending on the circle on the ground, which looks very cheap and low-effort[Image #39].
- 00:52 /btw what is the estimated time left?
- 01:23 I mean the shield only blocks 75% and the final damage is 25% of the original attacks damage if an attack is blocked with a shield, otherwise the shield is pretty useless and players will only ever dodge. keep the boss door smear, give the red dot a small blink(low perf impact) in the middle of the boss door. yes harvest the indicator-polish skill.yes add to global instructions
- 01:25 /btw what is the estimated time left?
- 01:35 yes reword the red ring text. keep he freeze on a blocked absolute Zero attack, tahts intended
- 01:46 enemies can get stunned mid-air and then float instead of falling down due to gravity, this is super buggy, fix it, reproduced it with a stomper being hit mid air.
- 01:53 make the 2 small red rotor drones spawn the moment the player lands in the tutorial level room0, otherwise the player runs at the door and it does not open and the players quit.
- 02:08 /color blue
- 02:08 do #3d-grandmaster-bot and #3d-stalker-unit
- 02:36 please bring back ~40% of wall decorations(show less decorations with toon outlines) for weak devices tier (if they have more than 25fps).
- 02:56 the grandmaster bot has and round indicator that was not updated in the last pass[Image #40], also the lanze attack shoots a plasma but should shoot an icicle lance like the Frost Master does, check all other attacks of the Grandmaster bot, the model him is great.
- 03:05 these tutorial lightbox dont go away [Image #41] even after directly pressing it. improve the visual quality of the ring and the arrows(astetically pleasing please). when the objective in [Image #42] changes, make the "Target" blink in orangish/greensish color to take attention to the new target and make the objective card turn green for 2 seconds than transition back to its normal color over 2 seconds.
- 03:09 the crate golem in the tutorial level should be dropped from a scrapyard crane[Image #43](if the crane is rendered at all on the device tier, otherwise keep the current crate position location but remove the spawn and make the crate golem be in that room from the beginning)
- 03:34 do #3d-grandmaster-1...3 and #3d-stalker-unit-1...4, yes stalker is perfect. yes put Grandmaster into the game behind the VITE_APP_HD_BOSSES=true flag
- 03:40 do #playtest-readout
- 04:25 no, when restarting from checkpoints ,the grandmaster bot is complete again and not broken, except if revived with an ad or gel usage brought the player back.
- 04:25 commit and push and deploy quick to poki afterwards
- 14:17 make a playtest and check all levels and enemies for inconsistencies and all damage and attack indicators, is all UI consistent? is something missing? I noticed the yellow continue button after dying sometimes has no label, maybe only on firefox.
- 14:17 make a playtest and check all levels and enemies for inconsistencies and all damage and attack indicators, is all UI consistent? is something missing? I noticed the yellow continue button after dying sometimes has no label, maybe only on firefox. open a structured brave report with the results
- 20:49 there is a bug with the visibility or pointerlock loss making the character move into one direction non-stop even though the player is not pressing any keyboard keys anymore, also if the player then preses WASD keys the controls are not reset but only temporarily overwrite the auto strafe or auto-walk, this is very buggy and unprofessional. Please fix it, try to recreate in browser, (I just recently produced it on firefox, but it probably happens also on other browsers, if you dont find a real solution, just query keyboard button pressed/released states and release all keys on visibility change and on browser minification and other events that loose viewport focus, so that the game never keeps strafing or running into one direction from interrupted and broken path execution)
- 21:00 if timing is an issue do that keyboard press check every 1 second periodically whenever the game has focus.
- 21:03 commit and push and deploy 3.0.3 to poki
- 21:23 fix the "Lv. -1" bug in the tutorial. For "if you hold two keys, such as W and D, while the game is interrupted, only the last one pressed resumes by itself. The other needs a new press." well all keys need to be reset even without the player pressing the keys again on regaining focus, as I said before use a periodic check like ever 0.5 seconds or 1 second to check if there is a jammed button and fix it for all browsers that way, or am I thinking wrongly? feel free to evaluate my solution or find a more reliable one.
- 22:26 commit and push and deploy 3.0.4 to poki
- 22:28 fix Vex's radio message covering the fight. in the cliff room in the tutorial level its enough to kill the hard hat and the big guard droid to spawn the middle bridge, remove the blue rotor drone with the big yellow arrow above it.
- 22:51 change the second part of the volt Masters cart ride to not have it repeat too hardly, currently its 2 times the same track with the same enemies, make all enemies on that track have 40% less hp, so the player can actually shoot down all enemies in time with certenty, also the second part should place other enemies like the shielded guard droid and hardhats and violet rotor drones(all enemies with reduced damage and reduced hp, so they are not death sentence to the player). Do the same for the gale/rotor master level cart ride in the skies. do #245 afterwards.

## 2026-12-26

- 00:14 commit and push and deploy 3.0.5 to poki
- 01:11 do #246
- 01:12 and follow up with #244
- 01:13 and follow up with #235 and #239 and #241 and finish up with #242.
- 02:26 /btw what is the estimated time left?
- 03:15 cut health of the elite version by 25% and the champion version by 10% of the ice golem. keep both. do #250 before the other fixes, so at max priority until the brave report was opened
- 03:40 do #3d-finish, start with the screenshots in promotion/screens and add new screens of the absolute best moments of the game, this includes the cart rides, the slide puzzle, the boss fights, the vex ship cameo and the show-off fight with Crimson, the crate golem fight, the bullwark and ice-golem fight. maybe the trailer-v3 needs to include some of these best moments too (also showing dodging, perfect shots, overloaded shots and several special weapon bullet usages too to show varienty in the game)
- 04:08 /btw what is the estimated time left?
- 05:57 after your done, do #231, #234, and when those are done follow up with #236...#238
- 14:34 do #243-x
- 14:37 also do #3d-neon-8 for the C:\Users\konst\Documents\__p\mega-droid\promotion\neon neon covers
- 14:49 do #3d-light-2 and #240: when the player is playing on ios on the crazygames website and rotates to the landscape, he gets this view[Image #44], the extra padding on the left is the Ios extra padding for correcting the camera island, but here it does not need that as the cg website already overcorrected that, can we find out if the environment is CG website and fix it for that case only? similarly when NOT in fullscreen on the mobile native Crazygames app[Image #45], the player sees a screen with padding left and right(IOS correction padding, but on the left side its wasted, as CG app adds that padding to the left side in landscape already and has an additional buttons bar that even takes more space away on the left, therefore the left correction is not needed for IOS native app, check how to identify its the IOS native app layout of CG and remove the left padding there, so the viewport is less squashed towards the middle there), the IOS CG app in fullscreen looks right:[Image #46]. simulate the IOS env somehow, either with a native simulator or otherwise to make this task verifyable, I will test with CG QA tool later to verify myself too.
- 16:28 commit and push
- 16:29 re-record the old glass-arena scenes for the trailer, shorts and screenshots before you publish them?
- 17:29 there are several skyscrapers clipping throught the mountains, remove those buildings from the city mesh[Image #47][Image #48] [Image #53]. in room1 of the tutorial level that crane is boring and hard to notice at all, let him move to the other side after the player enters the room and drop the crate to the ground as a supply with an health capsule[Image #49]. that downed ship now seems to clip into the wall, move it out a bit[Image #50] and remove the triangles the player can never see from any angle. Open up the forge in the 3d-lab after finishing the tutorial level, and open up the chip lab after killing the Blaze Master. show the acquiring of a chip for the chip lab installation more dominantly on the UI on the right side of the screen above the controls in the Mega Droid UI style. Add and record Atlas hint VOs for when first encountering the  Bullwark enemy, saying: "This one blocks most of your attacks from afar, get creative!". in the tutorial room with the crate golem the golem is dropped on the right side looking from the entrance[Image #51], better drop him across the entrance, so the player is less likely to run by the new enemy type that needs to be shot. make that puzzle button blink once when the player enters the puzzle room the first time in the tutorial level [Image #52]. in the Forge UI make it more obvious which stats are increased with a click on the upgrade button.
- 17:32 that player had 1-5 fps in the first 13 seconds of the beam in[Image #54]. finish the other tasks first
- 17:34 that player had 15-18 fps in the first 10 seconds and dropped out[Image #55], remove the vex ship completely from the tutorial level for the weak tier devices. finish the other tasks I posted first.
- 17:41 allow the player to hit the cameo scrapper, blaze master, frost master bosses, but that damage is not transfered to the boss arena fight, so its a nice try, but basicly impossible to kill the cameo bosses in the short time frame(if the player still manages to do it, because he is overpowered in level and gear, than that should actually make the boss fight obsolete, so no boss spawns and the player can go to the special weapon testing and beam out room directly). do this after all the other tasks are completed.
- 20:16 the Crazygames build was tested on Iphone Air and seems to work, the CG website fix was not tested from a phone yet, I will verify after next full release. dont mention the multiplayer network test please.
- 20:17 check the new Crimson arena with the steel-hound, is the arena maybe too detailed for a weak tier device? the top caps might be removed and the arena mesh could be optimized to reduce triangles for weak devices and medium devices.
- 20:19 maybe we can also raise the walls even further and dont render the sky-city while the player is in the arena room with crimson, all air traffic also stops over the arena and anywhere the sky traffic could be seen from the arena ground.
- 20:20 also the outside walls of the arena dont need to be rendered when player is inside the arena
- 21:22 show fps, triangle count and draw calls on localhost and cheat mode toggled on
- 21:29 this scene is very triangles heavy, is it the new zepelling? did you models 100k+ poly for the vex banner?[Image #56], maybe replace it with the same image as over the door. looking from room1 towards the new arena is very triangle heavy, probably not the zeppelin, but the outer wall + additional rooms? or is the sky city + arena the problem[Image #57], 240k-270k triangles, this seems way too much even for a strong pc? turn the "round" arena into very simple and big 32 sided cylinder.
- 21:30 there are also connection shifts in the texture[Image #58]
- 21:39 in the cliff room wall the sky-city is extremely impactful it seems[Image #59], maybe also the spikes in the cliff valley? or why is the tris count spiking to 270k, here its 300k on average[Image #60], can you reduce the sky city tris by ~30-40% for strong devices too? this direction of the sky-city has by far the highest amount of triangles and draw-calls, this is really bad and leads to spikes, find a good solution, its ok to get a slightly degraded quality, although most players wont notice it anyways as its not the main entertainment.
- 21:41 e.g. try to reduce amount of sides for round, capsules and torus objects in the sky-city drastically and use bigger triangle sizes where possible.
- 21:44 how much triangles could we save by making the taxis more edgy with beveled corners instead of roundish shapes?[Image #61]
- 23:23 yes cut those two as well, then commit, push and deploy to poki, but when checking QA, the quick deploy and probably the normal deploy fail to tick all checkboxes in the Poki QA, analyse why that happens and fix it, so the Quick deploy always just ticks off all checklist checkboxes before closing the QA part. harvest the learnings into the poki-deploy user level skill and write to all projects in __p/ folder a memory to  update the poki-deploy skill the next time the memory is loaded and delete the memory after the poki-deploy skill was updated.

## 2026-12-27

- 00:05 do P1 and P2 from file:///C:/Users/konst/Documents/__p/mega-droid/reports/playtest-3.0.2.html, but dont do "7. Enemy name and level without a plate" and dont do "10. Warnings under 0.6 s", dont do "12. Level-up picture sits on the warning ring"(its dynamic based on level up time and enemies near you, impossible to put it somewhere it never overlaps anything, leave it out), dont do "16. Things on top of each other". move the level progress bar a few pixel higher and tighter to the compass strip.
- 00:34 /btw what is the estimated time left
- 00:45 do "Hologram: fade it out within about 3 m of the camera, both the cyan and the red figure, and end the loop once the lesson is done." and "Store room: a weaker first Bulwark(he should have 25% less hp, as right now its quite a challenge for a first-time player)" and "Charge room: when the drones are down, the spy cam flies ahead" and "Add rows for "mouse released" and "clicked back in", and check what the game answers when gel or a weapon key is refused: one player pressed H 11 times and 3 nine times." and "Profile the Scrapper arena on the weak tier."
- 01:02 /btw what is the estimated time left
- 02:20 commit and push
- 02:21 how many triangles do the cranes cost on the scrapyard level?
- 02:25 use beveled crates to save triangles on the rounded edges, the cranes seems too costly imho, can we cut the cost without loosing too much detail? also the top triangles that are never seen by the player from below, can be left out.
- 03:28 yes, commit and push
- 03:38 wow, the 3d lab has 550k - 400k triangles, thats crazy, try to shrink as much as possible, drop most round shapes(use beveled edges instead for most things) to heavily reduce the triangle count, the night sky can be significantly simplified and the glass skydome does not need to be fully rounded metal bars(try to get 3d lab down to < 150k triangles even on strong devices, lower is always better, for the weak tier devices aim for < 100k triangles). merge absolutely everything static in the lab to one draw call, as the lab is small and will be more efficient as one mesh I assume(improve quality of the forge mesh, armory station and lab station, use portal rooms to not show all holograms at the same time, also optimize the weak tier version this way).
- 03:38 when your done commit and push
- 03:57 /btw what is the estimated time left
- 03:59 the valley hologram does not need to be detailed at all, nobody looks at it outside of the debriefing, so it must only be a very rough shape, max 3-5k triangles and one mesh and max 1 draw call, as everybody directly walks away from it after landing in the lab and turning around.
- 04:54 the archway in the lab is not too optimized and disappears when standing right below it[Image #62].
- 04:55 that fire should be animated and not fake[Image #63], doesnt need to be high res.
- 05:34 yes, commit and push
- 15:15 the green shielded guard droid slided away when going back to his position instead of using his walk animation[Image #64]. Crimson jumps into the wall when leaving the arena with the steel-hound, check visually and fix it to make it very realistic.
- 15:21 the scrapper boss has too few hp now, its boring to kill him with 4 perfect charged shots, increase his hp by 100%.
- 15:23 add an hp value to the bosses in /boss-lab and the units stats. Also give me a list of all bosses and their stats. this task has higher priority
- 15:30 blaze master also need 35% more life
- 15:31 reduce the scrapper hp by 15%
- 15:37 for the localhost play, track the amounts of dodges, blocks, parries and average damage dealt per second and amount of perfect charged shots during each boss fight and save it an an .csv in /tests/ folder for later analysis on a /fight-analysis page that should well structured display how boss fights are played by me. All figths are timestamped by when it begann and how long it lasted to kill the boss(just simulated time, exclude menu time). also give an evaluation if the player is skilled or not.
- 15:38 /btw what is the estimated time left
- 15:47 the player levels too fast in the first rooms, after room 3(arena with crimson) the player is already level 4, that is like 1 level up per room and out of balance, also damage wise Flux becomes too strong to fast, at level 5 one perfect charged shot does 105 damage on a big guard droid, thats too much. 1 fully charged perfect shot does 125 damage to the scrapper, the game was balanced around 60 damage on the scrapper boss for a perfect charged shot and 75 for a head shot(critical hit), therefore the boss felt so easy. The player should only reach level 4 after killing the scrapper boss and reach the boss with level 3 and missing only a bit of xp in the tutorial level (after this change rebalance the scrapper boss hp to how it was before, 10 perfect charged shots to kill the scrapper boss at Fluxs current level is whats a good fight is about I think).
- 15:47 /btw what is the estimated time left
- 15:54 the loading screen mini-game window is clipping the animated enemies, make that window a bit bigger to prevent clipping due to overflow issue[Image #65]
- 15:54 reduce to +15% instead of  +35% for Blaze Master
- 15:58 /btw what is the estimated time left
- 16:08 ok, scale bosses hp(except Vex and Grandmaster bot) at about 12 times a perfect charged shot damage at the estimated level the player reaches the boss the first time, assuming he killed all enemies on his way. in the tutorial level, taking the secret path should bring the player to level 4 before the scrapper fight, the xp distribution in the tutorial level feels artificial now, the hardhat in the cliff room gives like 25% of the level 3 exp bar, but the big guard droid on kill give 0 exp.
- 16:11 reduce scrappers pause between attacks to 1 second from 1.3 seconds
- 16:19 /btw what is the estimated time left
- 16:20 the glasses clip into the hat[Image #66], analyse such inconsistencies for all egg designs and fix them.
- 16:21 /btw what is the estimated time left
- 16:23 ignore the egg snap request I posted it to the other sesssion
- 16:24 /btw what is the estimated time left
- 16:24 commit and push
- 16:45 now that we have a players skill evaluation even during a play(calculate the skill level of the player directly adhoc during the gameplay, count amounts of missed shots, especially missed charged shots - thoses that are aimed at enemies and bosses in a narrower window and amounts of dodges that really dodged an attack that would otherwise hit, keep the skill-based balancing for all enemies and bosses), let's add dynamic balancing of the enemies by adjusting time between attack by -20% until +20%(-20% time between attack for expert players, +20% for weak players) and enemies movement speed by +20% until -10% and for stronger player(> 60 skill) add an better targeting by jumping or placing attacks at where the player is moving and for the strongest skilled players(> 80) the bosses and normal enemies learn the movement and dodge patterns of the player and try to beat him.
- 16:47 also harvest this dynamic skill-based balancing into a user level skill called skill-based-balancing
- 16:50 the challenge mini-bosses have additionally in reduced warning time window for all attack up to -40% (on expert level, > 80, ~-10% on skill level 20-40)
- 16:54 /btw what is the estimated time left
- 17:07 expert level player(> 80) also get a shorter average distance to the boss, like the keeps 4-9m away get an up to -30% distance reduction, so the boss tries to get closer for an easier hit on the player.
- 17:22 yes, commit and push
- 17:29 [Image #68], at 80+ skill, shouldnt it modulate the boss time between attack and movespeed? the debug says it stays at 1x
- 17:33 spawn another 2 small scrapper minions after the boss goes below 50%.
- 17:33 also reduce all other bosses time between attacks by 25% and for mini-bosses too.
- 19:15 add the current boss stats in a detailed openabled layer to the recorded boss fight evalation on /fight-analytics.
- 19:15 add the current boss stats in a detailed openabled layer to the recorded boss fight evalation on /fight-analytics. sample every 5 second?
- 19:26 yes, commit and push
- 19:31 /btw what is the estimated time left
- 19:37 yes, let expert bosses rush in faster when too far away
- 19:38 reduce the Crimson damage in the first steelhound battle by another 33%, so the player can contribute more
- 19:42 reduce Crimson damage by another 25% then to get the players share higher
- 19:44 /btw what is the estimated time left
- 19:57 yes, let my hits do full damage to the hound. commit and push afterwards
- 20:05 increase the first arena steel-hound(the one with Crimson) hp by 30%.
- 20:11 let the Crimsons finishing shot do only max 20% max-life and let him keep fighting till the steel-hound is down.
- 20:17 let the normal enemies also use the skill based balancing system and meaning that they attack with bigger time between attacks when the player is playing realy bad(e.g. a trackpad user or mobile player struggeling to turn with the thumbpads)
- 20:21 yes, commit and push
- 20:32 make the volt Master also spawn 3 small volt master clones that do 10% of Volt Masters damage, but stay at range and also teleport away to reposition, they can be killed with one fully charged shot(dynamic based on players damage of a fully charged shot), when the Boss falls below 60% health he spawns 3 more small volt master clones, similarly like the Scrapper boss.
- 20:36 dont commit the recorded boss fights. Yes, bosses should also step towards expert players while winding up an attack. Make the strong and expert players also have an up to 40% shorter warning period/charging time for all attacks(> 80 skill gets 30%-40% shorter charging time, 50-79 skill gets 10%-30% shorter charging time, to beef up the bosses threat).
- 21:18 yes, move the headshot spot down. Make every boss have 20% more hp, except for Vex and grandmaster bot, otherwise the boss fights are a bit too short, then commit and push
- 22:02 yes, commit the version bump
- 22:19 I just watched https://app.poki.dev/hyperg8/games/9b504ac8-a798-4111-b0e5-a7c569fcec46/playtests/02b25499-c260-4ae3-801d-bd687f401cca this playtest, take a look and see why he is still having 16-20 fps on average, we reduced the triangles so drastically, what else can we do to make the game be playable at 30+ fps consistently for such weak devices, 2.75 pixel ratio is high, but going below the ratio with soft sharpness is not an option, would reducing the overall viewport size have an impact? simulate with reducing the canvas rendered viewport size in 10% reductions down to 50% viewport size of the full window. open a report in brave that details all the possibilities to make the game run faster on weak tier devices with high pixel ratio(is there way to ship at lower pixelratio and still stay sharp?), show the fps impact of the 10% reductions steps there too.
- 23:24 do "1. Rebuild the hint animation so that the graphics chip moves it. At the start up to three of these hints run at once, and they keep costing time while hidden.    14 → 20 fps, the largest single step    Nothing    Do first
  2. Calm the rest of the HUD: the target frame changes its width and height every frame, which forces a new layout.    20 → 22 fps, more at smaller sizes    Nothing    Do
  3. Bake the level’s light into its colours instead of computing it per pixel.    up to −30 % graphics time, 22 → up to 28 fps    Nearly nothing if done well; needs a visual check    Do, on the weak tier
  4. Game logic at 30 steps per second on slow phones. At 14 fps the game now computes 4 to 5 steps for every picture.    32 → 39 fps at 2.0×; nothing at native until the graphics chip has room    Risk: jumps, dodges and hits must feel the same    After 1 to 3, if still needed
  5. Canvas at 90 %, at most 80 %, only on phones still under 30 fps    +6 or +14 fps once 1, 2 and 4 are in    A frame round the picture    Last resort, instead of the 2.0× step
  6. Remove the 2.0× emergency step    about −1.5 fps today    Sharp again    Together with 5" especially for devices that cant hold above 30 fps.

## 2026-12-28

- 14:55 do #255
- 15:30 continue the interrupted tasks
    first
- 16:02 the player should not be able to shoot while the arm cannon is below the water surface, otherwise its breaking the immersion. add some kind of times farry platform bringing the player across the water gaps in the tide masters level. in the water there should be small mechnical(very low poly) piranhas that attack the player repeatedly after making a short swim around and swarm tactics, they should do damage roughly as much as the water currently doing for "drowning" over time. The player cannot shoot the piranhas from above the water surface either as the water surface makes the plasma shot disperse, only piranhas swimming at the water surface can be killed. add a few piranhas to the tide master boss fight(but they should be less annoying and dealing only half the damage of the normal underwater piranhas, so that the tide masters raise water level attack is not too strong while the piranhas attack the player.). do the remaining Atlas hint recordings in the appropriate technology(elevenlabs for german, was english also german or chatterbox before, do as the previous recordings)
- 16:03 also do #257
- 16:21 /btw what is the estimated time left
- 16:22 do #257 after you finished the current task
- 16:31 /btw what is the estimated time left
- 16:41 the steelhound vfx is not cleaned up correctly[Image #71]. move the 4 different color drones from their current room(and remove that room) to the room with the conveyor belt puzzle and make the conveyor belt puzzle 2x as big, while the 4 different color rotor drones are flying over the conveyor belt and are distracting the player from solving the puzzle, the shortcut over the ladder should still be possible, put some heal capsule on the shortcut track too, so the player can refresh himself after the challenging fight.
- 16:49 1 player bypassed these drones and went to the door [Image #72] in https://app.poki.dev/hyperg8/games/9b504ac8-a798-4111-b0e5-a7c569fcec46/playtests/b6ef5496-1bea-4709-a94e-a1b3e96ee16a and wondered why the gate is not opening, they are supposed to teach the player the charged shot, maybe we just leave out the teaching of the charged shot and open the door to the arena from the beginning and let the player find out how it works on his own, at least if he does not get it from the blue rotor drone hints(add Atlas hint saying: "hold your attack button to do a stronger attack", do the VO work)
- 16:49 /btw what is the estimated time left
- 18:08 do #259 and #258 and #254(combine the wagons on hanging trails like in a foundry forge and the lava addings to the blaze master boss room)
- 18:36 ok, reduce the bolt yield per destroyed crate on the conveyor belt to 1 bolt. the room loading optimization you did in the last 2 hours have destroyed some things[Image #73], the arena walls also pop-in too late.
- 18:38 /btw what is the estimated time left
- 19:29 /btw whats the estimated time left?
- 19:55 those platforms in vex fortress should have wallkick ladders that the player can climb[Image #74], otherwise the player will be permantly attack by wallcannons indirect fire without a chance to kill the enemies as the platform protect them from getting hit while they can attack with indirect fire. in the tutorial section where e.g. the dodge button, the 1/Q buttons and the charged shot button are though, give the keyboard key helpers an gro and shrink animation to up to 1.5x, so the player notices it better during the action on screen, especially after the boss fight. Add 3 perfect blocks by Crimson on the steel-hound fireball projectiles as a show-case of how to block projectiles with a shield(that should extend the whole fight to 20-25 seconds without players help), Crimson gets the same shield as Flux. redesign Crimsons main armor color in crimson, violetish color please, so he is less recognizable as a Zero clone, though he should still look quite epic for a fighting android. do #253 after all other tasks finished. try to run only dedicated unit tests relevant to the tasks during implementation, defer the full suite tests until the machine is not under heavy load and dont start too many unit test processes in parallel for these tasks for the final full suite test run.
- 21:47 do #256, raise the walls to 3x of the arc spider challenge arena and add a ceiling, so that the arc spider can quickly walk on walls and the ceiling for her hide and ranged attacks moves(where she rests and does ranged attacks only until she gets ~20% max life damage, than she falls down and gets stunned for 3 seconds) and her minion spawn moves. add another early Vex mini-boss challenge room along the normal path against yourself and your current skill level(the unique Shade enemy has a cannon arm like Flux and mimics the players attack and move and dodge patterns, only playing better than before should be an easy win), do #251. the new challenge comes directly after room1 of Vex fortress level.
- 22:32 /btw whats the estimated time left?
- 22:39 with "make conveyor belt puzzle 2x bigger" I didnt mean dimension, I mean the puzzle size and complexity, add another different conveyor loop or puzzle part, so the conveyor belt puzzle is not solved that easily, but take another different switch to be shot to get through it.
- 23:25 /btw whats the estimated time left?
- 23:42 record the three voice lines, then do #262. then commit everything into one big batch and push

## 2026-12-29

- 00:16 all frozen enemies should loose 50% of their movement speed(only walk speed and e.g. dash speed forward that is speed based is influence, jumps and teleports are not)
- 00:18 the crate golems lid is not correctly opened[Image #75] and his hands and arms clip into his body [Image #76].
- 00:20 icebreaker-brute enemy cannot be frozen, just like Frost Master.
- 00:30 /btw whats the estimated time left?
- 00:34 commit and push and quick deploy to Poki when your fully done.
- 00:40 do #261 when the deploy is finished
- 00:58 the player should not be able to walk over the bridges reiling and not clip into it, those need collision[Image #77]. on the lore cart rides[Image #78], the player can walk through the small walls, they entering side should be open before the ride and close after the player walked onto it and the exit side should open when Flux arrives at the end, all of this small walls should have collision for an immersive gameplay. The 2nd part of the conveyor belt puzzle has shields without collision on the conveyor belt and the player can walk through them and clip into them. In the challenge room of the Blaze Master arena Crimson should not fight with Flux against the steelhound, this should be a real challenge. in the Blaze Master boss arena dont hide the lava underneath a grey plane[Image #79], here the lava is the environmental design, not just for falling down to.
- 01:00 I mean remove the grey plane for all holes in the blaze master boss room
- 01:09 /btw whats the estimated time left?
- 01:12 make the spikes in the spike pits less round to save on triangles
- 03:54 open the report now, add the frame rates later
- 04:06 do all six fixes from the report in your order, dont do "A lighter arm and Atlas for weak devices" (these are too important to look good. Lower the crates quality on the conveyor belt, make the conveyor puzzle room a lot cheaper, probably too many round shapes or overly complicated shapes, use more beveled edges to prevent too many faces. lower triangles where save without huge quality loss for all the marked rooms) . In the secret path hammer room of Blaze Masters level, the player clips through the first hammer when jumping down, move the hammer a bit away from the ledge and add collision to the hammer plate.
- 04:09 simplify volts maglev track(no round shapes, less detailed curves), simplify the Blaze Masters level tracks for the wagons, the top side is never seen by a player and can remove all triangles from top-down on the track and wagon, make the wagon model very simple with beveled corners instead of rounded shapes.
- 04:40 /btw whats the estimated time left?
- 04:40 analyse please if the conveyor belt puzzle in the tutorial level is annoying or interesting or just a chore for players, you can use https://app.poki.dev/hyperg8/games/9b504ac8-a798-4111-b0e5-a7c569fcec46/game-events/progress-events events from 3.4.0 from that, do a lot of people quit there? also do a playtest there as desktop and mobile to check if that is actually fun or not. open a structured brave report when done.
- 04:54 reduce draw calls in the Blaze boss room, all spikes can be drawn in one draw call there.
- 14:09 commit and push, then shorten the conveyor hall as recommended. Also let the tutorial holograms disappear after the lesson was successful, also all special weapon tutorials need to hide the holograms after the objective was achieved the first time and no blue rotor drones spawn anymore.
- 14:11 yes I mean the lava in the holes in the Blaze Master arena.
- 15:25 yes, commit and push
- 15:33 the wagon track is not fully connected between rooms, at least it does not look realistically with the next room loading and the gap between the 2 entry and edit boxes[Image #80], this defies the purpose of this feature, which is to lead the player to the boss.
- 15:47 commit and push when the full test suite passes
- 21:15 instead of forcing the player to learn the special weapon usage, lets just clear the level and dont respawn the blue rotor drones latest after the second wave was destroyed, the forced move to the animated panel is removed therefore and the player can move on to go to the 3d-lab.
- 21:21 several players still struggle with performance and therefore directly drop out of the game as fps for them is at ~6-7 fps and only rarely rises to 16. check this video https://app.poki.dev/hyperg8/games/9b504ac8-a798-4111-b0e5-a7c569fcec46/playtests/e927c2e3-693c-499e-80d6-44ee80809c2d in detail. Can we add the very low device tear that checks performance withing the first 15 seconds of gameplay and corrects to the weakest settings, e.g. showing only 80% of the available viewport(to paint less pixels overall while staying at devices target pixel ratio), also for those devices remove the full skycity and moving objects there, also remove the crate conveyor belt in the first 2 rooms of the tutorial level and dont show the Vex ship(also not later over the shade and wall cannon room) at all for them, same for the shade cameo opening, so that the very weak devices (devices struggeling to stay over 20fps) need to render as few triangles and drawcalls as possible.
- 21:29 for the reduced viewport devices, fill in the background with the same pattern as the loading screens, so it is not black.
- 21:30 for the reduced viewport devices, fill in the background(css, one time render, no rerender on VUe reactivity change, make it super static to prevent costly rendering time) with the same pattern as the loading screens, so it is not black.
- 21:52 also dont show the teach holograms for the very weak device tear.
- 22:21 yes, commit and push, then quick deploy to Poki
- 22:31 for the very weak device tier, would it help to skip every second paint and only paint at max 30 frames per second?
- 22:35 no dont add a 30 fps cap, do "The next things to try there are
    updating distant enemies less often" for very weak and weak device tiers.
- 23:00 can we make machines more than 1 room away just stop moving and thinking at all? because only machines near the player can actually detect the player. Do that for all medium, weak and very weak device tiers.
- 23:01 no corridor dont count as a seperate room and belongs to the room before the door.
- 23:43 yes, commit and push, then quick deploy to Poki
- 23:48 please instrumentalise a build with code to track where a very weak device spends its time and what leads to fps drops, give suggestions that would improve the fps without hurting gameplay or screen sharpness (best to least improvement). open a brave report with detailed instructions and explanations which code is using compute cycles on the cpu or long gpu tasks.

## 2026-12-30

- 00:23 /btw whats the estimated time left?
- 02:17 yes, do apply all fixes, record the music as .ogg files, so medium, weak and very weak devices can just load the file once and not waste frame time to synthesize them again. Do the same for sounds. make HUD animations never create layout shifts, use a spreadsheet hand painted with art-desk if needed. on very weak and weak phones limit the time to max 5 seconds for animations like the infinite sign hand and other HUD animations that stay on periodically.
- 02:19 try to only do one game logic step per frame painted, to reduce the doubled or trippled game logic execution, which serves no purpose.
- 02:47 redo the tutorial messurements on the instrumentalised build after all improvements are done and update the report file:///C:/Users/konst/Documents/__p/mega-droid/reports/weak-phone-trace-3.4.3.html and give comparison numbers of how much it really improved.
- 03:30 commit and push when the full test suite passes,deploy quick to poki also.
- 05:06 how much can we save by removing the cranes everywhere in the tutorial level an the wagons on the hanging trails in the blaze level for weak and very weak devices, same for "reducing guiding trails updates to once every 2 seconds and "which rooms are visible" calculated every 2.1 seconds instead of every frame and reducing "which enemy is locked on"-logic to every 3rd frame and "Atlas"-reaction and hints timing to every 1.15 seconds for weak and very weak devices. if those optimisations prove promising, put them on #263 on the roadmap.md. test the impact of "Build rooms in the background in smaller bites"  and update the file:///C:/Users/konst/Documents/__p/mega-droid/reports/weak-phone-trace-3.4.3.html after remeasuring.
- 05:22 /btw whats the estimated time left?
- 05:25 its fine if the cranes are gone for weak and very weak devices, as they only drop crates and not block progress, the tutorial crate should be on the ground from the beginning instead of those devices instead of dropping from the crane, same for the crate golem. include cranes into the room assigment, maybe cranes where rendered everywhere as they didnt belong to a room?
- 05:26 ok, than drop the "Which rooms are visible" every 2.1  idea
- 15:19 can we reduce the amount of triangles for the sky until further reductions create artifacts for weak and very weak phones?
- 15:52 commit, push and deploy quick to Poki
- 15:54 list all assets in the tutorial level by triangles, how many triangles each of the machine contribute, how much do walls contribute per room, doors etc. make it super detailed, so we know exactly which props actually make the game bloated for very weak devices.
- 16:14 do 1 and 2
- 16:15 and 3 for weak and very weak devices
- 19:17 commit all files and push and deploy quick to Poki afterwards
- 19:50 would webworkers help very weak devices? isnt game logic code the bottle neck? cant we externalise some of the game logic code that is not UI and not rendering dependent to a webworker, like e.g. the calculations for the guidance system, the puppy movement, the room visibilty logic, the machines awake logic and probably more, experiment with more than one webworker(probably needs playtest video readout to see any gain or loose).
- 22:07 ok, do update the HUD every second frame for very weak phones. are there maybe too many repaints due to too many layout shifts? check what the browser is wasting time on. would a UI without Vue.js help? or making Vue.js update none-reactive?
- 22:12 also trace the game logics, what part of the game logic is contributing how much to a weak and very weak phones frame execution, instrumentalise a special build and list all section of the game code that contributes to the computation and open a structured brave report detailing it. Where is saving potential for a very weak phone?
- 23:23 update the compass only every 4th frame, just like the level progress bar. Do "A leaner UI", "Three small ones together", "Crimson posed once per picture" and "Fewer separate things to draw", "Coarser steps for shots, traps and striking machines"  from file:///C:/Users/konst/Documents/__p/mega-droid/reports/game-logic-3.5.2.html fow weak and very weak devices. And create lower triangles Flux cannon arm model while keeping the same visual quality, during the walking(outside of beaming in and out) the cannon arm is never seen from below, so those triangles can be cut below the cannon arm and those that are never visible outside cutscenes and the 3d lab top-down camera view (try to aim for less then 1k triangles for the cannon arm without loosing much visual quality).
- 23:24 remove the compass for weak and very weak devices completely please
- 23:26 make sure to disable tutorial lessons game logic code after the tutorial was done(so bypassing the requests and conditions) or the holograms are turned off (e.g. for weak devices and very weak devices)
- 23:49 continue

## 2026-12-31

- 00:29 yes, commit and push, then quick deploy to Poki
- 15:10 also rework the magnet master levels cranes to have not too much triangles, as its quite round when I looked at it in version 1.4.2
- 15:25 yes, do the magnet rails too, then commit and push
- 15:26 yes do the magnet rails on the floor next.
- 15:29 do #Event-Analysis, and derive the absolute 5 best action points to go forward, so we can reach 8 mins. right now the player fit tests seem to cap at 55% engagement and ~6 minute of average playtime, why is that so? is everyone dropping off latest after winning against Blaze Master? Where is the sinkwhole draining the most players, what could we do to prevent players to drop at that moment? Maybe the room before was already not interesting enough to keep playing? Do your absolute best at analyzing 3.4.0 - 3.5.3 playtests
- 16:29 it seems several players hate the belt room, can we make an easier alternative route the default and only allow players who are curious about the conveyor belts in the tutorial room to enter the belts, the door you enter through should lead to a slightly elevated platform with the ladder seen by the player first and the belts in the left half of the screen, so that the player can see the enemies on the top platform and the belts at the same time and can decide with path he goes, right around the elevated platform is a third path with only 2 green rotor drones and a violet rotor drone, so the player can take the easiest route if he wishes to and is eager to explore(the triangle count in the room should not exceed 70k if possible, especially for weak and very weak devices).
- 16:41 remove the time constraint on Crismons fight with the steel-hound, Crimson does ~15% of what Flux can dish out, the fight should keep looping if  the player does not contribute, with the players contribution the fight should be finishable in  ~30 seconds, but dont artifically adjust Crimsons damage to meet the time estimate, let Crimson still do his finishing move when the Steel-Hound falls below 10% of his max Hp with an epic overloaded charged shot that he starts charging latest when Steel hound falls below 12% hp. Crimson shows off hit overcharged charged shot 1-2 times during the fight before the final blow. for the first 4 room connections spawn a small red rotor drone in the corridor between the current room and the next room, but the drone does not move, but just shoots at the player, so his attention is lead to the next room. Sometimes its no clear where the next is, so make the entrance to the corridor leading the door moving you forward a slightly special one, I was thinking of a non-rectengular, but cut corner wall section with a slight color change, so the player is attracter better toward the next door and sees it better if he accidentally walks backwards(keep this efficient, even for weak and very weak devices, no round shapes).
- 17:07 show a rendered version of the leaderboard ranking in a similar way like this in the 3d lab instead of the seperate menu, but with our Mega Droid art-style and UI design[Image #81]. crates should drop from the high sky instead of dropping from cranes for weak and very weak devices.
- 17:19 commit and push and deploy-quick to Poki when done
