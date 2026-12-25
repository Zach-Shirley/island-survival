# Tide Island

A 3D survival game for the browser. Every day the sea drains away from the island and uncovers what it drowned. Every night it comes back, a little higher than before.

**Play: https://zach-shirley.github.io/island-survival/**

![A boat on a hill under a red moon](docs/cover.jpg)

**Status:** finished and playable from start to ending. Free, no account, nothing collected. The game saves in your own browser.

## The idea

There is a boat stranded on a hillside, far above the beach. The tides are growing. On the tenth night the big tide will climb high enough to float it.

Until then, each low tide goes out farther than the last: first kelp flats, then a coral garden, a drowned village, a ship graveyard and, at the lowest ebb, the deep. What you need to rebuild the boat is down there. So is the water, on its way back.

- Gather, craft, cook, and build a camp. When you place something, the game tells you which night the sea will reach it and whether crabs can.
- **The sea leaves things behind.** Each night's high water drops a line of tide wrack along the shore: wood, fibre, rope and, after higher tides, better finds. Pick through it before the next tide takes it back.
- **Waiting is short.** Sit down and watch the sea, and hours pass in seconds. You still get hungry, thirsty and cold at the full rate, and you get up if anything comes near.
- **Tide bells** hang on the sea bed. Ring one and the sea stands still for three hours. That night it comes back faster and a metre higher. One ring a day.
- **The Held Harbour.** When the sea goes out, one piece of it stays behind: an old stone harbour, still full, with a young whale shut inside. Its gate opens once, and the tide decides what happens. Open it at low water and the harbour empties, so you can climb down for the iron that makes your boat steady. Wait for the sea to come back up to the wall and the whale swims out, but then you have to swim home. Either one changes the last voyage and the ending. You can also leave it alone.
- Two more places are entirely optional: the bones of a whale, and a lighthouse lying on its side. What you carry back from them changes the last voyage.
- Four needs: health, food, water and warmth.
- Trouble comes from the sea, the cold, storms, long falls, and crabs that come ashore with the water at night.
- Tools open the map: mud shoes, a pry bar, a climbing rope, an air skin.
- The boat still has to get out. The voyage is steered by hand through sea stacks, gusts and swells, and the ending changes with what you found.
- If you miss the big tide, another comes four nights later. No save can become unwinnable.
- Two ways to play. In **Castaway** you wake at camp after a death with your tools. In **One life**, death ends the game.

| | |
|---|---|
| ![Wrecks on the drained seabed](docs/graveyard.jpg) | ![Coral garden at low tide](docs/coral.jpg) |
| ![Inside the lighthouse that lies on its side](docs/light.jpg) | ![The glowing whale at sea on the big tide night](docs/voyage.jpg) |
| ![A young whale under the net of the Held Harbour](docs/harbour.jpg) | ![The drowned village and its well](docs/village.jpg) |
| ![The sea coming back at sunset](docs/dusk.jpg) | ![The front of the returning tide](docs/sea.jpg) |

## How to play

| Key | Does |
|---|---|
| W A S D, mouse | Walk and look |
| Shift, Space, C | Sprint, jump or swim up, dive |
| E (hold) | Gather, use, open |
| Left click | Use the tool in your hands |
| Tab | Pack: craft, build, boat, map, journal |
| F, Q | Eat, drink |
| Z | Sit and watch the sea: pick how long, and see what it costs first |
| P or Esc | Pause, controls, settings |

The game fills the screen when you play and holds the mouse while it runs. If anything takes the mouse away, or you switch to another window, it stops until you click. Turn full screen off in Settings, or with the button on the title and pause screens.

On a touch screen, drag on the left to walk, drag on the right to look, and use the buttons. A mouse and keyboard is better.

A first game is meant to take one to two hours, more if you go after every bell and both optional places.

## Run it

There is no build step.

```
node tools/serve.mjs 5173
```

Then open http://localhost:5173. It needs WebGL 2.

To run the checks: `npm install`, then:

```
npm test            # scripted players finish whole games, nobody gets trapped, and old saves still work
npm run test:page   # real keys, clicks and touch in a real browser
npm run test:mouse  # holding the mouse, switching away, and full screen in and out
npm run test:full   # one whole game in the browser with every extra, then the voyage
```

The browser check expects Playwright's Chromium on Windows.

## What was tested

**Whole games by scripted players** (Castaway, 12 islands each, stopped at day 19 unless already sailing). Times are play time, without menus.

| Style | Reached the ending | Shortest / middle / longest | Never died |
|---|---|---|---|
| Careful | 12 of 12 | 40 / 55 / 58 min | 12 of 12 |
| Average | 12 of 12 | 38 / 51 / 74 min | 10 of 12 |
| Average, never goes to the Held Harbour | 12 of 12 | 33 / 40 / 68 min | 8 of 12 |
| Average, rings every bell it can | 12 of 12 | 43 / 52 / 73 min | 11 of 12 |
| Expert | 12 of 12 | 36 / 44 / 53 min | 10 of 12 |
| Expert, rings bells on the deep days | 12 of 12 | 37 / 45 / 52 min | 10 of 12 |
| Collects everything: four bells, brace, lens, lit lighthouse, harbour | 12 of 12 | 48 / 60 / 74 min | 8 of 12 |
| Fights everything, never sleeps | 12 of 12 | 59 / 63 / 72 min | 3 of 12 |
| Careless | 12 of 12 | 47 / 52 / 58 min | 6 of 12 |
| Reckless | 12 of 12 | 59 / 67 / 88 min | 0 of 12 |
| Hides uphill | 0 of 12 | | 0 of 12 |
| Does nothing | 0 of 12 | | 0 of 12 |

**Time spent waiting** (standing about for the tide, night or weather, sitting, and the rest screen), same players and islands, before sitting and wrack were added and now:

