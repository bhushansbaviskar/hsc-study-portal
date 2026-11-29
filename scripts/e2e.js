"use strict";
const assert = require("assert");
const fs = require("fs");
const http = require("http");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const SCRATCH_PUPPETEER = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/40ee4297-6bd4-41aa-b0b1-15b5e963627e/scratch/e2e/node_modules/puppeteer-core";
const puppeteer = require(process.env.PUPPETEER_PATH || SCRATCH_PUPPETEER);
const SHOT_DIR = process.env.E2E_SCREENSHOT_DIR || "";
const LIVE_URL = process.env.E2E_BASE_URL || "";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json"
};

function startServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
      const rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
      const full = path.resolve(ROOT, rel);
      if (!full.startsWith(ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      fs.createReadStream(full).pipe(res);
    });
    srv.listen(0, "127.0.0.1", () => {
      resolve({ srv, url: `http://127.0.0.1:${srv.address().port}` });
    });
  });
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

async function checkLayout(page, label) {
  const res = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    iw: window.innerWidth
  }));
  assert.ok(res.sw <= res.iw, `${label}: horizontal overflow (${res.sw} > ${res.iw})`);
}

async function snap(page, vp, name) {
  if (!SHOT_DIR) return;
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  await page.screenshot({ path: path.join(SHOT_DIR, `${vp.width}px-${name}.png`), fullPage: false });
}

