# Testing Couch Arcade on real devices

`npm test` checks a lot automatically (game rules, physics, scoring, the relay, every page in a
headless Chrome with pretend phones). It can't check what only real hardware shows: how tilting
and swinging *feel*, the iPhone motion permission prompt, vibration, the screen staying awake,
a TV's slow browser, or a real mobile network. This checklist covers those.

Run through it before a release, and after any change to the phone controller, the relay or the
graphics. Write down what you tested in the results table at the end.

## Before you start

- Use the **deployed** site and relay (or a tunnel: `npx cloudflared tunnel --url http://localhost:5173`
  with `npm run dev` running). Phones need `https://` for motion sensors, so plain `localhost` won't do.
- Charge the phones, and turn the ringer/vibration on.
- Have two people if you can: one watching the big screen, one playing.

## 1. Phones (do every phone section)

Join from the big screen's QR code each time (the phone's camera app, not a QR app).

### iPhone (Safari)

- [ ] Scanning the QR code opens the controller with the room code filled in.
- [ ] Typing a name and tapping **Start** shows the motion prompt; **Allow** works.
- [ ] Say **Don't Allow** once (in a private tab): the phone switches to buttons and says why.
- [ ] Lobby: colours show their numbers; a colour someone else has is crossed out; **READY** works.
- [ ] **Tilt Racers:** turning the phone sideways hides the "rotate" message and the gamepad fills
      the screen. GAS, BRAKE (and reverse when stopped), DRIFT, BOOST and the item button all
      respond under the thumbs, even pressed together; the stick steers smoothly both ways.
- [ ] Settings → tilt: "hold like a wheel" appears, steering follows the tilt, **Re-center** works.
- [ ] CAM switches the big screen's camera for that player (chase, far, hood).
- [ ] iPhones can't vibrate from a web page: the screen edge flashes on bumps, boosts and laps instead.
- [ ] **Strike Night:** ◀ ▶ moves the aim on the big screen. Hold the pad, swing, let go: a soft swing
      bowls slowly, a hard one fast; twisting the wrist curves the ball. A tiny wobble says "swing harder".
- [ ] The screen doesn't dim or lock during a race or a game of bowling.
- [ ] Lock the phone for 10 seconds, unlock: it reconnects and carries on (same car, same place).
- [ ] Rotate to portrait: the "turn your phone sideways" tip shows. Back to landscape: it goes.
- [ ] Settings: buttons mode, sensitivity, invert, left-handed and vibration all do what they say,
      and are remembered after a reload.
- [ ] Language: switch to සිංහල and back; the phone's messages follow.
- [ ] *Add to Home Screen*, open it from there: it opens full screen and still joins.

### Android (Chrome)

- [ ] Everything in the iPhone list (there's usually no motion prompt on Android).
- [ ] The phone vibrates: a short buzz on bumps, longer patterns on boost, lap and finish.
- [ ] Turning vibration off in Settings switches to the edge flash.
- [ ] *Install app*: opens full screen, locked to landscape.

### Samsung Internet

- [ ] Joins, steers by tilting, BOOST works, bowling swings register.
- [ ] Vibration works, or the edge flashes.
- [ ] No layout problems in the lobby, the settings sheet or the bowling pad.

## 2. Big screens (the host)

Do these on each: **laptop Chrome, Edge, Firefox and Safari**.

- [ ] **Start a room** shows a QR code that's easy to scan from across the room, and the room code.
- [ ] Click once or press a key: the "turn on sound" hint goes and sounds play (join ding, countdown,
      engines, pins).
- [ ] Phones joining appear as cards with their colour, number and ping.
- [ ] Pick a game in the lobby: phones switch between the racing gamepad and the bowling pad.
- [ ] 3D on the TV or laptop: the race looks right at sunset, day and night, with rain; split screen with 2 and 4 keyboard or phone players; graphics drop to low by themselves on a slow machine; music plays and the Music button stops it.
- [ ] **Tilt Racers:** 8 cars (phones plus bots) race smoothly; the HUD, item boxes, drifting smoke,
      the bridge track and the results podium all look right.
- [ ] **Strike Night:** the camera follows the ball, pins fall believably, STRIKE!/SPARE! banners show,
      the score sheet adds up (check one frame by hand), and a full game reaches the results.
- [ ] Keyboard players (**K**) work in both games; **F** goes full screen; **M** mutes; **Esc** returns
      from the results.
- [ ] Reload the page mid-race and mid-bowling: the game carries on and phones stay in.
- [ ] **Graphics**, **Captions**, **Sound** and **Screen shake** buttons work and are remembered.
- [ ] Unplug the network for 15 seconds: a "can't reach the game server" banner shows; plug back in:
      it goes away and phones reconnect.
- [ ] Add `?debug`: the frame rate stays near 60 during a busy race.

### A TV browser

Any smart TV or streaming stick with a browser (or a laptop plugged into a TV, as a fallback).

- [ ] The home page and host page are readable from the sofa (text size, contrast).
- [ ] The QR code scans from the sofa.
- [ ] The game runs smoothly; if it's slow, the **Graphics** button switches to low by itself
      within a few seconds (it says "(auto)").
- [ ] Sound comes out of the TV.
- [ ] Without a keyboard, phones alone can run the game: everyone taps READY to start, and
      **Race again** / **Play again** from a phone on the results screen.

## 3. Networks

### A phone hotspot

Put the laptop on a phone's hotspot (mobile data), and the other phones on mobile data too.

- [ ] Everyone joins and plays; the connection dots on the phones are mostly green or yellow.
- [ ] Steering still feels direct (the ms on the host's player cards stays under about 150).

### A far-away player

Someone in another house, on their own internet.

- [ ] **Copy invite link** on the host, send it to them; it opens the remote screen with the room code.
- [ ] They scan the QR code on *their* screen with *their* phone and join the same game.
- [ ] Their screen shows the game smoothly, a little behind ("Live · … ms behind").
- [ ] Their phone's steering reaches the host, and their car or ball moves on both screens.
- [ ] Close the host page for 15 seconds: their screen says the host dropped out; reopen it (reload):
      the game continues on both.

## Results

Copy this table for each release and fill it in.

| Date | Tester | Device | OS version | Browser and version | Sections tested | Pass? | Notes |
|---|---|---|---|---|---|---|---|
| | | iPhone … | iOS … | Safari | 1 | | |
| | | Android … | Android … | Chrome | 1 | | |
| | | Samsung … | Android … | Samsung Internet | 1 | | |
| | | Laptop | … | Chrome | 2 | | |
| | | Laptop | … | Edge | 2 | | |
| | | Laptop | … | Firefox | 2 | | |
| | | Mac | macOS … | Safari | 2 | | |
| | | TV … | … | … | 2 (TV) | | |
| | | — | — | — | 3 (hotspot) | | |
| | | — | — | — | 3 (far away) | | |

If something fails, note the device, browser version and what you did, and add an automated test
for it if one can be written (see `tests/`).
