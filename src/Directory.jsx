// A directory of the work and the person behind it, laid out as grey tiles
// on a four column grid. The grid follows the reference: the columns are
// its own widths, the tiles stand 4px apart, and the projects stack down the
// first column before the about, links and history rows open out across the
// page. The small releases along the foot are one tile to a line.
//
// What it says comes from Sanity, edited in mk-port's studio: a document to
// each project, and one profile for everything about the person. Until that
// has come there is nothing on the page but its ground.
//
// The icons are plain circles for now, until the real ones are drawn.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { fetchDirectory } from "./directory.js";
import { float } from "./float.js";
import { arrange } from "./arrange.js";
import { glassTaps, isMuted, setMuted } from "./glass.js";
import { lookAt } from "./eye.js";
import { stripeSteps } from "./stripes.js";
import { pressDarkens } from "./press.js";
import { openTile, closeTile, PHONE } from "./open.js";
import Carousel from "./Carousel.jsx";
import bioIcon from "./assets/icons/bio.svg?raw";
import linksIcon from "./assets/icons/links.svg?raw";
import educationIcon from "./assets/icons/education.svg?raw";
import experienceIcon from "./assets/icons/experience.svg?raw";
import floatIcon from "./assets/icons/float.svg?raw";

// The rows' heights are the layout's own, not any project's: they are the
// reference's, by place down the page, and whichever projects come in that
// order fill them. The projects stacking down the left go tall, then as tall
// as their words, then middling twice. The about row is tall as well.
// Everything else
// is as tall as its words. The numbers are the rows' heights in the
// reference, in pixels, the first taken down a touch from its 181.
const PROJECT_ROWS = [165, null, 88, 52];
const ABOUT_ROW = 248;
const rowFor = (i) => PROJECT_ROWS[i];

// The rows down the page on a wide screen, one to each tile down the first
// column. A tall row is given a share of the height in proportion to how
// tall it is in the reference, and never less than its words need; every
// other row is as tall as what is in it. At the reference's own window that
// comes to its heights exactly. At any other, the tall rows give or take
// the difference between them, so the page ends as far above the foot of
// the window as it starts below the top, rather than running off the
// bottom.
const share = (height) =>
  height ? `minmax(min-content, ${height}fr)` : "auto";
const rowsFor = (stacked) =>
  [
    ...stacked.map((_, i) => share(rowFor(i))),
    "auto", // the last two projects, side by side
    share(ABOUT_ROW), // about, and the links beside it
    "auto", // education, experience and the button
    "auto", // mixes and releases
  ].join(" ");

// A tile's own style: the height of its row, for a narrow screen, where the
// page scrolls and a tall row's tile keeps the reference's height as it is;
// and its turn to fade in when the page arrives. A turn is how many rows the
// tile is from the about row, which comes first, and how many rows out its
// side of the page goes, so the last two on each side can ease off.
const tileStyle = (turn, height) => ({
  ...(height ? { "--tall": `${height}px` } : {}),
  ...(turn ? { "--in": turn.at } : {}),
  ...(turn?.last !== undefined ? { "--in-last": turn.last } : {}),
  ...(turn?.down !== undefined ? { "--down": turn.down } : {}),
});

// The about text, a paragraph to a block, with its bold runs picked out.
// Only paragraphs and bold can be written in the studio, so that is all
// there is to draw.
function Blocks({ value }) {
  return (value ?? []).map((block) => (
    <p key={block._key}>
      {(block.children ?? []).map((span) =>
        span.marks?.includes("strong") ? (
          <strong key={span._key}>{span.text}</strong>
        ) : (
          span.text
        ),
      )}
    </p>
  ));
}

// A link out, with the arrow the reference puts after it. Anything without
// somewhere to go keeps the arrow but is left as plain text. Its words are
// kept apart from the arrow, so where the link has to stay on one line they
// can be cut short while the arrow stays at the end.
function Out({ href, children }) {
  const inner = (
    <>
      <span className="dir-out-words">{children}</span>{" "}
      <span className="dir-arrow">↘</span>
    </>
  );
  return href ? (
    <a className="dir-out" href={href} target="_blank" rel="noreferrer">
      {inner}
    </a>
  ) : (
    <span className="dir-out">{inner}</span>
  );
}

// Keeps a project's words inside its tile, where the tile is held to a
// height and cuts off what will not fit: the services are let go from the
// last up until the rest fit. Looked at again whenever the tile changes
// size, every service shown first, and once the type has come in.
function useServicesThatFit(tile) {
  useLayoutEffect(() => {
    const el = tile.current;
    let gone = false;
    const fit = () => {
      if (gone) return;
      const services = [...el.querySelectorAll(".dir-service")];
      for (const service of services) service.style.display = "";
      if (getComputedStyle(el).overflowY !== "hidden") return;
      for (let i = services.length - 1; i >= 0; i--) {
        if (el.scrollHeight <= el.clientHeight + 1) break;
        services[i].style.display = "none";
      }
    };
    fit();
    document.fonts?.ready.then(fit);
    const watcher = new ResizeObserver(fit);
    watcher.observe(el);
    return () => {
      gone = true;
      watcher.disconnect();
    };
  });
}

// A chapter's number, before a piece's caption title, in a ring, both in
// the ink of the words, as the "i" on an information sign is. A number of
// two figures is set a little smaller, to fit inside the ring.
function Chapter({ number }) {
  return (
    <svg
      className="dir-chapter"
      viewBox="0 0 16 16"
      role="img"
      aria-label={`Chapter ${number}`}
    >
      <circle
        cx="8"
        cy="8"
        r="7.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <text
        x="8"
        y="8"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={number < 10 ? 12 : 9}
        fill="currentColor"
      >
        {number}
      </text>
    </svg>
  );
}

