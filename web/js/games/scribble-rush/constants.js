// Every Scribble Rush number in one place: tune the game here. Times are in seconds.

// ---------- The paper ----------
// Every screen draws on the same paper: 1000 × 625 units (16:10), so a line drawn on a phone lands
// in the same place on the TV, a remote screen and the gallery at the end.
export const PAPER_W = 1000;
export const PAPER_H = 625;
export const RASTER = 1.6; // pixels per paper unit of the drawing's own canvas (1600 × 1000)
// The inks: a felt-tip set. The last is the paper itself (the eraser paints with it).
export const INKS = ["#1d1d24", "#5b5f6b", "#e23b3b", "#f28a1f", "#f6c91c", "#58b947", "#1c8f5a", "#3fa7e8", "#2457c5", "#8e4cc9", "#ef6fae", "#8a5a33", "#fffdf6"];
export const ERASER = INKS.length - 1;
export const SIZES = [4, 9, 18, 36]; // pen widths in paper units
export const MAX_POINTS_PER_MESSAGE = 120; // x, y pairs: what a phone may send at once
export const MAX_OPS = 1500; // lines and fills in one drawing…
export const MAX_POINTS = 40000; // …and points in all its lines: plenty, and a cap on what one phone can make us draw
export const INK_ASK_AGAIN = 20; // ink messages lost? The phone is asked to resend, and again after this many more

// ---------- A turn ----------
export const PICK_TIME = 15; // to choose one of the three words (then one is picked for you)
export const DRAW_TIME_CHOICES = [80, 60, 100]; // to draw it (lobby setting, first is the default)
export const ROUNDS_CHOICES = [2, 1, 3]; // how many times everyone draws
export const REVEAL_TIME = 7; // the word and the points, after the drawing
export const ALL_IN_PAUSE = 1.5; // once everyone has guessed it, the turn ends this long after
export const HINT_AT = [0.5, 0.75]; // a letter of the word is shown when this much of the time has gone
export const MIN_HINT_LETTERS = [3, 6]; // …but only if the word has at least this many letters
export const DROP_GRACE = 4; // a drawer (or the last guesser) who drops out gets this long to come back

// ---------- Guesses ----------
export const MAX_GUESS = 32; // characters
export const GUESS_GAP = 0.7; // one phone can guess this often at most
export const FEED_LENGTH = 40; // guesses kept for the big screen's list
export const MAX_TRIES = 4; // a phone shows its player's last few guesses

// ---------- Points ----------
export const GUESS_MIN = 50; // a right guess at the last second…
export const GUESS_MAX = 400; // …and straight away
export const ORDER_BONUS = [100, 50, 25]; // for the first, second and third to get it
export const DRAWER_EACH = 80; // the drawer, for each player who gets it
export const DRAWER_ALL = 100; // …and if everyone does
export const LEVEL_FACTOR = { easy: 1, medium: 1.25, hard: 1.5 }; // a harder word scores more for everyone

// ---------- Players ----------
export const MIN_PLAYERS = 2; // someone to draw and someone to guess
export const MAX_PLAYERS = 8;
export const GUESS_MODES = ["type", "shout"]; // type guesses on phones, or shout them and the drawer taps who got it
export const LANGS = ["en", "si"]; // the word list
