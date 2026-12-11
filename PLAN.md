# ridge (ridgesmp.net)

from the outside its a dead minecraft server page. type `moo` (or tap the grass block 5 times) and its ridge,
its own game site. bob unblockings games and tools are hosted right here (the container clones the bob repo
and pulls it every hour), with stuff neither bob nor landon.cool has.

## done tonight (first ~2h)

- [x] serves bob's /g, /tools and /assets straight from a git clone, updates hourly
- [x] new look, not bob green or landon gold
- [x] home: game of the day, keep playing, trending this week (by real minutes played), every game with search, categories, 6 sorts, random
- [x] live: "x here now" in the header and "x playing" on every game card (server sent events + 20s heartbeat)
- [x] player: like button, fullscreen, about:blank, restart, who else is playing, your time on it, more from the same category
- [x] top: most played, most time spent, most liked, this week
- [x] cloud saves: every games save plus your stats go up under a code like `moo-creeper-123`, load it anywhere. only the browser that made it can overwrite it
- [x] requests with votes
- [x] you: time, games tried, likes, 13 achievements with popups
- [x] panic: ` or esc twice turns it back into the dead minecraft page and kills the game
- [x] stuff: bob tools open inside ridge, plus links to landon.cool's best pages

## round 2

- [x] party: make one, friends join with a 4 letter code, see what everyone is playing live, join them in one click, popups when someone switches games
- [x] weekly challenges: 3 a week, same for everyone, progress bars, finishing all 3 gets a badge
- [x] speedrun timer over the game and a fastest times board per game (honor system, best time per person)
- [x] ridge originals: ridgle (daily minecraft word game, answer never leaves the server, shows how everyone did) and the cow oracle
- [x] save offline: pins a game into the browser cache with a service worker so it runs with no internet
- [x] admin at /admin: online now, plays, hours, parties, cloud usage, last 14 days, mark requests added or hide them. key is in /srv/server/ridgesmp-site/data/admin-key.txt
- [x] 5 more achievements (18 total)

## still to do

- [ ] cool.ridgesmp.net and bob.ridgesmp.net are still plain mirrors, keep or drop
- [ ] party chat (needs some kind of filter first)
- [x] your cow at /cow: eats hay you earn by playing, likes and ridgles keep it happy, levels with play time
- [x] ridgle streak and win rate
- [ ] ridgle monthly leaderboard
