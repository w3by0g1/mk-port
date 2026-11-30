// An open project's work on the directory, scrolled through a piece at a
// time. The pieces run down the page one under the next, beside the
// project's bar and description, which stay where they are over it all.
// Each is as wide as the room beside them and as tall as that makes it, up
// to 90vh, so a wide piece is not set in a tall box with nothing above and
// below it; only the grid's own gap comes between one piece and the next.
// They scroll past the edges of the window, and not of some box within it,
// so nothing is seen sliced off part way.
//
// A scroll is caught at the next piece, level with the bar, and goes no
// further, however hard the flick. A scroll anywhere on the page does the
// same, over the bar or the description as well, and so do the arrow keys.
//
// Only the piece in view plays; the others are held where they are, so a
// project of five videos is not playing five at once. Which piece is in
// view is told to `onShowing`, by its place in the list, for its caption.
//
// It is put on the page, unseen, as soon as the project is pressed, so the
// first piece is loading while the tile moves up, and it comes up once the
// tile is there. Each piece stays unseen until it has something to show,
// its first frame or the whole picture, and fades up then, rather than
// being seen to arrive a bit at a time. The first piece loads in full from
// the start, and each after it starts as soon as the one before it has
// something to show, without waiting to be scrolled to, so they do not all
// share the line at once, and each is there before it is scrolled to.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { loopAgain } from "./loopAgain.js";

// How far a scroll has to go, in pixels, to count as a step, and how long a
// pause in the scrolling ends a gesture, in milliseconds. These are for a
// scroll away from the pieces themselves, which is passed on to them.
const STEP = 40;
const GESTURE_GAP = 200;
// How much of a piece has to be in view for it to count as the one on show.
const IN_VIEW = 0.6;
// How often the video on show is looked at to see if it has stuck at its
// end, in milliseconds, and how near its end, in seconds, counts as there.
const END_CHECK = 400;
const END = 0.25;
// The widths a picture is asked of Sanity at, for the browser to choose
// the one that fits the room it has.
const WIDTHS = [640, 960, 1280, 1920, 2560];

// Each video's shape, once it has been seen, so the next time it is shown
// it is laid out that way from the start.
const shapes = new Map();

// A picture from Sanity's image pipeline, at a given width, in whatever
// format the browser takes best.
const sized = (url, width) => `${url}?w=${width}&auto=format&q=82`;
const fromSanity = (url) => url.includes("cdn.sanity.io/images/");

// Whether the pieces run across, side by side, rather than down.
const runsAcross = (list) => list.classList.contains("dir-carousel-across");

// How far the list is scrolled the way its pieces run, and scrolling it.
const scrolledBy = (list) =>
  runsAcross(list) ? list.scrollLeft : list.scrollTop;
const scrollList = (list, to, behavior) =>
  list.scrollTo(
    runsAcross(list) ? { left: to, behavior } : { top: to, behavior },
  );

// How far the list is scrolled when a piece is caught: with its top where
// the first piece starts; or, where each has the window to itself, with its
// middle in the middle of the window, or, running across, with its left
// edge where the first piece starts, a gap from the bar.
const caughtAt = (list, piece) => {
  const style = getComputedStyle(list);
  // Running across, by its slot, which is where it is laid out, and which
  // the piece's own place is measured from.
  if (runsAcross(list)) {
    const slot = piece.closest(".dir-carousel-slot") ?? piece;
    return slot.offsetLeft - parseFloat(style.paddingLeft);
  }
  return list.classList.contains("dir-carousel-full")
    ? piece.offsetTop + piece.offsetHeight / 2 - list.clientHeight / 2
    : piece.offsetTop - parseFloat(style.paddingTop);
};

// A piece's shape, as wide over tall: a picture's from Sanity, a video's
// once it has been seen, given as `seen`; nothing until then.
const ratioOf = ({ video, shape }, seen) => {
  if (!video)
    return shape?.width && shape?.height ? shape.width / shape.height : null;
  const [w, h] = (seen ?? "").split(" / ").map(Number);
  return w && h ? w / h : null;
};

// Running across, the tallest shape a piece is shown at, as wide over tall:
// one taller than this, a phone's portrait video, is cut down to it, from
// the middle.
const TALLEST = 4 / 5;

