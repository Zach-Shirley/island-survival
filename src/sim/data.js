// Items, things to gather, recipes and structures. Plain data; numbers here are the balance.
export const HOUR = 34; // real seconds per game hour: a day is about 13 and a half minutes
export const BASE_LOAD = 30, BASKET_LOAD = 22;

// w: weight. key: never dropped or lost. food/drink/warm: effect when eaten.
export const ITEMS = {
  wood: { name: 'Driftwood', w: 1 }, stone: { name: 'Stone', w: 1 }, fibre: { name: 'Fibre', w: .25 }, cord: { name: 'Cord', w: .25 },
  timber: { name: 'Timber', w: 2 }, resin: { name: 'Resin', w: .25 }, shell: { name: 'Shell', w: .25 }, reed: { name: 'Reed', w: .25 },
  clay: { name: 'Clay', w: 1 }, kelp: { name: 'Kelp', w: .5 }, sponge: { name: 'Sponge', w: .25 }, jelly: { name: 'Glow jelly', w: .25 },
  feather: { name: 'Feather', w: .1 }, iron: { name: 'Iron scrap', w: 1 },
  berry: { name: 'Berries', w: .2, food: 6, drink: 3 }, coconut: { name: 'Coconut', w: .7, food: 9, drink: 16 }, egg: { name: 'Gannet egg', w: .3, food: 13 },
  raw: { name: 'Raw seafood', w: .5, food: 9, drink: -7 }, cooked: { name: 'Cooked seafood', w: .5, food: 24, warm: 6 }, dried: { name: 'Dried seafood', w: .2, food: 17, drink: -2 },
  salve: { name: 'Sponge salve', w: .3, heal: 40 }, torch: { name: 'Torch', w: .5 },
  bronze: { name: 'Bronze pin', w: 1, key: 1 }, cloth: { name: 'Sailcloth', w: 1.5, key: 1 }, spar: { name: 'Ship\'s spar', w: 10, key: 1 }, compass: { name: 'Keeper\'s compass', w: .5, key: 1 },
  axe: { name: 'Stone axe', w: 0, key: 1, tool: 1 }, ironaxe: { name: 'Iron axe', w: 0, key: 1, tool: 1 }, spear: { name: 'Spear', w: 0, key: 1, tool: 1 }, harpoon: { name: 'Iron harpoon', w: 0, key: 1, tool: 1 },
  flask: { name: 'Shell flask', w: 0, key: 1, tool: 1 }, jar: { name: 'Clay jar', w: 0, key: 1, tool: 1 }, basket: { name: 'Reed basket', w: 0, key: 1, tool: 1 }, shoes: { name: 'Mud shoes', w: 0, key: 1, tool: 1 },
  rope: { name: 'Climbing rope', w: 0, key: 1, tool: 1 }, pry: { name: 'Pry bar', w: 0, key: 1, tool: 1 }, lantern: { name: 'Glow lantern', w: 0, key: 1, tool: 1 }, coat: { name: 'Oilskin coat', w: 0, key: 1, tool: 1 },
  airskin: { name: 'Air skin', w: 0, key: 1, tool: 1 }, almanac: { name: 'Tide almanac', w: 0, key: 1, tool: 1 },
  bone: { name: 'Whale rib', w: 4, key: 1 }, lens: { name: 'Lamp lens', w: 3, key: 1 }, keel: { name: 'Iron keel shoe', w: 12, key: 1 }, crank: { name: 'Gate crank', w: 2, key: 1 },
};

