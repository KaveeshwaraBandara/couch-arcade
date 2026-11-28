// Saucer Sumo's name and phone layout. Kept apart from index.js so phones and the home page can
// read it without loading the game's graphics code.
export const meta = {
  id: "saucer-sumo",
  name: "Saucer Sumo",
  blurb: "Bumper saucers on a floating arena. Ram, dash and brace: the last one on wins the round.",
  players: [1, 8],
};

// The phone is a gamepad: a stick to drive, DASH and BRACE; the lobby only picks a colour.
export const controllerConfig = () => ({ layout: "arena", picker: { tracks: false, cars: false, colours: true } });
