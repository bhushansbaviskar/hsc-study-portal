"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const STRICT = process.argv.includes("--strict");
const REQUIRE_DEEP = process.argv.includes("--require-deep");

const CANONICAL_KINDS = new Set([
  "mcq", "vsa", "define", "distinguish", "numerical",
  "derivation", "proof", "theory", "diagram", "problem"
]);

const CANONICAL_LABS = new Set([
  "banked_road", "wave_shm", "thermo_pv", "wave_optics", "circuit_em", "quantum_logic",
  "chem_solid_sol", "chem_thermo_echem", "chem_structure_rxn",
  "maths_logic_matrix", "maths_vec_lpp", "maths_calc_prob"
]);

const DRIVE_URL_RE = /^https:\/\/drive\.google\.com\/file\/d\/[A-Za-z0-9_-]+\/view$/;
const LAZY_WHY_RE = /^(simplify|solve|step \d+|calculate|done|answer|hence proved)\.?$/i;

let errors = 0;
let warnings = 0;

function err(msg) {
  errors++;
  console.error("ERROR:", msg);
}
function warn(msg) {
  if (STRICT) err(msg);
  else {
    warnings++;
    console.warn("WARN:", msg);
  }
}

function normText(s) {
  return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function bigrams(s) {
  const out = [];
  for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2));
  return out;
}
function diceSim(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const ba = bigrams(a), bb = bigrams(b);
  const counts = new Map();
  for (const g of ba) counts.set(g, (counts.get(g) || 0) + 1);
  let inter = 0;
  for (const g of bb) {
    const c = counts.get(g) || 0;
    if (c > 0) { inter++; counts.set(g, c - 1); }
  }
  return (2 * inter) / (ba.length + bb.length);
}