// yields [item, min, max]. again: days until it is back. tide: the sea brings it back.
export const NODES = {
  drift: { name: 'Driftwood', verb: 'Gather', time: .5, yields: [['wood', 2, 3]], again: 1, tide: 1 },
  stone: { name: 'Loose stone', verb: 'Pick up', time: .4, yields: [['stone', 1, 2]], again: 1 },
  grass: { name: 'Long grass', verb: 'Pull', time: .5, yields: [['fibre', 2, 3]], again: 1 },
  bush: { name: 'Berry bush', verb: 'Pick', time: .8, yields: [['berry', 3, 4]], again: 2 },
  palm: { name: 'Coconut palm', verb: 'Shake', time: 1.2, yields: [['coconut', 1, 2]], again: 2 },
  tree: { name: 'Leaning pine', verb: 'Fell', time: 2.6, need: 'axe', yields: [['timber', 2, 2], ['resin', 1, 2], ['wood', 1, 2]], again: 3 },
  mussel: { name: 'Mussels', verb: 'Prise off', time: .8, yields: [['raw', 1, 2], ['shell', 1, 1]], again: 1, tide: 1 },
  kelp: { name: 'Kelp', verb: 'Cut', time: .8, yields: [['kelp', 2, 3]], again: 1, tide: 1 },
  fish: { name: 'Stranded fish', verb: 'Spear', time: .7, need: 'spear', yields: [['raw', 2, 3]], again: 1, tide: 1 },
  reed: { name: 'Reeds', verb: 'Cut', time: .6, yields: [['reed', 2, 3]], again: 2 },
  clay: { name: 'Clay bank', verb: 'Dig', time: 1.0, yields: [['clay', 2, 2]], again: 1 },
  nest: { name: 'Gannet nest', verb: 'Take', time: .8, yields: [['egg', 1, 2], ['feather', 2, 3]], again: 2 },
  scrap: { name: 'Rusted iron', verb: 'Work loose', time: .9, yields: [['iron', 1, 1]], again: 2, tide: 1 },
  jelly: { name: 'Glow jelly', verb: 'Lift', time: .7, yields: [['jelly', 1, 2]], again: 1, tide: 1 },
  sponge: { name: 'Sponge', verb: 'Cut', time: .7, yields: [['sponge', 1, 2]], again: 1, tide: 1 },
  hulk: { name: 'Ship\'s timbers', verb: 'Break up', time: 1.8, need: 'axe', yields: [['timber', 2, 3], ['iron', 0, 1]], again: 2, tide: 1 },
  crate: { name: 'Sealed crate', verb: 'Pry open', time: 1.5, need: 'pry', loot: 1, again: 4, tide: 1 },
  bronze: { name: 'Bronze door pins', verb: 'Pry out', time: 1.6, need: 'pry', yields: [['bronze', 1, 1]], again: 0 },
  cloth: { name: 'Sailcloth', verb: 'Cut down', time: 1.4, need: 'axe', yields: [['cloth', 1, 1]], again: 0 },
  spar: { name: 'Sound spar', verb: 'Cut free', time: 4, need: 'ironaxe', yields: [['spar', 1, 1]], again: 0 },
  chest: { name: 'Surveyor\'s box', verb: 'Open', time: 1, yields: [['iron', 3, 3], ['cord', 3, 3]], again: 0 },
  almanac: { name: 'Keeper\'s desk', verb: 'Search', time: 1, yields: [['almanac', 1, 1]], again: 0 },
  compass: { name: 'Bell-keeper\'s locker', verb: 'Pry open', time: 2.5, need: 'pry', yields: [['compass', 1, 1]], again: 0 },
  bone: { name: 'Whale rib', verb: 'Cut free', time: 2, need: 'axe', yields: [['bone', 1, 1]], again: 0 },
  lens: { name: 'Lamp lens', verb: 'Pry loose', time: 2.5, need: 'pry', yields: [['lens', 1, 1]], again: 0 },
  keel: { name: 'Pilot boat\'s keel shoe', verb: 'Lever off', time: 3, need: 'pry', yields: [['keel', 1, 1]], again: 0 },
  crank: { name: 'Iron crank', verb: 'Take', time: 1, yields: [['crank', 1, 1]], again: 0 },
  wrack: { name: 'Tide wrack', verb: 'Pick through', time: .9, yields: [], again: 1 },
  page: { name: 'Journal page', verb: 'Read', time: .3, again: 0 },
};
export const NEED_TEXT = { axe: 'Needs an axe', spear: 'Needs a spear', pry: 'Needs a pry bar', ironaxe: 'Needs an iron axe' };

