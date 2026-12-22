# Devpost text

**Project name:** 1% Left

**Elevator pitch:** Get home from college before your phone dies, where every look at the map costs battery.

**Two sentences:** Going home from college with a nearly dead phone is stressful because my map, money and contacts all drain the same battery. 1% Left turns that into a game where each peek at the city costs power, so you memorise routes, trade time for charge and keep enough to call home.

## About the project
**Inspiration.** Going home from college while the phone is about to die.

**What it does.** You cross a dark city to get home. Peeking at the map costs battery. Chai stalls, the metro, strangers, a map shop and a friend offer help, each at a price. There are Daily, Endless and Blackout modes.

**Twist.** The map is memory: you pay to see it, then walk blind.

**AI mode.** A Gemini "City Director" invents each day's situation: closures, weather, road works, budget and what strangers say.

**How puzzles are made and checked.** Code builds the streets from the date. A solver searches every legal way home and rejects a level that cannot be won with battery to spare. Bad or missing AI replies fall back to saved scenarios.

**What was hard.** Keeping AI levels fair. The tests caught a saved road-works scenario that made one day unwinnable, so saved scenarios now go through the solver too.

**Built with:** javascript, html5, css3, canvas, web-audio, vercel, gemini, claude

## Links (fill in)
- Live app:
- GitHub repo:
- Video:

## Images
Thumbnail: `thumbnail.png`. Gallery: everything in `screenshots/`.

## Video script (the included recording follows it)
1. My problem: going home from college, phone nearly dead.
2. The dark city, one peek, walking from memory.
3. A place that takes battery as payment.
4. Arriving home, then my route against the best one.
5. AI City Director and the solver.
6. Blackout and Endless.
