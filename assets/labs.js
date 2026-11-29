/* HSC Board Prep — 12 Interactive SVG Micro-Lab Engines (ES5 vanilla JS, zero dependencies, offline-ready).
   Exposes window.HSCLabs = { mount: function (el, cfg) {}, TYPES: [...] } */
(function () {
  "use strict";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function num(v, def) { var n = parseFloat(v); return isFinite(n) ? n : def; }
  function fmt(v, d) {
    if (!isFinite(v)) return "0";
    var p = Math.pow(10, d == null ? 2 : d);
    var r = Math.round(v * p) / p;
    if (Object.is ? Object.is(r, -0) : (r === 0 && 1 / r === -Infinity)) r = 0;
    return d == null ? String(r) : r.toFixed(d);
  }
  function rad(deg) { return deg * Math.PI / 180; }
  function deg(r) { return r * 180 / Math.PI; }

  /* Approximate visible spectrum (400–700 nm) to hex RGB */
  function wlToRGB(nm) {
    var r = 0, g = 0, b = 0, f = 1;
    if (nm >= 380 && nm < 440) { r = -(nm - 440) / 60; b = 1; }
    else if (nm >= 440 && nm < 490) { g = (nm - 440) / 50; b = 1; }
    else if (nm >= 490 && nm < 510) { g = 1; b = -(nm - 510) / 20; }
    else if (nm >= 510 && nm < 580) { r = (nm - 510) / 70; g = 1; }
    else if (nm >= 580 && nm < 645) { r = 1; g = -(nm - 645) / 65; }
    else if (nm >= 645 && nm <= 750) { r = 1; }
    if (nm < 420) f = 0.4 + 0.6 * (nm - 380) / 40;
    else if (nm > 680) f = 0.4 + 0.6 * (750 - nm) / 70;
    var toC = function (x) { return Math.round(255 * clamp(x * f, 0, 1)); };
    return "rgb(" + toC(r) + "," + toC(g) + "," + toC(b) + ")";
  }

  function sliderHTML(key, label, min, max, step, val, unit) {
    return '<label class="lab-ctrl"><span class="lab-ctrl-top"><span>' + esc(label) +
      '</span><b class="lab-val" data-val="' + esc(key) + '">' + esc(val) + (unit ? " " + esc(unit) : "") +
      '</b></span><input type="range" class="lab-range" data-k="' + esc(key) + '" data-unit="' + esc(unit || "") +
      '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '"></label>';
  }

  function segHTML(key, label, opts, active) {
    return '<div class="lab-seg-row">' + (label ? '<span class="lab-seg-lbl">' + esc(label) + "</span>" : "") +
      '<div class="lab-segs" role="group">' + opts.map(function (o) {
        var v = typeof o === "string" ? o : o.v;
        var t = typeof o === "string" ? o : o.t;
        var on = String(v) === String(active);
        return '<button type="button" class="lab-btn' + (on ? " on" : "") + '" data-k="' + esc(key) +
          '" data-v="' + esc(v) + '" aria-pressed="' + on + '">' + esc(t) + "</button>";
      }).join("") + "</div></div>";
  }

  function arrowSVG(x1, y1, x2, y2, color, lbl, lx, ly) {
    var dx = x2 - x1, dy = y2 - y1, len = Math.sqrt(dx * dx + dy * dy);
    if (len < 3) return "";
    var ux = dx / len, uy = dy / len, hs = 7;
    var ax1 = x2 - ux * hs - uy * 4.5, ay1 = y2 - uy * hs + ux * 4.5;
    var ax2 = x2 - ux * hs + uy * 4.5, ay2 = y2 - uy * hs - ux * 4.5;
    var out = '<line x1="' + fmt(x1, 1) + '" y1="' + fmt(y1, 1) + '" x2="' + fmt(x2, 1) + '" y2="' + fmt(y2, 1) +
      '" stroke="' + color + '" stroke-width="2.6" stroke-linecap="round"/>' +
      '<polygon points="' + fmt(x2, 1) + "," + fmt(y2, 1) + " " + fmt(ax1, 1) + "," + fmt(ay1, 1) + " " +
      fmt(ax2, 1) + "," + fmt(ay2, 1) + '" fill="' + color + '"/>';
    if (lbl) {
      out += '<text x="' + fmt(lx != null ? lx : x2 + ux * 10, 1) + '" y="' + fmt(ly != null ? ly : y2 + uy * 10 + 4, 1) +
        '" fill="' + color + '" font-size="11.5" font-weight="700" text-anchor="middle">' + esc(lbl) + "</text>";
    }
    return out;
  }

  function mountShell(el, controlsHTML, renderFn, state) {
    el.innerHTML = '<div class="lab-box"><div class="lab-stage"></div><div class="lab-readout"></div><div class="lab-ctrls">' + controlsHTML + "</div></div>";
    var box = el.firstChild;
    var stage = box.querySelector(".lab-stage");
    var readout = box.querySelector(".lab-readout");

    function update() {
      var res = renderFn(state);
      stage.innerHTML = res.svg;
      readout.innerHTML = res.html;
    }

    box.addEventListener("input", function (e) {
      var inp = e.target;
      if (!inp || !inp.classList || !inp.classList.contains("lab-range")) return;
      var k = inp.getAttribute("data-k");
      var u = inp.getAttribute("data-unit") || "";
      state[k] = parseFloat(inp.value);
      var lbl = box.querySelector('[data-val="' + k + '"]');
      if (lbl) lbl.textContent = inp.value + (u ? " " + u : "");
      update();
    });

    box.addEventListener("click", function (e) {
      var btn = e.target && e.target.closest ? e.target.closest("[data-k][data-v]") : null;
      if (!btn || !box.contains(btn)) return;
      var k = btn.getAttribute("data-k"), v = btn.getAttribute("data-v");
      state[k] = v;
      var siblings = box.querySelectorAll('.lab-btn[data-k="' + k + '"]');
      for (var i = 0; i < siblings.length; i++) {
        var on = siblings[i].getAttribute("data-v") === v;
        siblings[i].classList.toggle("on", on);
        siblings[i].setAttribute("aria-pressed", String(on));
      }
      update();
    });

    update();
  }

  /* =========================================================================
     1. BANKED ROAD / VERTICAL CIRCULAR MOTION / CONICAL PENDULUM
     ========================================================================= */
  function labBankedRoad(el, cfg) {
    var preset = (cfg && cfg.preset) || "banked";
    if (preset === "vcm") {
      var stV = { vb: num(cfg && cfg.vb, 8), ang: num(cfg && cfg.ang, 180) };
      var ctrlsV = sliderHTML("vb", "Speed at bottom v_b", 3, 14, 0.5, stV.vb, "m/s") +
        sliderHTML("ang", "Position angle θ (0°=bottom, 180°=top)", 0, 360, 15, stV.ang, "°");
      mountShell(el, ctrlsV, function (s) {
        var g = 9.8, r = 1.0, m = 1.0, cx = 170, cy = 102, R = 64;
        var a = rad(s.ang);
        var bx = cx + R * Math.sin(a), by = cy + R * Math.cos(a);
        var v2 = s.vb * s.vb - 2 * g * r * (1 - Math.cos(a));
        var slack = v2 < 0;
        var T = slack ? -1 : m * (v2 / r + g * Math.cos(a));
        var vMinB = Math.sqrt(5 * g * r);
        var tLen = T > 0 ? clamp(T * 1.1, 12, 54) : 0;
        var tx = bx - Math.sin(a) * tLen, ty = by - Math.cos(a) * tLen;
        var svg = '<svg class="lab-svg" viewBox="0 0 340 204" role="img" aria-label="Vertical circular motion">' +
          '<circle cx="' + cx + '" cy="' + cy + '" r="' + R + '" fill="none" stroke="var(--line)" stroke-width="2" stroke-dasharray="5 4"/>' +
          '<circle cx="' + cx + '" cy="' + cy + '" r="3.5" fill="var(--muted)"/>' +
          '<line x1="' + cx + '" y1="' + cy + '" x2="' + fmt(bx, 1) + '" y2="' + fmt(by, 1) + '" stroke="' + (T < 0 ? "var(--red)" : "var(--muted)") + '" stroke-width="1.6" stroke-dasharray="' + (T < 0 ? "3 3" : "none") + '"/>' +
          arrowSVG(bx, by, bx, by + 32, "var(--amber)", "mg", bx + 16, by + 26) +
          (tLen > 0 ? arrowSVG(bx, by, tx, ty, "var(--purple)", "T", (bx + tx) / 2 - 12, (by + ty) / 2) : "") +
          '<circle cx="' + fmt(bx, 1) + '" cy="' + fmt(by, 1) + '" r="9" fill="' + (T < 0 ? "var(--red)" : "var(--purple)") + '"/>' +
          '<text x="170" y="20" text-anchor="middle" font-size="11" fill="var(--muted)">Top (180°)</text>' +
          '<text x="170" y="192" text-anchor="middle" font-size="11" fill="var(--muted)">Bottom (0°)</text>' +
          (T < 0 ? '<rect x="10" y="10" width="128" height="24" rx="6" fill="var(--red-soft)"/><text x="74" y="26" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--red-ink)">String goes SLACK!</text>' : "") +
          "</svg>";
        var msg = T < 0
          ? "<b>String slacks!</b> Need v<sub>b</sub> ≥ √(5gr) ≈ " + fmt(vMinB, 1) + " m/s to loop without slacking at the top."
          : "<b>Speed v = " + fmt(Math.sqrt(Math.max(0, v2)), 1) + " m/s · Tension T = " + fmt(T, 1) + " N.</b> " +
            (s.ang === 180 ? "At the top, gravity helps supply centripetal force so T is minimum!" : s.ang === 0 || s.ang === 360 ? "At the bottom, T must beat mg AND supply mv²/r — maximum tension!" : "T + mg cos θ supplies mv²/r.");
        return { svg: svg, html: msg };
      }, stV);
      return;
    }

    if (preset === "conical") {
      var stC = { th: num(cfg && cfg.th, 35), L: num(cfg && cfg.L, 1.5) };
      var ctrlsC = sliderHTML("th", "Semi-vertical angle θ", 10, 70, 2, stC.th, "°") +
        sliderHTML("L", "String length L", 0.5, 3.0, 0.1, stC.L, "m");
      mountShell(el, ctrlsC, function (s) {
        var g = 9.8, a = rad(s.th);
        var px = 170, py = 24, lenPx = 45 + s.L * 32;
        var bx = px + lenPx * Math.sin(a), by = py + lenPx * Math.cos(a);
        var rx = lenPx * Math.sin(a);
        var Tper = 2 * Math.PI * Math.sqrt(s.L * Math.cos(a) / g);
        var v = Math.sqrt(g * s.L * Math.sin(a) * Math.tan(a));
        var svg = '<svg class="lab-svg" viewBox="0 0 340 200" role="img" aria-label="Conical pendulum">' +
          '<line x1="130" y1="24" x2="210" y2="24" stroke="var(--ink)" stroke-width="3"/>' +
          '<line x1="' + px + '" y1="' + py + '" x2="' + px + '" y2="' + fmt(by, 1) + '" stroke="var(--line)" stroke-width="1.5" stroke-dasharray="4 4"/>' +
          '<ellipse cx="' + px + '" cy="' + fmt(by, 1) + '" rx="' + fmt(rx, 1) + '" ry="' + fmt(clamp(rx * 0.28, 8, 22), 1) + '" fill="none" stroke="var(--purple)" stroke-width="1.6" stroke-dasharray="4 3"/>' +
          '<line x1="' + px + '" y1="' + py + '" x2="' + fmt(bx, 1) + '" y2="' + fmt(by, 1) + '" stroke="var(--ink)" stroke-width="2"/>' +
          arrowSVG(bx, by, bx, by + 30, "var(--amber)", "mg", bx + 16, by + 26) +
          arrowSVG(bx, by, bx - rx * 0.45, by, "var(--green)", "T sin θ", bx - rx * 0.3, by - 8) +
          '<circle cx="' + fmt(bx, 1) + '" cy="' + fmt(by, 1) + '" r="8" fill="var(--purple)"/>' +
          '<text x="' + (px + 14) + '" y="' + (py + 28) + '" font-size="11.5" font-weight="700" fill="var(--purple)">θ=' + s.th + '°</text>' +
          "</svg>";
        var html = "<b>Time period T = " + fmt(Tper, 2) + " s · Speed v = " + fmt(v, 2) + " m/s · Tension = " + fmt(1 / Math.cos(a), 2) + " mg.</b> " +
          "Notice T = 2π√(L cos θ / g): larger θ shrinks vertical height h = L cos θ, so the bob spins faster!";
        return { svg: svg, html: html };
      }, stC);
      return;
    }

    var st = { v: num(cfg && cfg.v, 20), th: num(cfg && cfg.th, 18) };
    var ctrls = sliderHTML("v", "Car speed v", 5, 42, 1, st.v, "m/s") +
      sliderHTML("th", "Banking angle θ", 0, 38, 1, st.th, "°");
    mountShell(el, ctrls, function (s) {
      var R = 80, g = 9.8, mu = 0.30, a = rad(s.th), tanA = Math.tan(a);
      var v0 = Math.sqrt(R * g * tanA);
      var denomMax = 1 - mu * tanA;
      var vmax = denomMax > 0.05 ? Math.sqrt(R * g * (tanA + mu) / denomMax) : 99;
      var vmin = tanA > mu ? Math.sqrt(R * g * (tanA - mu) / (1 + mu * tanA)) : 0;
      var skid = s.v > vmax, slipDown = s.v < vmin && vmin > 0;
      var fsMode = Math.abs(s.v - v0) <= 0.8 ? "zero" : (s.v > v0 ? "down" : "up");

      var cx = 170, cy = 122, roadLen = 120;
      var rx1 = cx - roadLen * Math.cos(a), ry1 = cy + roadLen * Math.sin(a);
      var rx2 = cx + roadLen * Math.cos(a), ry2 = cy - roadLen * Math.sin(a);
      var nx = -Math.sin(a), ny = -Math.cos(a); // outward normal (up-left)
      var carX = cx + nx * 14, carY = cy + ny * 14;
      var fsLen = fsMode === "zero" ? 0 : clamp(Math.abs(s.v - v0) * 2.4, 14, 48);
      var fsDir = fsMode === "down" ? -1 : 1; // down-slope = (-cos a, +sin a)
      var fsX2 = carX + fsDir * Math.cos(a) * fsLen, fsY2 = carY - fsDir * Math.sin(a) * fsLen;

      var svg = '<svg class="lab-svg" viewBox="0 0 340 200" role="img" aria-label="Banked road force diagram">' +
        '<line x1="30" y1="' + fmt(ry1, 1) + '" x2="310" y2="' + fmt(ry1, 1) + '" stroke="var(--line)" stroke-width="1.5" stroke-dasharray="4 4"/>' +
        '<line x1="' + fmt(rx1, 1) + '" y1="' + fmt(ry1, 1) + '" x2="' + fmt(rx2, 1) + '" y2="' + fmt(ry2, 1) + '" stroke="var(--ink)" stroke-width="4" stroke-linecap="round"/>' +
        '<g transform="translate(' + fmt(carX, 1) + ',' + fmt(carY, 1) + ') rotate(' + (-s.th) + ')">' +
        '<rect x="-22" y="-11" width="44" height="22" rx="5" fill="' + (skid ? "var(--red)" : "var(--purple)") + '"/>' +
        '<text x="0" y="4" text-anchor="middle" font-size="10.5" font-weight="700" fill="#fff">CAR</text></g>' +
        arrowSVG(carX, carY, carX, carY + 52, "var(--muted)", "mg", carX + 16, carY + 48) +
        arrowSVG(carX, carY, carX + nx * 56, carY + ny * 56, "var(--purple)", "N", carX + nx * 64, carY + ny * 64) +
        (fsLen > 0 ? arrowSVG(carX, carY, fsX2, fsY2, fsMode === "down" ? "var(--amber)" : "var(--green)", "f_s", fsX2, fsY2 + (fsMode === "down" ? 15 : -8)) : "") +
        '<text x="' + fmt(rx1 + 36, 1) + '" y="' + fmt(ry1 - 6, 1) + '" font-size="11.5" font-weight="700" fill="var(--muted)">θ=' + s.th + '°</text>' +
        (skid ? '<rect x="195" y="10" width="135" height="26" rx="7" fill="var(--red-soft)"/><text x="262" y="27" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--red-ink)">SKIDDING OUTWARD!</text>' :
          fsMode === "zero" ? '<rect x="180" y="10" width="150" height="26" rx="7" fill="var(--green-soft)"/><text x="255" y="27" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--green-ink)">Optimum v₀ · f_s = 0!</text>' : "") +
        "</svg>";

      var html = "<b>Optimum v₀ = " + fmt(v0, 1) + " m/s · Safe max v<sub>max</sub> = " + fmt(vmax, 1) + " m/s</b> (R=80 m, μ<sub>s</sub>=0.30).<br>";
      if (skid) html += '<span style="color:var(--red-ink)"><b>Skids outward!</b></span> Speed exceeds v<sub>max</sub>; even max down-slope friction cannot supply mv²/R.';
      else if (fsMode === "zero") html += "<b>Zero tyre wear!</b> At v ≈ v₀ = √(Rg tan θ), N sin θ alone provides the exact centripetal force, so f<sub>s</sub> vanishes.";
      else if (fsMode === "down") html += "<b>v &gt; v₀:</b> Car tries to drift up-slope, so static friction <b>f<sub>s</sub> points down-slope</b> to help pull it inward.";
      else if (slipDown) html += "<b>Too slow (v &lt; v<sub>min</sub>):</b> Car tends to slide down-slope unless friction holds it up.";
      else html += "<b>v &lt; v₀:</b> Car tends to slide down-slope, so static friction <b>f<sub>s</sub> points up-slope</b>.";
      return { svg: svg, html: html };
    }, st);
  }

  /* =========================================================================
     2. WAVE / SHM / STANDING WAVES / CAPILLARY / BERNOULLI
     ========================================================================= */
  function labWaveSHM(el, cfg) {
    var preset = (cfg && cfg.preset) || "shm";
    if (preset === "capillary") {
      var stCap = { r: num(cfg && cfg.r, 0.6), th: num(cfg && cfg.th, 20) };
      var ctrlsCap = sliderHTML("r", "Tube radius r", 0.2, 2.0, 0.1, stCap.r, "mm") +
        sliderHTML("th", "Contact angle θ", 0, 140, 5, stCap.th, "°");
      mountShell(el, ctrlsCap, function (s) {
        var T = 0.072, rho = 1000, g = 9.8;
        var h_m = (2 * T * Math.cos(rad(s.th))) / ((s.r * 1e-3) * rho * g);
        var h_mm = h_m * 1000;
        var baseY = 128, tubeW = clamp(s.r * 22, 10, 44);
        var colY = clamp(baseY - h_mm * 1.15, 22, 178);
        var concave = s.th < 90;
        var liqColor = concave ? "var(--purple)" : "var(--muted)";
        var liqSoft = concave ? "var(--purple-soft)" : "var(--line)";
        var tx = 170 - tubeW / 2;
        var menPath = concave
          ? "M" + tx + "," + fmt(colY - 5, 1) + " Q170," + fmt(colY + 6, 1) + " " + (tx + tubeW) + "," + fmt(colY - 5, 1)
          : "M" + tx + "," + fmt(colY + 5, 1) + " Q170," + fmt(colY - 6, 1) + " " + (tx + tubeW) + "," + fmt(colY + 5, 1);
        var svg = '<svg class="lab-svg" viewBox="0 0 340 196" role="img" aria-label="Capillary rise or depression">' +
          '<rect x="75" y="128" width="190" height="56" fill="' + liqSoft + '" opacity="0.8"/>' +
          '<path d="M75,100 L75,184 L265,184 L265,100" fill="none" stroke="var(--ink)" stroke-width="2.2"/>' +
          '<rect x="' + fmt(tx, 1) + '" y="16" width="' + fmt(tubeW, 1) + '" height="156" fill="var(--card)" stroke="var(--ink)" stroke-width="2"/>' +
          '<rect x="' + fmt(tx + 1, 1) + '" y="' + fmt(colY, 1) + '" width="' + fmt(tubeW - 2, 1) + '" height="' + fmt(172 - colY, 1) + '" fill="' + liqColor + '" opacity="0.55"/>' +
          '<path d="' + menPath + '" fill="none" stroke="' + liqColor + '" stroke-width="2.4"/>' +
          '<line x1="75" y1="128" x2="265" y2="128" stroke="var(--muted)" stroke-width="1" stroke-dasharray="4 3"/>' +
          '<text x="274" y="' + fmt(colY + 4, 1) + '" font-size="11.5" font-weight="700" fill="' + liqColor + '">h = ' + fmt(h_mm, 1) + ' mm</text>' +
          "</svg>";
        var html = "<b>Height h = " + fmt(h_mm, 1) + " mm</b> (h = 2T cos θ / rρg). " +
          (concave ? "<b>Acute θ (&lt;90°):</b> Adhesion &gt; cohesion → concave meniscus → liquid <b>rises</b>; narrower tube rises higher (h ∝ 1/r)!"
            : "<b>Obtuse θ (&gt;90°):</b> Cohesion &gt; adhesion (like mercury) → convex meniscus → liquid <b>depresses</b> below the outside level!");
        return { svg: svg, html: html };
      }, stCap);
      return;
    }

    if (preset === "bernoulli") {
      var stB = { ratio: num(cfg && cfg.ratio, 0.55), v1: num(cfg && cfg.v1, 2.0) };
      var ctrlsB = sliderHTML("ratio", "Neck diameter ratio d₂/d₁", 0.35, 1.0, 0.05, stB.ratio, "") +
        sliderHTML("v1", "Inlet speed v₁", 1.0, 5.0, 0.5, stB.v1, "m/s");
      mountShell(el, ctrlsB, function (s) {
        var v2 = s.v1 / (s.ratio * s.ratio);
        var dP = 0.5 * 1000 * (v2 * v2 - s.v1 * s.v1) / 1000; // kPa
        var neckH = clamp(s.ratio * 60, 18, 60);
        var h1 = 68, h2 = clamp(68 - dP * 1.1, 8, 68);
        var topN = 135 - neckH / 2, botN = 135 + neckH / 2;
        var svg = '<svg class="lab-svg" viewBox="0 0 340 196" role="img" aria-label="Bernoulli Venturi pipe">' +
          '<path d="M20,105 L110,105 L145,' + fmt(topN, 1) + ' L195,' + fmt(topN, 1) + ' L230,105 L320,105 L320,165 L230,165 L195,' + fmt(botN, 1) + ' L145,' + fmt(botN, 1) + ' L110,165 L20,165 Z" fill="var(--purple-soft)" stroke="var(--ink)" stroke-width="2"/>' +
          '<rect x="64" y="24" width="14" height="81" fill="var(--card)" stroke="var(--ink)" stroke-width="1.5"/>' +
          '<rect x="65" y="' + fmt(105 - h1, 1) + '" width="12" height="' + fmt(h1, 1) + '" fill="var(--purple)" opacity="0.7"/>' +
          '<rect x="163" y="24" width="14" height="' + fmt(topN - 24, 1) + '" fill="var(--card)" stroke="var(--ink)" stroke-width="1.5"/>' +
          '<rect x="164" y="' + fmt(topN - h2, 1) + '" width="12" height="' + fmt(h2, 1) + '" fill="var(--amber)" opacity="0.8"/>' +
          arrowSVG(34, 135, 86, 135, "var(--purple)", "v₁=" + fmt(s.v1, 1), 60, 128) +
          arrowSVG(146, 135, 196, 135, "var(--amber)", "v₂=" + fmt(v2, 1), 170, 154) +
          '<text x="71" y="18" text-anchor="middle" font-size="11" font-weight="700" fill="var(--purple)">P₁ (high)</text>' +
          '<text x="170" y="18" text-anchor="middle" font-size="11" font-weight="700" fill="var(--amber)">P₂ (lower)</text>' +
          "</svg>";
        var html = "<b>Continuity: v₂ = " + fmt(v2, 1) + " m/s · Pressure drop ΔP = " + fmt(dP, 1) + " kPa.</b> " +
          "Narrower pipe squeezes fluid to move faster (A₁v₁ = A₂v₂), so kinetic energy rises and static pressure <b>drops</b> (P + ½ρv² = const)!";
        return { svg: svg, html: html };
      }, stB);
      return;
    }

    if (preset === "standing") {
      var stS = { n: num(cfg && cfg.n, 2), A: num(cfg && cfg.A, 32), mode: (cfg && cfg.mode) || "string" };
      var ctrlsS = segHTML("mode", "System", [{ v: "string", t: "String (both fixed)" }, { v: "closed", t: "Closed-end pipe" }], stS.mode) +
        sliderHTML("n", "Harmonic / mode n", 1, 5, 1, stS.n, "") +
        sliderHTML("A", "Amplitude A", 14, 44, 2, stS.A, "px");
      mountShell(el, ctrlsS, function (s) {
        var x0 = 28, x1 = 312, L = x1 - x0, mid = 96;
        var halfWaves = s.mode === "closed" ? (2 * s.n - 1) / 2 : s.n;
        var p1 = [], p2 = [];
        for (var i = 0; i <= 80; i++) {
          var t = i / 80, x = x0 + t * L;
          var y = s.A * Math.sin(halfWaves * Math.PI * t);
          p1.push(fmt(x, 1) + "," + fmt(mid - y, 1));
          p2.push(fmt(x, 1) + "," + fmt(mid + y, 1));
        }
        var dots = "";
        var nodes = s.mode === "closed" ? s.n : s.n + 1;
        for (var k = 0; k < nodes; k++) {
          var nx = x0 + (k / halfWaves) * L;
          dots += '<circle cx="' + fmt(nx, 1) + '" cy="' + mid + '" r="4.5" fill="var(--red)"/><text x="' + fmt(nx, 1) + '" y="' + (mid + 18) + '" text-anchor="middle" font-size="10.5" font-weight="700" fill="var(--red)">N</text>';
        }
        for (var j = 0; j < s.n; j++) {
          var ax = x0 + ((j + 0.5) / halfWaves) * L;
          dots += '<circle cx="' + fmt(ax, 1) + '" cy="' + fmt(mid - s.A, 1) + '" r="4" fill="var(--green)"/><text x="' + fmt(ax, 1) + '" y="' + fmt(mid - s.A - 8, 1) + '" text-anchor="middle" font-size="10.5" font-weight="700" fill="var(--green)">A</text>';
        }
        var svg = '<svg class="lab-svg" viewBox="0 0 340 186" role="img" aria-label="Standing wave harmonics">' +
          '<line x1="' + x0 + '" y1="' + mid + '" x2="' + x1 + '" y2="' + mid + '" stroke="var(--line)" stroke-width="1.5"/>' +
          '<line x1="' + x0 + '" y1="36" x2="' + x0 + '" y2="156" stroke="var(--ink)" stroke-width="3.5"/>' +
          (s.mode === "string" ? '<line x1="' + x1 + '" y1="36" x2="' + x1 + '" y2="156" stroke="var(--ink)" stroke-width="3.5"/>' : '<line x1="' + x1 + '" y1="36" x2="' + x1 + '" y2="156" stroke="var(--line)" stroke-width="1.5" stroke-dasharray="4 4"/>') +
          '<polyline points="' + p1.join(" ") + '" fill="none" stroke="var(--purple)" stroke-width="2.6"/>' +
          '<polyline points="' + p2.join(" ") + '" fill="none" stroke="var(--purple)" stroke-width="1.8" stroke-dasharray="5 4" opacity="0.65"/>' +
          dots + "</svg>";
        var html = s.mode === "closed"
          ? "<b>Closed pipe · " + (2 * s.n - 1) + "× fundamental (only ODD harmonics!).</b> Nodes = " + nodes + ", Antinodes = " + s.n + ". Closed end is always a Node (N), open end is an Antinode (A)."
          : "<b>Stretched string · Harmonic n = " + s.n + " (f = " + s.n + "f₁).</b> Nodes = " + nodes + ", Antinodes = " + s.n + ". Distance between adjacent nodes is λ/2.";
        return { svg: svg, html: html };
      }, stS);
      return;
    }

    var stW = { A: num(cfg && cfg.A, 40), f: num(cfg && cfg.f, 1.0), phi: num(cfg && cfg.phi, 45) };
    var ctrlsW = sliderHTML("A", "Amplitude A", 12, 56, 2, stW.A, "cm") +
      sliderHTML("f", "Frequency f", 0.5, 3.0, 0.1, stW.f, "Hz") +
      sliderHTML("phi", "Phase angle ωt + φ", 0, 360, 15, stW.phi, "°");
    mountShell(el, ctrlsW, function (s) {
      var cx = 74, cy = 96, ph = rad(s.phi);
      var px = cx + s.A * Math.cos(ph), py = cy - s.A * Math.sin(ph);
      var pts = [];
      for (var i = 0; i <= 72; i++) {
        var t = i / 72, x = 148 + t * 176;
        var y = cy - s.A * Math.sin(s.f * 2 * Math.PI * t + ph);
        pts.push(fmt(x, 1) + "," + fmt(y, 1));
      }
      var w = 2 * Math.PI * s.f;
      var xVal = s.A * Math.sin(ph);
      var vVal = w * s.A * Math.cos(ph);
      var aVal = -w * w * xVal;
      var svg = '<svg class="lab-svg" viewBox="0 0 340 192" role="img" aria-label="SHM phasor and sine wave">' +
        '<circle cx="' + cx + '" cy="' + cy + '" r="' + s.A + '" fill="none" stroke="var(--line)" stroke-width="2"/>' +
        '<line x1="' + cx + '" y1="24" x2="' + cx + '" y2="168" stroke="var(--line)" stroke-width="1"/>' +
        '<line x1="148" y1="' + cy + '" x2="328" y2="' + cy + '" stroke="var(--line)" stroke-width="1.5"/>' +
        '<line x1="' + fmt(px, 1) + '" y1="' + fmt(py, 1) + '" x2="148" y2="' + fmt(py, 1) + '" stroke="var(--amber)" stroke-width="1.5" stroke-dasharray="4 3"/>' +
        arrowSVG(cx, cy, px, py, "var(--purple)", "", 0, 0) +
        '<polyline points="' + pts.join(" ") + '" fill="none" stroke="var(--purple)" stroke-width="2.4"/>' +
        '<circle cx="148" cy="' + fmt(py, 1) + '" r="5.5" fill="var(--amber)"/>' +
        '<text x="74" y="182" text-anchor="middle" font-size="11" fill="var(--muted)">Phasor circle</text>' +
        '<text x="236" y="182" text-anchor="middle" font-size="11" fill="var(--muted)">x(t) = A sin(ωt + φ)</text>' +
        "</svg>";
      var html = "<b>x = " + fmt(xVal, 1) + " cm · v = " + fmt(vVal, 1) + " cm/s · a = " + fmt(aVal, 0) + " cm/s².</b> " +
        (Math.abs(xVal) < s.A * 0.18 ? "Near mean position (x ≈ 0): <b>speed is maximum</b>, acceleration ≈ 0!"
          : Math.abs(xVal) > s.A * 0.88 ? "Near extreme (x ≈ ±A): <b>velocity ≈ 0</b>, restoring acceleration pulls maximally back to center!"
            : "Restoring acceleration a = −ω²x always points opposite to displacement x.");
      return { svg: svg, html: html };
    }, stW);
  }

  /* =========================================================================
     3. THERMODYNAMICS P-V DIAGRAM & CARNOT ENGINE
     ========================================================================= */
  function labThermoPV(el, cfg) {
    var st = {
      mode: (cfg && cfg.preset === "carnot") ? "Carnot" : ((cfg && cfg.mode) || "Isothermal"),
      ratio: num(cfg && cfg.ratio, 2.5),
      thot: num(cfg && cfg.thot, 600),
      tcold: num(cfg && cfg.tcold, 300)
    };
    var ctrls = segHTML("mode", "Process", ["Isothermal", "Adiabatic", "Isobaric", "Carnot"], st.mode) +
      sliderHTML("ratio", "Volume ratio V₂/V₁", 1.2, 4.0, 0.1, st.ratio, "×") +
      sliderHTML("thot", "Hot temp T_H (or T₁)", 350, 900, 25, st.thot, "K") +
      sliderHTML("tcold", "Cold sink T_C (Carnot)", 200, 500, 25, st.tcold, "K");
    mountShell(el, ctrls, function (s) {
      var R = 8.314, gamma = 1.4, x0 = 56, y0 = 166, W = 250, H = 136;
      var v1 = 1.0, v2 = s.ratio;
      var toX = function (v) { return x0 + ((v - 0.8) / 3.6) * W; };
      var toY = function (p) { return y0 - clamp(p, 0, 1.15) * H; };

      var pathD = "", areaD = "", html = "";
      if (s.mode === "Carnot") {
        var Tc = Math.min(s.tcold, s.thot - 25);
        var eta = (1 - Tc / s.thot) * 100;
        var pA = 1.0, vA = 1.0, vB = clamp(v2 * 0.72, 1.3, 2.6);
        var pB = pA * vA / vB;
        var vC = clamp(vB * Math.pow(s.thot / Tc, 0.7), vB + 0.3, 4.1);
        var pC = pB * Math.pow(vB / vC, gamma);
        var vD = clamp(vA * (vC / vB), 1.1, vC - 0.25);
        var pD = pC * (vC / vD);
        var pts = [];
        for (var i = 0; i <= 16; i++) { var vv = vA + (vB - vA) * i / 16; pts.push(fmt(toX(vv), 1) + "," + fmt(toY(pA * vA / vv), 1)); }
        for (var j = 1; j <= 12; j++) { var vv2 = vB + (vC - vB) * j / 12; pts.push(fmt(toX(vv2), 1) + "," + fmt(toY(pB * Math.pow(vB / vv2, gamma)), 1)); }
        for (var k = 1; k <= 16; k++) { var vv3 = vC - (vC - vD) * k / 16; pts.push(fmt(toX(vv3), 1) + "," + fmt(toY(pC * vC / vv3), 1)); }
        for (var m = 1; m <= 12; m++) { var vv4 = vD - (vD - vA) * m / 12; pts.push(fmt(toX(vv4), 1) + "," + fmt(toY(pD * Math.pow(vD / vv4, gamma)), 1)); }
        areaD = "M" + pts.join(" L") + " Z";
        pathD = areaD;
        var wNet = R * (s.thot - Tc) * Math.log(vB / vA) / 1000;
        html = "<b>Carnot efficiency η = 1 − T<sub>C</sub>/T<sub>H</sub> = " + fmt(eta, 1) + "% · Net work W = " + fmt(wNet, 2) + " kJ/mol.</b> " +
          "Shaded loop area is net work per cycle. Lowering T<sub>C</sub> boosts efficiency more than raising T<sub>H</sub> by the same kelvins!";
      } else {
        var ptsP = [];
        for (var n = 0; n <= 32; n++) {
          var v = v1 + (v2 - v1) * n / 32;
          var p = s.mode === "Isobaric" ? 0.72 : (s.mode === "Isothermal" ? 0.92 * (v1 / v) : 0.92 * Math.pow(v1 / v, gamma));
          ptsP.push(fmt(toX(v), 1) + "," + fmt(toY(p), 1));
        }
        pathD = "M" + ptsP.join(" L");
        areaD = pathD + " L" + fmt(toX(v2), 1) + "," + y0 + " L" + fmt(toX(v1), 1) + "," + y0 + " Z";
        if (s.mode === "Isothermal") {
          var wIso = R * s.thot * Math.log(v2 / v1) / 1000;
          html = "<b>Isothermal (ΔU = 0): W = Q = " + fmt(wIso, 2) + " kJ/mol.</b> All heat absorbed turns directly into expansion work (shaded area).";
        } else if (s.mode === "Adiabatic") {
          var T2 = s.thot * Math.pow(v1 / v2, gamma - 1);
          var wAd = R * (s.thot - T2) / (gamma - 1) / 1000;
          html = "<b>Adiabatic (Q = 0): W = −ΔU = " + fmt(wAd, 2) + " kJ/mol · T drops to " + fmt(T2, 0) + " K.</b> Curve falls steeper than isothermal because gas cools as it expands!";
        } else {
          var wBar = R * s.thot * (v2 / v1 - 1) / 1000;
          var dUBar = 2.5 * wBar;
          html = "<b>Isobaric (P = const): W = " + fmt(wBar, 2) + " kJ · ΔU = " + fmt(dUBar, 2) + " kJ · Q = " + fmt(wBar + dUBar, 2) + " kJ.</b> Work is simply the rectangle P(V₂ − V₁)!";
        }
      }

      var svg = '<svg class="lab-svg" viewBox="0 0 340 194" role="img" aria-label="Thermodynamic P-V diagram">' +
        '<line x1="' + x0 + '" y1="22" x2="' + x0 + '" y2="' + y0 + '" stroke="var(--ink)" stroke-width="2"/>' +
        '<line x1="' + x0 + '" y1="' + y0 + '" x2="318" y2="' + y0 + '" stroke="var(--ink)" stroke-width="2"/>' +
        '<path d="' + areaD + '" fill="var(--purple-soft)" opacity="0.85"/>' +
        '<path d="' + pathD + '" fill="none" stroke="var(--purple)" stroke-width="2.8"/>' +
        '<text x="36" y="34" font-size="12" font-weight="700" fill="var(--ink)">P</text>' +
        '<text x="312" y="184" font-size="12" font-weight="700" fill="var(--ink)">V</text>' +
        '<text x="190" y="156" text-anchor="middle" font-size="11" font-weight="700" fill="var(--purple-ink)">Shaded = Work W = ∫P dV</text>' +
        "</svg>";
      return { svg: svg, html: html };
    }, st);
  }

  /* =========================================================================
     4. WAVE OPTICS: YDSE / BREWSTER / SINGLE-SLIT DIFFRACTION
     ========================================================================= */
  function labWaveOptics(el, cfg) {
    var preset = (cfg && cfg.preset) || "ydse";
    if (preset === "brewster") {
      var stB = { i: num(cfg && cfg.i, 56), n: num(cfg && cfg.n, 1.50) };
      var ctrlsB = sliderHTML("i", "Angle of incidence i", 10, 80, 1, stB.i, "°") +
        sliderHTML("n", "Refractive index n", 1.30, 1.80, 0.05, stB.n, "");
      mountShell(el, ctrlsB, function (s) {
        var thB = deg(Math.atan(s.n));
        var rDeg = deg(Math.asin(clamp(Math.sin(rad(s.i)) / s.n, -1, 1)));
        var between = 180 - (s.i + rDeg);
        var isBrew = Math.abs(s.i - thB) <= 1.5;
        var cx = 170, cy = 96, L = 84;
        var ix = cx - L * Math.sin(rad(s.i)), iy = cy - L * Math.cos(rad(s.i));
        var rx = cx + L * Math.sin(rad(s.i)), ry = cy - L * Math.cos(rad(s.i));
        var tx = cx + L * Math.sin(rad(rDeg)), ty = cy + L * Math.cos(rad(rDeg));
        var svg = '<svg class="lab-svg" viewBox="0 0 340 192" role="img" aria-label="Brewster polarization angle">' +
          '<rect x="16" y="96" width="308" height="84" fill="var(--purple-soft)" opacity="0.55"/>' +
          '<line x1="16" y1="96" x2="324" y2="96" stroke="var(--ink)" stroke-width="2"/>' +
          '<line x1="170" y1="14" x2="170" y2="180" stroke="var(--muted)" stroke-width="1.3" stroke-dasharray="4 4"/>' +
          arrowSVG(ix, iy, cx, cy, "var(--amber)", "Incident", ix - 6, iy + 12) +
          arrowSVG(cx, cy, rx, ry, isBrew ? "var(--green)" : "var(--purple)", isBrew ? "100% Polarized!" : "Reflected", rx - 6, ry + 12) +
          arrowSVG(cx, cy, tx, ty, "var(--purple)", "Refracted", tx + 14, ty - 6) +
          '<text x="26" y="114" font-size="11" fill="var(--muted)">Glass (n=' + fmt(s.n, 2) + ')</text>' +
          '<text x="235" y="114" font-size="11.5" font-weight="700" fill="' + (isBrew ? "var(--green-ink)" : "var(--muted)") + '">Angle = ' + fmt(between, 1) + '°</text>' +
          "</svg>";
        var html = "<b>Brewster angle θ<sub>B</sub> = tan⁻¹(n) = " + fmt(thB, 1) + "° · Reflected–Refracted angle = " + fmt(between, 1) + "°.</b> " +
          (isBrew ? "<b>Bingo!</b> At 90°, dipole vibrations in the plane of incidence cannot radiate along the reflected ray → reflected light is <b>100% plane-polarized</b>!"
            : "Slide incidence angle i to " + fmt(thB, 1) + "° until reflected & refracted rays meet at 90°.");
        return { svg: svg, html: html };
      }, stB);
      return;
    }

    if (preset === "diffraction") {
      var stD = { a: num(cfg && cfg.a, 0.25), wl: num(cfg && cfg.wl, 580) };
      var ctrlsD = sliderHTML("a", "Slit width a", 0.10, 0.60, 0.02, stD.a, "mm") +
        sliderHTML("wl", "Wavelength λ", 400, 700, 10, stD.wl, "nm");
      mountShell(el, ctrlsD, function (s) {
        var col = wlToRGB(s.wl);
        var wCen = (2 * s.wl * 1e-9 * 1.0) / (s.a * 1e-3) * 1000; // mm at D=1m
        var pts = [];
        for (var i = 0; i <= 120; i++) {
          var u = (i / 120 - 0.5) * 14; // mm on screen
          var beta = Math.PI * (s.a * 1e-3) * (u * 1e-3) / (s.wl * 1e-9);
          var I = Math.abs(beta) < 1e-4 ? 1 : Math.pow(Math.sin(beta) / beta, 2);
          pts.push(fmt(20 + (i / 120) * 300, 1) + "," + fmt(156 - I * 124, 1));
        }
        var svg = '<svg class="lab-svg" viewBox="0 0 340 182" role="img" aria-label="Single-slit diffraction intensity">' +
          '<line x1="20" y1="156" x2="320" y2="156" stroke="var(--ink)" stroke-width="1.8"/>' +
          '<polyline points="20,156 ' + pts.join(" ") + ' 320,156" fill="' + col + '" fill-opacity="0.32" stroke="' + col + '" stroke-width="2.5"/>' +
          '<text x="170" y="22" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--ink)">Central max width = ' + fmt(wCen, 2) + ' mm</text>' +
          "</svg>";
        var html = "<b>Central maximum width W = 2λD/a = " + fmt(wCen, 2) + " mm</b> (at D = 1 m). " +
          "Notice the inverse twist: <b>narrowing the slit a makes the central bright band WIDER</b>!";
        return { svg: svg, html: html };
      }, stD);
      return;
    }

    var stY = { wl: num(cfg && cfg.wl, 550), d: num(cfg && cfg.d, 0.50), D: num(cfg && cfg.D, 1.2) };
    var ctrlsY = sliderHTML("wl", "Wavelength λ", 400, 700, 10, stY.wl, "nm") +
      sliderHTML("d", "Slit separation d", 0.20, 1.20, 0.05, stY.d, "mm") +
      sliderHTML("D", "Screen distance D", 0.5, 2.0, 0.1, stY.D, "m");
    mountShell(el, ctrlsY, function (s) {
      var col = wlToRGB(s.wl);
      var beta = (s.wl * 1e-9 * s.D) / (s.d * 1e-3) * 1000; // mm
      var bars = "";
      var nSamples = 64;
      for (var i = 0; i < nSamples; i++) {
        var yMM = (i / (nSamples - 1) - 0.5) * 10; // -5..+5 mm
        var inten = Math.pow(Math.cos(Math.PI * yMM / beta), 2);
        var sy = 16 + (i / nSamples) * 156;
        bars += '<rect x="248" y="' + fmt(sy, 1) + '" width="56" height="3" fill="' + col + '" opacity="' + fmt(inten, 2) + '"/>';
      }
      var gap = clamp(s.d * 24, 6, 30);
      var svg = '<svg class="lab-svg" viewBox="0 0 340 188" role="img" aria-label="Young double-slit experiment">' +
        '<rect x="76" y="16" width="8" height="' + fmt(78 - gap / 2, 1) + '" fill="var(--ink)"/>' +
        '<rect x="76" y="' + fmt(94 - gap / 2 + 4, 1) + '" width="8" height="' + fmt(gap - 8, 1) + '" fill="var(--ink)"/>' +
        '<rect x="76" y="' + fmt(94 + gap / 2 + 4, 1) + '" width="8" height="' + fmt(78 - gap / 2, 1) + '" fill="var(--ink)"/>' +
        '<line x1="84" y1="' + fmt(94 - gap / 2, 1) + '" x2="246" y2="94" stroke="' + col + '" stroke-width="1.6" stroke-dasharray="4 3"/>' +
        '<line x1="84" y1="' + fmt(94 + gap / 2, 1) + '" x2="246" y2="94" stroke="' + col + '" stroke-width="1.6" stroke-dasharray="4 3"/>' +
        '<rect x="246" y="16" width="60" height="156" fill="#111" rx="4"/>' + bars +
        '<text x="80" y="182" text-anchor="middle" font-size="11" fill="var(--muted)">Slits (d)</text>' +
        '<text x="276" y="182" text-anchor="middle" font-size="11" fill="var(--muted)">Fringes</text>' +
        "</svg>";
      var html = "<b>Fringe width β = λD/d = " + fmt(beta, 2) + " mm.</b> " +
        "Red light (larger λ) gives wider fringes than violet; bringing slits closer (smaller d) spreads the fringes apart!";
      return { svg: svg, html: html };
    }, stY);
  }

  /* =========================================================================
     5. CIRCUITS & ELECTROMAGNETISM: CAPACITOR / WHEATSTONE / LORENTZ / AC RLC
     ========================================================================= */
  function labCircuitEM(el, cfg) {
    var preset = (cfg && cfg.preset) || "capacitor";
    if (preset === "wheatstone") {
      var stW = { r4: num(cfg && cfg.r4, 60) };
      var ctrlsW = sliderHTML("r4", "Variable resistor R₄ (R₁=20Ω, R₂=40Ω, R₃=30Ω)", 10, 100, 2, stW.r4, "Ω");
      mountShell(el, ctrlsW, function (s) {
        var r1 = 20, r2 = 40, r3 = 30, r4 = s.r4;
        var diff = (r1 * r4 - r2 * r3) / 1000;
        var bal = Math.abs(r1 * r4 - r2 * r3) < 1;
        var ang = clamp(diff * 28, -42, 42);
        var nx = 170 + 18 * Math.sin(rad(ang)), ny = 96 - 18 * Math.cos(rad(ang));
        var svg = '<svg class="lab-svg" viewBox="0 0 340 192" role="img" aria-label="Wheatstone bridge">' +
          '<polygon points="170,22 276,96 170,170 64,96" fill="none" stroke="var(--ink)" stroke-width="2.2"/>' +
          '<line x1="170" y1="22" x2="170" y2="170" stroke="' + (bal ? "var(--green)" : "var(--amber)") + '" stroke-width="2"/>' +
          '<circle cx="170" cy="96" r="24" fill="var(--card)" stroke="' + (bal ? "var(--green)" : "var(--ink)") + '" stroke-width="2.4"/>' +
          '<line x1="170" y1="96" x2="' + fmt(nx, 1) + '" y2="' + fmt(ny, 1) + '" stroke="' + (bal ? "var(--green)" : "var(--red)") + '" stroke-width="2.6" stroke-linecap="round"/>' +
          '<text x="104" y="54" font-size="11.5" font-weight="700" fill="var(--ink)">R₁=20Ω</text>' +
          '<text x="220" y="54" font-size="11.5" font-weight="700" fill="var(--ink)">R₂=40Ω</text>' +
          '<text x="104" y="148" font-size="11.5" font-weight="700" fill="var(--ink)">R₃=30Ω</text>' +
          '<text x="218" y="148" font-size="11.5" font-weight="700" fill="var(--purple)">R₄=' + r4 + 'Ω</text>' +
          '<text x="170" y="114" text-anchor="middle" font-size="10.5" font-weight="700" fill="' + (bal ? "var(--green-ink)" : "var(--muted)") + '">' + (bal ? "I_g = 0" : "G") + "</text>" +
          "</svg>";
        var html = "<b>R₁/R₂ = " + fmt(r1 / r2, 2) + " · R₃/R₄ = " + fmt(r3 / r4, 2) + ".</b> " +
          (bal ? '<span style="color:var(--green-ink)"><b>BALANCED!</b></span> Both midpoints are at equal potential, so galvanometer current I<sub>g</sub> = 0.'
            : "Bridge is unbalanced — slide R₄ to <b>60 Ω</b> so R₁/R₂ = R₃/R₄ and the needle zeros out!");
        return { svg: svg, html: html };
      }, stW);
      return;
    }

    if (preset === "lorentz") {
      var stL = { B: num(cfg && cfg.B, 0.8), v: num(cfg && cfg.v, 5.0) };
      var ctrlsL = sliderHTML("B", "Magnetic field B (into page)", 0.2, 2.0, 0.1, stL.B, "T") +
        sliderHTML("v", "Proton speed v", 1.0, 10.0, 0.5, stL.v, "×10⁶ m/s");
      mountShell(el, ctrlsL, function (s) {
        var r_cm = (1.67e-27 * s.v * 1e6) / (1.6e-19 * s.B) * 100;
        var freq = (1.6e-19 * s.B) / (2 * Math.PI * 1.67e-27) / 1e6; // MHz
        var rPx = clamp(r_cm * 3.8, 18, 74);
        var grid = "";
        for (var gx = 36; gx <= 304; gx += 44) {
          for (var gy = 26; gy <= 166; gy += 44) {
            grid += '<text x="' + gx + '" y="' + gy + '" font-size="12" fill="var(--line)" text-anchor="middle">×</text>';
          }
        }
        var svg = '<svg class="lab-svg" viewBox="0 0 340 186" role="img" aria-label="Cyclotron circular path in B field">' +
          grid +
          '<circle cx="170" cy="94" r="' + fmt(rPx, 1) + '" fill="none" stroke="var(--purple)" stroke-width="2.6" stroke-dasharray="6 3"/>' +
          '<circle cx="170" cy="' + fmt(94 - rPx, 1) + '" r="7" fill="var(--purple)"/>' +
          arrowSVG(170, 94 - rPx, 170 + 34, 94 - rPx, "var(--green)", "v", 210, 94 - rPx + 4) +
          arrowSVG(170, 94 - rPx, 170, 94 - rPx + 30, "var(--amber)", "F=qvB", 196, 94 - rPx + 24) +
          "</svg>";
        var html = "<b>Orbit radius r = mv/(qB) = " + fmt(r_cm, 1) + " cm · Cyclotron freq f = " + fmt(freq, 1) + " MHz.</b> " +
          "Magnetic force is always perpendicular to v (does zero work!). Notice f depends ONLY on B, never on speed v!";
        return { svg: svg, html: html };
      }, stL);
      return;
    }

    if (preset === "ac_rlc") {
      var stA = { f: num(cfg && cfg.f, 100), R: num(cfg && cfg.R, 25) };
      var ctrlsA = sliderHTML("f", "AC frequency f", 20, 200, 5, stA.f, "Hz") +
        sliderHTML("R", "Resistance R", 10, 80, 5, stA.R, "Ω");
      mountShell(el, ctrlsA, function (s) {
        var L = 0.10, C = 25e-6, V = 220;
        var fr = 1 / (2 * Math.PI * Math.sqrt(L * C));
        var XL = 2 * Math.PI * s.f * L, XC = 1 / (2 * Math.PI * s.f * C);
        var Z = Math.sqrt(s.R * s.R + (XL - XC) * (XL - XC));
        var I = V / Z, Imax = V / s.R;
        var pts = [];
        for (var ff = 20; ff <= 200; ff += 4) {
          var xl = 2 * Math.PI * ff * L, xc = 1 / (2 * Math.PI * ff * C);
          var zz = Math.sqrt(s.R * s.R + (xl - xc) * (xl - xc));
          var ii = V / zz;
          var px = 42 + ((ff - 20) / 180) * 270;
          var py = 158 - clamp((ii / 22) * 126, 2, 126);
          pts.push(fmt(px, 1) + "," + fmt(py, 1));
        }
        var curX = 42 + ((s.f - 20) / 180) * 270;
        var curY = 158 - clamp((I / 22) * 126, 2, 126);
        var frX = 42 + ((fr - 20) / 180) * 270;
        var atRes = Math.abs(s.f - fr) <= 6;
        var svg = '<svg class="lab-svg" viewBox="0 0 340 184" role="img" aria-label="Series LCR resonance curve">' +
          '<line x1="42" y1="22" x2="42" y2="158" stroke="var(--ink)" stroke-width="1.8"/>' +
          '<line x1="42" y1="158" x2="318" y2="158" stroke="var(--ink)" stroke-width="1.8"/>' +
          '<line x1="' + fmt(frX, 1) + '" y1="24" x2="' + fmt(frX, 1) + '" y2="158" stroke="var(--green)" stroke-width="1.4" stroke-dasharray="4 3"/>' +
          '<polyline points="' + pts.join(" ") + '" fill="none" stroke="var(--purple)" stroke-width="2.5"/>' +
          '<circle cx="' + fmt(curX, 1) + '" cy="' + fmt(curY, 1) + '" r="6" fill="' + (atRes ? "var(--green)" : "var(--amber)") + '"/>' +
          '<text x="' + fmt(frX, 1) + '" y="18" text-anchor="middle" font-size="11" font-weight="700" fill="var(--green-ink)">f_r ≈ ' + fmt(fr, 0) + ' Hz</text>' +
          '<text x="24" y="34" font-size="11" font-weight="700" fill="var(--ink)">I</text>' +
          '<text x="312" y="174" font-size="11" font-weight="700" fill="var(--ink)">f (Hz)</text>' +
          "</svg>";
        var html = "<b>X<sub>L</sub> = " + fmt(XL, 1) + " Ω · X<sub>C</sub> = " + fmt(XC, 1) + " Ω · Z = " + fmt(Z, 1) + " Ω · I = " + fmt(I, 2) + " A.</b> " +
          (atRes ? '<span style="color:var(--green-ink)"><b>RESONANCE!</b></span> X<sub>L</sub> = X<sub>C</sub>, impedance drops to minimum Z = R, and current peaks at ' + fmt(Imax, 1) + " A!"
            : (XL > XC ? "Inductive (X<sub>L</sub> &gt; X<sub>C</sub>): current lags voltage." : "Capacitive (X<sub>C</sub> &gt; X<sub>L</sub>): current leads voltage."));
        return { svg: svg, html: html };
      }, stA);
      return;
    }

    var stC = { A: num(cfg && cfg.A, 50), d: num(cfg && cfg.d, 3), k: num(cfg && cfg.k, 1) };
    var ctrlsC = sliderHTML("A", "Plate area A", 10, 100, 5, stC.A, "cm²") +
      sliderHTML("d", "Plate gap d", 1, 10, 0.5, stC.d, "mm") +
      sliderHTML("k", "Dielectric constant k", 1, 8, 0.5, stC.k, "");
    mountShell(el, ctrlsC, function (s) {
      var eps0 = 8.854e-12;
      var C_pF = s.k * eps0 * (s.A * 1e-4) / (s.d * 1e-3) * 1e12;
      var U_nJ = 0.5 * C_pF * 1e-12 * 100 * 100 * 1e9;
      var ph = clamp(44 + s.A * 0.85, 50, 130);
      var gap = clamp(18 + s.d * 9, 26, 110);
      var xL = 170 - gap / 2, xR = 170 + gap / 2, yT = 92 - ph / 2;
      var svg = '<svg class="lab-svg" viewBox="0 0 340 184" role="img" aria-label="Parallel plate capacitor">' +
        (s.k > 1 ? '<rect x="' + fmt(xL + 8, 1) + '" y="' + fmt(yT + 4, 1) + '" width="' + fmt(gap - 16, 1) + '" height="' + fmt(ph - 8, 1) + '" rx="4" fill="var(--amber-soft)" stroke="var(--amber)" stroke-width="1.5"/>' : "") +
        '<rect x="' + fmt(xL - 8, 1) + '" y="' + fmt(yT, 1) + '" width="8" height="' + fmt(ph, 1) + '" rx="2" fill="var(--purple)"/>' +
        '<rect x="' + fmt(xR, 1) + '" y="' + fmt(yT, 1) + '" width="8" height="' + fmt(ph, 1) + '" rx="2" fill="var(--ink)"/>' +
        '<text x="' + fmt(xL - 18, 1) + '" y="96" font-size="13" font-weight="800" fill="var(--purple)">+</text>' +
        '<text x="' + fmt(xR + 16, 1) + '" y="96" font-size="13" font-weight="800" fill="var(--ink)">−</text>' +
        (s.k > 1 ? '<text x="170" y="96" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--amber-ink)">k=' + fmt(s.k, 1) + '</text>' : "") +
        "</svg>";
      var html = "<b>Capacitance C = kε₀A/d = " + fmt(C_pF, 1) + " pF · Energy at 100 V = " + fmt(U_nJ, 1) + " nJ.</b> " +
        "Inserting a dielectric (k &gt; 1) reduces internal electric field by k, letting plates hold k× more charge at the same voltage!";
      return { svg: svg, html: html };
    }, stC);
  }

  /* =========================================================================
     6. QUANTUM & LOGIC GATES: PHOTOELECTRIC / BOHR / DECAY / GATES
     ========================================================================= */
  function labQuantumLogic(el, cfg) {
    var preset = (cfg && cfg.preset) || "photoelectric";
    if (preset === "bohr") {
      var stB = { ni: num(cfg && cfg.ni, 3), nf: num(cfg && cfg.nf, 2) };
      var ctrlsB = sliderHTML("ni", "Initial orbit n_i", 2, 6, 1, stB.ni, "") +
        sliderHTML("nf", "Final orbit n_f", 1, 5, 1, stB.nf, "");
      mountShell(el, ctrlsB, function (s) {
        var ni = Math.max(s.ni, s.nf + 1), nf = Math.min(s.nf, ni - 1);
        var dE = 13.6 * (1 / (nf * nf) - 1 / (ni * ni));
        var wl = 1240 / dE;
        var series = ["", "Lyman (UV)", "Balmer (Visible)", "Paschen (IR)", "Brackett (IR)", "Pfund (IR)"][nf] || "IR";
        var col = (wl >= 380 && wl <= 740) ? wlToRGB(wl) : (wl < 380 ? "var(--purple)" : "var(--red)");
        var rings = "";
        for (var n = 1; n <= 6; n++) {
          var rr = 14 + n * 12;
          var hi = (n === ni || n === nf);
          rings += '<circle cx="115" cy="96" r="' + rr + '" fill="none" stroke="' + (hi ? "var(--purple)" : "var(--line)") + '" stroke-width="' + (hi ? 2.2 : 1.2) + '"/>';
        }
        var r1 = 14 + ni * 12, r2 = 14 + nf * 12;
        var svg = '<svg class="lab-svg" viewBox="0 0 340 192" role="img" aria-label="Bohr hydrogen transition">' +
          rings + '<circle cx="115" cy="96" r="5" fill="var(--amber)"/>' +
          arrowSVG(115 + r1, 96, 115 + r2, 96, col, "n" + ni + "→n" + nf, 115 + (r1 + r2) / 2, 82) +
          arrowSVG(218, 96, 316, 96, col, "λ ≈ " + fmt(wl, 0) + " nm", 268, 84) +
          '<text x="268" y="122" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--ink)">' + esc(series) + "</text>" +
          "</svg>";
        var html = "<b>Jump n = " + ni + " → " + nf + " (" + series + "): ΔE = " + fmt(dE, 2) + " eV · λ = " + fmt(wl, 0) + " nm.</b> " +
          "Electron drops to a lower orbit and emits one photon of exact energy hν = E<sub>i</sub> − E<sub>f</sub>.";
        return { svg: svg, html: html };
      }, stB);
      return;
    }

    if (preset === "decay") {
      var stD = { n: num(cfg && cfg.n, 1.5) };
      var ctrlsD = sliderHTML("n", "Half-lives elapsed (t / T½)", 0, 5.0, 0.25, stD.n, "T½");
      mountShell(el, ctrlsD, function (s) {
        var frac = Math.pow(0.5, s.n), pct = frac * 100;
        var pts = [];
        for (var i = 0; i <= 50; i++) {
          var t = i / 10;
          pts.push(fmt(32 + (t / 5) * 165, 1) + "," + fmt(156 - Math.pow(0.5, t) * 126, 1));
        }
        var cx = 32 + (s.n / 5) * 165, cy = 156 - frac * 126;
        var liveN = Math.round(20 * frac), atoms = "";
        for (var a = 0; a < 20; a++) {
          var ax = 224 + (a % 5) * 22, ay = 46 + Math.floor(a / 5) * 26;
          atoms += '<circle cx="' + ax + '" cy="' + ay + '" r="7.5" fill="' + (a < liveN ? "var(--purple)" : "var(--line)") + '"/>';
        }
        var svg = '<svg class="lab-svg" viewBox="0 0 340 182" role="img" aria-label="Radioactive decay curve">' +
          '<line x1="32" y1="24" x2="32" y2="156" stroke="var(--ink)" stroke-width="1.8"/>' +
          '<line x1="32" y1="156" x2="202" y2="156" stroke="var(--ink)" stroke-width="1.8"/>' +
          '<polyline points="' + pts.join(" ") + '" fill="none" stroke="var(--purple)" stroke-width="2.5"/>' +
          '<circle cx="' + fmt(cx, 1) + '" cy="' + fmt(cy, 1) + '" r="5.5" fill="var(--amber)"/>' +
          atoms +
          '<text x="268" y="158" text-anchor="middle" font-size="11" fill="var(--muted)">' + liveN + '/20 undecayed</text>' +
          "</svg>";
        var html = "<b>Remaining N/N₀ = (½)<sup>" + fmt(s.n, 2) + "</sup> = " + fmt(pct, 1) + "% · Decayed = " + fmt(100 - pct, 1) + "%.</b> " +
          "Each half-life T½ cuts the remaining radioactive nuclei in half — it approaches zero exponentially without ever hitting zero in finite steps!";
        return { svg: svg, html: html };
      }, stD);
      return;
    }

    if (preset === "gates") {
      var stG = { A: "1", B: "0", gate: (cfg && cfg.gate) || "NAND" };
      var ctrlsG = segHTML("gate", "Gate", ["AND", "OR", "NAND", "NOR", "XOR"], stG.gate) +
        segHTML("A", "Input A", [{ v: "0", t: "A = 0" }, { v: "1", t: "A = 1" }], stG.A) +
        segHTML("B", "Input B", [{ v: "0", t: "B = 0" }, { v: "1", t: "B = 1" }], stG.B);
      mountShell(el, ctrlsG, function (s) {
        var a = s.A === "1" ? 1 : 0, b = s.B === "1" ? 1 : 0, y = 0;
        if (s.gate === "AND") y = a & b;
        else if (s.gate === "OR") y = a | b;
        else if (s.gate === "NAND") y = (a & b) ? 0 : 1;
        else if (s.gate === "NOR") y = (a | b) ? 0 : 1;
        else y = a ^ b;
        var cA = a ? "var(--green)" : "var(--muted)", cB = b ? "var(--green)" : "var(--muted)", cY = y ? "var(--green)" : "var(--muted)";
        var hasBub = s.gate === "NAND" || s.gate === "NOR";
        var svg = '<svg class="lab-svg" viewBox="0 0 340 156" role="img" aria-label="Logic gate simulator">' +
          '<line x1="36" y1="54" x2="122" y2="54" stroke="' + cA + '" stroke-width="3.5"/>' +
          '<line x1="36" y1="102" x2="122" y2="102" stroke="' + cB + '" stroke-width="3.5"/>' +
          '<line x1="' + (hasBub ? 204 : 194) + '" y1="78" x2="262" y2="78" stroke="' + cY + '" stroke-width="3.5"/>' +
          '<rect x="122" y="36" width="72" height="84" rx="14" fill="var(--card)" stroke="var(--ink)" stroke-width="2.5"/>' +
          (hasBub ? '<circle cx="199" cy="78" r="6" fill="var(--card)" stroke="var(--ink)" stroke-width="2.5"/>' : "") +
          '<text x="158" y="83" text-anchor="middle" font-size="14" font-weight="800" fill="var(--ink)">' + esc(s.gate) + "</text>" +
          '<text x="26" y="59" text-anchor="middle" font-size="13" font-weight="800" fill="' + cA + '">' + a + "</text>" +
          '<text x="26" y="107" text-anchor="middle" font-size="13" font-weight="800" fill="' + cB + '">' + b + "</text>" +
          '<circle cx="286" cy="78" r="22" fill="' + (y ? "var(--green-soft)" : "var(--bg)") + '" stroke="' + cY + '" stroke-width="3"/>' +
          '<text x="286" y="83" text-anchor="middle" font-size="15" font-weight="800" fill="' + (y ? "var(--green-ink)" : "var(--muted)") + '">Y=' + y + "</text>" +
          "</svg>";
        var notes = {
          AND: "Output is 1 ONLY when both A and B are 1.",
          OR: "Output is 1 if AT LEAST ONE input is 1.",
          NAND: "Universal gate! Opposite of AND — output is 0 only when both inputs are 1.",
          NOR: "Universal gate! Opposite of OR — output is 1 only when both inputs are 0.",
          XOR: "Exclusive OR — output is 1 when inputs are DIFFERENT."
        };
        return { svg: svg, html: "<b>" + esc(s.gate) + "(" + a + ", " + b + ") = " + y + ".</b> " + notes[s.gate] };
      }, stG);
      return;
    }

    var stP = { freq: num(cfg && cfg.freq, 9.0), phi: num(cfg && cfg.phi, 2.3) };
    var ctrlsP = sliderHTML("freq", "Light frequency ν", 3.0, 15.0, 0.5, stP.freq, "×10¹⁴ Hz") +
      sliderHTML("phi", "Work function φ₀", 1.5, 5.0, 0.1, stP.phi, "eV");
    mountShell(el, ctrlsP, function (s) {
      var E = 4.136e-15 * s.freq * 1e14; // eV
      var ke = Math.max(0, E - s.phi);
      var eject = E > s.phi;
      var wl = 3e8 / (s.freq * 1e14) * 1e9;
      var col = (wl >= 380 && wl <= 720) ? wlToRGB(wl) : (wl < 380 ? "var(--purple)" : "var(--red)");
      var electrons = "";
      if (eject) {
        var len = clamp(24 + ke * 24, 28, 95);
        for (var k = 0; k < 3; k++) {
          var ey = 56 + k * 34;
          electrons += arrowSVG(164, ey, 164 + len, ey, "var(--green)", k === 1 ? "e⁻" : "", 164 + len + 12, ey + 4);
        }
      }
      var svg = '<svg class="lab-svg" viewBox="0 0 340 176" role="img" aria-label="Photoelectric effect">' +
        '<rect x="132" y="24" width="24" height="128" rx="4" fill="var(--muted)" opacity="0.75"/>' +
        '<text x="144" y="168" text-anchor="middle" font-size="11" fill="var(--muted)">Metal (φ₀)</text>' +
        arrowSVG(42, 42, 128, 72, col, "hν=" + fmt(E, 2) + " eV", 74, 38) +
        arrowSVG(42, 82, 128, 112, col, "", 0, 0) +
        electrons +
        (!eject ? '<rect x="176" y="72" width="150" height="32" rx="8" fill="var(--red-soft)"/><text x="251" y="92" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--red-ink)">No electrons (hν &lt; φ₀)</text>' : "") +
        "</svg>";
      var html = "<b>Photon energy hν = " + fmt(E, 2) + " eV · KE<sub>max</sub> = " + fmt(ke, 2) + " eV · Stopping V₀ = " + fmt(ke, 2) + " V.</b> " +
        (eject ? "Each photon exceeds φ₀, so electrons escape immediately with KE<sub>max</sub> = hν − φ₀!"
          : "Below threshold frequency ν₀! Even blindingly bright light cannot eject a single electron unless hν &gt; φ₀.");
      return { svg: svg, html: html };
    }, stP);
  }

  /* =========================================================================
     7. CHEMISTRY: SOLID STATE LATTICE / COLLIGATIVE / pH BUFFER
     ========================================================================= */
  function labChemSolidSol(el, cfg) {
    var preset = (cfg && cfg.preset) || "lattice";
    if (preset === "colligative") {
      var stC = { m: num(cfg && cfg.m, 1.0), i: num(cfg && cfg.i, 2) };
      var ctrlsC = sliderHTML("m", "Molality m", 0.2, 3.0, 0.1, stC.m, "mol/kg") +
        sliderHTML("i", "van't Hoff factor i (1=urea, 2=NaCl, 3=CaCl₂)", 1, 4, 1, stC.i, "");
      mountShell(el, ctrlsC, function (s) {
        var dTb = s.i * 0.52 * s.m, dTf = s.i * 1.86 * s.m;
        var pi = s.i * s.m * 0.0821 * 298;
        var yBoilPure = 48, yFreezPure = 134;
        var yBoilSol = clamp(yBoilPure - dTb * 4.5, 16, 48);
        var yFreezSol = clamp(yFreezPure + dTf * 1.9, 134, 174);
        var svg = '<svg class="lab-svg" viewBox="0 0 340 192" role="img" aria-label="Boiling elevation and freezing depression">' +
          '<rect x="86" y="' + yBoilPure + '" width="26" height="' + (yFreezPure - yBoilPure) + '" rx="6" fill="var(--purple-soft)" stroke="var(--purple)" stroke-width="2"/>' +
          '<rect x="218" y="' + fmt(yBoilSol, 1) + '" width="26" height="' + fmt(yFreezSol - yBoilSol, 1) + '" rx="6" fill="var(--green-soft)" stroke="var(--green)" stroke-width="2"/>' +
          '<text x="99" y="38" text-anchor="middle" font-size="11" font-weight="700" fill="var(--purple-ink)">100.0°C</text>' +
          '<text x="99" y="152" text-anchor="middle" font-size="11" font-weight="700" fill="var(--purple-ink)">0.0°C</text>' +
          '<text x="99" y="182" text-anchor="middle" font-size="11" fill="var(--muted)">Pure Water</text>' +
          '<text x="231" y="' + fmt(yBoilSol - 6, 1) + '" text-anchor="middle" font-size="11" font-weight="700" fill="var(--green-ink)">' + fmt(100 + dTb, 2) + '°C</text>' +
          '<text x="231" y="' + fmt(yFreezSol + 13, 1) + '" text-anchor="middle" font-size="11" font-weight="700" fill="var(--green-ink)">−' + fmt(dTf, 2) + '°C</text>' +
          '<text x="231" y="188" text-anchor="middle" font-size="11" fill="var(--muted)">Solution</text>' +
          "</svg>";
        var html = "<b>ΔT<sub>b</sub> = +" + fmt(dTb, 2) + " K · ΔT<sub>f</sub> = −" + fmt(dTf, 2) + " K · Osmotic π ≈ " + fmt(pi, 1) + " atm.</b> " +
          "Adding solute particles lowers vapour pressure, stretching the liquid range at BOTH ends (higher BP, lower FP)!";
        return { svg: svg, html: html };
      }, stC);
      return;
    }

    if (preset === "ph") {
      var stP = { ratio: num(cfg && cfg.ratio, 1.0), pka: num(cfg && cfg.pka, 4.75) };
      var ctrlsP = sliderHTML("ratio", "Buffer ratio [Salt] / [Acid]", 0.1, 10.0, 0.1, stP.ratio, "") +
        sliderHTML("pka", "Acid pK_a", 3.0, 9.0, 0.25, stP.pka, "");
      mountShell(el, ctrlsP, function (s) {
        var ph = clamp(s.pka + Math.log(s.ratio) / Math.LN10, 0, 14);
        var px = 22 + (ph / 14) * 296;
        var bLeft = 22 + (clamp(s.pka - 1, 0, 14) / 14) * 296;
        var bRight = 22 + (clamp(s.pka + 1, 0, 14) / 14) * 296;
        var svg = '<svg class="lab-svg" viewBox="0 0 340 132" role="img" aria-label="pH scale and Henderson-Hasselbalch buffer">' +
          '<rect x="' + fmt(bLeft, 1) + '" y="30" width="' + fmt(bRight - bLeft, 1) + '" height="48" rx="6" fill="var(--green-soft)"/>' +
          '<rect x="22" y="46" width="296" height="18" rx="9" fill="var(--line)"/>' +
          '<rect x="22" y="46" width="128" height="18" rx="9" fill="var(--red)" opacity="0.45"/>' +
          '<rect x="190" y="46" width="128" height="18" rx="9" fill="var(--purple)" opacity="0.45"/>' +
          '<line x1="' + fmt(px, 1) + '" y1="26" x2="' + fmt(px, 1) + '" y2="82" stroke="var(--ink)" stroke-width="3"/>' +
          '<circle cx="' + fmt(px, 1) + '" cy="55" r="7" fill="var(--amber)"/>' +
          '<text x="22" y="100" font-size="11" fill="var(--muted)">0 (Acidic)</text>' +
          '<text x="170" y="100" text-anchor="middle" font-size="11" fill="var(--muted)">7 (Neutral)</text>' +
          '<text x="318" y="100" text-anchor="end" font-size="11" fill="var(--muted)">14 (Basic)</text>' +
          '<text x="' + fmt(px, 1) + '" y="20" text-anchor="middle" font-size="12" font-weight="800" fill="var(--ink)">pH = ' + fmt(ph, 2) + '</text>' +
          "</svg>";
        var html = "<b>pH = pK<sub>a</sub> + log([Salt]/[Acid]) = " + fmt(ph, 2) + ".</b> " +
          (Math.abs(s.ratio - 1) < 0.05 ? "<b>Maximum buffer capacity!</b> When [Salt] = [Acid], log(1) = 0 so pH = pK<sub>a</sub>."
            : "Effective buffer zone (green) spans pK<sub>a</sub> ± 1 (ratio 0.1 to 10).");
        return { svg: svg, html: html };
      }, stP);
      return;
    }

    var stL = { lat: (cfg && cfg.lat) || "FCC" };
    var ctrlsL = segHTML("lat", "Unit cell", ["SCC", "BCC", "FCC"], stL.lat);
    mountShell(el, ctrlsL, function (s) {
      var info = {
        SCC: { Z: 1, cn: 6, rel: "a = 2r", pack: "52.4%", voidp: "47.6%" },
        BCC: { Z: 2, cn: 8, rel: "a = 4r/√3", pack: "68.0%", voidp: "32.0%" },
        FCC: { Z: 4, cn: 12, rel: "a = 2√2 r", pack: "74.0%", voidp: "26.0%" }
      }[s.lat];
      var c = [[110, 56], [200, 56], [200, 146], [110, 146], [146, 26], [236, 26], [236, 116], [146, 116]];
      var edges = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
      var lines = edges.map(function (e) {
        return '<line x1="' + c[e[0]][0] + '" y1="' + c[e[0]][1] + '" x2="' + c[e[1]][0] + '" y2="' + c[e[1]][1] + '" stroke="var(--muted)" stroke-width="1.6"/>';
      }).join("");
      var atoms = c.map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="8" fill="var(--purple)"/>'; }).join("");
      if (s.lat === "BCC") {
        atoms += '<circle cx="173" cy="86" r="10" fill="var(--amber)" stroke="var(--card)" stroke-width="2"/>';
      } else if (s.lat === "FCC") {
        var faces = [[155, 101], [191, 71], [173, 41], [173, 131], [128, 86], [218, 86]];
        atoms += faces.map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="8.5" fill="var(--green)" stroke="var(--card)" stroke-width="1.5"/>'; }).join("");
      }
      var svg = '<svg class="lab-svg" viewBox="0 0 340 176" role="img" aria-label="Cubic unit cell lattice">' + lines + atoms + "</svg>";
      var html = "<b>" + s.lat + ": Atoms/cell Z = " + info.Z + " · Coord. No. = " + info.cn + " · Packing = " + info.pack + "</b> (Voids: " + info.voidp + ", " + info.rel + "). " +
        (s.lat === "FCC" ? "8 corners (×1/8) + 6 faces (×1/2) = 4 atoms — tightest cubic packing!"
          : s.lat === "BCC" ? "8 corners (×1/8) + 1 body centre = 2 atoms."
            : "8 corners (×1/8) = 1 atom — nearly half the cube is empty void space!");
      return { svg: svg, html: html };
    }, stL);
  }

  /* =========================================================================
     8. CHEM THERMO / ELECTROCHEM / KINETICS: GIBBS / DANIELL / ARRHENIUS
     ========================================================================= */
  function labChemThermoEchem(el, cfg) {
    var preset = (cfg && cfg.preset) || "gibbs";
    if (preset === "daniell") {
      var stD = { zn: num(cfg && cfg.zn, 0.1), cu: num(cfg && cfg.cu, 1.0) };
      var ctrlsD = sliderHTML("zn", "[Zn²⁺] anode conc.", 0.01, 2.0, 0.05, stD.zn, "M") +
        sliderHTML("cu", "[Cu²⁺] cathode conc.", 0.01, 2.0, 0.05, stD.cu, "M");
      mountShell(el, ctrlsD, function (s) {
        var Q = s.zn / s.cu;
        var E = 1.10 - (0.0592 / 2) * (Math.log(Q) / Math.LN10);
        var svg = '<svg class="lab-svg" viewBox="0 0 340 176" role="img" aria-label="Daniell electrochemical cell">' +
          '<rect x="34" y="74" width="94" height="82" rx="6" fill="var(--purple-soft)" stroke="var(--ink)" stroke-width="2"/>' +
          '<rect x="212" y="74" width="94" height="82" rx="6" fill="var(--green-soft)" stroke="var(--ink)" stroke-width="2"/>' +
          '<rect x="58" y="54" width="16" height="86" fill="var(--muted)"/>' +
          '<rect x="266" y="54" width="16" height="86" fill="var(--amber)"/>' +
          '<path d="M108,108 L108,58 L232,58 L232,108" fill="none" stroke="var(--line)" stroke-width="10" stroke-linecap="round"/>' +
          '<path d="M66,54 L66,24 L274,24 L274,54" fill="none" stroke="var(--ink)" stroke-width="2"/>' +
          '<circle cx="170" cy="24" r="18" fill="var(--card)" stroke="var(--purple)" stroke-width="2.2"/>' +
          '<text x="170" y="28" text-anchor="middle" font-size="11" font-weight="800" fill="var(--purple-ink)">' + fmt(E, 2) + 'V</text>' +
          arrowSVG(96, 16, 144, 16, "var(--green)", "e⁻", 120, 11) +
          '<text x="81" y="146" text-anchor="middle" font-size="11" font-weight="700" fill="var(--ink)">Zn (−) Anode</text>' +
          '<text x="259" y="146" text-anchor="middle" font-size="11" font-weight="700" fill="var(--ink)">Cu (+) Cathode</text>' +
          "</svg>";
        var html = "<b>Nernst E<sub>cell</sub> = 1.10 − 0.0296 log([Zn²⁺]/[Cu²⁺]) = " + fmt(E, 3) + " V.</b> " +
          "Raising reactant [Cu²⁺] or lowering product [Zn²⁺] pushes E<sub>cell</sub> ABOVE standard 1.10 V!";
        return { svg: svg, html: html };
      }, stD);
      return;
    }

    if (preset === "kinetics") {
      var stK = { cat: (cfg && cfg.cat) || "off", T: num(cfg && cfg.T, 300) };
      var ctrlsK = segHTML("cat", "Catalyst", [{ v: "off", t: "No Catalyst" }, { v: "on", t: "Catalyst ON" }], stK.cat) +
        sliderHTML("T", "Temperature T", 280, 420, 10, stK.T, "K");
      mountShell(el, ctrlsK, function (s) {
        var Ea = s.cat === "on" ? 45 : 70; // kJ/mol
        var relRate = Math.exp((70000 / (8.314 * 300)) - (Ea * 1000 / (8.314 * s.T)));
        var peakY = s.cat === "on" ? 66 : 26;
        var svg = '<svg class="lab-svg" viewBox="0 0 340 176" role="img" aria-label="Activation energy profile">' +
          '<line x1="36" y1="16" x2="36" y2="152" stroke="var(--ink)" stroke-width="1.8"/>' +
          '<line x1="36" y1="152" x2="318" y2="152" stroke="var(--ink)" stroke-width="1.8"/>' +
          '<path d="M46,112 C96,112 118,26 168,26 C218,26 238,136 306,136" fill="none" stroke="var(--line)" stroke-width="2.2" stroke-dasharray="5 4"/>' +
          '<path d="M46,112 C96,112 118,' + peakY + ' 168,' + peakY + ' C218,' + peakY + ' 238,136 306,136" fill="none" stroke="' + (s.cat === "on" ? "var(--green)" : "var(--purple)") + '" stroke-width="3"/>' +
          '<text x="168" y="' + (peakY - 6) + '" text-anchor="middle" font-size="11.5" font-weight="700" fill="' + (s.cat === "on" ? "var(--green-ink)" : "var(--purple-ink)") + '">E_a = ' + Ea + ' kJ/mol</text>' +
          '<text x="64" y="104" font-size="11" fill="var(--muted)">Reactants</text>' +
          '<text x="262" y="128" font-size="11" fill="var(--muted)">Products</text>' +
          "</svg>";
        var rateStr = relRate > 9999 ? fmt(relRate / 1000, 0) + "k×" : fmt(relRate, 1) + "×";
        var html = "<b>E<sub>a</sub> = " + Ea + " kJ/mol · Relative rate ≈ " + rateStr + "</b> (vs uncatalysed at 300 K). " +
          "A catalyst offers an alternate path with lower E<sub>a</sub> without changing ΔH or equilibrium position!";
        return { svg: svg, html: html };
      }, stK);
      return;
    }

    var stG = { T: num(cfg && cfg.T, 300), dH: num(cfg && cfg.dH, 40), dS: num(cfg && cfg.dS, 120) };
    var ctrlsG = sliderHTML("T", "Temperature T", 100, 1000, 25, stG.T, "K") +
      sliderHTML("dH", "Enthalpy ΔH", -100, 100, 10, stG.dH, "kJ/mol") +
      sliderHTML("dS", "Entropy ΔS", -200, 200, 20, stG.dS, "J/K·mol");
    mountShell(el, ctrlsG, function (s) {
      var dG = s.dH - s.T * (s.dS / 1000);
      var spont = dG < 0;
      var toX = function (t) { return 42 + ((t - 100) / 900) * 270; };
      var toY = function (g) { return clamp(92 - g * 0.48, 18, 166); };
      var y1 = toY(s.dH - 100 * (s.dS / 1000)), y2 = toY(s.dH - 1000 * (s.dS / 1000));
      var svg = '<svg class="lab-svg" viewBox="0 0 340 182" role="img" aria-label="Gibbs free energy vs temperature">' +
        '<rect x="42" y="92" width="270" height="76" fill="var(--green-soft)" opacity="0.5"/>' +
        '<line x1="42" y1="92" x2="312" y2="92" stroke="var(--ink)" stroke-width="1.6" stroke-dasharray="4 3"/>' +
        '<line x1="42" y1="18" x2="42" y2="168" stroke="var(--ink)" stroke-width="1.8"/>' +
        '<line x1="42" y1="' + fmt(y1, 1) + '" x2="312" y2="' + fmt(y2, 1) + '" stroke="var(--purple)" stroke-width="2.6"/>' +
        '<circle cx="' + fmt(toX(s.T), 1) + '" cy="' + fmt(toY(dG), 1) + '" r="6.5" fill="' + (spont ? "var(--green)" : "var(--red)") + '"/>' +
        '<text x="308" y="106" text-anchor="end" font-size="11" font-weight="700" fill="var(--green-ink)">Spontaneous (ΔG &lt; 0)</text>' +
        '<text x="308" y="84" text-anchor="end" font-size="11" fill="var(--muted)">Non-spontaneous (ΔG &gt; 0)</text>' +
        "</svg>";
      var html = "<b>ΔG = ΔH − TΔS = " + fmt(dG, 1) + " kJ/mol → " +
        (spont ? '<span style="color:var(--green-ink)">SPONTANEOUS!</span></b>' : '<span style="color:var(--red-ink)">NON-SPONTANEOUS.</span></b>') +
        " When ΔH &gt; 0 and ΔS &gt; 0, raising T lets the −TΔS term win and flips ΔG negative!";
      return { svg: svg, html: html };
    }, stG);
  }

  /* =========================================================================
     9. CHEM STRUCTURE & REACTIONS: CFT / SN1-SN2 / ORGANIC REAGENTS
     ========================================================================= */
  function labChemStructureRxn(el, cfg) {
    var preset = (cfg && cfg.preset) || "cft";
    if (preset === "sn1_sn2") {
      var stS = { sub: (cfg && cfg.sub) || "1°", nuc: (cfg && cfg.nuc) || "strong" };
      var ctrlsS = segHTML("sub", "Substrate", ["1°", "2°", "3°"], stS.sub) +
        segHTML("nuc", "Nucleophile", [{ v: "strong", t: "Strong (OH⁻/CN⁻)" }, { v: "weak", t: "Weak (H₂O/ROH)" }], stS.nuc);
      mountShell(el, ctrlsS, function (s) {
        var isSN2 = s.sub === "1°" || (s.sub === "2°" && s.nuc === "strong");
        var svg = '<svg class="lab-svg" viewBox="0 0 340 156" role="img" aria-label="SN1 vs SN2 mechanism">' +
          (isSN2
            ? '<rect x="16" y="24" width="308" height="108" rx="12" fill="var(--purple-soft)" opacity="0.55"/>' +
              '<text x="170" y="50" text-anchor="middle" font-size="14" font-weight="800" fill="var(--purple-ink)">S_N2 · 1-Step Backside Attack</text>' +
              '<text x="170" y="78" text-anchor="middle" font-size="12" fill="var(--ink)">Nu⁻ ⟶ [Nu···C···X]‡ ⟶ Nu−C + X⁻</text>' +
              '<text x="170" y="106" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--green-ink)">100% Walden Inversion · Rate = k[RX][Nu⁻]</text>'
            : '<rect x="16" y="24" width="308" height="108" rx="12" fill="var(--amber-soft)" opacity="0.7"/>' +
              '<text x="170" y="50" text-anchor="middle" font-size="14" font-weight="800" fill="var(--amber-ink)">S_N1 · 2-Step Planar Carbocation</text>' +
              '<text x="170" y="78" text-anchor="middle" font-size="12" fill="var(--ink)">R−X ⟶ R⁺ (slow, planar) + Nu ⟶ R−Nu</text>' +
              '<text x="170" y="106" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--amber-ink)">Racemization (50:50) · Rate = k[RX] only!</text>') +
          "</svg>";
        var html = isSN2
          ? "<b>S<sub>N</sub>2 dominates!</b> Less steric crowding lets the nucleophile attack from the back in a single concerted step (umbrella flip)."
          : "<b>S<sub>N</sub>1 dominates!</b> Bulky 3° carbon blocks backside attack, but forms a stable planar 3° carbocation attacked equally from both sides.";
        return { svg: svg, html: html };
      }, stS);
      return;
    }

    if (preset === "organic") {
      var rxns = {
        pcc: { from: "R−CH₂OH (1° Alcohol)", reag: "PCC / CH₂Cl₂", to: "R−CHO (Aldehyde)", tip: "Stops cleanly at aldehyde without over-oxidising to carboxylic acid!" },
        k2cr: { from: "R−CH₂OH (1° Alcohol)", reag: "K₂Cr₂O₇ / H⁺", to: "R−COOH (Acid)", tip: "Strong oxidiser takes 1° alcohol all the way to carboxylic acid." },
        mark: { from: "R−CH=CH₂ + HBr", reag: "No peroxide", to: "R−CH(Br)−CH₃", tip: "Markovnikov: Br⁻ adds to the more substituted (stable 2°/3°) carbocation." },
        anti: { from: "R−CH=CH₂ + HBr", reag: "Peroxide (ROOR)", to: "R−CH₂−CH₂Br", tip: "Kharasch peroxide effect (free-radical path) works ONLY with HBr!" },
        nabh4: { from: "R−CHO / R₂CO", reag: "NaBH₄ / MeOH", to: "1° or 2° Alcohol", tip: "Mild selective reducer — reduces aldehydes/ketones without touching esters or C=C." }
      };
      var stO = { rx: (cfg && cfg.rx) || "pcc" };
      var ctrlsO = segHTML("rx", "Conversion", [
        { v: "pcc", t: "PCC" }, { v: "k2cr", t: "K₂Cr₂O₇" }, { v: "mark", t: "HBr" }, { v: "anti", t: "HBr+ROOR" }, { v: "nabh4", t: "NaBH₄" }
      ], stO.rx);
      mountShell(el, ctrlsO, function (s) {
        var r = rxns[s.rx] || rxns.pcc;
        var svg = '<svg class="lab-svg" viewBox="0 0 340 132" role="img" aria-label="Organic reaction reagent map">' +
          '<rect x="10" y="42" width="114" height="48" rx="10" fill="var(--bg)" stroke="var(--line)" stroke-width="1.8"/>' +
          '<text x="67" y="70" text-anchor="middle" font-size="11" font-weight="700" fill="var(--ink)">' + esc(r.from) + "</text>" +
          arrowSVG(130, 66, 210, 66, "var(--purple)", r.reag, 170, 52) +
          '<rect x="216" y="42" width="114" height="48" rx="10" fill="var(--green-soft)" stroke="var(--green)" stroke-width="1.8"/>' +
          '<text x="273" y="70" text-anchor="middle" font-size="11" font-weight="700" fill="var(--green-ink)">' + esc(r.to) + "</text>" +
          "</svg>";
        return { svg: svg, html: "<b>Exam condition:</b> " + esc(r.reag) + ". " + esc(r.tip) };
      }, stO);
      return;
    }

    var stC = { d: (cfg && cfg.d) || "6", field: (cfg && cfg.field) || "weak" };
    var ctrlsC = segHTML("field", "Ligand field", [{ v: "weak", t: "Weak (Δ₀ < P)" }, { v: "strong", t: "Strong (Δ₀ > P)" }], stC.field) +
      segHTML("d", "d-electrons", ["4", "5", "6", "7"], stC.d);
    mountShell(el, ctrlsC, function (s) {
      var nEl = parseInt(s.d, 10) || 6;
      var t2g = [0, 0, 0], eg = [0, 0];
      if (s.field === "strong") {
        var rem = nEl;
        for (var i = 0; i < 3 && rem > 0; i++, rem--) t2g[i]++;
        for (var j = 0; j < 3 && rem > 0; j++, rem--) t2g[j]++;
        for (var k = 0; k < 2 && rem > 0; k++, rem--) eg[k]++;
      } else {
        var remW = nEl;
        for (var a = 0; a < 3 && remW > 0; a++, remW--) t2g[a]++;
        for (var b = 0; b < 2 && remW > 0; b++, remW--) eg[b]++;
        for (var c = 0; c < 3 && remW > 0; c++, remW--) t2g[c]++;
      }
      var unpaired = 0;
      t2g.concat(eg).forEach(function (cnt) { if (cnt === 1) unpaired++; });
      var mu = Math.sqrt(unpaired * (unpaired + 2));
      var egY = s.field === "strong" ? 28 : 48, t2gY = 122;
      var drawBox = function (x, y, cnt) {
        var ar = cnt >= 1 ? '<text x="' + (x + 12) + '" y="' + (y + 22) + '" font-size="16" font-weight="800" fill="var(--purple)">↑</text>' : "";
        if (cnt >= 2) ar += '<text x="' + (x + 24) + '" y="' + (y + 22) + '" font-size="16" font-weight="800" fill="var(--amber)">↓</text>';
        return '<rect x="' + x + '" y="' + y + '" width="40" height="32" rx="5" fill="var(--card)" stroke="var(--ink)" stroke-width="1.8"/>' + ar;
      };
      var svg = '<svg class="lab-svg" viewBox="0 0 340 172" role="img" aria-label="Octahedral CFT orbital splitting">' +
        drawBox(122, egY, eg[0]) + drawBox(178, egY, eg[1]) +
        drawBox(94, t2gY, t2g[0]) + drawBox(150, t2gY, t2g[1]) + drawBox(206, t2gY, t2g[2]) +
        '<text x="234" y="' + (egY + 20) + '" font-size="12" font-weight="700" fill="var(--muted)">e_g</text>' +
        '<text x="258" y="' + (t2gY + 20) + '" font-size="12" font-weight="700" fill="var(--muted)">t₂g</text>' +
        '<line x1="60" y1="' + (egY + 16) + '" x2="60" y2="' + (t2gY + 16) + '" stroke="var(--purple)" stroke-width="2" stroke-dasharray="3 3"/>' +
        '<text x="48" y="' + ((egY + t2gY) / 2 + 20) + '" text-anchor="end" font-size="12" font-weight="700" fill="var(--purple-ink)">Δ₀</text>' +
        "</svg>";
      var t2Sum = t2g[0] + t2g[1] + t2g[2], egSum = eg[0] + eg[1];
      var html = "<b>d<sup>" + nEl + "</sup> (" + (s.field === "strong" ? "Low-spin" : "High-spin") + "): t<sub>2g</sub><sup>" + t2Sum + "</sup> e<sub>g</sub><sup>" + egSum + "</sup> · Unpaired n = " + unpaired + " · μ = " + fmt(mu, 2) + " BM.</b> " +
        (s.field === "strong" ? "Large Δ₀ makes pairing in t<sub>2g</sub> cheaper than jumping up to e<sub>g</sub>!"
          : "Small Δ₀ lets electrons spread out into e<sub>g</sub> first (Hund's rule) — more unpaired spins!");
      return { svg: svg, html: html };
    }, stC);
  }

  /* =========================================================================
     10. MATHS I: LOGIC TRUTH TABLE / 2x2 MATRIX DET / UNIT CIRCLE TRIG
     ========================================================================= */
  function labMathsLogicMatrix(el, cfg) {
    var preset = (cfg && cfg.preset) || "truth";
    if (preset === "matrix") {
      var stM = { a: num(cfg && cfg.a, 2), b: num(cfg && cfg.b, 0.5), c: num(cfg && cfg.c, 0), d: num(cfg && cfg.d, 1.5) };
      var ctrlsM = sliderHTML("a", "a (top-left)", -2, 3, 0.5, stM.a, "") +
        sliderHTML("b", "b (top-right)", -2, 2, 0.5, stM.b, "") +
        sliderHTML("c", "c (bottom-left)", -2, 2, 0.5, stM.c, "") +
        sliderHTML("d", "d (bottom-right)", -2, 3, 0.5, stM.d, "");
      mountShell(el, ctrlsM, function (s) {
        var det = s.a * s.d - s.b * s.c;
        var sing = Math.abs(det) < 0.01;
        var ox = 150, oy = 114, sc = 28;
        var pt = function (x, y) { return fmt(ox + x * sc, 1) + "," + fmt(oy - y * sc, 1); };
        var poly = pt(0, 0) + " " + pt(s.a, s.c) + " " + pt(s.a + s.b, s.c + s.d) + " " + pt(s.b, s.d);
        var svg = '<svg class="lab-svg" viewBox="0 0 340 186" role="img" aria-label="2x2 matrix linear transformation">' +
          '<line x1="20" y1="' + oy + '" x2="320" y2="' + oy + '" stroke="var(--line)" stroke-width="1.5"/>' +
          '<line x1="' + ox + '" y1="12" x2="' + ox + '" y2="176" stroke="var(--line)" stroke-width="1.5"/>' +
          '<polygon points="' + pt(0, 0) + " " + pt(1, 0) + " " + pt(1, 1) + " " + pt(0, 1) + '" fill="none" stroke="var(--muted)" stroke-width="1.6" stroke-dasharray="4 3"/>' +
          '<polygon points="' + poly + '" fill="' + (sing ? "var(--red-soft)" : "var(--purple-soft)") + '" stroke="' + (sing ? "var(--red)" : "var(--purple)") + '" stroke-width="2.5" opacity="0.85"/>' +
          '<text x="20" y="26" font-size="12" font-weight="700" fill="var(--ink)">det(A) = ad − bc = ' + fmt(det, 2) + "</text>" +
          "</svg>";
        var html = "<b>det(A) = " + fmt(det, 2) + " · Area scale = " + fmt(Math.abs(det), 2) + "×.</b> " +
          (sing ? '<span style="color:var(--red-ink)"><b>SINGULAR (det = 0)!</b></span> The square squashes flat onto a line, so A⁻¹ does NOT exist!'
            : (det < 0 ? "Negative determinant means the plane was flipped (orientation reversed), and A⁻¹ exists!"
              : "Non-zero determinant means the transformation is reversible — A⁻¹ exists!"));
        return { svg: svg, html: html };
      }, stM);
      return;
    }

    if (preset === "trig") {
      var stT = { th: num(cfg && cfg.th, 35) };
      var ctrlsT = sliderHTML("th", "Angle θ", 0, 360, 5, stT.th, "°");
      mountShell(el, ctrlsT, function (s) {
        var r = rad(s.th), cx = 170, cy = 96, R = 68;
        var px = cx + R * Math.cos(r), py = cy - R * Math.sin(r);
        var sn = Math.sin(r), cs = Math.cos(r);
        var tn = Math.abs(cs) < 1e-3 ? "∞" : fmt(sn / cs, 2);
        var q = s.th <= 90 ? "I (All +)" : s.th <= 180 ? "II (Sin +)" : s.th <= 270 ? "III (Tan +)" : "IV (Cos +)";
        var svg = '<svg class="lab-svg" viewBox="0 0 340 192" role="img" aria-label="Unit circle trigonometry">' +
          '<line x1="76" y1="96" x2="264" y2="96" stroke="var(--line)" stroke-width="1.5"/>' +
          '<line x1="170" y1="16" x2="170" y2="176" stroke="var(--line)" stroke-width="1.5"/>' +
          '<circle cx="170" cy="96" r="68" fill="none" stroke="var(--muted)" stroke-width="1.8"/>' +
          '<line x1="170" y1="96" x2="' + fmt(px, 1) + '" y2="96" stroke="var(--purple)" stroke-width="3"/>' +
          '<line x1="' + fmt(px, 1) + '" y1="96" x2="' + fmt(px, 1) + '" y2="' + fmt(py, 1) + '" stroke="var(--green)" stroke-width="3"/>' +
          '<line x1="170" y1="96" x2="' + fmt(px, 1) + '" y2="' + fmt(py, 1) + '" stroke="var(--ink)" stroke-width="2"/>' +
          '<circle cx="' + fmt(px, 1) + '" cy="' + fmt(py, 1) + '" r="5.5" fill="var(--amber)"/>' +
          '<text x="234" y="42" font-size="11" font-weight="700" fill="var(--muted)">A (+)</text>' +
          '<text x="100" y="42" font-size="11" font-weight="700" fill="var(--muted)">S (sin+)</text>' +
          '<text x="100" y="156" font-size="11" font-weight="700" fill="var(--muted)">T (tan+)</text>' +
          '<text x="234" y="156" font-size="11" font-weight="700" fill="var(--muted)">C (cos+)</text>' +
          "</svg>";
        var html = "<b>Quadrant " + q + ": sin θ = " + fmt(sn, 2) + " · cos θ = " + fmt(cs, 2) + " · tan θ = " + tn + ".</b> " +
          "On the unit circle, horizontal coordinate is <b>cos θ</b> (purple) and vertical height is <b>sin θ</b> (green).";
        return { svg: svg, html: html };
      }, stT);
      return;
    }

    var stL = { p: "T", q: "F", op: (cfg && cfg.op) || "→" };
    var ctrlsL = segHTML("op", "Connective", ["∧", "∨", "→", "↔"], stL.op) +
      segHTML("p", "p", [{ v: "T", t: "p = T" }, { v: "F", t: "p = F" }], stL.p) +
      segHTML("q", "q", [{ v: "T", t: "q = T" }, { v: "F", t: "q = F" }], stL.q);
    mountShell(el, ctrlsL, function (s) {
      var evalOp = function (pp, qq) {
        if (s.op === "∧") return pp && qq;
        if (s.op === "∨") return pp || qq;
        if (s.op === "→") return !pp || qq;
        return pp === qq;
      };
      var rows = [[true, true], [true, false], [false, true], [false, false]];
      var res = evalOp(s.p === "T", s.q === "T");
      var rowsSVG = rows.map(function (rw, idx) {
        var y = 44 + idx * 28;
        var active = (rw[0] === (s.p === "T")) && (rw[1] === (s.q === "T"));
        var out = evalOp(rw[0], rw[1]);
        return (active ? '<rect x="34" y="' + (y - 18) + '" width="272" height="24" rx="6" fill="' + (out ? "var(--green-soft)" : "var(--red-soft)") + '"/>' : "") +
          '<text x="84" y="' + y + '" text-anchor="middle" font-size="13" font-weight="' + (active ? 800 : 500) + '" fill="var(--ink)">' + (rw[0] ? "T" : "F") + "</text>" +
          '<text x="160" y="' + y + '" text-anchor="middle" font-size="13" font-weight="' + (active ? 800 : 500) + '" fill="var(--ink)">' + (rw[1] ? "T" : "F") + "</text>" +
          '<text x="252" y="' + y + '" text-anchor="middle" font-size="13" font-weight="800" fill="' + (out ? "var(--green-ink)" : "var(--red-ink)") + '">' + (out ? "T" : "F") + "</text>";
      }).join("");
      var svg = '<svg class="lab-svg" viewBox="0 0 340 156" role="img" aria-label="Truth table">' +
        '<text x="84" y="20" text-anchor="middle" font-size="12" font-weight="800" fill="var(--muted)">p</text>' +
        '<text x="160" y="20" text-anchor="middle" font-size="12" font-weight="800" fill="var(--muted)">q</text>' +
        '<text x="252" y="20" text-anchor="middle" font-size="12" font-weight="800" fill="var(--purple)">p ' + esc(s.op) + " q</text>" +
        '<line x1="34" y1="26" x2="306" y2="26" stroke="var(--line)" stroke-width="1.5"/>' +
        rowsSVG + "</svg>";
      var why = s.op === "→" && s.p === "F"
        ? "Why is F → " + s.q + " TRUE? Think of p → q as a promise: if condition p never happened (F), the promise was never broken!"
        : (s.op === "→" ? "Implication p → q is FALSE in only ONE case: T → F (promise made, then broken)."
          : s.op === "↔" ? "Biconditional p ↔ q is TRUE whenever p and q have the SAME truth value."
            : s.op === "∧" ? "Conjunction (AND) is TRUE only when both p and q are TRUE."
              : "Disjunction (OR) is FALSE only when both p and q are FALSE.");
      return { svg: svg, html: "<b>(" + s.p + " " + esc(s.op) + " " + s.q + ") = " + (res ? "TRUE" : "FALSE") + ".</b> " + why };
    }, stL);
  }

  /* =========================================================================
     11. MATHS I: VECTORS (DOT & CROSS) & LINEAR PROGRAMMING (LPP)
     ========================================================================= */
  function labMathsVecLPP(el, cfg) {
    var preset = (cfg && cfg.preset) || "vectors";
    if (preset === "lpp") {
      var stP = { obj: (cfg && cfg.obj) || "3,2", corner: "B" };
      var ctrlsP = segHTML("obj", "Maximize Z", [
        { v: "3,2", t: "Z = 3x + 2y" }, { v: "1,4", t: "Z = x + 4y" }, { v: "5,1", t: "Z = 5x + y" }
      ], stP.obj) + segHTML("corner", "Test corner", [
        { v: "O", t: "O(0,0)" }, { v: "A", t: "A(4,0)" }, { v: "B", t: "B(3,2)" }, { v: "C", t: "C(0,4)" }
      ], stP.corner);
      mountShell(el, ctrlsP, function (s) {
        var sp = s.obj.split(","), ca = +sp[0], cb = +sp[1];
        var pts = [{ k: "O", x: 0, y: 0 }, { k: "A", x: 4, y: 0 }, { k: "B", x: 3, y: 2 }, { k: "C", x: 0, y: 4 }];
        var best = pts[0], cur = pts[0];
        pts.forEach(function (p) {
          p.z = ca * p.x + cb * p.y;
          if (p.z > best.z) best = p;
          if (p.k === s.corner) cur = p;
        });
        var ox = 56, oy = 156, sc = 30;
        var tx = function (x) { return ox + x * sc; }, ty = function (y) { return oy - y * sc; };
        var poly = pts.map(function (p) { return fmt(tx(p.x), 1) + "," + fmt(ty(p.y), 1); }).join(" ");
        var circles = pts.map(function (p) {
          var isCur = p.k === cur.k, isBest = p.k === best.k;
          return '<circle cx="' + fmt(tx(p.x), 1) + '" cy="' + fmt(ty(p.y), 1) + '" r="' + (isCur ? 7.5 : 5.5) + '" fill="' + (isBest ? "var(--green)" : isCur ? "var(--amber)" : "var(--purple)") + '"/>' +
            '<text x="' + fmt(tx(p.x) + 12, 1) + '" y="' + fmt(ty(p.y) - 6, 1) + '" font-size="11" font-weight="700" fill="var(--ink)">' + p.k + "(" + p.x + "," + p.y + ")=" + p.z + "</text>";
        }).join("");
        var svg = '<svg class="lab-svg" viewBox="0 0 340 182" role="img" aria-label="LPP feasible region">' +
          '<line x1="' + ox + '" y1="16" x2="' + ox + '" y2="' + oy + '" stroke="var(--ink)" stroke-width="1.8"/>' +
          '<line x1="' + ox + '" y1="' + oy + '" x2="290" y2="' + oy + '" stroke="var(--ink)" stroke-width="1.8"/>' +
          '<polygon points="' + poly + '" fill="var(--purple-soft)" stroke="var(--purple)" stroke-width="2"/>' +
          circles + "</svg>";
        var html = "<b>At " + cur.k + "(" + cur.x + "," + cur.y + "): Z = " + cur.z + ".</b> " +
          (cur.k === best.k ? '<span style="color:var(--green-ink)"><b>OPTIMAL CORNER!</b></span> Maximum Z = ' + best.z + " occurs at " + best.k + "."
            : "Corner <b>" + best.k + "(" + best.x + "," + best.y + ")</b> beats it with Z = <b>" + best.z + "</b> — LPP optima always sit at a corner!");
        return { svg: svg, html: html };
      }, stP);
      return;
    }

    var stV = { th: num(cfg && cfg.th, 45), la: num(cfg && cfg.la, 3.5), lb: num(cfg && cfg.lb, 3.0) };
    var ctrlsV = sliderHTML("th", "Angle θ between a and b", 0, 180, 5, stV.th, "°") +
      sliderHTML("la", "Length |a|", 1.0, 5.0, 0.5, stV.la, "") +
      sliderHTML("lb", "Length |b|", 1.0, 5.0, 0.5, stV.lb, "");
    mountShell(el, ctrlsV, function (s) {
      var r = rad(s.th), ox = 110, oy = 148, sc = 28;
      var ax = ox + s.la * sc, ay = oy;
      var bx = ox + s.lb * sc * Math.cos(r), by = oy - s.lb * sc * Math.sin(r);
      var dot = s.la * s.lb * Math.cos(r), cross = s.la * s.lb * Math.sin(r);
      var svg = '<svg class="lab-svg" viewBox="0 0 340 176" role="img" aria-label="Vector dot and cross product">' +
        '<polygon points="' + ox + "," + oy + " " + fmt(ax, 1) + "," + ay + " " + fmt(ax + (bx - ox), 1) + "," + fmt(by, 1) + " " + fmt(bx, 1) + "," + fmt(by, 1) + '" fill="var(--purple-soft)" opacity="0.65"/>' +
        '<line x1="' + fmt(bx, 1) + '" y1="' + fmt(by, 1) + '" x2="' + fmt(bx, 1) + '" y2="' + oy + '" stroke="var(--green)" stroke-width="1.6" stroke-dasharray="4 3"/>' +
        '<line x1="' + ox + '" y1="' + oy + '" x2="' + fmt(bx, 1) + '" y2="' + oy + '" stroke="var(--green)" stroke-width="4" opacity="0.5"/>' +
        arrowSVG(ox, oy, ax, ay, "var(--ink)", "a", ax + 10, ay + 4) +
        arrowSVG(ox, oy, bx, by, "var(--purple)", "b", bx - 10, by - 8) +
        "</svg>";
      var html = "<b>Dot a·b = " + fmt(dot, 2) + " · Cross |a×b| = " + fmt(cross, 2) + "</b> (shaded parallelogram area). " +
        (s.th === 90 ? "<b>Perpendicular!</b> Dot product is 0, while parallelogram area |a×b| is MAXIMUM!"
          : (s.th === 0 || s.th === 180 ? "<b>Collinear!</b> Parallelogram collapses (|a×b| = 0), while |a·b| is MAXIMUM!"
            : "Green bar shows projection |b|cos θ; purple area shows |a×b| = |a||b|sin θ."));
      return { svg: svg, html: html };
    }, stV);
  }

  /* =========================================================================
     12. MATHS II: CHAIN RULE / TANGENT / INTEGRAL RIEMANN / BINOMIAL DIST
     ========================================================================= */
  function labMathsCalcProb(el, cfg) {
    var preset = (cfg && cfg.preset) || "chain";
    if (preset === "tangent") {
      var stT = { x: num(cfg && cfg.x, 0.5) };
      var ctrlsT = sliderHTML("x", "Point x on y = x³ − 3x", -2.0, 2.0, 0.1, stT.x, "");
      mountShell(el, ctrlsT, function (s) {
        var f = function (x) { return x * x * x - 3 * x; };
        var df = function (x) { return 3 * x * x - 3; };
        var y = f(s.x), m = df(s.x);
        var toX = function (x) { return 170 + x * 64; }, toY = function (v) { return 96 - v * 22; };
        var pts = [];
        for (var i = -22; i <= 22; i++) { var xx = i / 10; pts.push(fmt(toX(xx), 1) + "," + fmt(toY(f(xx)), 1)); }
        var xL = s.x - 0.8, xR = s.x + 0.8;
        var stat = Math.abs(m) < 0.25 ? (s.x < 0 ? "Local MAX (f' = 0, f'' < 0)!" : "Local MIN (f' = 0, f'' > 0)!") : (m > 0 ? "Increasing (f' > 0)" : "Decreasing (f' < 0)");
        var svg = '<svg class="lab-svg" viewBox="0 0 340 192" role="img" aria-label="Tangent slope and extrema">' +
          '<line x1="20" y1="96" x2="320" y2="96" stroke="var(--line)" stroke-width="1.5"/>' +
          '<line x1="170" y1="14" x2="170" y2="178" stroke="var(--line)" stroke-width="1.5"/>' +
          '<polyline points="' + pts.join(" ") + '" fill="none" stroke="var(--purple)" stroke-width="2.5"/>' +
          '<line x1="' + fmt(toX(xL), 1) + '" y1="' + fmt(toY(y + m * (xL - s.x)), 1) + '" x2="' + fmt(toX(xR), 1) + '" y2="' + fmt(toY(y + m * (xR - s.x)), 1) + '" stroke="var(--amber)" stroke-width="2.6"/>' +
          '<circle cx="' + fmt(toX(s.x), 1) + '" cy="' + fmt(toY(y), 1) + '" r="6" fill="var(--green)"/>' +
          "</svg>";
        var html = "<b>At x = " + fmt(s.x, 1) + ": y = " + fmt(y, 2) + " · Slope f'(x) = " + fmt(m, 2) + " → " + stat + "</b>";
        return { svg: svg, html: html };
      }, stT);
      return;
    }

    if (preset === "integral") {
      var stI = { n: num(cfg && cfg.n, 6) };
      var ctrlsI = sliderHTML("n", "Number of rectangles n", 2, 30, 1, stI.n, "");
      mountShell(el, ctrlsI, function (s) {
        var f = function (x) { return (x * x) / 3 + 0.5; };
        var exact = 4.50, dx = 3 / s.n, sum = 0;
        var toX = function (x) { return 42 + (x / 3) * 264; }, toY = function (y) { return 156 - (y / 4) * 126; };
        var rects = "";
        for (var i = 0; i < s.n; i++) {
          var xm = (i + 0.5) * dx, ym = f(xm);
          sum += ym * dx;
          var rx = toX(i * dx), rw = toX((i + 1) * dx) - rx, ry = toY(ym);
          rects += '<rect x="' + fmt(rx, 1) + '" y="' + fmt(ry, 1) + '" width="' + fmt(rw, 1) + '" height="' + fmt(156 - ry, 1) + '" fill="var(--purple-soft)" stroke="var(--purple)" stroke-width="1"/>';
        }
        var pts = [];
        for (var j = 0; j <= 40; j++) { var xx = (j / 40) * 3; pts.push(fmt(toX(xx), 1) + "," + fmt(toY(f(xx)), 1)); }
        var svg = '<svg class="lab-svg" viewBox="0 0 340 180" role="img" aria-label="Riemann sum converging to definite integral">' +
          rects +
          '<line x1="42" y1="22" x2="42" y2="156" stroke="var(--ink)" stroke-width="1.8"/>' +
          '<line x1="42" y1="156" x2="314" y2="156" stroke="var(--ink)" stroke-width="1.8"/>' +
          '<polyline points="' + pts.join(" ") + '" fill="none" stroke="var(--green)" stroke-width="2.8"/>' +
          "</svg>";
        var html = "<b>Riemann sum (" + s.n + " bars) = " + fmt(sum, 3) + " · Exact ∫₀³ (x²/3 + 0.5)dx = " + fmt(exact, 3) + ".</b> " +
          "Slide n up: thinner rectangles hug the curve until the discrete sum becomes the exact definite integral!";
        return { svg: svg, html: html };
      }, stI);
      return;
    }

    if (preset === "binomial") {
      var stB = { n: num(cfg && cfg.n, 8), p: num(cfg && cfg.p, 0.5) };
      var ctrlsB = sliderHTML("n", "Trials n", 2, 12, 1, stB.n, "") +
        sliderHTML("p", "Success probability p", 0.1, 0.9, 0.05, stB.p, "");
      mountShell(el, ctrlsB, function (s) {
        var comb = function (n, k) {
          var r = 1;
          for (var i = 1; i <= k; i++) r = r * (n - k + i) / i;
          return r;
        };
        var probs = [], maxP = 0, modeK = 0;
        for (var k = 0; k <= s.n; k++) {
          var pr = comb(s.n, k) * Math.pow(s.p, k) * Math.pow(1 - s.p, s.n - k);
          probs.push(pr);
          if (pr > maxP) { maxP = pr; modeK = k; }
        }
        var bars = "", slot = 276 / (s.n + 1), bw = clamp(slot * 0.72, 10, 26);
        for (var j = 0; j <= s.n; j++) {
          var bh = maxP > 0 ? (probs[j] / maxP) * 116 : 0;
          var bx = 34 + j * slot + (slot - bw) / 2;
          bars += '<rect x="' + fmt(bx, 1) + '" y="' + fmt(148 - bh, 1) + '" width="' + fmt(bw, 1) + '" height="' + fmt(bh, 1) + '" rx="3" fill="' + (j === modeK ? "var(--purple)" : "var(--purple-soft)") + '" stroke="var(--purple)" stroke-width="1"/>' +
            '<text x="' + fmt(bx + bw / 2, 1) + '" y="164" text-anchor="middle" font-size="10.5" fill="var(--muted)">' + j + "</text>";
        }
        var mean = s.n * s.p, vari = mean * (1 - s.p);
        var meanX = 34 + (mean + 0.5) * slot;
        var svg = '<svg class="lab-svg" viewBox="0 0 340 176" role="img" aria-label="Binomial probability distribution">' +
          '<line x1="32" y1="148" x2="314" y2="148" stroke="var(--ink)" stroke-width="1.8"/>' +
          bars +
          '<line x1="' + fmt(meanX, 1) + '" y1="20" x2="' + fmt(meanX, 1) + '" y2="148" stroke="var(--amber)" stroke-width="2" stroke-dasharray="4 3"/>' +
          '<text x="' + fmt(meanX, 1) + '" y="14" text-anchor="middle" font-size="11" font-weight="700" fill="var(--amber-ink)">μ=' + fmt(mean, 1) + "</text>" +
          "</svg>";
        var html = "<b>Mean E(X) = np = " + fmt(mean, 2) + " · Variance = npq = " + fmt(vari, 2) + " · Most likely k = " + modeK + " (P = " + fmt(maxP, 2) + ").</b>";
        return { svg: svg, html: html };
      }, stB);
      return;
    }

    var stCh = { fn: (cfg && cfg.fn) || "poly", x: num(cfg && cfg.x, 1.0) };
    var ctrlsCh = segHTML("fn", "Composite y = f(g(x))", [{ v: "poly", t: "(x² + 1)³" }, { v: "sin", t: "sin(2x)" }], stCh.fn) +
      sliderHTML("x", "Input x", -2.0, 2.0, 0.2, stCh.x, "");
    mountShell(el, ctrlsCh, function (s) {
      var u, du, dyu, dyx, uTxt, yTxt;
      if (s.fn === "sin") {
        u = 2 * s.x; du = 2; dyu = Math.cos(u); dyx = dyu * du;
        uTxt = "u = 2x"; yTxt = "y = sin(u)";
      } else {
        u = s.x * s.x + 1; du = 2 * s.x; dyu = 3 * u * u; dyx = dyu * du;
        uTxt = "u = x² + 1"; yTxt = "y = u³";
      }
      var svg = '<svg class="lab-svg" viewBox="0 0 340 132" role="img" aria-label="Chain rule 2-gear multiplier">' +
        '<rect x="12" y="34" width="60" height="54" rx="10" fill="var(--bg)" stroke="var(--line)" stroke-width="1.8"/>' +
        '<text x="42" y="56" text-anchor="middle" font-size="11" fill="var(--muted)">x</text>' +
        '<text x="42" y="74" text-anchor="middle" font-size="13" font-weight="800" fill="var(--ink)">' + fmt(s.x, 1) + "</text>" +
        arrowSVG(74, 61, 108, 61, "var(--purple)", "×" + fmt(du, 1), 91, 48) +
        '<rect x="112" y="28" width="96" height="66" rx="10" fill="var(--purple-soft)" stroke="var(--purple)" stroke-width="2"/>' +
        '<text x="160" y="50" text-anchor="middle" font-size="11" font-weight="700" fill="var(--purple-ink)">' + uTxt + "</text>" +
        '<text x="160" y="68" text-anchor="middle" font-size="11.5" fill="var(--ink)">u = ' + fmt(u, 2) + "</text>" +
        '<text x="160" y="84" text-anchor="middle" font-size="10.5" fill="var(--muted)">du/dx = ' + fmt(du, 2) + "</text>" +
        arrowSVG(210, 61, 248, 61, "var(--green)", "×" + fmt(dyu, 1), 229, 48) +
        '<rect x="252" y="28" width="76" height="66" rx="10" fill="var(--green-soft)" stroke="var(--green)" stroke-width="2"/>' +
        '<text x="290" y="52" text-anchor="middle" font-size="11" font-weight="700" fill="var(--green-ink)">' + yTxt + "</text>" +
        '<text x="290" y="72" text-anchor="middle" font-size="11.5" font-weight="800" fill="var(--green-ink)">dy/dx</text>' +
        '<text x="290" y="87" text-anchor="middle" font-size="12" font-weight="800" fill="var(--ink)">' + fmt(dyx, 2) + "</text>" +
        "</svg>";
      var html = "<b>Chain Rule: dy/dx = (dy/du) × (du/dx) = (" + fmt(dyu, 2) + ") × (" + fmt(du, 2) + ") = " + fmt(dyx, 2) + ".</b> " +
        "Like two meshed gears: wiggle x → u moves by du/dx → y moves by (dy/du)(du/dx)!";
      return { svg: svg, html: html };
    }, stCh);
  }

  var ENGINES = {
    banked_road: labBankedRoad,
    wave_shm: labWaveSHM,
    thermo_pv: labThermoPV,
    wave_optics: labWaveOptics,
    circuit_em: labCircuitEM,
    quantum_logic: labQuantumLogic,
    chem_solid_sol: labChemSolidSol,
    chem_thermo_echem: labChemThermoEchem,
    chem_structure_rxn: labChemStructureRxn,
    maths_logic_matrix: labMathsLogicMatrix,
    maths_vec_lpp: labMathsVecLPP,
    maths_calc_prob: labMathsCalcProb
  };

  function mount(el, cfg) {
    if (!el || !cfg) return false;
    var fn = ENGINES[cfg.type];
    if (!fn) {
      el.innerHTML = '<p class="muted small">Interactive lab (' + esc(cfg.type || "unknown") + ") unavailable.</p>";
      return false;
    }
    var merged = {};
    var k;
    if (cfg.params && typeof cfg.params === "object") {
      for (k in cfg.params) if (Object.prototype.hasOwnProperty.call(cfg.params, k)) merged[k] = cfg.params[k];
    }
    for (k in cfg) if (Object.prototype.hasOwnProperty.call(cfg, k)) merged[k] = cfg[k];
    fn(el, merged);
    return true;
  }

  if (typeof window !== "undefined") {
    window.HSCLabs = { mount: mount, TYPES: Object.keys(ENGINES) };
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { mount: mount, TYPES: Object.keys(ENGINES) };
  }
})();