// fire: must stand by a lit fire. gives defaults to 1.
export const RECIPES = {
  cord: { cost: { fibre: 3 }, gives: 1, note: 'Twisted grass. Holds everything together.' },
  axe: { cost: { wood: 2, stone: 2, cord: 1 }, note: 'Fells trees and breaks up wrecks.' },
  flask: { cost: { shell: 2, cord: 1 }, note: 'Carries 4 drinks from the Basin.' },
  spear: { cost: { wood: 2, stone: 1, cord: 1 }, note: 'Spears fish in tide pools. Keeps crabs off.' },
  torch: { cost: { wood: 1, fibre: 2 }, note: 'Four minutes of light. Crabs keep back from fire.' },
  basket: { cost: { reed: 6, cord: 2 }, note: 'Carry much more. Reeds grow in the eastern marsh.' },
  shoes: { cost: { reed: 4, cord: 2 }, note: 'Walk the sea bed at full speed.' },
  salve: { cost: { sponge: 1, kelp: 1 }, note: 'Heals wounds.' },
  jar: { cost: { clay: 3 }, fire: 1, note: 'Carries 9 drinks. Replaces the flask.' },
  pry: { cost: { iron: 3 }, fire: 1, note: 'Opens sealed crates and works old fittings loose.' },
  rope: { cost: { cord: 4, iron: 1 }, fire: 1, note: 'Climb the cliff to the Crown.' },
  ironaxe: { cost: { iron: 3, wood: 1, cord: 1 }, fire: 1, note: 'Twice as fast. Cuts a ship\'s spar.' },
  harpoon: { cost: { iron: 2, wood: 2, cord: 1 }, fire: 1, note: 'Hits twice as hard as a spear.' },
  lantern: { cost: { jelly: 3, shell: 1, cord: 1 }, note: 'Cold light that never burns out, even underwater.' },
  airskin: { cost: { kelp: 4, sponge: 2, resin: 2 }, note: 'Stay under for 50 seconds instead of 20.' },
  coat: { cost: { feather: 5, kelp: 4, resin: 3, cord: 2 }, note: 'Keeps rain and cold water off.' },
};

// flood: metres of water above its floor that it survives.
export const STRUCTS = {
  fire: { name: 'Campfire', cost: { wood: 3, stone: 3 }, r: .7, flood: .15, note: 'Warmth, cooking, and crabs stay away.' },
  leanto: { name: 'Lean-to', cost: { wood: 4, fibre: 4 }, r: 1.5, flood: .5, note: 'Sleep and rest. Cuts wind and rain.' },
  hut: { name: 'Stilt hut', cost: { timber: 8, reed: 6, cord: 4 }, r: 2.2, flood: 3.2, note: 'Survives 3 m of flood. Crabs cannot get in.' },
  catcher: { name: 'Rain catcher', cost: { wood: 3, kelp: 3, cord: 1 }, r: .9, flood: .6, note: 'Fills with dew, and fast in rain.' },
  rack: { name: 'Drying rack', cost: { wood: 4, cord: 2 }, r: 1, flood: .6, note: 'Dries seafood so it keeps. The boat needs it.' },
  trap: { name: 'Fish trap', cost: { reed: 4, cord: 1 }, r: .8, flood: 99, note: 'Set it where the tide will cover it. Empty it when the sea leaves.' },
  store: { name: 'Store chest', cost: { timber: 3, cord: 1 }, r: .8, flood: 99, note: 'Holds what you cannot carry. Survives the sea.' },
  stakes: { name: 'Stake fence', cost: { wood: 4, cord: 1 }, r: 1.2, flood: 2, note: 'Blocks and hurts crabs.' },
};

