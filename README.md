# Tide Island

A 3D survival game for the browser. Every day the sea drains away from the island and uncovers what it drowned. Every night it comes back, a little higher than before.

**Play: https://zach-shirley.github.io/island-survival/**

![A boat on a hill under a red moon](docs/cover.jpg)

**Status:** finished and playable from start to ending. Free, no account, nothing collected. The game saves in your own browser.

## The idea

There is a boat stranded on a hillside, far above the beach. The tides are growing. On the seventh night the big tide will climb high enough to float it.

Until then, each low tide goes out farther than the last: first kelp flats, then a coral garden, a drowned village, a ship graveyard and, at the lowest ebb, the deep. What you need to rebuild the boat is down there. So is the water, on its way back.

- Gather, craft, cook, and build a camp. When you place something, the game tells you which night the sea will reach it and whether crabs can.
- **Tide bells** hang on the sea bed. Ring one and the sea stands still for three hours. That night it comes back faster and a metre higher. One ring a day.
- Two places are entirely optional: the bones of a whale, and a lighthouse lying on its side. What you carry back from them changes the last voyage.
- Four needs: health, food, water and warmth.
- Trouble comes from the sea, the cold, storms, long falls, and crabs that come ashore with the water at night.
- Tools open the map: mud shoes, a pry bar, a climbing rope, an air skin.
- The boat still has to get out. The voyage is steered by hand through sea stacks, gusts and swells, and the ending changes with what you found.
- If you miss the big tide, another comes four nights later. No save can become unwinnable.
- Two ways to play. In **Castaway** you wake at camp after a death with your tools. In **One life**, death ends the game.

| | |
|---|---|
| ![Wrecks on the drained seabed](docs/graveyard.jpg) | ![Coral garden at low tide](docs/coral.jpg) |
| ![A lighthouse lying on its side](docs/light.jpg) | ![A glowing whale leads the boat out](docs/voyage.jpg) |
| ![The hill at dusk](docs/dusk.jpg) | ![Kelp flats going under](docs/sea.jpg) |

## How to play

| Key | Does |
|---|---|
| W A S D, mouse | Walk and look |
| Shift, Space, C | Sprint, jump or swim up, dive |
| E (hold) | Gather, use, open |
| Left click | Use the tool in your hands |
| Tab | Pack: craft, build, boat, map, journal |
| F, Q | Eat, drink |
| P or Esc | Pause, controls, settings |

On a touch screen, drag on the left to walk, drag on the right to look, and use the buttons. A mouse and keyboard is better.

A first game is meant to take one to two hours.

## Run it

There is no build step.

```
node tools/serve.mjs 5173
```

Then open http://localhost:5173. It needs WebGL 2.

To run the checks: `npm install`, then:

```
npm test            # scripted players finish whole games, and nobody gets trapped
npm run test:page   # real keys, clicks and touch in a real browser
```

The browser check expects Playwright's Chromium on Windows.

## What was tested

**Whole games by scripted players** (Castaway, 8 islands each, stopped at day 19). Times are play time, without menus.

| Style | Reached the ending | Shortest / middle / longest | Never died |
|---|---|---|---|
| Careful | 8 of 8 | 38 / 62 / 107 min | 8 of 8 |
| Average | 8 of 8 | 35 / 56 / 91 min | 4 of 8 |
| Average, rings every bell it can | 6 of 8 | 35 / 37 / 53 min | 3 of 8 |
| Expert | 7 of 8 | 34 / 37 / 89 min | 5 of 8 |
| Expert, rings bells on the deep days | 8 of 8 | 34 / 50 / 87 min | 2 of 8 |
| Fights everything, never sleeps | 8 of 8 | 52 / 69 / 103 min | 0 of 8 |
| Careless | 5 of 8 | 46 / 76 / 117 min | 0 of 8 |
| Reckless | 4 of 8 | 48 / 84 / 91 min | 0 of 8 |
| Hides uphill | 0 of 8 | | 0 of 8 |
| Does nothing | 0 of 8 | | 0 of 8 |

- The unfinished runs of the first eight styles ran out of days, not out of chances: the tide returns every fourth night.
- In One life: careful 8 of 8 finished, average 4 of 8, average with bells 3 of 8, careless 0 of 8.
- Ringing bells is a trade, not an upgrade: those players tended to finish sooner and died more often.
- Every bell, whale rib and the lens can be reached from the boat hill and back within one low tide. No scripted player collected all of them in one run.
- About 400 starting spots across two sets were walked home by real movement. None trapped the player. Two more points turned out to be inside solid rock, where a player cannot stand.
- A real browser with real keys, clicks and touches: gathering, crafting, building, cooking, menus, pause, mute, picture quality, reload and saves, death, a lost graphics context, ringing a bell, lighting the beacon, sailing, the ending, and phone sizes 375x812 and 812x375.
- A second AI tester played days 4 and 5 cold. It found a screen that stayed dark after getting up early from a rest, sheets of false foam on flat ground, and silent warnings for cold and for fires in a storm. All are fixed. It read about the bells but never rang one, and it did not reach the voyage.
- An AI tester played the first day cold. Its report led to the glints on things you can pick up, labels on the tide chart and a clearer mussel goal, among other fixes.
- About 25 to 35 frames a second at High, 1280x720, on integrated Intel graphics while the computer was busy.

**Not tested:** a real phone, Safari or Firefox, the sound by ear, a strong graphics card, and how hard or how long it feels to a person. Scripted players are faster and more patient than people, so the one-to-two-hour figure is an estimate.

## Known limits

- It is a small island drawn with simple shapes. The animals are crabs, fish, gulls and one whale.
- Starting takes a few seconds while the graphics are prepared, longer on a busy or older computer.
- One save at a time, kept in one browser. Clearing browser data deletes it.
- Integrated graphics may need Medium or Low picture quality. The game lowers its own resolution if it runs slowly.
- One life is hard. Most careless scripted players died in the first storm or the day after it.

## The story

Zach Shirley asked for "some sort of little survival game" with real ambition behind it. Claude, Anthropic's AI model, designed and built it in Claude Code on 22 December 2026: the rules, the island, the code, the shaders, the sounds and the words. The starting question was what an island game would be if the island itself changed size every day.

The rules run without any drawing, so scripted players could finish hundreds of games while the balance was being worked out. Another AI model played the opening without instructions to find what was confusing.

## Credits

- Code, models, textures and sound are generated by the code in this repository. No outside art or audio is used.
- [Three.js](https://threejs.org) 0.188 draws the 3D. MIT license, notice in `vendor/THREE-LICENSE.txt`.
- [Playwright](https://playwright.dev) runs the browser checks. It is not part of the game.
- Ines Marrow and everyone else in the journal are invented.

All rights reserved; source is public to read.
