// Builds the x-ray hero: the year ring whose days fly out and become the
// files of six repositories, which then lift into decks by folder depth.
//
//   node scripts/build-xray.cjs <dist> <out>
//
// Reads  <dist>/year-{dark,light}.svg, card-*-{dark,light}.svg, llms.txt
// Writes <out>/xray-{dark,light}.svg and <out>/featured.json
// The choreography (beats, keyframes) lives in xray-transitions.cjs.
const fs = require('node:fs');
const path = require('node:path');
const show = require('./xray-transitions.cjs');

const dist = path.resolve(process.argv[2] ?? 'dist');
const out = path.resolve(process.argv[3] ?? path.join(dist, 'xray'));
const palettes = {
  dark: {
    paper: '#0d1117', ink: '#f1e9de', dim: '#a6aab4', rules: '#38414a',
    glow: '#123137', colors: ['#ff935f', '#86d9df', '#ffca7a', '#b1c5ff', '#a6e0cd', '#efa8c3'],
  },
  light: {
    paper: '#ffffff', ink: '#22252a', dim: '#535d69', rules: '#c3cbd1',
    glow: '#e6f2ef', colors: ['#aa411b', '#226c76', '#8b5707', '#485d9a', '#337062', '#9a4163'],
  },
};
const hero = [500, 350];
const treeCentre = [200, 220];
const treeRadius = 151;
const treeScale = .66;
const { reliefHeight, strip, steps, poses } = show;

const read = file => fs.readFileSync(path.join(dist, file), 'utf8');
const fmt = (value, digits = 1) => Number(value.toFixed(digits));
const pair = (x, y) => `${fmt(x)} ${fmt(y)}`;
const turn = 2 * Math.PI;
const angleFrom = (x, y, cx, cy) => Math.atan2(y - cy, x - cx);
const signedTurn = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const polar = (radius, angle, [cx, cy] = hero) => [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)];
const mix = (a, b, t) => a + (b - a) * t;
const clamp = value => Math.min(1, Math.max(0, value));
const smooth = value => { const t = clamp(value); return t * t * (3 - 2 * t); };
const escapeText = text => text.replace(/[&<>"]/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
})[char]);
const shorten = (text, limit) => {
  const chars = Array.from(text);
  return chars.length <= limit ? text : chars.slice(0, limit - 1).join('').trimEnd() + '…';
};
const count = value => value.toLocaleString('en-US');
const plural = (value, word) => `${word}${value === 1 ? '' : 'S'}`;
// Repeatable scatter for the dust, so two builds of the same data are identical.
function seeded(seed) {
  let state = seed;
  return () => (state = (state * 1664525 + 1013904223) % 4294967296) / 4294967296;
}

function getSelection() {
  const metadataPath = path.join(dist, 'xray', 'featured.json');
  if (fs.existsSync(metadataPath)) {
    const projects = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
    if (projects.some(project => project.source !== 'snapshot')) return projects;
  }
  // Offline preview uses the ordered projects from the previous render.
  const snapshot = read('llms.txt');
  const selected = snapshot.split('## Selected Public Projects')[1]?.split('\n## ')[0] ?? '';
  return [...selected.matchAll(/^- \[([^\]]+)\]\((https:\/\/github\.com\/[\w.-]+\/([\w.-]+))\): (.*?) \(\d+ files,/gm)]
    .map(([, name, url, repo, description]) => ({
      name, url, description, asset: 'card-' + repo.toLowerCase(), directory: '', source: 'snapshot',
    }));
}

// A card may sit beside the year ring or in the xray folder, whichever render made it.
function readCard(project, theme) {
  const file = `${project.asset}-${theme}.svg`;
  const folders = [...new Set([project.directory, 'xray', ''].filter(folder => folder !== undefined))];
  const folder = folders.find(candidate => fs.existsSync(path.join(dist, candidate, file)));
  if (folder === undefined) throw new Error(`No card ${file} in ${dist}`);
  return read(path.join(folder, file));
}

