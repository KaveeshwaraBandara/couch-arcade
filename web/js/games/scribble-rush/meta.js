// Scribble Rush's name and phone layout. Kept apart from index.js so phones and the home page can
// read it without loading the game's drawing code.
export const meta = {
  id: "scribble-rush",
  name: "Scribble Rush",
  blurb: "Draw a word on your phone while everyone races to guess it on theirs, or shouts it out.",
  players: [2, 8],
};

// The phone is the drawing pad (or, for everyone else, where to type guesses); the lobby only picks
// a colour.
export const controllerConfig = () => ({ layout: "draw", picker: { tracks: false, cars: false, colours: true } });