async function runSuiteForViewport(browser, baseUrl, vp) {
  console.log(`\n--- E2E Viewport ${vp.width}x${vp.height} ---`);
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport(vp);
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push("console.error: " + msg.text());
  });

  // 1. Fresh cold boot fetches catalog.json + ONLY 1 chapter JSON
  const fetched = [];
  page.on("response", (res) => {
    const u = res.url();
    if (u.includes("/content/")) fetched.push(u.split("/content/")[1].split("?")[0]);
  });

  await page.goto(baseUrl + "/", { waitUntil: "networkidle0" });
  await page.waitForSelector(".plan-card");
  await checkLayout(page, "Home cold boot");

  const chFetches = fetched.filter((f) => f !== "catalog.json");
  assert.strictEqual(chFetches.length, 1, `Expected 1 chapter JSON on cold boot, got ${JSON.stringify(chFetches)}`);
  console.log("PASS: Cold boot fetches catalog + 1 chapter JSON");

  // Teacher pill must stay hidden on student device (both attribute and computed display)
  const teacherHidden = await page.$eval("#teacher-pill", (el) => el.hidden && getComputedStyle(el).display === "none");
  assert.strictEqual(teacherHidden, true, "#teacher-pill must stay visually hidden for students");

  // Home shows Coming soon only for chapters without file (unloaded live chapters show 0 of N stops)
  const homeText = await page.$eval("#app", (el) => el.textContent);
  assert.ok(homeText.includes("Mechanical Properties of Fluids"), "Unloaded live chapter must render");
  assert.ok(homeText.includes("0 of 14 stops"), "Unloaded live chapter must show stop count");
  assert.ok(homeText.includes("Physics, Chemistry, Maths I, Maths II"), "planInfo must count all 4 active subjects");
  assert.ok(homeText.includes("of 70"), "Home must show /70 prediction");
  assert.ok(homeText.includes("of 80"), "Home must show /80 prediction");
  console.log("PASS: Home renders unloaded live chapters, 4 active subjects, and /70, /70, /80 predictions");

  // Subject filter pills & Theme toggle
  await page.click('[data-act="home-subj"][data-subj="maths1"]');
  await page.waitForFunction(() => document.querySelector(".focus-card") && document.querySelector(".focus-card").textContent.includes("Maths I"));
  const m1Text = await page.$eval(".gauge-card", (el) => el.textContent);
  assert.ok(m1Text.includes("of 40") && m1Text.includes("Combined Maths paper"), "Maths I filter must show /40 + Combined Maths pill");
  await page.click('[data-act="home-subj"][data-subj="all"]');

  await page.click("#th-focus");
  assert.strictEqual(await page.$eval("html", (el) => el.getAttribute("data-theme")), "focus");
  await checkLayout(page, "Exam focus theme");
  await page.click("#th-quest");
  assert.strictEqual(await page.$eval("html", (el) => el.getAttribute("data-theme")), "quest");
  console.log("PASS: Subject filter pills & Exam focus / Quest theme toggle");

  // #/sync hides Teacher card for students
  await page.goto(baseUrl + "/#/sync", { waitUntil: "networkidle0" });
  const syncTxt = await page.$eval("#app", (el) => el.textContent);
  assert.ok(!syncTxt.includes("Parent / Teacher view"), "Student #/sync must not show Teacher view card");
  console.log("PASS: Teacher view hidden on #/sync for students");

  // 2. Seed due bank item in unloaded maths2:ch01 -> #due-badge shows 1 -> #/review lazy-loads it
  const today = todayStr();
  await page.evaluate((t) => {
    const st = JSON.parse(localStorage.getItem("hscPrep.v2") || "{}");
    st.bank = { "c|maths2:ch01|s01|0": { due: t, streak: 0, added: t, reason: "missed", prio: false, updatedAt: Date.now() } };
    st.notes = { "chemistry/ch01/s01": "Unit cell packing efficiency note" };
    st.qp = { "maths1/ch01/s01": { phase: "cards", ci: 0, ki: 0, results: [], xp: 0, added: 0, at: Date.now() } };
    localStorage.setItem("hscPrep.v2", JSON.stringify(st));
  }, today);

  await page.evaluate(() => { history.replaceState(null, "", "#/"); });
  await page.reload({ waitUntil: "networkidle0" });
  await page.waitForSelector(".plan-card");
  const badgeTxt = await page.$eval("#due-badge", (el) => el.hidden ? "" : el.textContent.trim());
  assert.strictEqual(badgeTxt, "1", "Due badge must show 1 on boot for unloaded maths2:ch01 item");
  const contText = await page.$eval("#app", (el) => el.textContent);
  assert.ok(contText.includes("Continue:"), "Home must show Continue quest for paused maths1/ch01");
  console.log("PASS: #due-badge counts unloaded chapter item & paused quest shows on Home");

  // Open #/review -> lazy-loads maths2/ch01 and renders item
  await page.goto(baseUrl + "/#/review", { waitUntil: "networkidle0" });
  await page.waitForSelector(".check-card");
  await checkLayout(page, "Review lazy-loaded");
  console.log("PASS: #/review lazy-loads maths2/ch01");

  // Open #/notes -> loads chemistry/ch01 and displays seeded note
  await page.goto(baseUrl + "/#/notes", { waitUntil: "networkidle0" });
  await page.waitForFunction(() => document.querySelector("#app").textContent.includes("Unit cell packing efficiency note"));
  await checkLayout(page, "Notes lazy-loaded");
  console.log("PASS: #/notes lazy-loads chemistry/ch01");

  // Open #/formulas -> All chapters lazy-loads all 5 live chapters
  await page.goto(baseUrl + "/#/formulas", { waitUntil: "networkidle0" });
  await page.waitForSelector('[data-act="formula-ch"][data-ch="all"]');
  await page.click('[data-act="formula-ch"][data-ch="all"]');
  await page.waitForFunction(() => document.querySelectorAll(".fchap").length >= 5);
  await checkLayout(page, "Formulas all chapters");
  await snap(page, vp, "formulas-all");
  console.log("PASS: #/formulas All chapters lazy-loads all live chapters");

  // 3. Direct deep-link #/maths2/ch01/s03/quest on cold load
  const page2 = await ctx.newPage();
  await page2.setViewport(vp);
  page2.on("pageerror", (e) => errors.push("page2 error: " + e.message));
  await page2.goto(baseUrl + "/#/maths2/ch01/s03/quest", { waitUntil: "networkidle0" });
  await page2.waitForSelector(".concept");
  await checkLayout(page2, "Deep-link quest");
  await page2.close();
  console.log("PASS: Cold deep-link #/maths2/ch01/s03/quest renders cleanly");

  // 4. P1: Board-card point marking + All correct toggle + untick 1 + Units / Cond. + Save
  await page.goto(baseUrl + "/#/physics/ch01/board", { waitUntil: "networkidle0" });
  await page.waitForSelector(".bq");
  const multiQ = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll(".bq"));
    for (const c of cards) {
      if (c.textContent.includes("2 marks") || c.textContent.includes("3 marks")) return c.getAttribute("data-q");
    }
    return cards[0].getAttribute("data-q");
  });
  await page.click(`.bq[data-q="${multiQ}"] [data-act="reveal"]`);
  await page.waitForSelector(`.bq[data-q="${multiQ}"] [data-act="bq-all"]`);
  await page.click(`.bq[data-q="${multiQ}"] [data-act="bq-all"]`);
  await page.click(`.bq[data-q="${multiQ}"] [data-act="bq-tick"][data-i="0"]`);
  await page.waitForSelector(`.bq[data-q="${multiQ}"] [data-act="bq-err"][data-err="units"]`);
  await page.click(`.bq[data-q="${multiQ}"] [data-act="bq-err"][data-err="units"]`);
  await page.$eval(`.bq[data-q="${multiQ}"] [data-act="bq-save"]`, (el) => el.scrollIntoView({ block: "center" }));
  await snap(page, vp, "board-card");
  await page.click(`.bq[data-q="${multiQ}"] [data-act="bq-save"]`);
  const savedP1 = await page.evaluate((qid) => {
    const st = JSON.parse(localStorage.getItem("hscPrep.v2"));
    return { bp: st.boardPts[qid], bank: st.bank["b|ch01|" + qid], errLog: st.errLog };
  }, multiQ);
  assert.ok(savedP1.bp && savedP1.bp.got < savedP1.bp.of && savedP1.bp.err === "units", "boardPts must record partial score + units err");
  assert.ok(savedP1.bank && savedP1.bank.err === "units", "bank item must record units err");
  assert.ok(savedP1.errLog.length >= 1 && savedP1.errLog[0].err === "units", "errLog must record units err");
  await checkLayout(page, "Board card point marking");
  console.log("PASS: P1 board-card point marking, All correct toggle, error tag & Save");

  // 5. P1: Complete a 1-mark round -> roundHist appended (no ids/results) + Error Breakdown card renders on Home
  await page.goto(baseUrl + "/#/physics/ch01/round", { waitUntil: "networkidle0" });
  await page.waitForSelector('[data-act="round-start"][data-mode="m1"]');
  await page.click('[data-act="round-start"][data-mode="m1"]');
  await page.waitForSelector('[data-act="round-reveal"]');
  for (let step = 0; step < 10; step++) {
    const hasReveal = await page.$('[data-act="round-reveal"]');
    if (!hasReveal) break;
    await page.$eval('[data-act="round-reveal"]', (el) => el.scrollIntoView({ block: "center" }));
    await page.click('[data-act="round-reveal"]');
    await page.waitForSelector('[data-act="round-next"]');
    if (step === 0) {
      await page.waitForSelector('[data-act="round-err"][data-err="calc"]');
      await page.$eval('[data-act="round-err"][data-err="calc"]', (el) => el.scrollIntoView({ block: "center" }));
      await page.click('[data-act="round-err"][data-err="calc"]');
    }
    await page.$eval('[data-act="round-next"]', (el) => el.scrollIntoView({ block: "center" }));
    await page.click('[data-act="round-next"]');
  }
  await page.waitForSelector(".rres");
  await snap(page, vp, "round-result");
  const histCheck = await page.evaluate(() => {
    const st = JSON.parse(localStorage.getItem("hscPrep.v2"));
    return st.roundHist && st.roundHist["physics/ch01"];
  });
  assert.ok(Array.isArray(histCheck) && histCheck.length === 1, "roundHist must have 1 entry");
  assert.strictEqual(histCheck[0].ids, undefined, "roundHist must NOT store ids");
  assert.strictEqual(histCheck[0].results, undefined, "roundHist must NOT store results");

  // Navigate Home -> Error Breakdown card renders (2 errors logged: units + calc)
  await page.goto(baseUrl + "/#/", { waitUntil: "networkidle0" });
  await page.waitForSelector(".err-card");
  const errCardText = await page.$eval(".err-card", (el) => el.textContent);
  assert.ok(errCardText.includes("Units / Cond.") && errCardText.includes("Calculation"), "Error Breakdown card must show logged errors");
  await checkLayout(page, "Home with Error Breakdown");
  await page.$eval(".gauge-card", (el) => el.scrollIntoView({ block: "start" }));
  await snap(page, vp, "home-predictions-errors");
  console.log("PASS: P1 1-mark round updates slim roundHist & Error Breakdown card renders on Home");

  // 6. P2: Active Formula Recall (#/formulas -> Test yourself -> reveal -> Missed -> Missed only)
  await page.goto(baseUrl + "/#/formulas", { waitUntil: "networkidle0" });
  await page.waitForSelector('[data-act="formula-quiz"]');
  await page.$eval('[data-act="formula-quiz"]', (el) => el.scrollIntoView({ block: "center" }));
  await page.click('[data-act="formula-quiz"]');
  await page.waitForSelector('[data-act="formula-reveal"]');
  const hiddenCheck = await page.evaluate(() => ({
    hasFn: !!document.querySelector(".frm .fn"),
    hasCover: !!document.querySelector(".frm .fq-cover")
  }));
  assert.ok(hiddenCheck.hasFn && hiddenCheck.hasCover, "Formula quiz must hide formula while keeping name visible");
  await snap(page, vp, "formula-quiz");
  await page.$eval('[data-act="formula-reveal"]', (el) => el.scrollIntoView({ block: "center" }));
  await page.click('[data-act="formula-reveal"]');
  await page.waitForSelector('[data-act="formula-mark"][data-ok="0"]');
  await page.$eval('[data-act="formula-mark"][data-ok="0"]', (el) => el.scrollIntoView({ block: "center" }));
  await page.click('[data-act="formula-mark"][data-ok="0"]');
  await page.waitForSelector('[data-act="formula-miss"]');
  await page.$eval('[data-act="formula-miss"]', (el) => el.scrollIntoView({ block: "center" }));
  await page.click('[data-act="formula-miss"]');
  assert.strictEqual(await page.$$eval(".frm", (els) => els.length), 1, "Missed only filter must show 1 missed formula");
  await page.$eval('[data-act="formula-quiz"]', (el) => el.scrollIntoView({ block: "center" }));
  await page.click('[data-act="formula-quiz"]'); // exit quiz
  console.log("PASS: P2 Active Formula Recall mode");

  // 7. P2: ArrowDown moves focus across radio buttons
  await page.goto(baseUrl + "/#/physics/ch01/s01/quest", { waitUntil: "networkidle0" });
  await page.waitForSelector('[data-act="card-next"]');
  while (await page.$('[data-act="card-next"]')) {
    await page.click('[data-act="card-next"]');
  }
  await page.waitForSelector('.opts[role="radiogroup"] [role="radio"]');
  await page.focus('.opts[role="radiogroup"] [role="radio"]');
  const firstText = await page.evaluate(() => document.activeElement.textContent);
  await page.keyboard.press("ArrowDown");
  const secondText = await page.evaluate(() => document.activeElement.textContent);
  assert.notStrictEqual(firstText, secondText, "ArrowDown must move focus to next radio option");
  console.log("PASS: P2 ArrowDown radiogroup keyboard navigation");

  // 8. P2: Manifest 200 OK, Service Worker controls page, and Offline reload renders cleanly
  const manifestRes = await page.evaluate(async () => {
    const r = await fetch("./manifest.webmanifest");
    return { status: r.status, ok: r.ok };
  });
  assert.strictEqual(manifestRes.status, 200, "manifest.webmanifest must return 200 OK");
  await page.goto(baseUrl + "/#/", { waitUntil: "networkidle0" });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.setOfflineMode(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector(".plan-card");
  await page.setOfflineMode(false);
  console.log("PASS: P2 manifest 200 OK, SW controls page, and offline reload renders");

  // 9. P4: Mystery drill hides chapter before reveal & shows after
  await page.goto(baseUrl + "/#/mix/physics", { waitUntil: "networkidle0" });
  await page.waitForSelector('[data-act="mix-reveal"]');
  const mixPre = await page.$eval("#app", (el) => el.textContent);
  assert.ok(mixPre.includes("Chapter hidden"), "Mystery drill must hide chapter before reveal");
  await page.$eval('[data-act="mix-reveal"]', (el) => el.scrollIntoView({ block: "center" }));
  await page.click('[data-act="mix-reveal"]');
  await page.waitForSelector('[data-act="mix-next"]');
  const mixPost = await page.$eval("#app", (el) => el.textContent);
  assert.ok(mixPost.includes("Chapter:"), "Mystery drill must reveal chapter after Show model answer");
  await snap(page, vp, "mystery-drill");
  console.log("PASS: P4 Mystery drill hides chapter before reveal & shows after");

  // 10. P4: Paper Simulator Custom Paper labels + Section B drill -> read -> __paperAdvance -> mark -> report card -> print
  await page.goto(baseUrl + "/#/paper/physics", { waitUntil: "networkidle0" });
  await page.waitForSelector('[data-act="paper-start"][data-sec="B"]');
  const customLabels = await page.$$eval(".ch-chk span", (els) => els.map((e) => e.textContent.trim()));
  assert.ok(customLabels.length >= 16 && customLabels.every((t) => t.length > 5 && !t.includes("undefined")), "All Custom Paper chapter checkboxes must have non-empty labels");
  await page.$eval('[data-act="paper-start"][data-sec="B"]', (el) => el.scrollIntoView({ block: "center" }));
  await page.click('[data-act="paper-start"][data-sec="B"]');
  await page.waitForSelector('[data-act="pr-start-write"]');
  const adv1 = await page.evaluate(() => window.__paperAdvance(120));
  assert.strictEqual(adv1, "write", "__paperAdvance moves read -> write");
  await page.waitForSelector('[data-act="pr-finish-write"]');
  const adv2 = await page.evaluate(() => window.__paperAdvance(60));
  assert.strictEqual(adv2, "mark", "__paperAdvance moves write -> mark");
  await page.waitForSelector('[data-act="pr-submit-marks"]');
  await page.$eval('[data-act="pr-all"]', (el) => el.scrollIntoView({ block: "center" }));
  await page.click('[data-act="pr-all"]');
  await page.$eval('[data-act="pr-submit-marks"]', (el) => el.scrollIntoView({ block: "center" }));
  await page.click('[data-act="pr-submit-marks"]');
  await page.waitForFunction(() => document.querySelector("#app").textContent.includes("Section Breakdown"));
  const papersSaved = await page.evaluate(() => JSON.parse(localStorage.getItem("hscPrep.v2") || "{}").papers || []);
  assert.strictEqual(papersSaved.length, 1, "st.papers.length must be 1 after paper submission");
  assert.ok(typeof papersSaved[0].id === "string" && papersSaved[0].id.length > 3, "st.papers[0].id must be a non-empty string for sync");
  await snap(page, vp, "paper-report");
  await page.goto(baseUrl + "/#/paper/physics/print", { waitUntil: "networkidle0" });
  await page.waitForSelector(".pbreak");
  console.log("PASS: P4 Custom Paper labels + Section B simulator -> __paperAdvance -> report card (with id) & print view");

  // 11. P5: Home renders 3 subject countdowns + Today's Focus + ?today=2027-02-08 Sprint card
  await page.goto(baseUrl + "/?today=2027-02-08#/", { waitUntil: "networkidle0" });
  await page.waitForSelector(".cd-strip");
  const p5Check = await page.evaluate(() => ({
    pills: document.querySelectorAll(".cd-pill").length,
    hasFocus: !!document.querySelector(".focus-card"),
    hasSprint: !!document.querySelector(".sprint-card")
  }));
  assert.strictEqual(p5Check.pills, 3, "Home must show 3 subject countdown pills");
  assert.ok(p5Check.hasFocus, "Home must render Today's Focus card");
  assert.ok(p5Check.hasSprint, "?today=2027-02-08 must surface Physics Final 10-Day Sprint card");
  await snap(page, vp, "home-focus-sprint");
  console.log("PASS: P5 3 subject countdowns, Today's Focus, and Final 10-Day Sprint banner");

  // 12. P6: Exam Cockpit (#/revise/physics & #/revise/maths) with seeded st.graduated item
  await page.evaluate(() => {
    const st = JSON.parse(localStorage.getItem("hscPrep.v2") || "{}");
    st.graduated = { "c|physics:ch01|s01|0": Date.now() };
    localStorage.setItem("hscPrep.v2", JSON.stringify(st));
  });
  await page.goto(baseUrl + "/#/revise/physics", { waitUntil: "networkidle0" });
  await page.waitForSelector(".const-grid");
  const revChecks = await page.evaluate(() => ({
    secs: document.querySelectorAll(".rev-sec").length,
    hasGrad: document.querySelector("#app").textContent.includes("Graduated")
  }));
  assert.strictEqual(revChecks.secs, 6, "Cockpit must render all 6 sections");
  assert.ok(revChecks.hasGrad, "Section 4 must resurface seeded graduated mistake");
  await page.$eval('[data-act="revise-pack"][data-idx="0"]', (el) => el.scrollIntoView({ block: "center" }));
  await page.click('[data-act="revise-pack"][data-idx="0"]');
  await page.reload({ waitUntil: "networkidle0" });
  await page.waitForSelector('[data-act="revise-pack"][data-idx="0"]');
  assert.strictEqual(await page.$eval('[data-act="revise-pack"][data-idx="0"]', (el) => el.checked), true, "Packing checklist must persist in sessionStorage");
  await checkLayout(page, "Revise cockpit physics");
  await snap(page, vp, "revise-cockpit");
  await page.goto(baseUrl + "/#/revise/maths", { waitUntil: "networkidle0" });
  await page.waitForSelector(".rev-sec");
  assert.strictEqual(await page.$$eval(".rev-sec", (els) => els.length), 6, "Maths cockpit must render 6 sections");
  console.log("PASS: P6 Exam Cockpit (#/revise/physics & #/revise/maths) with 6 sections & packing checklist");

  // 13. P7: Diagram Practice Widget SVG renders cleanly with naturalWidth > 0
  await page.goto(baseUrl + "/#/physics/ch01/board", { waitUntil: "networkidle0" });
  await page.waitForSelector('[data-q="2023-Q31"] [data-act="reveal"]');
  await page.$eval('[data-q="2023-Q31"] [data-act="reveal"]', (el) => el.scrollIntoView({ block: "center" }));
  await page.click('[data-q="2023-Q31"] [data-act="reveal"]');
  await page.waitForSelector('[data-q="2023-Q31"] .fig-box summary');
  await page.$eval('[data-q="2023-Q31"] .fig-box summary', (el) => el.scrollIntoView({ block: "center" }));
  await page.click('[data-q="2023-Q31"] .fig-box summary');
  await page.waitForFunction(() => {
    const img = document.querySelector('[data-q="2023-Q31"] .fig-img');
    return img && img.complete && img.naturalWidth > 0;
  });
  await checkLayout(page, "P7 SVG Diagram Widget");
  await snap(page, vp, "diagram-widget");
  console.log("PASS: P7 SVG Diagram Practice Widget renders cleanly with naturalWidth > 0");

  // 14. Regression: Lite chapter (#/physics/ch03) renders with zero NaN or undefined
  await page.goto(baseUrl + "/#/physics/ch03", { waitUntil: "networkidle0" });
  await page.waitForSelector(".gauge-card");
  const liteTxt = await page.$eval("#app", (el) => el.textContent);
  assert.ok(!/\bNaN\b/.test(liteTxt), "Lite chapter must not contain NaN");
  assert.ok(!/\bundefined\b/.test(liteTxt), "Lite chapter must not contain undefined");
  assert.ok(liteTxt.includes("of ~7") || liteTxt.includes("of ~5"), "Lite chapter gauge must show numeric exam marks");
  await checkLayout(page, "Lite chapter physics/ch03");
  await snap(page, vp, "lite-chapter");
  console.log("PASS: Regression Lite chapter (#/physics/ch03) has zero NaN/undefined");

  // 15. Regression: P8 upgraded chapter Quest & Derivation Drill (physics/ch07) complete cleanly
  await page.goto(baseUrl + "/#/physics/ch07/s02/quest", { waitUntil: "networkidle0" });
  await page.waitForSelector('[data-act="card-next"]');
  while (await page.$('[data-act="card-next"]')) {
    await page.click('[data-act="card-next"]');
  }
  await page.waitForSelector(".check-card");
  const qTxt = await page.$eval("#app", (el) => el.textContent);
  assert.ok(qTxt.includes("Check 1 of 3"), "P8 Quest must show Check 1 of 3 (all 3 checks present)");
  assert.ok(!/\bNaN\b|\bundefined\b/.test(qTxt), "P8 Quest must not contain NaN or undefined");
  await checkLayout(page, "P8 Quest physics/ch07/s02");

  await page.goto(baseUrl + "/#/physics/ch07/derive/p7-d1", { waitUntil: "networkidle0" });
  await page.waitForSelector('[data-act="drill-pick"]');
  const dOpts = await page.$$eval('[data-act="drill-pick"]', (els) => els.length);
  assert.strictEqual(dOpts, 3, "P8 derivation drill step must render 3 choices (1 right + 2 distractors)");
  await checkLayout(page, "P8 Derivation Drill physics/ch07/derive/p7-d1");
  await snap(page, vp, "p8-derive-drill");
  console.log("PASS: Regression P8 upgraded Quest & Derivation Drill render cleanly with 3 choices");

  // 16. Deep Understanding Flow, Interactive Micro-Labs, Hotspot Figure Explorer & Exact PDF Links
  await page.goto(baseUrl + "/#/physics/ch01/s05", { waitUntil: "networkidle0" });
  await page.waitForSelector(".deep-tabs");
  await page.waitForSelector("#lab-mount-box svg");
  await page.waitForSelector(".fig-pin");
  await page.$eval(".fig-stage .fig-img", (el) => el.scrollIntoView({ block: "center" }));
  await page.waitForFunction(() => {
    const img = document.querySelector(".fig-stage .fig-img");
    return img && img.complete && img.naturalWidth > 0;
  });
  const deepCheck = await page.evaluate(() => {
    const txt = document.querySelector("#app").textContent;
    const img = document.querySelector(".fig-stage .fig-img");
    const chip = Array.from(document.querySelectorAll("a.chip")).find((a) => a.textContent.includes("Exact"));
    return {
      hasAha: txt.includes("Aha Moment"),
      hasLabSvg: !!document.querySelector("#lab-mount-box svg"),
      imgOk: !!(img && img.complete && img.naturalWidth > 0),
      pinCount: document.querySelectorAll(".fig-pin").length,
      exactHref: chip ? chip.getAttribute("href") : "",
      bad: /\bNaN\b|\bundefined\b/.test(txt)
    };
  });
  assert.ok(deepCheck.hasAha && deepCheck.hasLabSvg && deepCheck.imgOk && deepCheck.pinCount >= 2 && !deepCheck.bad, "Physics Ch1 s05 Deep view must render Aha, Lab SVG, Figure & Hotspots with zero NaN");
  assert.ok(deepCheck.exactHref.startsWith("https://drive.google.com/file/d/") && deepCheck.exactHref !== "https://drive.google.com/file/d/1qNIdDxwykUw9iDD38k5HBPWNuuZbEVss/view", "Stop PDF chip must link to exact section Drive PDF, not whole-book PDF");
  // Click hotspot pin #2, reveal next guided step, and answer intuition check
  await page.$eval('.fig-pin[data-idx="1"]', (el) => el.scrollIntoView({ block: "center" }));
  await page.click('.fig-pin[data-idx="1"]');
  await page.$eval('[data-act="deep-step-next"]', (el) => el.scrollIntoView({ block: "center" }));
  await page.click('[data-act="deep-step-next"]');
  assert.strictEqual(await page.$$eval(".step-card", (els) => els.length), 2, "Reveal Next Step must show 2 guided steps");
  await page.$eval('[data-act="deep-check"][data-idx="0"]', (el) => el.scrollIntoView({ block: "center" }));
  await page.click('[data-act="deep-check"][data-idx="0"]');
  await page.waitForSelector(".gut-fb");
  await checkLayout(page, "Deep Stop physics/ch01/s05");
  await snap(page, vp, "deep-stop-physics");

  // Switch to In Short mode and verify
  await page.click('[data-act="deep-mode"][data-mode="short"]');
  await page.waitForFunction(() => document.querySelector("#app").textContent.includes("In short"));
  await page.click('[data-act="deep-mode"][data-mode="deep"]');

  // Verify Maths II Ch 1 s01 (Chain Rule lab + figure) & Chemistry Ch 5 s03 (Daniell Cell lab + figure)
  await page.goto(baseUrl + "/#/maths2/ch01/s01", { waitUntil: "networkidle0" });
  await page.waitForSelector("#lab-mount-box svg");
  await checkLayout(page, "Deep Stop maths2/ch01/s01");
  await snap(page, vp, "deep-stop-maths");

  await page.goto(baseUrl + "/#/chemistry/ch05/s03", { waitUntil: "networkidle0" });
  await page.waitForSelector("#lab-mount-box svg");
  await checkLayout(page, "Deep Stop chemistry/ch05/s03");
  console.log("PASS: Deep Understanding, Interactive Labs, Hotspot Figures & Exact Section PDFs (Physics, Maths, Chem)");

  assert.strictEqual(errors.length, 0, `Unexpected console/page errors: ${errors.join("; ")}`);
  await ctx.close();
}

async function main() {
  const srvInfo = LIVE_URL ? { srv: null, url: LIVE_URL.replace(/\/+$/, "") } : await startServer();
  const browser = await puppeteer.launch({
    executablePath: "/usr/bin/google-chrome",
    headless: "new",
    args: ["--no-sandbox", "--disable-setuid-sandbox"]
  });
  try {
    await runSuiteForViewport(browser, srvInfo.url, { width: 390, height: 844 });
    await runSuiteForViewport(browser, srvInfo.url, { width: 820, height: 1180 });
    console.log("\nALL E2E TESTS PASSED");
  } finally {
    await browser.close();
    if (srvInfo.srv) srvInfo.srv.close();
  }
}

main().catch((err) => {
  console.error("E2E FAILED:", err);
  process.exit(1);
});
