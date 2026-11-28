// The "draw" controller layout (Scribble Rush). Works held either way up. What it shows depends on
// who you are this turn:
//   the drawer   picks one of three words (easy, medium, hard), then draws it on the paper with
//                felt-tips, an eraser and a paint bucket (draw-pad.js). In "shout" games it also
//                taps whoever shouted the right answer.
//   the others   see the word's letters (blanks until hints come) and type guesses; or, in
//                "shout" games, shout them at the drawer.
// The drawing itself is on the big screen; the other phones don't get it (that would cost a
// message per phone ten times a second).
import { createDrawPad } from "./draw-pad.js";
import { COLORS, playerNumber } from "../sim/constants.js";
import { INKS, ERASER, SIZES, MAX_GUESS, GUESS_GAP } from "../games/scribble-rush/constants.js";

const INK_NAMES = ["inkBlack", "inkGrey", "inkRed", "inkOrange", "inkYellow", "inkGreen", "inkDarkGreen", "inkSky", "inkBlue", "inkPurple", "inkPink", "inkBrown"];
const LEVEL_NAMES = { easy: "levelEasy", medium: "levelMedium", hard: "levelHard" };
const colorOf = (c) => COLORS[(c ?? 0) % COLORS.length];

// env: { $, t, send, pad(), showMsg, ordinal, feel(kind), vibrate(ms) }
export function createDrawLayout(env) {
  const { $, t } = env;
  const zone = $("#draw-zone");
  let you = null;
  let drawingId = null;
  let clockEnd = 0; // performance.now() when this phase's time runs out
  let pending = ""; // a guess on its way to the big screen
  let lastGuessAt = -1e9;
  let active = false;

  const pad = createDrawPad($("#draw-paper-box"), $("#draw-paper"), { send: (m) => env.send(m), onChange: paintTools });

  // ---------- Tools (built once) ----------
  const inks = $("#draw-inks");
  inks.innerHTML = INKS.slice(0, ERASER).map((c, i) => `<button type="button" class="ink" role="radio" data-ink="${i}" style="--ink:${c}"></button>`).join("");
  const sizes = $("#draw-sizes");
  sizes.innerHTML = SIZES.map((s, i) => `<button type="button" class="size" role="radio" data-size="${i}"><i style="--d:${Math.min(30, 4 + s * 0.75)}px"></i></button>`).join("");
  let ink = 0, size = 1;
  inks.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ink]");
    if (!b) return;
    ink = Number(b.dataset.ink);
    pad.setInk(ink);
    env.vibrate(5);
    paintTools();
  });
  sizes.addEventListener("click", (e) => {
    const b = e.target.closest("[data-size]");
    if (!b) return;
    size = Number(b.dataset.size);
    pad.setSize(size);
    if (pad.tool === "fill") pad.setTool("pen");
    env.vibrate(5);
    paintTools();
  });
  for (const tool of ["pen", "eraser", "fill"]) {
    $(`#tool-${tool}`).addEventListener("click", () => { pad.setTool(tool); env.vibrate(5); paintTools(); });
  }
  $("#draw-undo").addEventListener("click", () => { if (pad.undo()) env.vibrate(8); });
  $("#draw-clear").addEventListener("click", () => { if (!pad.blank && pad.clear()) env.feel("bump"); });

  function paintTools() {
    for (const b of inks.children) {
      const on = Number(b.dataset.ink) === ink && pad.tool !== "eraser";
      b.setAttribute("aria-checked", String(on));
      b.setAttribute("aria-label", t(INK_NAMES[Number(b.dataset.ink)]));
    }
    for (const b of sizes.children) {
      b.setAttribute("aria-checked", String(Number(b.dataset.size) === size));
      b.setAttribute("aria-label", t("penSize", { n: Number(b.dataset.size) + 1 }));
    }
    sizes.style.setProperty("--ink", pad.tool === "eraser" ? "#fffdf6" : INKS[ink]);
    for (const tool of ["pen", "eraser", "fill"]) $(`#tool-${tool}`).setAttribute("aria-pressed", String(pad.tool === tool));
    $("#tool-fill").style.setProperty("--ink", INKS[ink]);
    $("#draw-undo").disabled = !pad.canUndo;
    $("#draw-clear").disabled = pad.blank;
  }

  // ---------- Words to choose from ----------
  $("#draw-choices").addEventListener("click", (e) => {
    const b = e.target.closest("[data-choice]");
    if (!b || !you || you.ph !== "pick" || you.role !== "draw") return;
    env.send({ t: "word", i: Number(b.dataset.choice) });
    for (const c of $("#draw-choices").children) c.disabled = true;
    b.classList.add("chosen");
    env.feel("bump");
  });

  // ---------- Shout mode: tap who got it ----------
  $("#draw-shout-chips").addEventListener("click", (e) => {
    const b = e.target.closest("[data-pid]");
    if (!b || b.disabled) return;
    env.send({ t: "award", pid: b.dataset.pid });
    b.disabled = true;
    b.classList.add("got");
    env.feel("bump");
  });

  // ---------- Guessing ----------
  const input = $("#guess-input");
  input.maxLength = MAX_GUESS;
  $("#guess-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const w = input.value.trim();
    if (!w || !you || you.ph !== "draw" || you.got) return;
    const now = performance.now();
    if (now - lastGuessAt < GUESS_GAP * 1000) return; // the big screen would ignore it
    lastGuessAt = now;
    env.send({ t: "guess", w });
    pending = w;
    input.value = "";
    input.focus(); // keep the keyboard up for the next guess
    paintTries();
  });

  function paintTries() {
    const tries = you?.tries ?? [];
    const items = tries.map((g) => `<li class="${g.v}"><span>${escapeHtml(g.w)}</span>${g.v === "close" ? `<b>${escapeHtml(t("tryClose"))}</b>` : ""}</li>`);
    if (pending && !tries.some((g) => g.w === pending)) items.push(`<li class="pending"><span>${escapeHtml(pending)}</span></li>`);
    $("#guess-tries").innerHTML = items.join("");
  }

  // The word's letters: blanks, and any the hints have shown.
  function paintHint(el, hint, len) {
    el.innerHTML = (hint ?? []).map((h) => (h === " " ? `<i class="gap"></i>` : h === "-" ? `<i class="dash">-</i>` : `<i class="tile${h ? " shown" : ""}">${escapeHtml(h)}</i>`)).join("");
    el.setAttribute("aria-label", t("hintLabel", { n: len ?? 0, shown: (hint ?? []).filter((h) => h && h !== " " && h !== "-").join(" ") || "—" }));
  }

  // While the keyboard is up there's little room: the top bar and the title step aside.
  const vv = window.visualViewport;
  const onViewport = () => document.body.classList.toggle("typing", active && document.activeElement === input && vv.height < innerHeight * 0.8);
  vv?.addEventListener("resize", onViewport);
  input.addEventListener("focus", () => setTimeout(onViewport, 300));
  input.addEventListener("blur", () => setTimeout(onViewport, 100));

  // ---------- The clock ----------
  function tick(now) {
    if (active && you && (you.ph === "pick" || you.ph === "draw")) {
      const left = Math.max(0, Math.ceil((clockEnd - now) / 1000));
      const text = String(left);
      for (const el of document.querySelectorAll(".draw-clock")) {
        if (el.textContent !== text) el.textContent = text;
        el.classList.toggle("hurry", left <= 10);
      }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  // ---------- What to show ----------
  function viewOf(msg) {
    if (msg.watching || !msg.role) return "none";
    if (msg.ph === "pick") return msg.role === "draw" ? "pick" : "none";
    if (msg.ph !== "draw") return "none";
    if (msg.role === "draw") return "draw";
    if (msg.got) return "none";
    return msg.mode === "shout" ? "hint" : "guess";
  }

  function paintPick(msg) {
    $("#draw-choices").innerHTML = (msg.choices ?? []).map((c, i) => `
      <button type="button" class="draw-choice ${c.l}" data-choice="${i}">
        <span class="lvl">${escapeHtml(t(LEVEL_NAMES[c.l]))} <b>×${c.x}</b></span>
        <span class="w">${escapeHtml(c.w)}</span>
      </button>`).join("");
  }

  function paintDraw(msg) {
    $("#draw-word").textContent = msg.word ?? "";
    $("#draw-got").textContent = msg.of ? t("gotCount", { n: msg.gc ?? 0, of: msg.of }) : "";
    const shout = msg.mode === "shout";
    $("#draw-shout").classList.toggle("hidden", !shout);
    if (shout) {
      $("#draw-shout-chips").innerHTML = (msg.gs ?? []).map(([pid, name, color, got]) => `
        <button type="button" class="shout-chip${got ? " got" : ""}" data-pid="${escapeHtml(pid)}" style="--c:${colorOf(color)}" ${got ? "disabled" : ""}>
          <i class="dot num" style="background:${colorOf(color)}" aria-hidden="true">${playerNumber(color)}</i>${escapeHtml(name)}${got ? " ✓" : ""}
        </button>`).join("");
    }
    paintTools();
  }

  function message(msg) {
    const score = t("scoreLine", { score: msg.score ?? 0, place: env.ordinal(msg.place ?? 1), of: msg.of2 ?? 1 });
    if (msg.watching) return env.showMsg(t("watchingGame"), t("watchingDrawSub"));
    if (msg.ph === "results") return env.showMsg(t("placeFinal", { place: env.ordinal(msg.place ?? 1) }), t("finalPoints", { score: msg.score ?? 0 }));
    const drawing = msg.role === "draw";
    if (msg.ph === "pick") {
      if (drawing) return env.showMsg(t("yourTurnDraw"), t("chooseWord"));
      return env.showMsg(t("choosingWord", { name: msg.dn }), msg.mode === "shout" ? t("readyShout") : t("readyGuess"));
    }
    if (msg.ph === "reveal") {
      const pts = msg.pts ?? 0;
      if (drawing) return env.showMsg(msg.word, msg.gc ? t("revealDrawer", { n: msg.gc, of: msg.of, pts }) : t("revealNobody"));
      return env.showMsg(msg.word, msg.got ? `${t("revealGot", { pts })} · ${score}` : `${t("revealMissed")} · ${score}`);
    }
    if (msg.ph === "draw") {
      if (drawing) return env.showMsg("", "");
      if (msg.got) return env.showMsg(t("youGotIt", { pts: msg.pts ?? 0 }), t("gotItSub", { word: msg.word ?? "" }));
      const level = msg.lv ? ` · ${t(LEVEL_NAMES[msg.lv])}` : "";
      if (msg.mode === "shout") return env.showMsg(t("shoutIt"), `${t("shoutSub", { name: msg.dn })}${level}`);
      return env.showMsg(t("whatDrawing", { name: msg.dn }), `${t("lettersCount", { n: msg.len ?? 0 })}${level}`);
    }
    env.showMsg("", score);
  }

  function apply(msg) {
    const view = viewOf(msg);
    zone.dataset.view = view;
    document.body.dataset.drawView = view;
    document.body.dataset.drawPhase = msg.ph;
    if (msg.lt != null) clockEnd = performance.now() + msg.lt * 100;
    const drawing = msg.role === "draw" && msg.ph === "draw";
    if (msg.role === "draw" && msg.di != null && msg.di !== drawingId) {
      drawingId = msg.di;
      pad.start();
    }
    // Lines went missing on the way to the big screen: send the whole drawing again (once per
    // gap: a status sent before our resync arrived still says rs).
    if (drawing && msg.rs && (pad.resyncQ === 0 || msg.iq >= pad.resyncQ)) pad.resync();
    else if (drawing && pad.lost) pad.resync();
    pad.setEnabled(active && drawing);
    if (view === "pick") paintPick(msg);
    if (view === "draw") paintDraw(msg);
    if (view === "guess" || view === "hint") {
      paintHint($("#guess-hint"), msg.hint, msg.len);
      if (msg.tries?.some((g) => g.w === pending) || msg.ph !== "draw") pending = "";
      paintTries();
    }
    if (view !== "guess" && document.activeElement === input) input.blur();
    message(msg);
  }

  return {
    name: "draw",
    modes: false, // no "play with" choice in Settings
    enter() {
      active = true;
      document.body.classList.toggle("left-handed", env.pad().leftHanded);
      $("#start-race").textContent = t("playAgain");
      paintTools();
      if (you) apply(you);
    },
    leave() {
      active = false;
      pad.setEnabled(false);
      delete document.body.dataset.drawView;
      delete document.body.dataset.drawPhase;
      document.body.classList.remove("typing");
      $("#start-race").textContent = t("raceAgain");
    },
    onYou(msg) {
      you = msg;
      apply(msg);
    },
    // Left-handed: the tools go on the left of the paper.
    settingsChanged(settings) { document.body.classList.toggle("left-handed", settings.leftHanded); },
    relabel() {
      $("#start-race").textContent = t("playAgain");
      paintTools();
      if (you) apply(you);
    },
  };
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}