// A piece of work, unseen until it can be shown whole.
// `from` is where it is from the one on show: before it, less than 0; after
// it, more; or 0, the one on show. `upright`, running across, is how tall a
// piece taller than it is wide is drawn, in pixels: as tall as that, as
// wide as its shape, cut down to no taller than TALLEST, makes it, in the
// middle of its slot. `seen` is a video's shape, once it is known, which
// `onShape` is told of when it first is.
function Piece({
  url,
  video,
  shape,
  seen,
  first,
  width,
  from,
  upright,
  onShape,
}) {
  const [ready, setReady] = useState(false);
  const shown = () => setReady(true);
  const side =
    from < 0
      ? " dir-carousel-before"
      : from > 0
        ? " dir-carousel-after"
        : " dir-carousel-on";
  const className = `dir-carousel-piece${ready ? " dir-ready" : ""}${side}`;
  // Taller than wide, running across: drawn `upright` tall, as wide as its
  // shape makes it, cut down from the middle to TALLEST if taller.
  const ratio = ratioOf({ video, shape }, seen);
  const cut =
    upright && ratio && ratio < 1
      ? {
          aspectRatio: String(Math.max(ratio, TALLEST)),
          objectFit: "cover",
          width: "auto",
          height: `${upright}px`,
          marginInline: "auto",
        }
      : null;

  if (video) {
    const known = seen;
    return (
      <video
        className={className}
        style={cut ?? (known ? { aspectRatio: known } : undefined)}
        // From just after its start, which has Safari on a phone fetch
        // and show its first frame before it is played, as it otherwise
        // leaves a video blank until then.
        src={`${url}#t=0.001`}
        muted
        loop
        playsInline
        preload={first ? "auto" : "metadata"}
        onLoadedMetadata={(e) => {
          const { videoWidth, videoHeight } = e.currentTarget;
          if (!videoWidth) return;
          const found = `${videoWidth} / ${videoHeight}`;
          shapes.set(url, found);
          onShape?.(url, found);
        }}
        onLoadedData={shown}
        onEnded={loopAgain}
      />
    );
  }

  const pipeline = fromSanity(url);
  return (
    <img
      className={className}
      style={
        cut ??
        (shape
          ? { aspectRatio: `${shape.width} / ${shape.height}` }
          : undefined)
      }
      src={pipeline ? sized(url, 1920) : url}
      srcSet={
        pipeline
          ? WIDTHS.map((w) => `${sized(url, w)} ${w}w`).join(", ")
          : undefined
      }
      sizes={pipeline ? `${Math.round(width)}px` : undefined}
      alt=""
      decoding="async"
      fetchPriority={first ? "high" : "auto"}
      onLoad={shown}
    />
  );
}