export const BOAT = {
  planks: { name: 'Patch the hull', cost: { timber: 12, resin: 8, iron: 4 }, where: 'Pines from Leanwood, and iron for nails.' },
  pins: { name: 'Pin the keel', cost: { bronze: 5 }, where: 'The Drowned Village, to the east, had bronze doors.' },
  mast: { name: 'Step the mast', cost: { spar: 1 }, where: 'The Ship Graveyard, south-west. Bring an iron axe.' },
  sail: { name: 'Bend the sail', cost: { cloth: 4, cord: 4 }, where: 'Sailcloth hangs in the Ship Graveyard.' },
  compass: { name: 'Mount the compass', cost: { compass: 1 }, where: 'The Bell Deep, far to the north. Only the lowest tides reach it.' },
  stores: { name: 'Lay in stores', cost: { dried: 6 }, where: 'Dry seafood on a rack.' },
  brace: { name: 'Brace her with whalebone', cost: { bone: 3 }, opt: 1, where: 'Not needed to sail, but she takes half as much again before the reef holes her. Look in the south-east.' },
  keel: { name: 'Shoe her keel with iron', cost: { keel: 1 }, opt: 1, where: 'Not needed to sail. With that weight under her, gusts and swells do less than half the harm.' },
};

export const PAGES = [
  { t: 'The tide book', b: 'Low water at one in the afternoon, high water at one in the morning. That never changes. How far it goes changes every day. — Ines Marrow, tide surveyor' },
  { t: 'The boat on the hill', b: 'They thought I was mad to build her so far up. But there are barnacles on the pines, and barnacles do not climb.' },
  { t: 'What comes ashore', b: 'The crabs keep to the water\'s edge. At night the edge comes to you. They will not climb more than a few metres above it, and they hate fire.' },
  { t: 'The sandbar', b: 'I crossed to Gannet Rock dry-shod and nearly swam home. The bell saved me. It rings when the tide turns. When you hear it at midday, start walking.' },
  { t: 'The village', b: 'Eleven houses, all with bronze pins in the doors. Good bronze does not mind the sea. It only wants a bar and some patience.' },
  { t: 'The graveyard', b: 'Nine ships. Not one was wrecked by a storm. The water simply left, and they were on top of it.' },
  { t: 'From the Crown', b: 'I counted from here. The sea grows for {grow} days, then comes over everything but this rock. After that the big tide returns every fourth night. Light the beacon and the reef will show itself.' },
  { t: 'The locker', b: 'My knees will not manage the reef now, and I find I do not mind. The compass is in the locker. The boat is for whoever the sea brings next. Go on the big tide. Steer south.' },
  { t: 'The small bells', b: 'I hung four bells where the tide runs. Ring one and the sea stands still for three hours. I do not know why it listens. But what is held back comes home in a hurry, and a metre higher that night. Once a day, no more. Use it when an hour is worth more than your camp.' },
  { t: 'The one that stayed', b: 'She came over the wall on the greatest tide I ever measured and could not leave with it. Another of her kind passes on every big tide and calls down to her. I rang all four bells once, to be company. It stopped, and it waited.' },
  { t: 'The light', b: 'The lamp went over in the first year. The glass is whole. If someone carried it up to the Crown the beacon would throw a road across the reef, bright enough to steer by.' },
  { t: 'The fish harbour', b: 'The village kept its fish behind this wall, with a net across so no tide could take them. The night the big one was stranded, her small one came in here after the herring, and now it cannot leave. The gate is old and will open once. At low water it would empty the place, and there is good iron on the floor. With the sea level at the wall, it could swim out. I have stood here with the crank in my hand on four different days. Now I have left it with the mother, at the Ribs, far to the south-east. Whoever opens this should see her first.' },
];