// The chapters of the open project's work, all of them, each its number
// and title, a chapter to a line. Under the one on show, what it says opens
// out, and closes again as the next comes on show, so the block grows and
// shrinks as the pieces go by. `at` is the number of the one on show, or
// nothing before the first. Pressing a chapter hands `onJump` the place of
// its first piece in the work.
function Chapters({ chapters, at, onJump, style }) {
  if (!chapters.length) return null;
  return (
    <section className="dir-tile dir-description dir-caption" style={style}>
      <ol className="dir-chapters">
        {chapters.map(({ title, words, piece }, i) => (
          <li
            key={i}
            className={`dir-chapter-item${i + 1 === at ? " dir-chapter-on" : ""}`}
          >
            <h3 className="dir-caption-title">
              <button
                type="button"
                className="dir-chapter-jump"
                onClick={() => onJump(piece)}
              >
                <Chapter number={i + 1} />
                <span>{title}</span>
              </button>
            </h3>
            {words && (
              <div className="dir-chapter-words">
                <div>
                  {Array.isArray(words) ? (
                    <Blocks value={words} />
                  ) : (
                    <p>{words}</p>
                  )}
                </div>
              </div>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

// The lines of the grid the tiles are laid on, drawn faintly behind them:
// one down each side of every column and one along the top and foot of
// every row, so they run along the edges of the tiles, and one more down
// the middle of each, dividing every cell in two each way; each from one
// edge of the grid to the other, through the room where there are no tiles.
// Measured from the grid as the browser has laid it out, and again whenever
// it changes size. On a wider screen only (see .dir-grid-lines).
//
// Each line is drawn in lengths, one to each side of a cell, from where one
// line crosses it to where the next does. Where there is a pointer to hover
// with, they are unseen but where a few ghosts swimming about on their own
// pass: each length one touches shows, that side of that cell and no more,
// and those near it not so clearly, and fades away again (see swim).
function GridLines({ grid }) {
  const [lines, setLines] = useState(null);
  const drawn = useRef(null);
  const there = lines !== null;
  useEffect(() => {
    const el = drawn.current;
    if (!el || !window.matchMedia("(hover: hover)").matches) return undefined;
    // The lengths lately touched, each with when it first came up, when it
    // was last touched, how clear it showed, and how long it takes to fade.
    // Each fades up over FADE_IN from when it first came up, rather than
    // showing all at once, and away from when it was last touched; touched
    // again while it shows, it carries on from where it is rather than
    // coming up from nothing again.
    const touched = new Map();
    const clearOf = (was, now) =>
      Math.max(
        0,
        was.clear *
          Math.min(1, (now - was.born) / FADE_IN) *
          (1 - (now - was.at) / was.lasts),
      );
    // Shows the lengths the way from one place to another passes within
    // `look.touch` of, and, not so clear, those it passes within `look.near`
    // of, places
    // given from the drawing's top left corner. How far a length down the
    // drawing at `at`, from `start` to `end`, is from the way is measured
    // where the way comes nearest it across: how far off it is across
    // there, and how far past either end of it; a length across, the same
    // the other way.
    const touch = (from, to, look, now) => {
      for (const line of el.querySelectorAll("line")) {
        const down = line.dataset.axis === "x";
        const at = Number(line.dataset.at);
        const start = Number(line.dataset.start);
        const end = Number(line.dataset.end);
        const [a, b] = down ? [from.x, to.x] : [from.y, to.y];
        const [c, d] = down ? [from.y, to.y] : [from.x, to.x];
        const t = a === b ? 0 : Math.min(1, Math.max(0, (at - a) / (b - a)));
        const along = c + (d - c) * t;
        const off = Math.hypot(
          a + (b - a) * t - at,
          Math.max(0, start - along, along - end),
        );
        if (off > look.near) continue;
        const clear = off <= look.touch ? look.clear : look.clear * NEAR_CLEAR;
        const was = touched.get(line);
        if (!was || clear >= clearOf(was, now)) {
          touched.set(line, {
            born: was?.born ?? now,
            at: now,
            clear,
            lasts: look.lasts,
          });
        }
      }
    };
    const ghostLook = {
      touch: GHOST_TOUCH,
      near: GHOST_NEAR,
      clear: GHOST_CLEAR,
      lasts: GHOST_TRAIL_MS,
    };
    const ghosts = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? []
      : Array.from({ length: GHOSTS }, () => newGhost(el));

    let frame = 0;
    let then = performance.now();
    const tick = (now) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min((now - then) / 1000, 0.05);
      then = now;
      // Nothing to see while a project is open, or the page is not.
      if (document.hidden || el.closest(".dir-open")) return;
      const { width, height } = el.getBoundingClientRect();
      ghosts.forEach((ghost) => {
        const was = { x: ghost.x, y: ghost.y };
        swim(ghost, dt, width, height, (x, y) => underTile(el, x, y));
        touch(was, ghost, ghostLook, now);
      });
      // Each length touched as clear as is left of it, and let go of once
      // it has faded.
      for (const [line, was] of touched) {
        const clear = clearOf(was, now);
        line.style.opacity = clear.toFixed(3);
        if (now - was.at >= was.lasts) touched.delete(line);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [there]);
  useEffect(() => {
    const el = grid.current;
    if (!el) return undefined;
    const measure = () => {
      const style = getComputedStyle(el);
      const sizes = (tracks) =>
        tracks.split(" ").map(parseFloat).filter(Number.isFinite);
      // Where each line goes, from where the first track starts, the
      // tracks' sizes and the gap between them: just inside either edge of
      // each, by half a line's width, so the line runs along the very edge
      // of a tile and none of it falls in the gap, and down its middle.
      const along = (tracks, start, gap) => {
        const at = [];
        let edge = start;
        for (const size of sizes(tracks)) {
          at.push(edge + 0.5, edge + size / 2, edge + size - 0.5);
          edge += size + gap;
        }
        return at;
      };
      setLines({
        left: el.offsetLeft,
        top: el.offsetTop,
        width: el.offsetWidth,
        height: el.offsetHeight,
        across: along(
          style.gridTemplateColumns,
          parseFloat(style.paddingLeft),
          parseFloat(style.columnGap),
        ),
        down: along(
          style.gridTemplateRows,
          parseFloat(style.paddingTop),
          parseFloat(style.rowGap),
        ),
      });
    };
    const watcher = new ResizeObserver(measure);
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [grid]);
  if (!lines) return null;
  const { left, top, width, height, across, down } = lines;
  // Each line in lengths, from one line crossing it to the next, and from
  // the drawing's edge to the first and from the last to the other edge.
  // Each length's dashes are set going from where they would be had the
  // line been drawn whole, so they still fall in step from one length to
  // the next and with the lines beside them.
  const lengths = (axis, at, crossing, end) => {
    const stops = [0, ...crossing, end];
    return stops.slice(0, -1).map((from, i) => {
      const to = stops[i + 1];
      const ends =
        axis === "x"
          ? { x1: at, x2: at, y1: from, y2: to }
          : { x1: from, x2: to, y1: at, y2: at };
      return (
        <line
          key={`${axis}${at}:${from}`}
          data-axis={axis}
          data-at={at}
          data-start={from}
          data-end={to}
          strokeDashoffset={from}
          {...ends}
        />
      );
    });
  };
  return (
    <>
      <svg
        ref={drawn}
        className="dir-grid-lines"
        style={{ left, top, width, height }}
        aria-hidden="true"
      >
        {across.flatMap((x) => lengths("x", x, down, height))}
        {down.flatMap((y) => lengths("y", y, across, width))}
      </svg>
    </>
  );
}

// How much less clear a line is shown that a ghost passes near rather than
// touches.
const NEAR_CLEAR = 0.6;

// The ghosts that swim about behind the tiles on their own, each showing
// the lines it crosses: how many; how
// near, in pixels, each has to come to a line to touch it, and to show it
// not so clear; how clear at most; how long a line takes to fade, in
// milliseconds; and how fast each swims, in pixels a second, about which it
// speeds and slows.
const GHOSTS = 6;
// How long a line takes to fade up once a ghost first shows it, in
// milliseconds.
const FADE_IN = 300;
const GHOST_TOUCH = 10;
const GHOST_NEAR = 50;
const GHOST_CLEAR = 0.9;
const GHOST_TRAIL_MS = 2600;
const GHOST_SPEED = 120;

// Whether a place in the drawing, from its top left corner, is under a
// tile.
const underTile = (el, x, y) => {
  const box = el.getBoundingClientRect();
  return Boolean(
    document.elementFromPoint(box.left + x, box.top + y)?.closest(".dir-tile"),
  );
};

// A ghost somewhere in the drawing clear of the tiles, if such a place can
// be found in a few tries, headed any way.
function newGhost(el) {
  const { width, height } = el.getBoundingClientRect();
  let x = 0;
  let y = 0;
  for (let tries = 0; tries < 30; tries++) {
    x = Math.random() * width;
    y = Math.random() * height;
    if (!underTile(el, x, y)) break;
  }
  return {
    x,
    y,
    avoiding: 0,
    heading: Math.random() * Math.PI * 2,
    turn: 0,
    pace: GHOST_SPEED * (0.8 + Math.random() * 0.4),
    age: Math.random() * 10,
  };
}

// Moves a ghost on by `dt` seconds, as a koi swims: its turning drifts this
// way and that and settles, so it wanders in long curves; it sways a little
// either side of where it is headed as it goes; it speeds and slows; it
// swims right out to the edges and corners, and a little past them out of
// sight, turning back towards the middle as soon as it is past one; and it
// keeps to the open water between the tiles, as a koi does round stones:
// turning aside, to the clearer side, from a tile it is coming up to, and
// making for the nearest open water if it finds itself under one. Which
// places are under a tile `blocked` says.
function swim(ghost, dt, width, height, blocked) {
  ghost.age += dt;
  ghost.turn += (Math.random() - 0.5) * 4 * dt;
  ghost.turn *= 0.4 ** dt;
  // Whether the way at an angle from where it is headed, so far along, is
  // under a tile.
  const shut = (angle, far) =>
    blocked(
      ghost.x + Math.cos(ghost.heading + angle) * far,
      ghost.y + Math.sin(ghost.heading + angle) * far,
    );
  // Turns it towards a heading, no faster than `rate` a second.
  const steer = (towards, rate) => {
    const off = Math.atan2(
      Math.sin(towards - ghost.heading),
      Math.cos(towards - ghost.heading),
    );
    ghost.heading += Math.max(-rate * dt, Math.min(rate * dt, off));
  };
  if (blocked(ghost.x, ghost.y)) {
    // Under a tile, it makes for the open water nearest the way it is
    // headed: of a ring of ways round it, the first clear one, looking
    // either side of straight on and further round each time.
    for (let step = 0; step <= 6; step++) {
      const clear = [step, -step].find(
        (side) => !shut((side * Math.PI) / 6, 110),
      );
      if (clear !== undefined) {
        steer(ghost.heading + (clear * Math.PI) / 6, 4);
        break;
      }
    }
    ghost.avoiding = 0;
  } else if (shut(0, 50) || shut(0, 120)) {
    // A tile coming up, near or further off: it turns towards whichever
    // side is open, looking a little to either, or keeps turning the way
    // it began to if neither or both are.
    const left = shut(-0.6, 100);
    const right = shut(0.6, 100);
    if (left !== right) ghost.avoiding = left ? 1 : -1;
    ghost.avoiding ||= Math.random() < 0.5 ? -1 : 1;
    ghost.heading += ghost.avoiding * 3.2 * dt;
  } else {
    ghost.avoiding = 0;
  }
  // Past an edge, it turns back firmly towards the middle, so it reaches
  // the corners and slips out of sight, but only for a moment.
  const beyond = 0;
  if (
    ghost.x < -beyond ||
    ghost.y < -beyond ||
    ghost.x > width + beyond ||
    ghost.y > height + beyond
  ) {
    steer(Math.atan2(height / 2 - ghost.y, width / 2 - ghost.x), 3);
  }
  ghost.heading += ghost.turn * dt;
  const sway = ghost.heading + 0.3 * Math.sin(ghost.age * 3);
  const speed = ghost.pace * (0.75 + 0.25 * Math.sin(ghost.age * 1.1));
  ghost.x += Math.cos(sway) * speed * dt;
  ghost.y += Math.sin(sway) * speed * dt;
}

// The mark on a select work's tile. Neither of the page's typefaces has a
// star, and one borrowed from whatever the system has would look different
// on every machine, so it is drawn, in the ink of the words about it.
function Star() {
  return (
    <svg className="dir-star" viewBox="0 0 24 24" role="img">
      <title>Select work</title>
      <path
        fill="currentColor"
        d="M12 1.8l3.1 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.6l-6.4 3.6 1.5-7.1-5.4-4.9 7.2-.8z"
      />
    </svg>
  );
}

// A project's kind in two: up to the first "+" or "/", and from there on,
// which a phone leaves off. "Data Maison + Fashion Editorial" is "Data
// Maison" there.
function Kind({ text }) {
  const at = text?.search(/\s*[+/]/) ?? -1;
  if (at <= 0) return <p className="dir-kind">{text}</p>;
  return (
    <p className="dir-kind">
      {text.slice(0, at)}
      <span className="dir-kind-rest">{text.slice(at)}</span>
    </p>
  );
}

// When a project was, as its tile gives it: the month and year, "Mar
// 2026". Read from the date as written, not as a time, so it is the same
// month wherever in the world it is read.
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const monthOf = (date) => {
  const [year, month] = date.split("-").map(Number);
  return MONTHS[month - 1] ? `${MONTHS[month - 1]} ${year}` : null;
};

// A project: its name and when it was down the left half, what it was and
// what was done down the right, each with its last lines held to the foot.
function Project({
  name,
  slug,
  date,
  kind,
  services,
  link,
  status,
  striped,
  selected,
  turn,
  height,
  chosen,
  onPress,
  place,
  className = "",
}) {
  const tile = useRef(null);
  useServicesThatFit(tile);
  return (
    <article
      ref={tile}
      className={`dir-tile dir-project ${striped ? "dir-striped" : ""} ${selected ? "dir-selected" : ""} ${chosen ? "dir-chosen" : ""} ${className}`}
      style={{ ...tileStyle(turn, height), ...place }}
      data-slug={slug}
      // Pressing a tile opens it; pressing its link follows the link. A
      // striped tile is work that cannot be shown, so it does not open.
      onClick={(e) =>
        !striped && !e.target.closest("a") && onPress?.(e.currentTarget)
      }
    >
      {/* A striped tile's stripes, on a layer of their own behind the
          words, so they can be stepped along (see stripes.js). */}
      {striped && <span className="dir-stripes" aria-hidden="true" />}
      {selected && <Star />}
      <div className="dir-half">
        <div>
          <h2 className="dir-name">
            {/* Out of sight until the tile is open, when it says that
                pressing the tile goes back. */}
            <span className="dir-arrow dir-back" aria-hidden="true">
              {"\u2190\u00a0"}
            </span>
            <NameWords name={name} />
          </h2>
          {date && <p className="dir-soft dir-fades">{monthOf(date)}</p>}
        </div>
        <p className="dir-foot dir-fades">
          {link?.label ? <Out href={link.url}>{link.label}</Out> : status}
        </p>
      </div>
      <div className="dir-half">
        <Kind text={kind} />
        <div className="dir-foot dir-soft dir-fades">
          {(services ?? []).map((service) => (
            <p key={service} className="dir-service">
              {service}
            </p>
          ))}
        </div>
      </div>
    </article>
  );
}

// The white tiles: an icon over a heading, then whatever the tile holds.
// One that does something when it is pressed is a button, so it can be
// reached and pressed from the keyboard as well.
// Its icon, if it has one, sits at the top, and its heading, if it has one,
// under that.
function Card({
  title,
  icon,
  turn,
  height,
  className = "",
  children,
  ...press
}) {
  const Tile = press.onClick ? "button" : "section";
  // A heading cannot go inside a button, so a button's is plain text.
  const Heading = press.onClick ? "span" : "h2";
  return (
    <Tile
      {...(press.onClick ? { type: "button", ...press } : {})}
      className={`dir-tile dir-card ${className}`}
      style={tileStyle(turn, height)}
    >
      {icon && (
        <span
          className="dir-icon"
          aria-hidden="true"
          // The drawing itself, rather than a picture of it, so its pale
          // marks can take the tile's colour as it changes.
          dangerouslySetInnerHTML={{ __html: icon }}
        />
      )}
      {title && <Heading className="dir-heading">{title}</Heading>}
      {children}
    </Tile>
  );
}

// The links, a column of three at a time.
const LINKS_DOWN = 3;
// How many lines go down a column along the foot, and the columns they go
// in, left to right.
const PER_COLUMN = 5;
const COLUMNS = ["", "dir-col-2", "dir-col-3", "dir-col-4"];

const inThrees = (links) =>
  Array.from({ length: Math.ceil(links.length / LINKS_DOWN) }, (_, i) =>
    links.slice(i * LINKS_DOWN, (i + 1) * LINKS_DOWN),
  );

// A column of links. One with fewer than three is made up with empty
// places, so its links stand level with those in the column before it.
function LinkList({ links, style }) {
  const empty = LINKS_DOWN - links.length;
  return (
    <ul style={style}>
      {links.map(({ _key, label, url }) => (
        <li key={_key}>
          <Out href={url}>{label}</Out>
        </li>
      ))}
      {Array.from({ length: empty }, (_, i) => (
        <li key={`empty-${i}`} className="dir-link-empty" aria-hidden="true" />
      ))}
    </ul>
  );
}

// A project's name, and what comes before a colon in it, as in "Case Study:
// RADIOproject", set a weight lighter, so it reads as a label to the name.
function NameWords({ name }) {
  const [, lead, rest] = /^([^:]+:)\s*(.*)$/.exec(name ?? "") ?? [];
  if (!lead) return name;
  return (
    <>
      <span className="dir-name-lead">{lead}</span> {rest}
    </>
  );
}

function History({ entries }) {
  return (
    <div className="dir-history">
      {(entries ?? []).map(({ _key, name, lines, years }) => (
        <div key={_key}>
          <strong>{name}</strong>
          {(lines ?? []).map((line) => (
            <p key={line}>{line}</p>
          ))}
          <p className="dir-muted">{years}</p>
        </div>
      ))}
    </div>
  );
}

// The panel under an open project's bar, with what the studio says about
// it: a paragraph to a block, its bold picked out, as the about card has.
// One written before the studio could bold it is plain text, a paragraph
// to each run between blank lines. It is as wide as the bar, and sits a
// gap under it on a phone; on a wider screen it is joined to it, flush
// under it, so the two read as one tile (see .dir-joined).
// The project's link, if it has one, comes at the foot, as it does on the
// tile.
function Description({ text, link, bar, onMeasure }) {
  const box = useRef(null);
  // How tall it is, for what goes under it on a phone.
  useEffect(() => {
    const watcher = new ResizeObserver(() =>
      onMeasure(box.current.offsetHeight),
    );
    watcher.observe(box.current);
    return () => {
      watcher.disconnect();
      onMeasure(0);
    };
  }, [onMeasure]);
  // Whether the page has been scrolled on past it, into the work, as it
  // can be on a phone, where it fades away until the page is back up.
  const [past, setPast] = useState(false);
  useEffect(() => {
    const look = () => setPast(window.scrollY > PAST);
    look();
    window.addEventListener("scroll", look, { passive: true });
    return () => window.removeEventListener("scroll", look);
  }, []);
  const joined = !window.matchMedia(PHONE).matches;
  return (
    <section
      ref={box}
      className={`dir-tile dir-description${joined ? " dir-joined" : ""}${past ? " dir-past-by" : ""}`}
      style={{
        // Joined, it is tucked a pixel up under the bar, which is drawn over
        // it, so no hairline of the page shows between them.
        top: bar.top + bar.height + (joined ? -1 : bar.gap),
        left: bar.left,
        width: bar.width,
      }}
    >
      <DescriptionWords text={text} link={link} />
    </section>
  );
}

// What the description says, and the project's link at its foot.
function DescriptionWords({ text, link }) {
  const paragraphs = Array.isArray(text)
    ? null
    : (text ?? "")
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean);
  return (
    <>
      {!paragraphs && <Blocks value={text} />}
      {paragraphs?.map((p) => (
        <p key={p}>{p}</p>
      ))}
      {link?.label && (
        <p className="dir-description-link">
          <Out href={link.url}>{link.label}</Out>
        </p>
      )}
    </>
  );
}

// A column of lines along the foot. Each line reads as a row of its own, so
// each takes the turn after the one above it. A line with somewhere to go
// is a link from end to end, with its arrow at the far end; one without
// keeps the arrow but goes nowhere.
// Anything `after` the lines is drawn as one more of them, and given its
// style, which takes its turn after theirs.
function Lines({ items, turn, after, className = "" }) {
  const styleAt = (i) =>
    tileStyle({
      ...turn,
      at: turn.at + i,
      ...(turn.down !== undefined ? { down: turn.down + i } : {}),
    });
  return (
    <div className={`dir-lines ${className}`}>
      {(items ?? []).map(({ _key, tag, title, with: others, date, url }, i) => {
        const Line = url ? "a" : "p";
        return (
          <Line
            key={_key}
            className="dir-tile dir-line"
            style={styleAt(i)}
            {...(url ? { href: url, target: "_blank", rel: "noreferrer" } : {})}
          >
            <span>
              <span className="dir-muted">{tag}</span> <strong>{title}</strong>
              {others && ` ${others}`} <span className="dir-date">{date}</span>
            </span>
            <span className="dir-arrow dir-line-arrow" aria-hidden="true">
              ↘
            </span>
          </Line>
        );
      })}
      {after?.(styleAt(items?.length ?? 0))}
    </div>
  );
}

// A speaker, for the sound line: with its sound coming out of it, or
// crossed out. Drawn, as the star is, in the ink of the words beside it.
function Speaker({ off }) {
  return (
    <svg className="dir-speaker" viewBox="0 0 16 16" aria-hidden="true">
      <path fill="currentColor" d="M1.5 5.5h3l4-3.5v12l-4-3.5h-3z" />
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      >
        {off ? (
          <path d="M11 6l4 4M15 6l-4 4" />
        ) : (
          <>
            <path d="M11 5.5a3.5 3.5 0 0 1 0 5" />
            <path d="M13 3.5a6.5 6.5 0 0 1 0 9" />
          </>
        )}
      </g>
    </svg>
  );
}

// The line that turns the page's sound off and on, saying which it will
// do, with a speaker to match: crossed out to mute it, sounding to unmute
// it.
function SoundLine({ style }) {
  const [off, setOff] = useState(isMuted);
  return (
    <button
      type="button"
      className="dir-tile dir-line dir-sound"
      style={style}
      onClick={() => {
        setMuted(!off);
        setOff(!off);
      }}
    >
      <Speaker off={!off} />
      <strong>
        {off ? "Unmute sound" : "Mute sound"}
        {/* Unseen, but the line is as tall as one with an arrow. */}
        <span className="dir-arrow dir-sound-strut" aria-hidden="true">
          ↘
        </span>
      </strong>
    </button>
  );
}

// A project's address is its slug, as a path of the site's own, so an open
// project can be linked to, kept in the history, and come back to: /atm.
// The window's title names it while it is open.
const slugInAddress = () =>
  decodeURIComponent(window.location.pathname.replace(/^\/+|\/+$/g, ""));
const SITE_TITLE = document.title;

// A press that moves further than this, in pixels, was a drag of the tile
// rather than a press of it.
const PRESS_SLOP = 5;
// What the float button can do with the tiles, each in turn.
const MODES = ["float", "gravity", "arrange"];
// On a wider screen, how far down the pieces start, in pixels, and the gap
// between them. Each is caught with its middle in the middle of the window
// (see `.dir-carousel-full`), so the start only matters on its way there.
const PEEK = 40;
const FULL_GAP = 4;
// Whether, on a wider screen, an open project's work runs across the
// window, side by side, rather than down it.
const ACROSS = true;
// Whether the page goes dark behind a piece of the work that asks for it in
// the studio. While this is off, what a piece asks for is let be, and the
// page stays light.
const DARK_PIECES = false;
// Whether an open project's description is shown under its bar on a wider
// screen. On a phone it always is, as it carries the project's link there.
const DESCRIPTION_ON_DESKTOP = false;
// Running across, how big each piece is drawn, as a share of the biggest
// all of them could be and still fit the window, to leave room round them.
const ACROSS_SCALE = 0.95;
// How far the page is scrolled past an open project's description, in
// pixels, before it fades.
const PAST = 8;

function Directory() {
  const [content, setContent] = useState(null);
  // Whether the tiles have been let go, and how: to float about the page,
  // to fall to the foot of it, or to be shuffled into a new arrangement.
  // Each time they go it is the next of them, round and round.
  const [floating, setFloating] = useState(false);
  const nextMode = useRef(0);
  const root = useRef(null);
  // The grid the tiles are laid on, for the lines drawn behind it.
  const gridBox = useRef(null);
  const pressedAt = useRef(null);
  const grabbedAt = useRef(null);
  // The project that is open, if one is, and whether its work is up yet,
  // which is once its tile has reached the top of the page. Opening and
  // closing take a moment, and a press in the middle of one is let pass.
  const [opened, setOpened] = useState(null);
  // Once the work is up, where the open tile has come to rest, for what is
  // set under it; nothing while it is not.
  const [showing, setShowing] = useState(null);
  // Where the open tile is going to rest, known from the moment it is
  // pressed, so its work can start loading, unseen, while the tile moves.
  const [bar, setBar] = useState(null);
  // How tall the open project's description is, while it is up.
  const [said, setSaid] = useState(0);
  // How wide the description is drawn unseen, to be measured, as a project
  // opens.
  const [measuring, setMeasuring] = useState(null);
  const measurer = useRef(null);
  // Which of the open project's pieces is on show, for its caption, and
  // the one a chapter was last pressed to go to, if one was.
  const [piece, setPiece] = useState(0);
  const [seek, setSeek] = useState(null);
  const openedTile = useRef(null);
  const moving = useRef(false);
  // Whether the page has gone dark behind an open project whose first piece
  // asks for it: from the moment it is pressed until the moment it is
  // closed. While the work is up, it is the piece on show that says, and
  // the page eases from dark to light and back as the pieces go by.
  const [dark, setDark] = useState(false);
  // Whether the page was arrived at by a project's address, which it opens
  // at once, the page's own coming in left out; and, until it is open,
  // everything but that project is kept out of sight.
  const [landed, setLanded] = useState(() => Boolean(slugInAddress()));
  const [landing, setLanding] = useState(landed);

  // Opening and closing put the project's address in the history, unless
  // it was the address that asked for it, which is already there.
  const open = async (
    project,
    tile,
    { fromAddress = false, atOnce = false } = {},
  ) => {
    if (moving.current || floating) return;
    moving.current = true;
    if (!fromAddress) window.history.pushState(null, "", `/${project.slug}`);
    // On a wider screen the bar and the description under it are set in
    // the middle of the window, top to bottom, so the description is first
    // drawn unseen, as wide as the tile, to know how tall it will be.
    setMeasuring(tile.offsetWidth);
    setOpened(project);
    setPiece(0);
    setSeek(null);
    setDark(Boolean(project.media?.[0]?.dark));
    await new Promise((done) =>
      requestAnimationFrame(() => requestAnimationFrame(done)),
    );
    const below = measurer.current?.offsetHeight ?? 0;
    setMeasuring(null);
    openedTile.current = await openTile(root.current, tile, setBar, {
      atOnce,
      below,
    });
    setShowing(openedTile.current.bar);
    setLanding(false);
    moving.current = false;
  };
  const close = async ({ fromAddress = false } = {}) => {
    if (moving.current || !openedTile.current) return;
    moving.current = true;
    if (!fromAddress) window.history.pushState(null, "", "/");
    setShowing(null);
    setBar(null);
    setDark(false);
    await closeTile(openedTile.current);
    openedTile.current = null;
    setOpened(null);
    moving.current = false;
  };
  // Pressing the open tile again closes it, as Escape does.
  const press = (project, tile) =>
    opened ? opened._id === project._id && close() : open(project, tile);

  // Opens the project an address names, if there is one to open: a striped
  // one cannot be, and an address for nothing is put back to the page's own.
  const openFromAddress = ({ atOnce = false } = {}) => {
    const slug = slugInAddress();
    if (!slug) return;
    const project = content.projects.find((p) => p.slug === slug);
    const tile = root.current?.querySelector(
      `[data-slug="${CSS.escape(slug)}"]`,
    );
    if (!project || project.striped || !tile) {
      window.history.replaceState(null, "", "/");
      // Nothing to open after all, so the page comes in as it would.
      setLanding(false);
      setLanded(false);
      return;
    }
    open(project, tile, { fromAddress: true, atOnce });
  };

  // On a phone, where the page scrolls through an open project's work, it
  // starts at the description once it is up, however the page was moved
  // while the tile was on its way. The page only catches each piece as it
  // is scrolled from the first touch on, so nothing catches it on the way
  // down to a piece by itself in the meantime, as the work loads in and
  // takes its shape.
  useEffect(() => {
    if (!showing || !window.matchMedia(PHONE).matches) return undefined;
    window.scrollTo({ top: 0 });
    const page = document.documentElement;
    const snap = () => page.classList.add("dir-snapping");
    window.addEventListener("touchstart", snap, { once: true, passive: true });
    window.addEventListener("wheel", snap, { once: true, passive: true });
    return () => {
      window.removeEventListener("touchstart", snap);
      window.removeEventListener("wheel", snap);
      page.classList.remove("dir-snapping");
    };
  }, [showing]);

  // The window's title names the open project, if one is.
  useEffect(() => {
    document.title = opened
      ? `${opened.name} \u2014 ${SITE_TITLE}`
      : SITE_TITLE;
  }, [opened]);

  // Arriving at a project's address opens it, once the page has been drawn.
  const arrived = useRef(false);
  useEffect(() => {
    if (!content || arrived.current) return undefined;
    arrived.current = true;
    const frame = requestAnimationFrame(() =>
      openFromAddress({ atOnce: true }),
    );
    return () => cancelAnimationFrame(frame);
  });

  // The browser's back and forward go between the page and the projects
  // opened on it.
  useEffect(() => {
    if (!content) return undefined;
    const moved = async () => {
      if (opened && opened.slug === slugInAddress()) return;
      if (opened) await close({ fromAddress: true });
      openFromAddress();
    };
    window.addEventListener("popstate", moved);
    return () => window.removeEventListener("popstate", moved);
  });

  useEffect(() => {
    if (!opened) return undefined;
    const escape = (e) => e.key === "Escape" && close();
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  });

  // The cards that are only read, and the striped tiles, darken as they
  // are pressed.
  useEffect(() => {
    if (!content) return undefined;
    return pressDarkens(root.current);
  }, [content]);

  // A striped tile's stripes step along as it is come onto or pressed.
  useEffect(() => {
    if (!content) return undefined;
    return stripeSteps(root.current);
  }, [content]);

  // The eye on the about card looks towards the pointer.
  useEffect(() => {
    if (!content) return undefined;
    return lookAt(root.current.querySelector(".dir-about .dir-pupil"));
  }, [content]);

  // A tap on glass as the pointer comes onto a tile, and as one is pressed.
  useEffect(() => {
    if (!content) return undefined;
    return glassTaps(root.current);
  }, [content]);

  useEffect(() => {
    if (!floating) return undefined;
    if (floating === "arrange") return arrange(root.current);
    return float(root.current, { gravity: floating === "gravity" });
  }, [floating]);

  // A browser can leave a tile marked as under the pointer when the page
  // loses the pointer without it moving: a link opened in a new tab, a
  // switch to another window, the pointer leaving the window. It only puts
  // that right when the pointer next moves. So as soon as the page loses
  // the pointer it is marked as resting, which holds every hover off, and
  // the mark comes off at the pointer's next move, by when the browser has
  // caught up.
  useEffect(() => {
    const page = root.current;
    if (!page) return undefined;
    const rest = () => page.classList.add("dir-idle");
    const wake = () => page.classList.remove("dir-idle");
    const hidden = () => document.hidden && rest();
    const left = (e) => !e.relatedTarget && rest();
    window.addEventListener("blur", rest);
    document.addEventListener("visibilitychange", hidden);
    document.addEventListener("mouseout", left);
    document.addEventListener("pointermove", wake);
    return () => {
      window.removeEventListener("blur", rest);
      document.removeEventListener("visibilitychange", hidden);
      document.removeEventListener("mouseout", left);
      document.removeEventListener("pointermove", wake);
    };
  }, [content]);

  // The float button floats with the rest, and can be picked up and thrown
  // like them, so letting go of it at the end of a throw is not taken for a
  // press of it.
  // A tile that is a link, picked up and thrown while the tiles are
  // floating, would be followed as it is let go. So any press that moved
  // further than a press does is kept from reaching whatever it was on.
  const dragIsNotAClick = {
    onPointerDownCapture: (e) => {
      grabbedAt.current = [e.clientX, e.clientY];
    },
    onClickCapture: (e) => {
      const at = grabbedAt.current;
      grabbedAt.current = null;
      if (at && Math.hypot(e.clientX - at[0], e.clientY - at[1]) > PRESS_SLOP) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
  };

  const floatButton = {
    onPointerDown: (e) => {
      pressedAt.current = [e.clientX, e.clientY];
    },
    onClick: (e) => {
      const at = pressedAt.current;
      pressedAt.current = null;
      const moved = at && Math.hypot(e.clientX - at[0], e.clientY - at[1]);
      if (moved > PRESS_SLOP) return;
      if (floating) {
        setFloating(false);
        return;
      }
      setFloating(MODES[nextMode.current]);
      nextMode.current = (nextMode.current + 1) % MODES.length;
    },
    "aria-pressed": Boolean(floating),
  };

  useEffect(() => {
    const stop = new AbortController();
    fetchDirectory(stop.signal)
      .then(setContent)
      .catch((error) => {
        if (error.name !== "AbortError") {
          console.error("The directory could not be read", error);
        }
      });
    return () => stop.abort();
  }, []);

  if (!content) {
    return <div className="directory" />;
  }

  // The projects stack down the first column, four of them, and the next
  // goes under them, so no column has more than five. The rest go beside
  // them, filling each column after the first from its foot up: the second
  // first, beside the fifth and then up past the fourth to the top, then
  // the third, then the fourth, which makes room for twenty. The page keeps
  // its rows whatever the count, so with too few to fill the stacked rows,
  // the projects take the rows in order, at their own heights. Only the
  // first six have a say in how tall the rows are, as in the reference;
  // any after them fill the rows they are given, whatever is in them.
  const { projects, profile, quote } = content;
  const stacked = projects.slice(0, PROJECT_ROWS.length);
  const left = projects[PROJECT_ROWS.length];
  const beside = projects.slice(PROJECT_ROWS.length + 1);
  const perColumn = PROJECT_ROWS.length + 1;
  const placeBeside = (i) => ({
    "--col": 2 + Math.floor(i / perColumn),
    "--row": perColumn - (i % perColumn),
  });

  // The rows, counted down the page, and how many each is from the about
  // row, which fades in first; the rest follow it outwards, a row at a time
  // either way.
  const aboutRow = stacked.length + 2;
  // Above the about row the rows are the projects, the top one furthest
  // out. Below it are the history row and then the lines along the foot,
  // a row each, the longer column's last line furthest out.
  // The releases' column has the sound line at its foot as well.
  const lines = Math.max(
    profile.mixes?.length ?? 0,
    (profile.releases?.length ?? 0) + 1,
  );
  const above = (row) => ({ at: aboutRow - row, last: aboutRow - 1 });
  const below = (at) => ({ at, last: 1 + lines });
  // On a phone, where the page is one column, they come in from the top
  // down instead, each tile after the one above it: the about card, the
  // projects, the education and experience, the lines along the foot, a
  // column after the other, and the links last. The float button is not
  // shown there.
  const mixes = profile.mixes?.length ?? 0;
  // The lines along the foot, five to a column, and room after the last
  // for the sound line, which needs a column of its own if the last is full.
  const footLines = [...(profile.mixes ?? []), ...(profile.releases ?? [])];
  const footColumns = [];
  for (let i = 0; i < footLines.length; i += PER_COLUMN) {
    footColumns.push(footLines.slice(i, i + PER_COLUMN));
  }
  if (!footColumns.length || footColumns.at(-1).length === PER_COLUMN) {
    footColumns.push([]);
  }
  const releases = (profile.releases?.length ?? 0) + 1;
  const pastAt = 1 + projects.length;
  const footAt = pastAt + 2;
  const down = (turn, at) => ({ ...turn, down: at });

  // The open project's link goes at the foot of its description on a phone,
  // where its tile has drawn down to a bar without it; on a wider screen
  // the tile keeps it, and the description goes without.
  // Each piece with a title starts a chapter, and what its caption says is
  // the chapter's; a piece without one is still in the chapter before it.
  const chapters = (opened?.media ?? [])
    .map(({ title, caption }, i) => ({ title, words: caption, piece: i }))
    .filter((c) => c.title);
  const chapter =
    opened?.media?.slice(0, piece + 1).filter((m) => m.title).length ?? 0;
  const darkNow =
    DARK_PIECES &&
    (showing && opened ? Boolean(opened.media?.[piece]?.dark) : dark);
  const saysLink = Boolean(
    opened?.link?.label && window.matchMedia(PHONE).matches,
  );

  return (
    <div
      ref={root}
      className={`directory ${opened ? "dir-open" : ""} ${showing ? "dir-shown" : ""} ${darkNow ? "dir-dark" : ""} ${landed ? "dir-landed" : ""} ${landing ? "dir-landing" : ""}`}
    >
      <GridLines grid={gridBox} />
      <div
        ref={gridBox}
        className="dir-grid"
        style={{ "--dir-rows": rowsFor(stacked) }}
        {...dragIsNotAClick}
      >
        {stacked.map((project, i) => (
          <Project
            key={project._id}
            {...project}
            turn={down(above(i + 1), 1 + i)}
            height={rowFor(i)}
            chosen={opened?._id === project._id}
            onPress={(tile) => press(project, tile)}
          />
        ))}
        {left && (
          <Project
            {...left}
            turn={down(above(aboutRow - 1), 1 + stacked.length)}
            chosen={opened?._id === left._id}
            onPress={(tile) => press(left, tile)}
          />
        )}
        {beside.map((project, i) => (
          <Project
            key={project._id}
            {...project}
            turn={down(above(placeBeside(i)["--row"]), 2 + stacked.length + i)}
            chosen={opened?._id === project._id}
            onPress={(tile) => press(project, tile)}
            place={placeBeside(i)}
            className={`dir-placed ${i > 0 ? "dir-fitted" : ""}`}
          />
        ))}

        <Card
          title={profile.name}
          icon={bioIcon}
          turn={{ at: 0, down: 0 }}
          height={ABOUT_ROW}
          className="dir-about"
        >
          <div className="dir-about-note">
            <Blocks value={profile.about} />
          </div>
        </Card>
        {/* An icon but no heading: the links say what they are, with their
            arrows after them, as the others on the page have. Three to a
            column, and any more in the next, over the float button's. */}
        <Card
          icon={linksIcon}
          turn={{ at: 0, down: footAt + mixes + releases }}
          className="dir-links"
        >
          {inThrees(profile.links ?? []).map((links, i) => (
            <LinkList
              key={links[0]._key}
              links={links}
              style={{ "--col": i + 1 }}
            />
          ))}
        </Card>

        <Card
          title="Education"
          icon={educationIcon}
          turn={down(below(1), pastAt)}
          className="dir-past"
        >
          <History entries={profile.education} />
        </Card>
        <Card
          title="Experience"
          icon={experienceIcon}
          turn={down(below(1), pastAt + 1)}
          className="dir-col-2 dir-past"
        >
          <History entries={profile.experience} />
        </Card>
        <Card
          title={quote ? `“${quote.text}”` : "#floatbutton"}
          icon={floatIcon}
          turn={below(1)}
          className="dir-col-3 dir-float"
          {...floatButton}
        >
          {quote?.by && (
            <span className="dir-muted dir-quote-by">— {quote.by}</span>
          )}
        </Card>

        {/* On a phone, the mixes and then the releases, as they always
            were, the sound line (not shown there) after the releases. On a
            wider screen, the mixes and then the releases, five to a column,
            column after column, and the sound line after the last of them,
            in the last column if there is room in it, or a column of its
            own. */}
        {window.matchMedia(PHONE).matches && (
          <>
            <Lines items={profile.mixes} turn={down(below(2), footAt)} />
            <Lines
              items={profile.releases}
              turn={down(below(2), footAt + mixes)}
              after={(style) => <SoundLine style={style} />}
              className="dir-col-2"
            />
          </>
        )}
        {!window.matchMedia(PHONE).matches &&
          footColumns.map((items, i) => (
            <Lines
              key={i}
              items={items}
              turn={down(below(2), footAt + i * PER_COLUMN)}
              after={
                i === footColumns.length - 1
                  ? (style) => <SoundLine style={style} />
                  : undefined
              }
              className={COLUMNS[i] ?? ""}
            />
          ))}

        {/* In the grid, though placed by hand rather than by it, so it is
            sized and set as every other tile is. */}
        {opened &&
          showing &&
          (window.matchMedia(PHONE).matches || DESCRIPTION_ON_DESKTOP) &&
          (opened.description || saysLink) && (
            <Description
              text={opened.description}
              link={saysLink ? opened.link : null}
              bar={showing}
              onMeasure={setSaid}
            />
          )}
        {/* The description, unseen, as wide as the tile, measured as the
            project opens; on a wider screen only, where it is centred. */}
        {measuring &&
          opened?.description &&
          DESCRIPTION_ON_DESKTOP &&
          !window.matchMedia(PHONE).matches && (
            <section
              ref={measurer}
              className="dir-tile dir-description dir-joined dir-measuring"
              style={{ width: measuring }}
              aria-hidden="true"
            >
              <DescriptionWords text={opened.description} />
            </section>
          )}
        {/* The project's chapters, the one on show opened out, under the
            bar and description, a gap below them, on a screen wide enough. */}
        {opened && showing && !window.matchMedia(PHONE).matches && (
          <Chapters
            key={opened._id}
            chapters={chapters}
            at={chapter}
            onJump={(to) => setSeek({ to })}
            style={{
              top: showing.top + showing.height + (said || 0) + showing.gap,
              left: showing.left,
              width: showing.width,
            }}
          />
        )}
      </div>
      {/* The open project's work, scrolled through a piece at a time,
          under the description on a phone,
          put in the moment the tile is pressed so it loads as the tile
          moves, and shown once it is there, beside the bar and description, a gap to their right and out to
          the page's right margin, each caught level with the bar. */}
      {opened && bar && (
        <Carousel
          project={opened}
          frame={
            window.matchMedia(PHONE).matches
              ? {
                  top:
                    bar.top + bar.height + bar.gap + (said && said + bar.gap),
                  left: bar.left,
                  right: bar.left,
                  // The description scrolls away, and each piece is caught
                  // under the bar, which stays.
                  catchAt: bar.top + bar.height + bar.gap,
                }
              : {
                  // The window's height, each piece filling it but for the
                  // ends of the ones before and after it, in the space to
                  // the right of the bar, description and caption, a gap
                  // from them and out to the page's right margin.
                  // Running across, the room starts right at the bar's
                  // right edge, and the pieces are spaced in it by the page
                  // (see Carousel).
                  top: PEEK + FULL_GAP,
                  left: bar.left + bar.width + (ACROSS ? 0 : bar.gap),
                  right: bar.left,
                  full: true,
                  across: ACROSS,
                  scale: ACROSS_SCALE,
                }
          }
          gap={window.matchMedia(PHONE).matches ? bar.gap : FULL_GAP}
          shown={Boolean(showing)}
          onShowing={setPiece}
          seek={seek}
        />
      )}
    </div>
  );
}

export default Directory;
