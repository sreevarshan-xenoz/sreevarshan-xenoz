// Timeline and choreography for the x-ray hero.
//
// Every scripted animation shares one duration and is cued in seconds, so the
// whole piece stays in sync forever and any frame can be inspected by seeking.
// Per-element stagger is done with animation-delay only (--fly, --wave, --d).
//
// Base (un-animated) styles always describe the t=0 frame: the year ring.
// If animations do not run at all, the viewer simply sees the ring.

const duration = 20;

// Beats, in seconds. Edit here; everything else is derived.
const T = {
  wipe: [0.9, 2.7],          // beam recolours the year into six project hues
  ringOut: [2.55, 3.05],     // name, labels and heat spokes hand over
  backdropIn: [2.7, 3.5],
  fly: 2.95,                 // wedges leave the ring (plus --fly stagger)
  flyTime: 1.55,
  flyGap: 0.07,
  boardIn: [3.2, 4.0],
  count: [4.75, 5.95],       // counters tick up
  wave: 6.4,                 // first tree lifts into decks (plus --wave stagger)
  waveGap: 0.42,
  lift: 0.9,                 // seconds to rise and settle
  turn: 4.6,                 // turntable hold
  drop: 0.65,                // seconds to lie flat again
  labelsOut: [14.5, 14.9],
  home: 15.15,               // wedges fly back (plus --fly stagger)
  boardOut: [15.2, 15.9],
  backdropOut: [16.2, 17.0],
  ringIn: [16.3, 17.0],
  swap: 17.1,                // flying wedges hand back to the masked ring
  unwipe: [17.15, 18.55],    // beam restores the heat colours
  sign: 17.5,                // the name is written again
  glint: [19.0, 19.75],
};
// The ring's own radar wedge sweeps once, across the loop seam, in the calm
// stretch after the colours return and before the beam leaves again. Every hot
// day, month label and pulse is cued to the moment the wedge passes its angle.
T.radarStart = T.unwipe[1];
T.radarSpan = duration - T.radarStart + T.wipe[0] - .05;
T.land = T.fly + T.flyTime;
T.bloom = T.land - 0.5;
T.down = T.wave + T.lift + T.turn;
T.flat = T.down + T.drop;

const poses = 10;            // samples of the baked wedge flight
const strip = 16;            // px between counter rows
const steps = 10;            // counter rows after the first
const pitch = 57;            // degrees the decks tip towards the viewer
const yaw = 27;              // turntable sweep, either side
const reliefHeight = 154;    // tree units between the root deck and the deepest

const num = value => Number(value.toFixed(3));
const cue = second => `${num(Math.min(Math.max(second, 0), duration) / duration * 100)}%`;
const at = (...seconds) => seconds.map(cue).join(',');
const cos = degrees => Math.cos(degrees * Math.PI / 180);

// Tilted deck: lift it by its own --deck, squash for pitch, spin for yaw.
const plane = (lift, tilt, spin) =>
  `transform:translate(200px,220px) translateY(calc(var(--deck) * ${num(lift)})) scaleY(${num(cos(tilt))}) rotate(${num(spin)}deg) translate(-200px,-220px)`;
// Yaw at which the riser path is redrawn, so it stays upright while the stack turns.
const yawStops = [-yaw, 0, yaw];

