// Strike Night's name and phone layout. Kept apart from index.js so phones and the home page can
// read it without loading the game's graphics code.
export const meta = {
  id: "strike-night",
  name: "Strike Night",
  blurb: "Neon bowling in 3D. Line up on the little lane on your phone, then swing it (or flick it) to bowl.",
  players: [1, 6],
};

// The phone is a bowling controller (a little lane to line up, a pad to swing, flick or press);
// the lobby only picks a colour.
export const controllerConfig = () => ({ layout: "bowl", picker: { tracks: false, cars: false, colours: true } });
