// Strike Night's name and phone layout. Kept apart from index.js so phones and the home page can
// read it without loading the game's graphics code.
export const meta = {
  id: "strike-night",
  name: "Strike Night",
  blurb: "Neon bowling. Take turns: swing your phone like a bowling arm, twist your wrist to curve.",
  players: [1, 6],
};

// The phone is a bowling pad (aim, then hold, swing and let go); the lobby only picks a colour.
export const controllerConfig = () => ({ layout: "bowl", picker: { tracks: false, cars: false, colours: true } });
