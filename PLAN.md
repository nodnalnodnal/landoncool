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

## next (~3-4h)

- [ ] party mode: make a room, friends join with a code, see what each other are playing live
- [ ] weekly challenges (play 3 puzzle games, 30 min of shooters) with badges
- [ ] speedrun timer overlay and a per game leaderboard
- [ ] rebuild some landon.cool toys inside ridge (cowdle, cowgotchi, the oracle) so they share your stats
- [ ] offline pinning with bobs downloader
- [ ] admin page: mark requests done, hide junk, see daily numbers
- [ ] cool.ridgesmp.net and bob.ridgesmp.net are still plain mirrors, decide to keep or drop them