// `frame` is where the pieces go: how far down the first starts, which is
// also where each is caught, and how far in from the left and right they
// run, and, if it is not where the first starts, where each is caught; or
// that each fills the whole window, `full`, and if so whether they run
// `across` it, side by side, rather than down it.
// `gap` is the space between them. `shown` is whether it has come up.
// `seek` is a piece to go to, by its place in the list, as `{ to }`; a new
// one each time, so pressing the same chapter twice goes there twice.
//
// Where each has the window's height to itself, `full`, every piece is the
// full width of the room beside the bar, a gap from it, and as tall as its
// shape makes it; one taller than the window runs on past its foot. Each is
// caught with its middle in the middle of the window, the first as well,
// which it starts at. Where they run `across` instead, side by side, each
// is the same width, the widest all of them can be and still fit the
// window's height, in the middle of the window top to bottom, and is caught
// in the middle of the room beside the bar, the pieces as far apart as the
// one on show is from either side of that room.
function Carousel({ project, frame, gap, shown, onShowing, seek }) {
  const media = project.media ?? [];
  const scroller = useRef(null);
  // How wide each piece is drawn. Running across, every piece as wide as
  // the narrowest of those wider than they are tall, for its shape, can be
  // and still fit the window's height, or the room there is, if that is
  // less, and of that the share `frame.scale` asks for; drawn again as each
  // video's shape comes to be known, and at that share of the room until
  // then. A piece taller than it is wide plays no part in it: it is drawn
  // as tall as the window allows, at that same share (see Piece), so one
  // phone video does not hold every piece in its project to its width.
  //
  // The videos' shapes are kept here, as they come to be known, rather than
  // read from where they are kept between openings: this page is compiled
  // to hold on to what it worked out until what it was worked out from
  // changes, and a shape changing out of its sight would not be noticed.
  const [seen, setSeen] = useState(() => Object.fromEntries(shapes));
  const sawShape = (url, found) =>
    setSeen((was) => (was[url] === found ? was : { ...was, [url]: found }));
  const across = frame.full && frame.across;
  const room = window.innerWidth - frame.left - frame.right;
  const high = window.innerHeight - 2 * frame.top;
  const scale = frame.scale ?? 1;
  const ratios = media
    .map((item) => ratioOf(item, seen[item.url]))
    .filter(Boolean);
  const wider = ratios.filter((ratio) => ratio >= 1);
  // Only pieces taller than wide: the widest they can be, cut to TALLEST.
  const basis = wider.length
    ? Math.min(...wider)
    : ratios.length
      ? Math.max(Math.max(...ratios), TALLEST)
      : null;
  const wide = across
    ? (basis ? Math.min(room, high * basis) : room) * scale
    : room;
  // Running across, the one on show sits in the middle of the room, and
  // the pieces are as far apart as it is from either side of the room; so
  // the one before ends level with the bar's right edge, and the next
  // starts at the page's right margin.
  const apart = frame.full && frame.across ? (room - wide) / 2 : gap;
  // Which piece is on show, by its place in the list.
  const [onShow, setOnShow] = useState(0);

  useEffect(() => {
    const list = scroller.current;
    if (!list) return undefined;

    const pieces = [...list.querySelectorAll(".dir-carousel-piece")];

    // Each piece in turn is loaded in full, and once it has something to
    // show, or cannot be loaded, the next one is started. A video told to
    // load in full after it was told not to is set loading again, which
    // Safari will not do by itself.
    const ready = (piece) =>
      piece.tagName === "VIDEO" ? piece.readyState >= 2 : piece.complete;
    const load = (i) => {
      const piece = pieces[i];
      if (!piece) return;
      if (piece.tagName === "VIDEO" && piece.preload !== "auto") {
        piece.preload = "auto";
        if (piece.readyState < 2) piece.load();
      }
      if (ready(piece)) {
        load(i + 1);
        return;
      }
      const then = () => {
        piece.removeEventListener("error", then);
        piece.removeEventListener(
          piece.tagName === "VIDEO" ? "loadeddata" : "load",
          then,
        );
        load(i + 1);
      };
      piece.addEventListener(
        piece.tagName === "VIDEO" ? "loadeddata" : "load",
        then,
      );
      piece.addEventListener("error", then);
    };
    load(0);

    // Whichever piece is mostly in view plays, and the rest wait. This
    // goes on while it is still unseen, so the first is already running
    // when it comes up.
    const playing = new Set();
    const watching = new IntersectionObserver(
      (entries) => {
        // Counted by how much is in view, not whether any is, so the next
        // piece showing its top under this one does not start as well.
        for (const { target, intersectionRatio } of entries) {
          const inView = intersectionRatio >= IN_VIEW;
          if (target.tagName !== "VIDEO") continue;
          if (inView) {
            playing.add(target);
            target.play().catch(() => {});
          } else {
            playing.delete(target);
            target.pause();
          }
        }
      },
      // Measured against the window, which clips the pieces wherever
      // they scroll: within the list over the page, or with the page
      // itself on a phone.
      { threshold: IN_VIEW },
    );
    for (const piece of pieces) watching.observe(piece);

    // A video in view that has come to its end and stopped there, held on
    // its last frame rather than going round again, as Safari leaves some,
    // is set going from the top. One only held up partway, waiting for
    // more of itself to load, is left to carry on.
    const was = new Map();
    const roundAgain = setInterval(() => {
      for (const video of playing) {
        const at = video.currentTime;
        const still = video.paused || at === was.get(video);
        was.set(video, at);
        const atEnd =
          video.ended ||
          (Number.isFinite(video.duration) && at >= video.duration - END);
        if (atEnd && still) {
          video.currentTime = 0;
          video.play().catch(() => {});
        }
      }
    }, END_CHECK);

    return () => {
      watching.disconnect();
      clearInterval(roundAgain);
    };
  }, []);

  // Which piece is on show: the one nearest to where pieces are caught, as
  // the list is scrolled, told to `onShowing`. Only the list itself is
  // watched, which is what scrolls where the caption is shown.
  useEffect(() => {
    const list = scroller.current;
    if (!list || !onShowing) return undefined;
    let frame = 0;
    const pick = () => {
      frame = 0;
      const pieces = [...list.querySelectorAll(".dir-carousel-piece")];
      if (!pieces.length) return;
      const off = (piece) => Math.abs(caughtAt(list, piece) - scrolledBy(list));
      let at = 0;
      pieces.forEach((piece, i) => {
        if (off(piece) < off(pieces[at])) at = i;
      });
      setOnShow(at);
      onShowing(at);
    };
    const scrolled = () => {
      if (!frame) frame = requestAnimationFrame(pick);
    };
    list.addEventListener("scroll", scrolled, { passive: true });
    pick();
    return () => {
      list.removeEventListener("scroll", scrolled);
      cancelAnimationFrame(frame);
    };
    // `onShowing` is a state setter, the same from one draw to the next.
  }, [onShowing]);

  // Where each is caught in the middle of the window, the list starts with
  // the first there, both as it is put in, unseen, and as it comes up, by
  // when the first may have taken its own shape.
  useLayoutEffect(() => {
    const list = scroller.current;
    const first = list?.querySelector(".dir-carousel-piece");
    if (!first || !list.classList.contains("dir-carousel-full")) return;
    scrollList(list, caughtAt(list, first), "instant");
  }, [shown]);

  // Going to a piece asked for, as a chapter is pressed.
  useEffect(() => {
    const list = scroller.current;
    const piece = list?.querySelectorAll(".dir-carousel-piece")[seek?.to];
    if (!piece) return;
    scrollList(list, caughtAt(list, piece), "smooth");
  }, [seek]);

  useEffect(() => {
    const list = scroller.current;
    if (!list || !shown) return undefined;
    const pieces = [...list.querySelectorAll(".dir-carousel-piece")];

    // The piece nearest to being caught, and on to the next or the last.
    const go = (by) => {
      const off = (piece) => Math.abs(caughtAt(list, piece) - scrolledBy(list));
      let at = 0;
      pieces.forEach((piece, i) => {
        if (off(piece) < off(pieces[at])) at = i;
      });
      const next = pieces[Math.min(Math.max(at + by, 0), pieces.length - 1)];
      scrollList(list, caughtAt(list, next), "smooth");
    };

    // Scrolling over what lies over the pieces, the bar and the
    // description, is passed on to them a step at a time: once for each
    // gesture, and a new gesture starts after a pause, so a trackpad's long
    // run of scrolling after a flick does not carry on through the pieces.
    // Where they run across, a scroll down over the pieces themselves is
    // passed on too, as they cannot be scrolled down; one across them is
    // theirs, as is any scroll over them where they run down.
    const gesture = { sum: 0, last: 0, spent: false };
    const passOn = (e) => {
      const across = runsAcross(list);
      const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (list.contains(e.target) && (!across || sideways)) return;
      if (e.timeStamp - gesture.last > GESTURE_GAP) {
        gesture.sum = 0;
        gesture.spent = false;
      }
      gesture.last = e.timeStamp;
      if (gesture.spent) return;
      gesture.sum += across && sideways ? e.deltaX : e.deltaY;
      if (Math.abs(gesture.sum) > STEP) {
        go(Math.sign(gesture.sum));
        gesture.spent = true;
      }
    };
    const keys = (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowRight") go(1);
      if (e.key === "ArrowUp" || e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("wheel", passOn, { passive: true });
    window.addEventListener("keydown", keys);
    return () => {
      window.removeEventListener("wheel", passOn);
      window.removeEventListener("keydown", keys);
    };
  }, [shown]);

  if (media.length === 0) return null;

  return (
    <div
      ref={scroller}
      className={`dir-carousel${shown ? " dir-carousel-shown" : ""}${frame.full ? " dir-carousel-full" : ""}${frame.full && frame.across ? " dir-carousel-across" : ""}`}
      style={{
        "--top": `${frame.top}px`,
        "--catch": `${frame.catchAt ?? frame.top}px`,
        "--left": `${frame.left}px`,
        "--right": `${frame.right}px`,
        "--gap": `${apart}px`,
        "--wide": `${wide}px`,
      }}
    >
      {/* Where each piece is caught somewhere other than where the first
          starts, as on a phone, the start is caught as well, which is
          where the page is scrolled back up to what is over the work. */}
      {frame.catchAt != null && <div className="dir-carousel-start" />}
      {/* Each piece in a slot of its own, which, running across, is what
          is caught, so the piece can be drawn smaller inside it without
          moving where it is caught; otherwise the slot is not drawn at all,
          and the piece is caught itself (see .dir-carousel-slot). */}
      {media.map(({ url, video, shape }, i) => (
        <div key={url} className="dir-carousel-slot">
          {/* The graded blur over a piece either side of the one on show,
              running across (see .dir-carousel-haze). */}
          <div
            className={`dir-carousel-haze${i < onShow ? " dir-haze-before" : i > onShow ? " dir-haze-after" : ""}`}
            aria-hidden="true"
          />
          <Piece
            url={url}
            video={video}
            shape={shape}
            seen={seen[url]}
            first={i === 0}
            // On a wider screen the others are washed out and drawn smaller
            // (see .dir-carousel-on).
            from={i - onShow}
            width={wide}
            upright={across ? high * scale : null}
            onShape={sawShape}
          />
        </div>
      ))}
    </div>
  );
}

export default Carousel;