// The renderer stores each file tip and each contribution spoke as M x y l dx dy.
function lineSegments(svg) {
  return [...svg.matchAll(/M(-?[\d.]+) (-?[\d.]+)l(-?[\d.]+)\s*(-?[\d.]+)/g)]
    .map(([d, x, y, dx, dy]) => ({
      path: d, startX: Number(x), startY: Number(y),
      x: Number(x) + Number(dx),
      y: Number(y) + Number(dy),
      length: Math.hypot(Number(dx), Number(dy)),
      direction: Math.atan2(Number(dy), Number(dx)),
    }));
}

// One path per depth. A branch that ends where a tip starts leads to a file;
// a branch that ends anywhere else leads to a folder.
function readLayers(paths, tips, name) {
  const ends = new Map();
  const id = (x, y) => `${Math.round(x * 10)},${Math.round(y * 10)}`;
  const layers = paths.map((branches, index) => {
    const starts = new Map();
    for (const segment of branches.split('M').slice(1)) {
      const numbers = segment.match(/-?[\d.]+/g).map(Number);
      if (numbers.length !== 8) throw new Error(`Unexpected branch in ${name}: M${segment}`);
      const [x, y, , , , , dx, dy] = numbers;
      ends.set(id(x + dx, y + dy), { index, file: false });
      starts.set(id(x, y), [x, y]);
    }
    return { depth: index + 1, branches, starts: [...starts.values()], files: [] };
  });
  let strays = 0;
  for (const tip of tips) {
    let end = ends.get(id(tip.startX, tip.startY));
    // The renderer rounds starts and relative deltas independently to a tenth.
    for (const [dx, dy] of [[.1,0],[-.1,0],[0,.1],[0,-.1],[.1,.1],[-.1,.1],[.1,-.1],[-.1,-.1]]) {
      if (end) break;
      end = ends.get(id(tip.startX + dx, tip.startY + dy));
    }
    if (end) end.file = true; else strays += 1;
    tip.depth = (end?.index ?? layers.length - 1) + 1;
    layers[tip.depth - 1].files.push(tip.path);
  }
  if (strays > tips.length * .02) {
    console.warn(`${name}: ${strays} of ${tips.length} file tips had no branch; their depth is a guess.`);
  }
  return { layers };
}

