/* Preview viewer. A layer is a grey PNG of concentration classes (0 = no data, class k = k * step); the colours are applied here.
   The site holds class images only, no concentration values. */
(function () {
  "use strict";
  var RAMPS = {
    heat: { name: "Yellow to red", colours: ["#fffbc2", "#ffefa5", "#fee289", "#fed36f", "#feb953", "#fea044", "#fd863a", "#fc5d2e", "#f13824", "#e1191d", "#c80723", "#a60026", "#800026"] },
    viridis: { name: "Viridis", colours: ["#fde725", "#c8e020", "#90d743", "#5cc863", "#35b779", "#20a486", "#21908d", "#287c8e", "#31688e", "#3b518b", "#443983", "#481f70", "#440154"] },
    spectral: { name: "Blue to red", colours: ["#525fa9", "#358bbc", "#5eb9a9", "#91d3a4", "#c3e79f", "#ebf7a0", "#fffebe", "#fee695", "#fdc372", "#fa9656", "#ef6645", "#d7414e", "#ad1246"] },
    magma: { name: "Magma", colours: ["#fdebac", "#feca8d", "#fea973", "#fb8560", "#f2645c", "#df4a68", "#c23b75", "#a5317e", "#862781", "#6a1c81", "#4e117b", "#2d1161", "#140e36"] }
  };
  var RAMP = RAMPS.spectral.colours;
  var CROWDED = { "Phoenix": 1, "Houston": 1 };   // labels left out when the whole country is shown on a small screen
  var BLANK = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
  var $ = function (id) { return document.getElementById(id); };
  var meta, map, overlay, goHome, current = null, seq = 0, cache = new Map(), playing = false;
  var state = { v: null, year: 2020, mean: false };

  function rgb(hex) { return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)]; }
  function colours(v) {                       // one colour [r, g, b] per class, low to high, interpolated along the ramp
    var n = v.breaks.length + 1, out = [];
    for (var i = 0; i < n; i++) {
      var t = i * (RAMP.length - 1) / (n - 1), j = Math.min(Math.floor(t), RAMP.length - 2), f = t - j, a = rgb(RAMP[j]), b = rgb(RAMP[j + 1]);
      out.push([0, 1, 2].map(function (c) { return Math.round(a[c] + (b[c] - a[c]) * f); }));
    }
    return out;
  }
  function css(c) { return "rgb(" + c.join(",") + ")"; }
  function rangeText(v, k) {                  // colour class k = 1 .. n, named by the interval of the legend that holds the class
    var m = v.main, low = k >= 2 ? v.breaks[k - 2] : -Infinity, j = m.filter(function (x) { return x <= low; }).length;
    if (j === 0) return "below " + m[0] + " " + v.unit;
    if (j === m.length) return m[j - 1] + " " + v.unit + " or more";
    return m[j - 1] + " to " + m[j] + " " + v.unit;
  }
  function periodText() { var y = state.v.years; return state.mean ? "mean of " + y[0] + "–" + y[y.length - 1] : String(state.year); }

  function load(v, period) {
    var key = v.id + "/" + period;
    if (cache.has(key)) return cache.get(key);
    var p = new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        var c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
        var g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0);
        var d = g.getImageData(0, 0, c.width, c.height), px = d.data, n = c.width * c.height, cls = new Uint8Array(n), pal = colours(v);
        for (var i = 0, j = 0; i < n; i++, j += 4) {
          var k = Math.min(Math.round(px[j] / v.step), pal.length); cls[i] = k;
          if (k) { px[j] = pal[k - 1][0]; px[j + 1] = pal[k - 1][1]; px[j + 2] = pal[k - 1][2]; px[j + 3] = 255; } else px[j + 3] = 0;
        }
        g.putImageData(d, 0, 0);
        c.toBlob(function (blob) { resolve({ cls: cls, w: c.width, h: c.height, url: URL.createObjectURL(blob) }); }, "image/png");
      };
      img.onerror = function () { cache.delete(key); reject(new Error("This layer could not be loaded.")); };
      img.src = "layers/" + key + ".png?v=" + encodeURIComponent(v.rendered || meta.rendered || "");   // a new rendering gets new addresses, so no old layer is shown from a cache
    });
    cache.set(key, p);
    if (cache.size > 70) {                    // forget the oldest layer
      var first = cache.keys().next().value, old = cache.get(first); cache.delete(first);
      old.then(function (o) { if (!current || o.url !== current.url) URL.revokeObjectURL(o.url); }, function () {});
    }
    return p;
  }

  function show() {
    var v = state.v, period = state.mean ? "mean" : String(state.year), token = ++seq;
    $("map-status").textContent = "Loading " + v.label + ", " + periodText() + " …";
    return load(v, period).then(function (layer) {
      if (token !== seq) return;
      var grid = state.mean ? meta.mean : meta.annual;
      current = { cls: layer.cls, w: layer.w, h: layer.h, url: layer.url, grid: grid, v: v };
      overlay.setBounds(grid.bounds); overlay.setUrl(layer.url);
      $("map-status").textContent = v.label + ", " + periodText() + ". " + (v.statistic || "Annual mean concentration") + ", " + (state.mean ? "about 1 km" : "about 4 km") + " grid. Move the pointer over the map, or tap, to read the concentration range.";
      try { history.replaceState(null, "", "#" + v.id + "-" + period); } catch (e) {}
    }, function (err) { if (token === seq) $("map-status").textContent = err.message; });
  }

  function legend() {
    var v = state.v, cols = colours(v), bar = $("legend-bar"), ticks = $("legend-ticks");
    $("legend-title").textContent = v.label + " (" + v.unit + ")";
    $("data-version").textContent = v.version ? "Data version: " + v.version + ". Layers rendered " + (v.rendered || meta.rendered || "") + "." : "";
    bar.innerHTML = ""; ticks.innerHTML = "";
    cols.forEach(function (c, i) { var s = document.createElement("span"); s.style.background = css(c); s.title = rangeText(v, i + 1); bar.appendChild(s); });
    v.breaks.forEach(function (b, i) {
      if (v.main.indexOf(b) < 0) return;
      var s = document.createElement("span"); s.textContent = b; s.style.left = ((i + 1) / cols.length * 100) + "%"; ticks.appendChild(s);
    });
  }
  function mark(k) { var s = $("legend-bar").children; for (var i = 0; i < s.length; i++) s[i].classList.toggle("on", i === k - 1); }

  function classAt(latlng) {
    if (!current) return null;
    var P = L.CRS.EPSG3857, b = current.grid.bounds, a = P.project(L.latLng(b[0])), c = P.project(L.latLng(b[1])), p = P.project(latlng);
    var col = Math.floor((p.x - a.x) / (c.x - a.x) * current.w), row = Math.floor((c.y - p.y) / (c.y - a.y) * current.h);
    if (col < 0 || row < 0 || col >= current.w || row >= current.h) return null;
    return current.cls[row * current.w + col];
  }
  function point(e) {
    var k = classAt(e.latlng), box = $("readout");
    if (!k) { box.hidden = true; mark(0); return; }
    box.textContent = rangeText(current.v, k); box.style.left = e.containerPoint.x + "px"; box.style.top = e.containerPoint.y + "px"; box.hidden = false; mark(k);
  }

  function setVariable(id) {
    state.v = meta.variables.filter(function (v) { return v.id === id; })[0] || meta.variables[0];
    var y = state.v.years, r = $("year");
    r.min = y[0]; r.max = y[y.length - 1]; state.year = Math.min(Math.max(state.year, y[0]), y[y.length - 1]); r.value = state.year;
    $("year-min").textContent = y[0]; $("year-max").textContent = y[y.length - 1]; $("year-out").textContent = state.year;
    $("btn-mean").textContent = y[0] + "–" + y[y.length - 1] + " mean";
    $("variable").value = state.v.id; legend();
    $("btn-year").disabled = !!state.v.mean_only; if (state.v.mean_only) setMean(true);   // a quantity may come with its mean only
  }
  function setMean(on) {
    state.mean = on; if (on) stop();
    $("btn-year").setAttribute("aria-pressed", String(!on)); $("btn-mean").setAttribute("aria-pressed", String(on));
    $("controls").dataset.mean = String(on); $("year").disabled = on; $("play").disabled = on;
  }
  function stop() { playing = false; $("play").textContent = "Play"; }
  function step() {
    if (!playing) return;
    var y = state.v.years, next = state.year >= y[y.length - 1] ? y[0] : state.year + 1;
    load(state.v, String(next)).then(function () {
      if (!playing) return;
      state.year = next; $("year").value = next; $("year-out").textContent = next;
      show().then(function () { setTimeout(step, 650); });
    }, stop);
  }

  function basemap(b) {
    var flip = function (line) { return line.map(function (p) { return [p[1], p[0]]; }); }, r = L.canvas({ pane: "lines" });
    L.polyline(b.coast.map(flip), { pane: "lines", renderer: r, color: "#4b5766", weight: 0.9, opacity: 0.8, interactive: false }).addTo(map);
    L.polyline(b.states.map(flip), { pane: "lines", renderer: r, color: "#1f2933", weight: 0.8, opacity: 0.55, interactive: false }).addTo(map);
    b.cities.forEach(function (c, i) {
      var icon = L.divIcon({ className: "", iconSize: [0, 0], html: '<div class="city' + (i < 12 ? "" : " minor") + (CROWDED[c.name] ? " crowded" : "") + '"><i></i>' + c.name + "</div>" });
      L.marker([c.lat, c.lon], { icon: icon, interactive: false, keyboard: false, pane: "labels" }).addTo(map);
    });
    var go = $("goto");
    b.cities.slice(0, 30).map(function (c) { return c; }).sort(function (x, y) { return x.name < y.name ? -1 : 1; }).forEach(function (c) {
      var o = document.createElement("option"); o.value = c.lat + "," + c.lon; o.textContent = c.name; go.appendChild(o);
    });
  }

  function start(layers) {
    meta = layers;
    var sel = $("variable"), groups = {};
    meta.variables.forEach(function (v) {
      if (!groups[v.group]) { groups[v.group] = document.createElement("optgroup"); groups[v.group].label = v.group; sel.appendChild(groups[v.group]); }
      var o = document.createElement("option"); o.value = v.id; o.textContent = v.label; groups[v.group].appendChild(o);
    });
    var home = L.latLngBounds(meta.annual.bounds);
    map = L.map("map", { zoomControl: false, zoomSnap: 0.05, zoomDelta: 0.5, minZoom: 2.5, maxZoom: 9.5, maxBounds: home.pad(0.35), maxBoundsViscosity: 0.8, attributionControl: true });
    map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>').addAttribution("Boundaries: Natural Earth");
    L.control.zoom({ position: "bottomleft" }).addTo(map);   // over the Pacific, where no estimate is hidden
    map.createPane("lines").style.zIndex = 450; map.getPane("lines").style.pointerEvents = "none";
    map.createPane("labels").style.zIndex = 460; map.getPane("labels").style.pointerEvents = "none";
    overlay = L.imageOverlay(BLANK, meta.annual.bounds, { interactive: false }).addTo(map);
    // The whole country is fitted again when the window changes its size (a phone that is turned), as long as the reader has not moved the map. The padding on the right leaves room for the label of New York.
    var fitting = false, atHome = true;
    goHome = function () { fitting = true; map.invalidateSize(); map.fitBounds(home, { animate: false, paddingTopLeft: [8, 6], paddingBottomRight: [30, 6] }); fitting = false; atHome = true; };
    map.on("movestart zoomstart", function () { if (!fitting) atHome = false; });
    var waiting = 0; window.addEventListener("resize", function () { clearTimeout(waiting); waiting = setTimeout(function () { if (atHome) goHome(); else map.invalidateSize(); }, 200); });
    goHome();
    var few = function () { var z = map.getZoom(), c = $("map").classList; c.toggle("few-labels", z < 5.75); c.toggle("fewest-labels", z < 4.25); }; map.on("zoomend", few); few();
    map.on("mousemove click", point); map.on("mouseout", function () { $("readout").hidden = true; mark(0); });

    try { var saved = localStorage.getItem("openpm-colours"); if (saved && RAMPS[saved]) RAMP = RAMPS[saved].colours; } catch (e) {}
    var h = (location.hash || "").slice(1).split("-");
    if (h.length === 2 && h[1] === "mean") setMean(true); else if (h.length === 2 && +h[1]) state.year = +h[1];
    setVariable(h[0] || "pm25"); show();

    sel.addEventListener("change", function () { stop(); setVariable(sel.value); show(); });
    $("year").addEventListener("input", function () { stop(); state.year = +this.value; $("year-out").textContent = state.year; show(); });
    $("btn-year").addEventListener("click", function () { setMean(false); show(); });
    $("btn-mean").addEventListener("click", function () { setMean(true); show(); });
    $("play").addEventListener("click", function () { if (playing) { stop(); } else { playing = true; this.textContent = "Pause"; step(); } });
    var pal = $("palette");
    Object.keys(RAMPS).forEach(function (k) { var o = document.createElement("option"); o.value = k; o.textContent = RAMPS[k].name; pal.appendChild(o); });
    pal.addEventListener("change", function () {
      RAMP = RAMPS[pal.value].colours; try { localStorage.setItem("openpm-colours", pal.value); } catch (e) {}
      cache.forEach(function (p) { p.then(function (o) { URL.revokeObjectURL(o.url); }, function () {}); }); cache.clear(); legend(); show();
    });
    $("goto").addEventListener("change", function () {
      if (!this.value) { goHome(); return; }
      var p = this.value.split(","); map.setView([+p[0], +p[1]], 8);
    });
    Object.keys(RAMPS).forEach(function (k) { if (RAMPS[k].colours === RAMP) pal.value = k; });
    fetch("assets/basemap/basemap.json").then(function (r) { return r.json(); }).then(basemap).catch(function () {});
  }

  fetch("layers/layers.json", { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error(); return r.json(); }).then(start)
    .catch(function () { $("map-status").textContent = "The map layers could not be loaded. Please reload the page."; });
})();