| Style | Before | Now | Longest wait on your feet |
|---|---|---|---|
| Careful | 22% | 11% | 282 s, now 69 s |
| Average | 27% | 13% | 279 s, now 71 s |
| Expert | 23% | 13% | 282 s, now 69 s |
| Careless | 34% | 14% | 678 s, now 111 s |

- In One life, first 12 islands: careful 12 of 12 finished, average with bells 11 of 12 in the version before this one. Over 60 islands: average 48 of 60, careless 15 of 60.
- A second careless player does exactly the same, except that it acts on the game's storm, cold and tide warnings: 43 of 60 finished. That run showed the old storm warning came late and never said the surge would flood the camp. It now comes about two real minutes earlier and says so. No damage or temperature number was changed.
- Every death was traced to its cause. Three were unfair and are fixed: a lean-to did not always cover the person asleep in it, so a storm night could kill in bed; crabs could gather unseen at the feet of someone sitting just out of reach; and nearly every crab was a big one by the later big tides. Cold now wakes you while you can still act. Part of the improvement also comes from fixing a scripted player that stood in the rain all night. The deaths left come from ignoring the cold, staying near Old Claw, or waiting for the boat with no fire.
- Whole games with every extra were played in a real browser, one freeing the whale and one emptying the harbour, by a scripted player under the normal rules: all four bells, the whalebone brace, the lens and the lit lighthouse, then the voyage in real time and the full ending. The harbour part was also played at normal speed, from the walk out to the swim home.
- A swimmer was floated over 3,312 spots around the harbour, with the gate shut, freed and open, and walked home after the tide fell. This found one real trap behind the gate, now closed.
- A save from the version before the Held Harbour loads, keeps its own tide calendar, and was played to the end both ways.
- Ringing bells is a trade, not an upgrade: those players did not finish sooner.
- Every bell, whale rib and the lens can be reached from the boat hill and back within one low tide.
- About 600 starting spots across three sets were walked home by real movement. The path-finder gave up on three, and the player could walk out of each of those by hand.
- A real browser with real keys, clicks and touches: gathering, crafting, building, cooking, menus, pause, mute, picture quality, reload and saves, death, a lost graphics context, sitting out a tide, picking through wrack, climbing the rope, ringing a bell, lighting the beacon, sailing, the ending, and phone sizes 375x812 and 812x375.
- A second AI tester played days 4 and 5 cold. It found a screen that stayed dark after getting up early from a rest, sheets of false foam on flat ground, and silent warnings for cold and for fires in a storm. All are fixed. It read about the bells but never rang one, and it did not reach the voyage.
- An AI tester played the first day cold. Its report led to the glints on things you can pick up, labels on the tide chart and a clearer mussel goal, among other fixes.
- Frame rate in real play at the Auto picture setting, on integrated Intel graphics while the computer was busy (23 December): 40 to 53 frames a second on average in a 1280x720 window and 40 to 48 at 1920x1080, drawn at about 1200x680 in both. The slowest frame in twenty was usually 24 to 38 a second. The version before, measured in turn, was level on average and slower in its worst moments. At the fixed High setting the richer places cost more: about 13% longer a frame on average, and up to half as long again in the coral. A repeat on 24 December was thrown out because the computer was too busy for the numbers to mean anything.
- No hitch when you first walk into a place. The graphics programs are all built before play, apart from two small ones at the Held Harbour (about 40 ms). `tests/hitch.mjs` counts them, which holds even on a busy computer.
- Loading is slower than in the version before: about 6.4 seconds until you can play, against 3.7. That is the middle of six loads each, taking turns, with the computer 70 to 85% busy.
- Holding the mouse and full screen, in a real browser (`tests/mouse.mjs`): the mouse refused, lost, or refused for a moment after Escape; switching away; and full screen in and out from the button, the setting and the browser. The game never ran without the mouse. Escape and switching away were imitated, not done on a real desktop with two monitors.
- A save made on the live site with the version before opened on day 6 with everything in place, at 1280x720, 1024x600 and 375x812 (`tests/carry.mjs`).

**Not tested:** a real phone, Safari or Firefox, an unloaded computer, the sound by ear, and how hard or how long it feels to a person. Scripted players are faster and more patient than people, so the one-to-two-hour figure is an estimate.

## Known limits

- It is a small island. The animals are crabs, small shore creatures, fish, gulls and two whales. All of it is modelled in code, so trees, palms and sea stacks are still plainer than the wrecks, houses and coral.
- Starting takes several seconds while the island is built and the graphics are prepared, longer on a busy or older computer.
- One save at a time, kept in one browser. Clearing browser data deletes it.
- On integrated graphics the Auto setting draws a large window a little softer to keep it smooth. Low, Medium and High can be chosen by hand.
- One life is hard. Three in four careless scripted players died, most of them around the first storm on night 4. Of those who listened to the warnings, about one in four did.

## The story

Zach Shirley asked for "some sort of little survival game" with real ambition behind it. Claude, Anthropic's AI model, designed and built it in Claude Code on 22 December 2026: the rules, the island, the code, the shaders, the sounds and the words. The starting question was what an island game would be if the island itself changed size every day.

The rules run without any drawing, so scripted players could finish hundreds of games while the balance was being worked out. Another AI model played the opening without instructions to find what was confusing.

## Credits

- Code, models, textures and sound are generated by the code in this repository. No outside art or audio is used.
- [Three.js](https://threejs.org) 0.188 draws the 3D. MIT license, notice in `vendor/THREE-LICENSE.txt`.
- [Playwright](https://playwright.dev) runs the browser checks. It is not part of the game.
- Ines Marrow and everyone else in the journal are invented.

All rights reserved; source is public to read.