function css(p, info) {
  const { wave: W, fly: F, home: H } = T;
  const up = W + T.lift;
  const scanA = [up + 0.1, up + 1.5];
  const scanB = [up + 2.3, up + 3.7];
  const mono = `ui-monospace,SFMono-Regular,"SF Mono",Menlo,Consolas,"Liberation Mono",monospace`;
  const poseStep = T.flyTime / (poses - 1);
  const out = Array.from({ length: poses }, (_, j) =>
    `${cue(F + j * poseStep)}{d:var(--p${j});stroke-width:${num(1.9 - .65 * j / (poses - 1))}px}`).join('\n      ');
  const back = Array.from({ length: poses }, (_, j) =>
    `${cue(H + j * poseStep)}{d:var(--p${poses - 1 - j});stroke-width:${num(1.25 + .65 * j / (poses - 1))}px}`).join('\n      ');
  const visits = info.stops.map(([x, y], i) => {
    const arrive = W + i * T.waveGap - .1;
    const leave = W + (i + 1) * T.waveGap - .26;
    return `${at(arrive, i === info.stops.length - 1 ? arrive + .5 : leave)}{transform:translate(${x}px,${y}px) scale(1)}`;
  }).join('\n      ');
  const visitSteps = info.stops.map((_, i) =>
    `${cue(W + i * T.waveGap - .18)}{transform:translateY(${-i * strip}px)}`).join('\n      ');
  const lastVisit = W + (info.stops.length - 1) * T.waveGap;
  const first = info.stops[0] ?? [500, 350];
  const radar = second => num(((second - T.radarStart + duration) % duration) / T.radarSpan * 360);

  return `
    :root { --L:${duration}s; --soft:cubic-bezier(.22,.8,.25,1); --spring:cubic-bezier(.3,1.45,.5,1); --inout:cubic-bezier(.6,0,.25,1) }
    .xr-scenes { pointer-events:none }

    /* ---- the year ring, kept alive -------------------------------------- */
    .xr-original * { animation-name:none!important }
    .xr-original .run { display:none }
    .xr-original .ember circle { animation-name:ember!important }
    .xr-original .spin { transform-origin:500px 350px; animation:xr-spin var(--L) linear infinite!important }
    .xr-original { animation:xr-ring var(--L) ease-in-out infinite }
    .xr-original .xr-spokes { animation:xr-heat var(--L) step-end infinite!important }
    .xr-original .xr-glow { animation:xr-glow var(--L) ease-in-out infinite!important }
    .xr-original .xr-nm { animation:xr-name var(--L) ease-out infinite!important }
    .xr-original .xr-trace { opacity:0; animation:xr-trace var(--L) linear infinite!important }
    .xr-original .xr-trace use {
      stroke-dasharray:1 2; stroke-dashoffset:0;
      animation:xr-write var(--L) cubic-bezier(.65,0,.35,1) calc(var(--k) * 55ms) infinite both!important;
    }
    .xr-original .xr-glint { visibility:hidden; animation:xr-glint var(--L) cubic-bezier(.65,0,.35,1) infinite!important }
    /* Scoped to no-preference: the id in #hot would otherwise outrank the reduced-motion reset below. */
    @media (prefers-reduced-motion:no-preference) {
      .xr-original .sweep { animation:xr-radar var(--L) linear infinite!important }
      .xr-original #hot path { animation:xr-hit var(--L) linear var(--rh) infinite!important }
      .xr-original .ml { animation:glint var(--L) linear var(--rg) infinite!important }
      .xr-original .ap { animation:aping var(--L) linear var(--rg) infinite!important }
    }
    /* The wedge turns once while it is on screen; the rest of the loop it waits at the top, unseen. */
    @keyframes xr-radar {
      0%,100%{transform:rotate(${radar(0)}deg);opacity:1}
      ${cue(T.radarStart - .01)}{transform:rotate(0deg);opacity:0}
      ${cue(T.radarStart + .3)}{transform:rotate(${radar(T.radarStart + .3)}deg);opacity:1}
      ${cue(T.wipe[0] - .05)}{transform:rotate(360deg);opacity:1}
      ${cue(T.wipe[0] + .2)}{transform:rotate(${num(360 + .25 / T.radarSpan * 360)}deg);opacity:0}
    }
    @keyframes xr-hit { 0%{opacity:.85;visibility:visible} ${cue(1.1)},100%{opacity:0;visibility:hidden} }
    /* Opacity only: animating an inherited property here would restyle the whole ring every frame. */
    @keyframes xr-ring { ${at(0, T.ringOut[0], T.ringIn[1], duration)}{opacity:1} ${at(T.ringOut[1], T.ringIn[0])}{opacity:0} }
    /* The lettering drifts while it is on screen and rewinds while it is not, so the loop closes exactly.
       It moves in small steps, as the ring's own lettering does, to spare text layout on every frame. */
    @keyframes xr-spin {
      0%{transform:rotate(0deg);animation-timing-function:steps(${Math.round(T.ringOut[1] * 12)})}
      ${cue(T.ringOut[1])}{transform:rotate(${num(T.ringOut[1] * 2.4)}deg);animation-timing-function:step-end}
      ${cue(T.ringIn[0])}{transform:rotate(${num((T.ringIn[0] - duration) * 2.4)}deg);animation-timing-function:steps(${Math.round((duration - T.ringIn[0]) * 12)})}
      100%{transform:rotate(0deg)}
    }
    @keyframes xr-heat { ${at(0, T.swap - .02, duration)}{opacity:1} ${cue(T.wipe[1] + .06)}{opacity:0} }
    @keyframes xr-glow { ${at(0, T.ringOut[0], T.unwipe[1], duration)}{opacity:1} ${at(T.ringOut[1], T.unwipe[0])}{opacity:0} }
    @keyframes xr-name { ${at(0, T.ringOut[0], T.sign + 1.35, duration)}{opacity:1} ${at(T.ringOut[1], T.sign + .85)}{opacity:0} }
    @keyframes xr-trace { ${at(0, T.sign - .05, T.sign + 1.75, duration)}{opacity:0} ${at(T.sign, T.sign + 1.25)}{opacity:1} }
    @keyframes xr-write { ${at(0, T.sign)}{stroke-dashoffset:1.02} ${at(T.sign + .8, duration)}{stroke-dashoffset:0} }
    @keyframes xr-glint {
      ${at(0, T.glint[0])}{transform:translateX(0);visibility:hidden}
      ${cue(T.glint[0] + .01)}{transform:translateX(0);visibility:visible}
      ${cue(T.glint[1])}{transform:translateX(${info.glint}px);visibility:visible}
      ${at(T.glint[1] + .01, duration)}{transform:translateX(${info.glint}px);visibility:hidden}
    }

    /* ---- beam and colour wipe ------------------------------------------- */
    .xr-beam { opacity:0; transform-origin:500px 350px; animation:xr-beam var(--L) linear infinite }
    .xr-wipe { stroke-dasharray:1 1; stroke-dashoffset:1; animation:xr-wipe var(--L) linear infinite }
    .xr-tint { fill:none; stroke-width:1.9px; stroke-linecap:round }
    .xr-tints { opacity:0; transform-origin:500px 350px; animation:xr-tints-plain var(--L) ease-in-out infinite }
    .xr-wedge { display:none }
    @keyframes xr-beam {
      ${at(0, T.wipe[0] - .15)}{opacity:0;transform:rotate(0deg)}
      ${cue(T.wipe[0])}{opacity:1;transform:rotate(0deg)}
      ${cue(T.wipe[1] - .12)}{opacity:1}
      ${cue(T.wipe[1])}{opacity:0;transform:rotate(360deg)}
      ${at(T.wipe[1] + .01, T.unwipe[0] - .15)}{opacity:0;transform:rotate(0deg)}
      ${cue(T.unwipe[0])}{opacity:1;transform:rotate(0deg)}
      ${cue(T.unwipe[1] - .12)}{opacity:1}
      ${at(T.unwipe[1], duration)}{opacity:0;transform:rotate(360deg)}
    }
    @keyframes xr-wipe {
      ${at(0, T.wipe[0])}{stroke-dashoffset:1}
      ${at(T.wipe[1], T.unwipe[0])}{stroke-dashoffset:0}
      ${at(T.unwipe[1], duration)}{stroke-dashoffset:-1}
    }
    /* Without CSS d: the tinted ring breathes out into the board and back. */
    @keyframes xr-tints-plain {
      ${at(0, T.wipe[0] - .05)}{opacity:0;transform:scale(1)}
      ${at(T.wipe[0], F)}{opacity:1;transform:scale(1)}
      ${at(F + .7, H + .7)}{opacity:0;transform:scale(1.16)}
      ${at(H + 1.5, T.unwipe[1])}{opacity:1;transform:scale(1)}
      ${at(T.unwipe[1] + .05, duration)}{opacity:0;transform:scale(1)}
    }
    @supports (d:path("M0 0")) {
      .xr-tints { animation:xr-tints var(--L) step-end infinite }
      .xr-wedge {
        display:inline; fill:none; stroke:var(--c); stroke-width:1.9px; stroke-linecap:round; opacity:0;
        animation:xr-flight var(--L) linear var(--fly) infinite both, xr-flight-ink var(--L) ease-in-out infinite;
      }
      .xr-coil { transform-origin:500px 350px; animation:xr-coil var(--L) ease-in-out infinite }
    }
    @keyframes xr-tints {
      ${at(0, T.wipe[1] + .1, duration)}{opacity:0}
      ${at(T.wipe[0] - .05, T.swap - .03)}{opacity:1}
    }
    @keyframes xr-coil {
      ${at(0, F - .34, F + .28, duration)}{transform:scale(1)}
      ${cue(F - .02)}{transform:scale(.97)}
    }
    @keyframes xr-flight {
      0%{d:var(--p0);stroke-width:1.9px}
      ${out}
      ${back}
      100%{d:var(--p0);stroke-width:1.9px}
    }
    @keyframes xr-flight-ink {
      ${at(0, T.wipe[1])}{opacity:0}
      ${at(T.wipe[1] + .05, T.land + .25)}{opacity:1}
      ${at(T.land + .75, H - .3)}{opacity:0}
      ${at(H - .02, T.swap + .02)}{opacity:1}
      ${at(T.swap + .08, duration)}{opacity:0}
    }

    /* ---- the board ------------------------------------------------------- */
    .xr-backdrop { opacity:0; animation:xr-backdrop var(--L) ease-in-out infinite }
    .xr-dust circle { fill:${p.dim}; opacity:0; animation:xr-drift linear infinite }
    .xr-board { opacity:0; animation:xr-board var(--L) ease-in-out infinite }
    .xr-rule { fill:none; stroke:${p.rules}; stroke-opacity:.62; stroke-dasharray:1 1; stroke-dashoffset:1; animation:xr-rule var(--L) var(--inout) var(--t,0s) infinite both }
    .xr-heading { fill:${p.ink}; font:italic 35px Georgia,"Times New Roman",serif; text-anchor:middle; animation:xr-heading var(--L) var(--soft) infinite }
    .xr-fig { fill:${p.ink}; font:italic 27px Georgia,"Times New Roman",serif }
    .xr-total { fill:${p.ink}; font:27px Georgia,"Times New Roman",serif; text-anchor:end }
    .xr-kicker { fill:${p.dim}; font:10.5px ${mono}; letter-spacing:1.4px }
    .xr-kicker.xr-end { text-anchor:end }
    .xr-side { animation:xr-side var(--L) var(--soft) infinite }
    .xr-legend { fill:${p.dim}; font:15px system-ui,-apple-system,"Segoe UI",sans-serif; text-anchor:middle }
    .xr-legend tspan { fill:${p.ink}; fill-opacity:.62 }
    .xr-legend .xr-l1 { animation:xr-say-1 var(--L) ease-in-out infinite }
    .xr-legend .xr-l2 { animation:xr-say-2 var(--L) ease-in-out infinite }
    .xr-legend .xr-l3 { animation:xr-say-3 var(--L) ease-in-out infinite }
    .xr-strip { animation:xr-count var(--L) steps(${steps}) var(--fly,0s) infinite both }
    @keyframes xr-backdrop { ${at(0, T.backdropIn[0], T.backdropOut[1], duration)}{opacity:0} ${at(T.backdropIn[1], T.backdropOut[0])}{opacity:1} }
    @keyframes xr-drift { 0%{opacity:0;transform:translate(0,0)} 18%,78%{opacity:var(--o)} 100%{opacity:0;transform:translate(var(--dx),var(--dy))} }
    @keyframes xr-board { ${at(0, T.boardIn[0], T.boardOut[1], duration)}{opacity:0} ${at(T.boardIn[1], T.boardOut[0])}{opacity:1} }
    @keyframes xr-rule { ${at(0, T.boardIn[0])}{stroke-dashoffset:1} ${at(T.boardIn[0] + 1.1, duration)}{stroke-dashoffset:0} }
    @keyframes xr-heading {
      ${at(0, T.boardIn[0] + .1)}{opacity:0;letter-spacing:9px}
      ${at(T.boardIn[0] + 1.1, duration)}{opacity:1;letter-spacing:0px}
    }
    @keyframes xr-side {
      ${at(0, T.bloom)}{opacity:0;transform:translateY(6px)}
      ${at(T.bloom + .7, duration)}{opacity:1;transform:translateY(0)}
    }
    @keyframes xr-count {
      ${at(0, T.count[0])}{transform:translateY(0)}
      ${at(T.count[1], duration)}{transform:translateY(calc(var(--pitch,${strip}px) * ${-steps}))}
    }
    @keyframes xr-say-1 { ${at(0, T.bloom, T.bloom + 1.5, duration)}{fill-opacity:.62} ${at(T.bloom + .35, T.bloom + 1.1)}{fill-opacity:1} }
    @keyframes xr-say-2 { ${at(0, T.land + .2, T.land + 1.8, duration)}{fill-opacity:.62} ${at(T.land + .6, T.land + 1.4)}{fill-opacity:1} }
    @keyframes xr-say-3 { ${at(0, W, T.flat + 1.2, duration)}{fill-opacity:.62} ${at(W + .5, T.flat + .6)}{fill-opacity:1} }

    /* ---- one project ----------------------------------------------------- */
    .xr-name { fill:${p.ink}; font:25px Georgia,"Times New Roman",serif; text-anchor:middle }
    .xr-caption { fill:${p.dim}; font:14px system-ui,-apple-system,"Segoe UI",sans-serif; text-anchor:middle }
    .xr-hud { fill:${p.dim}; font:11px ${mono}; letter-spacing:.7px; text-anchor:middle }
    .xr-hud tspan { fill:var(--c) }
    .xr-disc { fill:${p.paper}; stroke:var(--c); stroke-opacity:.2 }
    .xr-wash { fill:var(--c); fill-opacity:.05 }
    .xr-guide { stroke:var(--c); stroke-opacity:.3; fill:none }
    .xr-inner { stroke-dasharray:1 5 }
    .xr-root { fill:var(--c) }
    .xr-branches { fill:none; stroke:var(--c); stroke-width:1.25px; stroke-opacity:.62 }
    .xr-tips { fill:none; stroke:var(--c); stroke-width:1.45px }
    .xr-lock { fill:none; stroke:var(--c); stroke-width:1.3px; opacity:0; transform-box:fill-box; transform-origin:center; animation:xr-lock var(--L) var(--soft) var(--fly) infinite both }
    .xr-base { opacity:0; transform-origin:200px 220px; animation:xr-base var(--L) var(--soft) var(--fly) infinite both }
    .xr-layer { opacity:0; transform-origin:200px 220px; animation:xr-bloom var(--L) var(--soft) calc(var(--fly) + var(--d) * 55ms) infinite both }
    .xr-label { opacity:0; animation:xr-label var(--L) var(--soft) var(--fly) infinite both }
    .xr-plane { animation:xr-plane var(--L) linear var(--wave) infinite both }
    /* Rings are round, so they need the squash of the settled pose but no turn: a fixed transform. */
    .xr-decks {
      fill:none; stroke:var(--c); stroke-width:1px; stroke-opacity:.34; stroke-dasharray:2 4; opacity:0;
      transform:translate(200px,220px) scaleY(${num(cos(pitch))}) translate(-200px,-220px);
      animation:xr-deck var(--L) ease-in-out var(--wave) infinite both;
    }
    .xr-decks .xr-rim { stroke-dasharray:none; stroke-width:1.2px; stroke-opacity:.62 }
    .xr-risers { --deck:0px; fill:none; stroke:var(--c); stroke-width:.8px; opacity:0; animation:xr-plane var(--L) linear var(--wave) infinite both, xr-risers var(--L) linear var(--wave) infinite both }
    .xr-scan { opacity:0; fill:var(--c); fill-opacity:.09; stroke:var(--c); stroke-width:1.3px; animation:xr-scan var(--L) linear var(--wave) infinite both }
    .xr-rider { fill:var(--c); stroke:none; fill-opacity:1 }
    .xr-ruler { opacity:0; transform-origin:200px 220px; fill:none; stroke:var(--c); animation:xr-ruler var(--L) linear var(--wave) infinite both }
    .xr-axis { stroke-opacity:.55; stroke-width:1px }
    .xr-bars { fill:var(--c); fill-opacity:.85; stroke:none }
    .xr-reveal { transform-origin:0 ${num(220 + reliefHeight * .43)}px; animation:xr-reveal var(--L) linear var(--wave) infinite both }
    .xr-depth { fill:var(--c); font:600 16px ${mono}; letter-spacing:1px; text-anchor:middle; paint-order:stroke; stroke:${p.paper}; stroke-width:4px; stroke-linejoin:round; opacity:0; animation:xr-depth var(--L) ease-in-out var(--wave) infinite both }
    @keyframes xr-base {
      ${at(0, T.bloom - .55)}{opacity:0;transform:scale(.72)}
      ${at(T.bloom + .05, T.boardOut[0] - .1)}{opacity:1;transform:scale(1)}
      ${at(T.boardOut[0] + .45, duration)}{opacity:0;transform:scale(.9)}
    }
    @keyframes xr-bloom {
      ${at(0, T.bloom)}{opacity:0;transform:scale(.62)}
      ${cue(T.bloom + .42)}{opacity:1;transform:scale(1.035)}
      ${at(T.bloom + .7, H - .35)}{opacity:1;transform:scale(1)}
      ${at(H + .1, duration)}{opacity:0;transform:scale(.86)}
    }
    @keyframes xr-lock {
      ${at(0, T.land - .12)}{opacity:0;transform:scale(.9)}
      ${cue(T.land + .05)}{opacity:.75;transform:scale(1)}
      ${at(T.land + .75, duration)}{opacity:0;transform:scale(1.2)}
    }
    @keyframes xr-label {
      ${at(0, T.land - .05)}{opacity:0;transform:translateY(8px)}
      ${at(T.land + .55, T.labelsOut[0])}{opacity:1;transform:translateY(0)}
      ${at(T.labelsOut[1], duration)}{opacity:0;transform:translateY(-4px)}
    }
    @keyframes xr-plane {
      ${at(0, W)}{${plane(0, 0, 0)};animation-timing-function:cubic-bezier(.3,0,.25,1)}
      ${cue(W + T.lift * .68)}{${plane(1.11, pitch + 4, -yaw - 4)};animation-timing-function:ease-in-out}
      ${cue(up)}{${plane(1, pitch, -yaw)}}
      ${cue(T.down)}{${plane(1, pitch, yaw)};animation-timing-function:cubic-bezier(.55,0,.3,1)}
      ${at(T.flat, duration)}{${plane(0, 0, 0)}}
    }
    @keyframes xr-risers {
      ${at(0, up + .05)}{d:var(--r0);opacity:0}
      ${cue(up + .4)}{opacity:.5}
      ${cue(up + T.turn / 2)}{d:var(--r1);opacity:.5}
      ${cue(T.down - .3)}{opacity:.5}
      ${cue(T.down - .02)}{d:var(--r2);opacity:0}
      100%{d:var(--r2);opacity:0}
    }
    @keyframes xr-deck {
      ${at(0, up, T.down, duration)}{opacity:0}
      ${at(up + .35, T.down - .25)}{opacity:1}
    }
    @keyframes xr-ruler {
      ${at(0, W)}{opacity:0;transform:scaleY(0);animation-timing-function:cubic-bezier(.3,0,.25,1)}
      ${cue(W + T.lift * .68)}{opacity:1;transform:scaleY(1.11);animation-timing-function:ease-in-out}
      ${cue(up)}{opacity:1;transform:scaleY(1)}
      ${cue(T.down)}{opacity:1;transform:scaleY(1);animation-timing-function:cubic-bezier(.55,0,.3,1)}
      ${at(T.flat, duration)}{opacity:0;transform:scaleY(0)}
    }
    @keyframes xr-depth {
      ${at(0, up - .1, T.down + .15, duration)}{opacity:0}
      ${at(up + .3, T.down - .2)}{opacity:1}
    }
    @keyframes xr-scan {
      ${at(0, scanA[0])}{opacity:0;transform:translateY(0)}
      ${at(scanA[0] + .14, scanA[1] - .16)}{opacity:.9}
      ${cue(scanA[1])}{opacity:0;transform:translateY(-${reliefHeight}px)}
      ${at(scanA[1] + .01, scanB[0])}{opacity:0;transform:translateY(0)}
      ${at(scanB[0] + .14, scanB[1] - .16)}{opacity:.9}
      ${at(scanB[1], duration)}{opacity:0;transform:translateY(-${reliefHeight}px)}
    }
    @keyframes xr-reveal {
      ${at(0, scanA[0])}{transform:scaleY(0)}
      ${at(scanA[1], duration)}{transform:scaleY(1)}
    }

    /* ---- the visiting reticle -------------------------------------------- */
    .xr-reticle { opacity:0; transform:translate(${first[0]}px,${first[1]}px); animation:xr-visit var(--L) var(--inout) infinite, xr-visit-ink var(--L) ease-in-out infinite }
    .xr-reticle path { fill:none; stroke:${p.ink}; stroke-width:1.4px; stroke-linecap:square }
    .xr-reticle text { fill:${p.ink}; font:600 10.5px ${mono}; letter-spacing:1.4px; paint-order:stroke; stroke:${p.paper}; stroke-width:3px; stroke-linejoin:round }
    .xr-visit-strip { animation:xr-visit-step var(--L) step-end infinite }
    @keyframes xr-visit {
      ${at(0, W - .55)}{transform:translate(${first[0]}px,${first[1]}px) scale(1.22)}
      ${visits}
      100%{transform:translate(${(info.stops.at(-1) ?? first)[0]}px,${(info.stops.at(-1) ?? first)[1]}px) scale(1)}
    }
    @keyframes xr-visit-ink {
      ${at(0, W - .55, lastVisit + .85, duration)}{opacity:0}
      ${at(W - .15, lastVisit + .45)}{opacity:.92}
    }
    @keyframes xr-visit-step {
      0%{transform:translateY(0)}
      ${visitSteps}
      100%{transform:translateY(${-(info.stops.length - 1) * strip}px)}
    }

    /* ---- loop progress ---------------------------------------------------- */
    .xr-progress { opacity:0; animation:xr-progress-ink var(--L) linear infinite }
    .xr-progress path { fill:none; stroke:${p.rules}; stroke-width:1px }
    .xr-progress .xr-run { stroke:${p.dim}; stroke-width:1.5px; transform-origin:36px 0; transform:scaleX(0); animation:xr-progress var(--L) linear infinite }
    .xr-progress circle { fill:${p.dim} }
    @keyframes xr-progress { ${cue(T.ringOut[0])}{transform:scaleX(0)} ${at(T.ringIn[1], duration)}{transform:scaleX(1)} }
    @keyframes xr-progress-ink { ${at(0, T.ringOut[1], T.ringIn[1], duration)}{opacity:0} ${at(T.boardIn[1], T.boardOut[0])}{opacity:1} }

    @media (prefers-reduced-motion:reduce) {
      .xr-canvas.xr-canvas.xr-canvas * { animation:none!important }
      .xr-scenes { display:none }
      .xr-original { opacity:1 }
    }
  `;
}

module.exports = { duration, T, poses, strip, steps, reliefHeight, pitch, yawStops, css };