function readProject(project, theme, index, total) {
  const { name, description } = project;
  const svg = readCard(project, theme);
  const spikes = svg.match(/<path id="sk" d="([^"]+)"/)?.[1];
  const tree = svg.match(/<g class="tree">([\s\S]*?)<use /)?.[1] ?? '';
  // The solid branches are the group without a dash pattern.
  const branches = [...tree.matchAll(/<g ([^>]*)>([\s\S]*?)<\/g>/g)]
    .find(([, attributes]) => !attributes.includes('stroke-dasharray'))?.[2];
  if (!spikes || !branches) throw new Error(`No tree geometry for ${name}`);
  const tips = lineSegments(spikes);
  const paths = [...branches.matchAll(/d="([^"]+)"/g)].map(([, d]) => d);
  if (!tips.length || !paths.length) throw new Error(`No tree geometry for ${name}`);
  const language = [...svg.matchAll(/<text[^>]*>([^<]+)<\/text>/g)]
    .map(([, text]) => text.match(/^[A-Z][A-Z0-9+#. -]* \d+%/)?.[0]).find(Boolean) ?? '';
  const row = Math.floor(index / 3);
  const rowSize = Math.min(total - row * 3, 3);
  return {
    name, description, tips, language, ...readLayers(paths, tips, name),
    // Counted from the repository's file list by render.py. Branch ends in the
    // drawing are not folders, so a count is shown only when it was measured.
    folders: Number.isInteger(project.folders) ? project.folders : null,
    x: 500 + (index % 3 - (rowSize - 1) / 2) * 318,
    y: total <= 3 ? 336 : row === 0 ? 190 : 480,
    scale: treeScale,
  };
}

const level = (depth, max) => fmt(reliefHeight * (.43 - depth / max), 2);

// Drawing precision. The trees are drawn at about two thirds of their source size
// with a stroke of a unit or more, so outside the tight fan around the root a whole
// unit is far below a pixel. Every point is snapped by the same rule from its own
// position, which keeps a branch's end exactly on the start of the next one.
const fineRadius = 25;
const snap = ([x, y]) => Math.hypot(x - treeCentre[0], y - treeCentre[1]) < fineRadius
  ? [fmt(x), fmt(y)] : [Math.round(x), Math.round(y)];
const compact = numbers => numbers.reduce((text, n) => text + (text === '' || n < 0 ? '' : ' ') + n, '');

function lightBranches(d) {
  return d.split('M').slice(1).map(segment => {
    const [x, y, ax, ay, bx, by, dx, dy] = segment.match(/-?[\d.]+/g).map(Number);
    const start = snap([x, y]);
    const rel = point => snap(point).map((value, axis) => fmt(value - start[axis]));
    return `M${start[0]} ${start[1]}c${compact([...rel([x + ax, y + ay]), ...rel([x + bx, y + by]), ...rel([x + dx, y + dy])])}`;
  }).join('');
}

// A file tip lying along another one, over the same stretch of the same ray, adds
// nothing to the picture. Rays closer together than a fraction of the stroke are the same.
const sameRay = .35;
function lightTips(paths) {
  const tips = paths.map(d => {
    const [x, y, dx, dy] = d.match(/-?[\d.]+/g).map(Number);
    const from = Math.hypot(x - treeCentre[0], y - treeCentre[1]);
    const to = Math.hypot(x + dx - treeCentre[0], y + dy - treeCentre[1]);
    const ray = Math.round(Math.atan2(y + dy - treeCentre[1], x + dx - treeCentre[0]) * Math.max(to, 20) / sameRay);
    return { x, y, dx, dy, ray, from: Math.min(from, to), to: Math.max(from, to), keep: true };
  });
  const byRay = new Map();
  for (const tip of tips) byRay.set(tip.ray, [...(byRay.get(tip.ray) ?? []), tip]);
  for (const group of byRay.values()) {
    let reach = -Infinity;
    for (const tip of group.sort((a, b) => a.from - b.from || a.to - b.to)) {
      if (tip.to <= reach + .2) tip.keep = false; else reach = Math.max(reach, tip.to);
    }
  }
  return tips.filter(tip => tip.keep).map(({ x, y, dx, dy }) => {
    const start = snap([x, y]);
    const end = snap([x + dx, y + dy]);
    return `M${start[0]} ${start[1]}l${compact([fmt(end[0] - start[0]), fmt(end[1] - start[1])])}`;
  }).join('');
}

// The tree as a stack of decks: deck n holds the folders and files n levels down.
// Only the decks themselves animate one by one. The dashed rings, the risers and
// the depth bars are each a single element per project, placed for the settled
// pose (they are hidden while the stack rises and falls).
function makeRelief(project, index) {
  const { layers } = project;
  const max = layers.length;
  const [cx, cy] = treeCentre;
  const squash = Math.cos(show.pitch * Math.PI / 180);
  const busiest = Math.max(...layers.map(layer => layer.files.length));
  const rulerX = cx - treeRadius - 18;
  const floor = cy + level(0, max);
  const roof = cy + level(max, max);
  const rings = layers.map(({ depth }) =>
    `<circle cx="${cx}" cy="${fmt(cy + level(depth, max) / squash)}" r="${treeRadius}"${depth === max ? ' class="xr-rim"' : ''}/>`).join('');
  const lines = layers.map(({ depth, branches, files }) =>
    `<g class="xr-plane" style="--deck:${level(depth, max)}px;--d:${depth}"><g class="xr-layer">
      <path class="xr-branches" d="${lightBranches(branches)}"/>
      ${files.length ? `<path class="xr-tips" d="${lightTips(files)}"/>` : ''}
    </g></g>`).join('');
  // A riser drops from where a folder starts on one deck to its parent on the deck below.
  const anchors = layers.flatMap(({ depth, starts }) => {
    const stride = Math.max(1, Math.ceil(starts.length / 6));
    return starts.filter((_, position) => position % stride === 0).map(point => ({ point, depth }));
  });
  const risers = show.yawStops.map((spin, stop) => {
    const turn = spin * Math.PI / 180;
    const drop = (depth, [x, y]) => {
      const reach = level(depth, max) / squash;
      return pair(x + reach * Math.sin(turn), y + reach * Math.cos(turn));
    };
    return `--r${stop}:path('${anchors.map(({ point, depth }) => `M${drop(depth, point)}L${drop(depth - 1, point)}`).join('')}')`;
  }).join(';');
  const rungs = layers.map(({ depth }) => `M${rulerX} ${fmt(cy + level(depth, max))}h5`).join('');
  const bars = layers.map(({ depth, files }) => {
    if (!files.length) return '';
    const width = Math.max(3, 40 * Math.sqrt(files.length / busiest));
    return `<rect x="${fmt(rulerX - 5 - width)}" y="${fmt(cy + level(depth, max) - 1.6)}" width="${fmt(width)}" height="3.2"/>`;
  }).join('');
  return `<g class="xr-base">
      <g class="xr-plane" style="--deck:${level(0, max)}px">
        <circle class="xr-disc" cx="${cx}" cy="${cy}" r="${treeRadius}"/>
        <circle class="xr-wash" cx="${cx}" cy="${cy}" r="${treeRadius}"/>
        <circle class="xr-guide" cx="${cx}" cy="${cy}" r="${treeRadius}"/>
        <circle class="xr-guide xr-inner" cx="${cx}" cy="${cy}" r="${treeRadius - 50}"/>
        <path class="xr-guide" d="M38 220h19m286 0h19M200 58v19m0 286v19"/>
        <circle class="xr-root" cx="${cx}" cy="${cy}" r="3.6"/>
      </g>
    </g>
    <g class="xr-decks">${rings}</g>
    <path class="xr-risers" style="${risers}" vector-effect="non-scaling-stroke"/>
    <g class="xr-relief-lines">${lines}</g>
    <g class="xr-scan">
      <circle class="xr-plane" cx="${cx}" cy="${cy}" r="${treeRadius - 5}" style="--deck:${level(0, max)}px"/>
      <path class="xr-rider" d="M${rulerX - 1} ${fmt(floor - 5)}l8 5-8 5z"/>
    </g>
    <g class="xr-ruler">
      <path class="xr-axis" d="M${rulerX} ${fmt(floor)}V${fmt(roof)}${rungs}"/>
      <clipPath id="xr-bars-${index}"><rect class="xr-reveal" x="${rulerX - 50}" y="${fmt(roof - 4)}" width="50" height="${fmt(floor - roof + 4)}"/></clipPath>
      <g class="xr-bars" clip-path="url(#xr-bars-${index})">${bars}</g>
    </g>
    <text class="xr-depth" x="${rulerX - 6}" y="${fmt(roof - 13)}">${max} DEEP</text>`;
}

// Counter rows: the numbers ease up to their final values, one row per step.
function counterRows(render, x, y, pitch = strip) {
  return Array.from({ length: steps + 1 }, (_, row) => {
    const t = 1 - (1 - row / steps) ** 2.2;
    return render(row === steps ? 1 : t, x, y + row * pitch);
  }).join('');
}

function makeTree(project, color, index) {
  const { x, y, scale, name, description, tips, folders, language, flyLag } = project;
  const [cx, cy] = treeCentre;
  const padded = (value, final) => count(value).padStart(count(final).length, ' ');
  const hudY = y + 166;
  const rows = counterRows((t, tx, ty) =>
    `<text class="xr-hud" x="${tx}" y="${ty}"><tspan>${padded(Math.round(tips.length * t), tips.length)}</tspan> ${plural(tips.length, 'FILE')}${folders === null ? '' : ` · <tspan>${padded(Math.round(folders * t), folders)}</tspan> ${plural(folders, 'FOLDER')}`}${language ? ' · ' + escapeText(language) : ''}</text>`,
    x, hudY);
  return `
    <g class="xr-project" style="--c:${color};--fly:${fmt(flyLag, 2)}s;--wave:${fmt(index * show.T.waveGap, 2)}s">
      <circle class="xr-lock" cx="${x}" cy="${y}" r="${fmt(treeRadius * scale + 5)}"/>
      <g transform="translate(${x} ${y}) scale(${scale}) translate(${-cx} ${-cy})">
        ${makeRelief(project, index)}
      </g>
      <g class="xr-label">
        <text class="xr-name" x="${x}" y="${y + 128}">${escapeText(shorten(name, 22))}</text>
        ${description ? `<text class="xr-caption" x="${x}" y="${y + 147}">${escapeText(shorten(description, 40))}</text>` : ''}
        <clipPath id="xr-hud-${index}"><rect x="${x - 156}" y="${hudY - 11.5}" width="312" height="15.5"/></clipPath>
        <g clip-path="url(#xr-hud-${index})"><g class="xr-strip">${rows}</g></g>
      </g>
    </g>`;
}

// Standard ease-in-out with a small wind-up and overshoot.
function backInOut(t, pull = 1.15) {
  const c = pull * 1.525;
  return t < .5
    ? ((2 * t) ** 2 * ((c + 1) * 2 * t - c)) / 2
    : ((2 * t - 2) ** 2 * ((c + 1) * (2 * t - 2) + c) + 2) / 2;
}

// Where one spoke is, `e` of the way from its day on the ring to its file tip.
function flightPose(spoke, tree, heading, e, whole = false) {
  const side = Math.sign(Math.cos(heading)) || 1;
  const swoop = 22 * side * Math.sin(Math.PI * clamp(e));
  const centre = polar(swoop, heading + Math.PI / 2, [mix(hero[0], tree.x, e), mix(hero[1], tree.y, e)]);
  const spread = smooth((e - .38) / .62);
  const shrink = smooth(e / .72) + Math.max(0, e - 1) * 1.2;
  const point = (from, to) => polar(mix(from.radius, to.radius, shrink), mix(from.angle, to.angle, spread), centre);
  const start = point(spoke.ring[0], spoke.file[0]);
  const end = point(spoke.ring[1], spoke.file[1]);
  // A slight curl while in the air; straight at both ends.
  const curl = 9 * spoke.side * Math.sin(Math.PI * clamp(e));
  const normal = angleFrom(...end, ...start) + Math.PI / 2;
  const control = polar(curl, normal, [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2]);
  // Poses in the air are whole pixels; the first and last must stay exact to meet the ring and the trees.
  const at = whole ? point => point.map(Math.round).join(' ') : point => pair(...point);
  return `M${at(start)}Q${at(control)} ${at(end)}`;
}

// Every day belongs to the project it points at. Its wedge of days is mapped,
// in order, around the whole rim of that project's tree.
function makeSectors(spokes, trees, colors) {
  const sectors = trees.map((tree, index) => ({
    tree, index, color: colors[index], spokes: [],
    heading: tree.x === hero[0] && tree.y === hero[1] ? -Math.PI / 2 : angleFrom(tree.x, tree.y, ...hero),
  }));
  for (const spoke of spokes) {
    const distance = sector => Math.abs(signedTurn(spoke.direction, sector.heading));
    sectors.reduce((near, candidate) => distance(candidate) < distance(near) ? candidate : near).spokes.push(spoke);
  }
  const fromTop = sector => (sector.heading + Math.PI / 2 + turn) % turn;
  sectors.sort((a, b) => fromTop(a) - fromTop(b));
  sectors.forEach((sector, order) => { sector.tree.flyLag = order * show.T.flyGap; });

  const tints = [];
  const wedges = [];
  for (const { tree, color, heading, spokes: days } of sectors) {
    if (!days.length) continue;
    const centre = [tree.x, tree.y];
    const polarFrom = (x, y, origin, near) => {
      const angle = angleFrom(x, y, ...origin);
      return { radius: Math.hypot(x - origin[0], y - origin[1]), angle: near + signedTurn(angle, near) };
    };
    const onPanel = (x, y) => [tree.x + (x - treeCentre[0]) * tree.scale, tree.y + (y - treeCentre[1]) * tree.scale];
    // Land on the outer files so the wedge closes into the tree's silhouette.
    const reachOf = tip => Math.hypot(tip.x - treeCentre[0], tip.y - treeCentre[1]);
    const rim = [...tree.tips].sort((a, b) => reachOf(b) - reachOf(a))
      .slice(0, Math.max(12, Math.ceil(tree.tips.length * .6)))
      .map(tip => ({ tip, angle: angleFrom(tip.x, tip.y, ...treeCentre) }));
    const sweeps = days.map(day => signedTurn(day.direction, heading));
    const half = Math.max(...sweeps.map(Math.abs)) || 1;
    const order = days.map((day, i) => ({ day, sweep: sweeps[i] })).sort((a, b) => a.sweep - b.sweep);
    const flights = order.map(({ day, sweep }, rank) => {
      const side = sweep / half;
      const target = heading + side * Math.PI * .97;
      const { tip } = rim.reduce((best, candidate) =>
        Math.abs(signedTurn(candidate.angle, target)) < Math.abs(signedTurn(best.angle, target)) ? candidate : best);
      const near = heading + sweep;
      return {
        side,
        // The clockwise edge of the wedge peels away first.
        delay: order.length > 1 ? rank / (order.length - 1) : 0,
        ring: [polarFrom(day.startX, day.startY, hero, near), polarFrom(day.x, day.y, hero, near)],
        file: [polarFrom(...onPanel(tip.startX, tip.startY), centre, target),
          polarFrom(...onPanel(tip.x, tip.y), centre, target)],
        line: `M${pair(day.startX, day.startY)}L${pair(day.x, day.y)}`,
      };
    });
    const peel = .16;
    const geometry = Array.from({ length: poses }, (_, pose) => {
      const t = pose / (poses - 1);
      const d = flights.map(flight =>
        flightPose(flight, tree, heading, backInOut(clamp(t * (1 + peel) - peel * (1 - flight.delay))),
          pose > 0 && pose < poses - 1)).join('');
      return `--p${pose}:path('${d}')`;
    }).join(';');
    tints.push(`<path class="xr-tint" stroke="${color}" d="${flights.map(flight => flight.line).join('')}"/>`);
    wedges.push(`<path class="xr-wedge" style="--c:${color};--fly:${fmt(tree.flyLag, 2)}s;${geometry}"/>`);
  }
  return { tints: tints.join(''), wedges: wedges.join('') };
}

function makeDust(seed) {
  const random = seeded(seed);
  return Array.from({ length: 18 }, () => {
    const time = 7 + random() * 8;
    return `<circle cx="${fmt(40 + random() * 920)}" cy="${fmt(60 + random() * 600)}" r="${fmt(.7 + random() * 1.1)}"
      style="--o:${fmt(.14 + random() * .3, 2)};--dx:${fmt(-24 + random() * 48)}px;--dy:${fmt(-34 - random() * 40)}px;animation-duration:${fmt(time)}s;animation-delay:${fmt(-random() * time)}s"/>`;
  }).join('');
}

function makeBoard(trees, palette) {
  const total = trees.reduce((sum, tree) => sum + tree.tips.length, 0);
  const rows = trees.length > 3 ? 2 : 1;
  const top = 78;
  const bottom = rows === 2 ? 658 : 520;
  const rule = (d, delay) => `<path class="xr-rule" pathLength="1" d="${d}" style="--t:${delay}s"/>`;
  const words = ['', 'ONE REPO', 'TWO REPOS', 'THREE REPOS', 'FOUR REPOS', 'FIVE REPOS', 'SIX REPOS'];
  const padded = value => count(value).padStart(count(total).length, ' ');
  const half = treeRadius * treeScale + 12;
  const corner = 15;
  const stops = trees.map(tree => [tree.x, tree.y]);
  return {
    stops,
    markup: `
      <g class="xr-board">
        ${rule(`M36 ${top}H964`, 0)}${rule(`M964 ${bottom}H36`, .12)}
        ${rows === 2 ? rule('M36 368H964', .06) : ''}
        ${trees.length >= 3 ? rule(`M341 ${top + 12}V${bottom - 12}`, .2) + rule(`M659 ${bottom - 12}V${top + 12}`, .26) : ''}
        <text class="xr-heading" x="500" y="52">Inside the work</text>
        <g class="xr-side">
          <text class="xr-fig" x="38" y="47">Fig. 2</text>
          <text class="xr-kicker" x="39" y="66">${words[trees.length] ?? trees.length + ' REPOS'} · ONE TREE EACH</text>
          <clipPath id="xr-total"><rect x="820" y="22" width="150" height="32"/></clipPath>
          <g clip-path="url(#xr-total)"><g class="xr-strip" style="--fly:.15s;--pitch:34px">
            ${counterRows((t, x, y) => `<text class="xr-total" x="${x}" y="${y}">${padded(Math.round(total * t))}</text>`, 962, 47, 34)}
          </g></g>
          <text class="xr-kicker xr-end" x="962" y="66">FILES MAPPED</text>
        </g>
        ${trees.map((tree, i) => makeTree(tree, palette.colors[i], i)).join('')}
        <g class="xr-reticle">
          <path d="M${-half} ${-half + corner}V${-half}H${-half + corner}M${half - corner} ${-half}H${half}V${-half + corner}M${half} ${half - corner}V${half}H${half - corner}M${-half + corner} ${half}H${-half}V${half - corner}"/>
          <clipPath id="xr-visit"><rect x="${half - 100}" y="${-half + 6}" width="96" height="14"/></clipPath>
          <g clip-path="url(#xr-visit)"><g class="xr-visit-strip">
            ${trees.map((_, i) => `<text x="${half - 7}" y="${-half + 17 + i * strip}" text-anchor="end">X-RAY ${String(i + 1).padStart(2, '0')}/${String(trees.length).padStart(2, '0')}</text>`).join('')}
          </g></g>
        </g>
        <text class="xr-legend" x="500" y="${bottom + 23}"><tspan class="xr-l1">Branches show folders.</tspan> <tspan class="xr-l2">Tips show files.</tspan> <tspan class="xr-l3">Height shows path depth.</tspan></text>
        <g class="xr-progress"><path d="M36 694.5H964"/><path class="xr-run" d="M36 694.5H964"/></g>
      </g>`,
  };
}

// The year ring cues its hot days, month labels and pulses on its own 14 s clock.
// Re-cue each one to the moment the radar wedge passes its angle, so they fire
// in step with the sweep inside this loop. A negative delay starts the cycle
// part-way through, which puts the first frame of the effect at that moment.
function radarDelay(x, y) {
  const fromTop = ((Math.atan2(x - hero[0], hero[1] - y) / turn) + 1) % 1;
  return fmt((show.T.radarStart + fromTop * show.T.radarSpan) % show.duration - show.duration, 2);
}
function retimeYear(svg) {
  const cue = (style, x, y, name) => `${style};--${name}:${radarDelay(x, y)}s`;
  return svg
    .replace(/(<g id="hot"[^>]*>)([\s\S]*?)(<\/g>)/, (_, open, body, close) => open +
      body.replace(/<path d="M(-?[\d.]+) (-?[\d.]+)l(-?[\d.]+)\s*(-?[\d.]+)"([^>]*?)style="([^"]*)"/g,
        (_, x, y, dx, dy, attrs, style) =>
          `<path d="M${x} ${y}l${dx} ${dy}"${attrs}style="${cue(style, +x + +dx, +y + +dy, 'rh')}"`) + close)
    .replace(/<text class="m ml" style="([^"]*)" x="(-?[\d.]+)" y="(-?[\d.]+)"/g,
      (_, style, x, y) => `<text class="m ml" style="${cue(style, +x, +y, 'rg')}" x="${x}" y="${y}"`)
    .replace(/<circle class="ap" style="([^"]*)" cx="(-?[\d.]+)" cy="(-?[\d.]+)"/g,
      (_, style, x, y) => `<circle class="ap" style="${cue(style, +x, +y, 'rg')}" cx="${x}" cy="${y}"`);
}