function checkFig(figPath, ctx) {
  if (!figPath) return;
  const full = path.resolve(ROOT, figPath);
  if (!fs.existsSync(full)) { err(`${ctx}: missing fig file ${figPath}`); return; }
  const stat = fs.statSync(full);
  if (stat.size >= 15 * 1024) err(`${ctx}: fig ${figPath} is ${stat.size} bytes (>= 15 KB)`);
  const svg = fs.readFileSync(full, "utf8");
  if (!/<svg[\s>]/i.test(svg)) err(`${ctx}: fig ${figPath} does not contain <svg`);
  if (/<script/i.test(svg)) err(`${ctx}: fig ${figPath} contains <script`);
  const svgNoNs = svg.replace(/xmlns=["']http:\/\/www\.w3\.org\/2000\/svg["']/gi, "");
  if (/https?:\/\//i.test(svgNoNs)) err(`${ctx}: fig ${figPath} contains external URL`);
}

function main() {
  const catPath = path.join(ROOT, "content", "catalog.json");
  const catalog = JSON.parse(fs.readFileSync(catPath, "utf8"));

  // 1. Validate weightage sums per paper group
  const subjMap = {};
  for (const sub of catalog.subjects || []) {
    subjMap[sub.id] = sub;
    for (const c of sub.chapters || []) {
      if (typeof c.marks !== "number" || c.marks <= 0) err(`catalog ${sub.id}/${c.id}: invalid marks`);
      if (typeof c.marksWithOptions !== "number" || c.marksWithOptions < c.marks) err(`catalog ${sub.id}/${c.id}: invalid marksWithOptions`);
      if (!c.prefix) err(`catalog ${sub.id}/${c.id}: missing prefix`);
    }
  }

  const expectedGroups = {
    physics: { marks: 70, withOptions: 98 },
    chemistry: { marks: 70, withOptions: 98 },
    maths: { marks: 80, withOptions: 112 }
  };
  for (const [gk, exp] of Object.entries(expectedGroups)) {
    const pg = catalog.paperGroups && catalog.paperGroups[gk];
    if (!pg) { err(`catalog: missing paperGroups.${gk}`); continue; }
    let mSum = 0, oSum = 0;
    for (const sid of pg.subjects || []) {
      const sub = subjMap[sid];
      if (!sub) { err(`catalog paperGroups.${gk}: unknown subject ${sid}`); continue; }
      for (const c of sub.chapters) {
        mSum += c.marks || 0;
        oSum += c.marksWithOptions || 0;
      }
    }
    if (mSum !== exp.marks || oSum !== exp.withOptions) {
      err(`catalog ${gk} weightage sum is ${mSum}/${oSum}, expected ${exp.marks}/${exp.withOptions}`);
    }
  }

  // 2. Validate all live chapters
  const seenBoardIds = new Map();
  const seenDerivIds = new Map();
  let liveCount = 0;

  for (const sub of catalog.subjects || []) {
    for (const entry of sub.chapters || []) {
      if (!entry.file) continue;
      liveCount++;
      const chKey = `${sub.id}/${entry.id}`;
      const chPath = path.resolve(ROOT, entry.file);
      if (!fs.existsSync(chPath)) { err(`${chKey}: missing file ${entry.file}`); continue; }
      const ch = JSON.parse(fs.readFileSync(chPath, "utf8"));
      const isLite = !!ch.lite || !!entry.lite;
      const isLegacyP1 = chKey === "physics/ch01";

      // Book & offset
      const book = catalog.books && catalog.books[ch.book];
      if (!book) err(`${chKey}: invalid book "${ch.book}"`);
      else if (!Number.isInteger(book.pdfPageOffset)) err(`${chKey}: book "${ch.book}" missing integer pdfPageOffset`);

      // Top-level chapter schema
      if (typeof ch.number !== "number" || !Number.isInteger(ch.number) || ch.number <= 0) {
        err(`${chKey}: missing or invalid integer ch.number`);
      }
      if (!ch.printedPages || typeof ch.printedPages !== "string") {
        err(`${chKey}: missing printedPages`);
      }
      if (!ch.examMarks || typeof ch.examMarks !== "object" || typeof ch.examMarks.avg !== "number" || !Number.isFinite(ch.examMarks.avg) || ch.examMarks.avg <= 0) {
        err(`${chKey}: examMarks must be an object with positive numeric avg`);
      }
      if (ch.driveUrl !== undefined) {
        if (typeof ch.driveUrl !== "string" || !DRIVE_URL_RE.test(ch.driveUrl)) {
          err(`${chKey}: invalid ch.driveUrl "${ch.driveUrl}"`);
        }
      } else if (REQUIRE_DEEP) {
        err(`${chKey}: missing ch.driveUrl`);
      }

      // Counts match catalog
      const stops = Array.isArray(ch.stops) ? ch.stops : [];
      const board = Array.isArray(ch.board) ? ch.board : [];
      const derivs = Array.isArray(ch.derivations) ? ch.derivations : [];
      if (entry.stopCount !== stops.length) err(`${chKey}: catalog stopCount (${entry.stopCount}) !== stops.length (${stops.length})`);
      if (entry.boardCount !== board.length) err(`${chKey}: catalog boardCount (${entry.boardCount}) !== board.length (${board.length})`);

      // Stops & quests
      const stopIds = new Set();
      let chLabCount = 0;
      for (const s of stops) {
        if (!s.id) err(`${chKey}: stop missing id`);
        else stopIds.add(s.id);
        if (s.fig) checkFig(s.fig, `${chKey}/${s.id}`);
        if (s.driveUrl !== undefined) {
          if (typeof s.driveUrl !== "string" || !DRIVE_URL_RE.test(s.driveUrl)) {
            err(`${chKey}/${s.id}: invalid stop.driveUrl "${s.driveUrl}"`);
          }
        } else if (REQUIRE_DEEP) {
          err(`${chKey}/${s.id}: missing stop.driveUrl`);
        }
        if (s.pageRange !== undefined && (typeof s.pageRange !== "string" || !s.pageRange.trim())) {
          err(`${chKey}/${s.id}: invalid stop.pageRange`);
        }
        if (s.deep !== undefined) {
          const d = s.deep;
          if (!d || typeof d !== "object") {
            err(`${chKey}/${s.id}: deep must be an object`);
          } else {
            if (!d.hook || String(d.hook).trim().length < 40) err(`${chKey}/${s.id}: deep.hook too short or missing`);
            if (!d.aha || String(d.aha).trim().length < 20) err(`${chKey}/${s.id}: deep.aha too short or missing`);
            if (!d.example || typeof d.example !== "object" || !d.example.prompt || !Array.isArray(d.example.steps) || d.example.steps.length < 2) {
              err(`${chKey}/${s.id}: deep.example must have prompt and >= 2 steps`);
            } else {
              d.example.steps.forEach((st, idx) => {
                if (!st || !String(st.math || "").trim()) err(`${chKey}/${s.id}: deep.example.steps[${idx}] missing math`);
                const w = String(st && st.why || "").trim();
                if (w.length < 15 || LAZY_WHY_RE.test(w)) err(`${chKey}/${s.id}: deep.example.steps[${idx}] weak/missing why`);
              });
            }
            if (!d.trap || !String(d.trap.myth || "").trim() || !String(d.trap.reality || "").trim()) {
              err(`${chKey}/${s.id}: deep.trap must have myth and reality`);
            }
            if (!d.check || !String(d.check.q || "").trim() || !Array.isArray(d.check.opts) || d.check.opts.length < 3 || typeof d.check.ans !== "number" || d.check.ans < 0 || d.check.ans >= d.check.opts.length || !String(d.check.why || "").trim()) {
              err(`${chKey}/${s.id}: deep.check invalid (needs q, >=3 opts, valid ans, why)`);
            }
            if (d.lab !== undefined) {
              chLabCount++;
              if (!d.lab || typeof d.lab !== "object" || !CANONICAL_LABS.has(d.lab.type)) {
                err(`${chKey}/${s.id}: deep.lab.type "${d.lab && d.lab.type}" is not a registered lab engine`);
              }
            }
            if (d.figure !== undefined) {
              const fg = d.figure;
              if (!fg || typeof fg !== "object" || !fg.src) {
                err(`${chKey}/${s.id}: deep.figure missing src`);
              } else {
                checkFig(fg.src, `${chKey}/${s.id}/deep.figure`);
                if (!fg.ref || !String(fg.ref).trim()) err(`${chKey}/${s.id}: deep.figure missing ref`);
                if (!Array.isArray(fg.hotspots) || fg.hotspots.length < 2) {
                  err(`${chKey}/${s.id}: deep.figure must have >= 2 hotspots`);
                } else {
                  fg.hotspots.forEach((hp, hi) => {
                    if (!hp || typeof hp.x !== "number" || hp.x < 0 || hp.x > 100 || typeof hp.y !== "number" || hp.y < 0 || hp.y > 100 || !String(hp.label || "").trim() || !String(hp.note || "").trim()) {
                      err(`${chKey}/${s.id}: deep.figure.hotspots[${hi}] invalid x/y/label/note`);
                    }
                  });
                }
              }
            }
          }
        } else if (REQUIRE_DEEP) {
          err(`${chKey}/${s.id}: missing stop.deep`);
        }
        if (!isLite && !s.quest) {
          err(`${chKey}/${s.id}: missing quest on non-lite chapter`);
        }
        if (s.quest) {
          if (!Array.isArray(s.quest.cards) || !s.quest.cards.length) err(`${chKey}/${s.id}: quest.cards empty`);
          else {
            s.quest.cards.forEach((c, idx) => {
              if (c.page == null) err(`${chKey}/${s.id}: card[${idx}] missing page`);
            });
          }
          if (!Array.isArray(s.quest.checks) || !s.quest.checks.length) err(`${chKey}/${s.id}: quest.checks empty`);
          else {
            if (!isLite && s.quest.checks.length < 2) err(`${chKey}/${s.id}: quest.checks has fewer than PASS_MARK (2) items`);
            s.quest.checks.forEach((chk, idx) => {
              if (chk.page == null) err(`${chKey}/${s.id}: check[${idx}] missing page`);
              if (!chk.explain || !String(chk.explain).trim()) err(`${chKey}/${s.id}: check[${idx}] missing explain`);
              if (!chk.hint || !String(chk.hint).trim()) warn(`${chKey}/${s.id}: check[${idx}] missing hint`);
              if (/is covered on textbook p\./i.test(String(chk.q || ""))) err(`${chKey}/${s.id}: check[${idx}] contains placeholder question text`);
              if (chk.type === "num") {
                if (typeof chk.answer !== "number" || !Number.isFinite(chk.answer)) err(`${chKey}/${s.id}: check[${idx}] num answer not finite`);
                if ((sub.id === "physics" || sub.id === "chemistry") && (!chk.unit || !String(chk.unit).trim())) {
                  err(`${chKey}/${s.id}: check[${idx}] num missing unit`);
                }
              } else if (chk.type === "tf") {
                if (typeof chk.answer !== "boolean") err(`${chKey}/${s.id}: check[${idx}] tf answer not boolean`);
              } else {
                if (!Array.isArray(chk.options) || chk.options.length < 2) err(`${chKey}/${s.id}: check[${idx}] invalid options`);
                else if (typeof chk.answer !== "number" || chk.answer < 0 || chk.answer >= chk.options.length) {
                  err(`${chKey}/${s.id}: check[${idx}] answer index out of range`);
                }
              }
            });
          }
        }
      }
      if (REQUIRE_DEEP && chLabCount < 1) {
        err(`${chKey}: must include at least 1 interactive micro-lab (deep.lab)`);
      }

      // Derivations
      for (const d of derivs) {
        if (!d.id) { err(`${chKey}: derivation missing id`); continue; }
        if (seenDerivIds.has(d.id)) err(`${chKey}: duplicate derivation id "${d.id}" (also in ${seenDerivIds.get(d.id)})`);
        else seenDerivIds.set(d.id, chKey);
        if (!stopIds.has(d.stop)) err(`${chKey}/deriv/${d.id}: unknown stop "${d.stop}"`);
        if (d.fig) checkFig(d.fig, `${chKey}/deriv/${d.id}`);
        if (!Array.isArray(d.steps) || !d.steps.length) err(`${chKey}/deriv/${d.id}: empty steps`);
        else {
          d.steps.forEach((st, idx) => {
            if (!Array.isArray(st.wrong) || st.wrong.length < 2) err(`${chKey}/deriv/${d.id}: step[${idx}] must have >= 2 wrong options`);
          });
        }
      }

      // Board items
      const normTexts = [];
      for (const q of board) {
        if (!q.id) { err(`${chKey}: board item missing id`); continue; }
        if (seenBoardIds.has(q.id)) err(`${chKey}: duplicate board id "${q.id}" (also in ${seenBoardIds.get(q.id)})`);
        else seenBoardIds.set(q.id, chKey);

        if (!isLegacyP1 && !q.id.startsWith(entry.prefix)) {
          err(`${chKey}: board id "${q.id}" must start with "${entry.prefix}"`);
        }
        if (!stopIds.has(q.stop)) err(`${chKey}/${q.id}: unknown stop "${q.stop}"`);

        if (Array.isArray(q.points) && q.points.length) {
          const pSum = q.points.reduce((a, p) => a + (Number(p.marks) || 0), 0);
          if (pSum !== q.marks) err(`${chKey}/${q.id}: points sum (${pSum}) !== marks (${q.marks})`);
        } else {
          err(`${chKey}/${q.id}: missing points array`);
        }

        if (q.options !== undefined) {
          if (!Array.isArray(q.options) || q.options.length < 3) err(`${chKey}/${q.id}: options.length < 3`);
        }

        // page & canonical kind: hard error on lite or --strict, warn on pre-existing
        if (q.page == null || q.page === "") {
          const msg = `${chKey}/${q.id}: missing page`;
          if (isLite || STRICT) err(msg); else warn(msg);
        }
        if (!q.kind || !CANONICAL_KINDS.has(q.kind)) {
          const msg = `${chKey}/${q.id}: non-canonical kind "${q.kind}"`;
          if (isLite || STRICT) err(msg); else warn(msg);
        }

        if (q.fig) checkFig(q.fig, `${chKey}/${q.id}`);

        // Near-duplicate check within chapter
        const nt = normText(q.text);
        for (const prev of normTexts) {
          if (nt === prev.nt || diceSim(nt, prev.nt) > 0.88) {
            err(`${chKey}/${q.id}: near-duplicate text with ${prev.id}`);
          }
        }
        normTexts.push({ id: q.id, nt });
      }
    }
  }

  console.log(`Validated ${liveCount} live chapters, 47 catalog entries: ${errors} errors, ${warnings} warnings.`);
  process.exit(errors > 0 ? 1 : 0);
}

main();
