// Lagoon Links' name and phone layout. Kept apart from index.js so phones and the home page can
// read it without loading the game's graphics code.
export const meta = {
  id: "lagoon-links",
  name: "Lagoon Links",
  blurb: "Mini golf on a tropical island. Aim on your phone's map of the hole, then pull back and let go, or swing it like a putter.",
  players: [1, 8],
};

// The phone shows the hole to aim on and a pad to putt with; the lobby only picks a colour.
export const controllerConfig = () => ({ layout: "putt", picker: { tracks: false, cars: false, colours: true } });