function makeHero(theme, projects) {
  const palette = palettes[theme];
  let svg = retimeYear(read(`year-${theme}.svg`));
  const spokes = lineSegments(svg.match(/<g id="sp"[^>]*>(.*?)<\/g>/s)?.[1] ?? '');
  if (!projects.length || !spokes.length) return svg;
  const trees = projects.map((project, index) => readProject(project, theme, index, projects.length));
  const { tints, wedges } = makeSectors(spokes, trees, palette.colors);
  const board = makeBoard(trees, palette);
  // The ring's own intro beam is reused for the two colour wipes.
  const beam = svg.match(/<g class="beam0">([\s\S]*?)<\/g>/)?.[1] ?? '';
  const glint = Number(svg.match(/\.gg\d+\{transform:translateX\(([\d.]+)px\)/)?.[1] ?? 0);

  const scene = `
    <g class="xr-scenes">
      <defs>
        <radialGradient id="xr-haze"><stop stop-color="${palette.glow}"/><stop offset="1" stop-color="${palette.paper}"/></radialGradient>
        <radialGradient id="xr-fade"><stop offset=".25" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity=".15"/></radialGradient>
        <pattern id="xr-dots" width="26" height="26" patternUnits="userSpaceOnUse"><circle cx="13" cy="13" r=".8" fill="${palette.rules}"/></pattern>
        <mask id="xr-dot-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="1000" height="700"><rect width="1000" height="700" fill="url(#xr-fade)"/></mask>
        <mask id="xr-wipe" maskUnits="userSpaceOnUse" x="0" y="0" width="1000" height="700">
          <circle class="xr-wipe" cx="500" cy="350" r="235" fill="none" stroke="#fff" stroke-width="260" pathLength="1" transform="rotate(-86 500 350)"/>
        </mask>
      </defs>
      <g class="xr-backdrop">
        <rect width="1000" height="700" fill="url(#xr-haze)"/>
        <rect width="1000" height="700" fill="url(#xr-dots)" mask="url(#xr-dot-mask)"/>
        <g class="xr-dust">${makeDust(trees.length * 7919 + spokes.length)}</g>
      </g>
      ${board.markup}
      <g class="xr-coil">
        <g class="xr-tints" mask="url(#xr-wipe)">${tints}</g>
        <g class="xr-wedges">${wedges}</g>
      </g>
      <g class="xr-beam">${beam}</g>
    </g>`;

  const hook = (pattern, replacement) => { svg = svg.replace(pattern, replacement); };
  hook('</style>', show.css(palette, { stops: board.stops, glint }) + '</style>');
  hook('</defs>', `</defs><rect width="1000" height="700" fill="${palette.paper}"/>
      <g class="xr-canvas"><g class="xr-original">`);
  hook(/<image class="glow"[^>]*\/>/, match => `<g class="xr-glow">${match}</g>`);
  hook(/<g id="sp"[^>]*>[\s\S]*?<\/g>/, match => `<g class="xr-spokes">${match}</g>`);
  hook(/<use class="done"([^>]*href="#nm")/, '<use class="done xr-nm"$1');
  hook('<g class="trace"', '<g class="trace xr-trace"');
  hook(/<path class="(gg\d+)"/, '<path class="$1 xr-glint"');
  hook('</svg>', `</g>${scene}</g></svg>`);
  hook(/(aria-label="[^"]*)"/, '$1 The days then fly out and become the files of selected repositories, drawn as trees that lift to show folder depth, before returning to the ring."');
  return svg;
}

fs.mkdirSync(out, { recursive: true });
const projects = getSelection().slice(0, palettes.dark.colors.length);
for (const theme of Object.keys(palettes)) {
  const svg = makeHero(theme, projects);
  fs.writeFileSync(path.join(out, `xray-${theme}.svg`), svg);
  console.log(`xray-${theme}.svg ${(Buffer.byteLength(svg) / 1024).toFixed(0)} KB`);
}
fs.writeFileSync(path.join(out, 'featured.json'), JSON.stringify(projects, null, 2));
