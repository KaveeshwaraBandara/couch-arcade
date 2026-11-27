// Tilt Racers' name and phone layout. Kept apart from index.js so phones and the home page can
// read it without loading the game's graphics code.
export const meta = {
  id: "tilt-racers",
  name: "Tilt Racers",
  blurb: "Top-down kart racing. Tilt to steer, hold BOOST to drift, grab item boxes.",
  players: [1, 8],
};

// The phone is a steering wheel with BOOST and USE; the lobby picks a track, a car and a colour.
export const controllerConfig = () => ({ layout: "wheel", picker: { tracks: true, cars: true, colours: true } });
