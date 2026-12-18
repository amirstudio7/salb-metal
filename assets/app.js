/* SALB Metal Industries — page behaviour. No dependencies, no network calls. */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var isAr = document.documentElement.lang === "ar";
  var T = function (ar, en) { return isAr ? ar : en; };

  function nf(n, d) {
    if (!isFinite(n)) return "—";
    return Number(n).toLocaleString("en-US", { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  }

  /* ------------------------------------------------ weight estimator */
  function densityOf(g) {
    if (g.indexOf("1.4404") === 0) return 8.0;
    if (g.indexOf("1.43") === 0 || g.indexOf("1.45") === 0) return 7.9;
    if (g.indexOf("6061") === 0) return 2.7;
    if (g.indexOf("5083") === 0) return 2.66;
    return 7.85;
  }

  function sectionArea(shape, A, B, t) {
    switch (shape) {
      case "shs": return 4 * t * (A - t);
      case "rhs": return 2 * t * (A + B - 2 * t);
      case "tube": return Math.PI * (A - t) * t;
      case "angle": return t * (2 * A - t);
      case "channel": return t * (A + 2 * B - 2 * t);
      case "round": return Math.PI * A * A / 4;
      default: return 0;
    }
  }

  function estimate() {
    var shape = $("#est-shape"), grade = $("#est-grade"), t = $("#est-t"),
        a = $("#est-a"), b = $("#est-b"), l = $("#est-l"), q = $("#est-qty"), f = $("#est-fin");
    if (!shape) return;
    var A = parseFloat(a.value) || 0, B = parseFloat(b.value) || 0, tt = parseFloat(t.value) || 0,
        L = parseFloat(l.value) || 0, Q = Math.max(1, parseInt(q.value, 10) || 1);
    var rho = densityOf(grade.value);
    var w = 0, area = 0, warn = [], route = [], lead = [0, 0], sheets = 0;

    if (shape.value === "plate") {
      var vol = A * B * tt;               // mm3
      w = vol / 1000 * rho / 1000;        // kg
      area = (2 * A * B + 2 * (A + B) * tt) / 1e6;
      sheets = Math.ceil(Q * A * B / (3000 * 1500) * 1.08);
      route = [T("قص ليزر", "Laser cutting"), T("ثني", "Forming"), T("معالجة سطحية", "Finishing")];
      lead = [5, 7];
      if (tt > 25) warn.push(T("السمك يتجاوز حد الليزر 25 مم — يُنفَّذ بالبلازما أو القص الحراري.",
                               "Thickness is past the 25 mm laser limit — plasma or thermal cutting applies."));
      if (tt < 0.5) warn.push(T("أقل من 0.5 مم خارج نطاق القص.", "Below 0.5 mm is outside the cutting range."));
    } else {
      if (!L) L = 1000;
      var sec = sectionArea(shape.value, A, B, tt);   // mm2
      w = sec * L / 1000 * rho / 1000;
      var per = shape.value === "round" || shape.value === "tube"
        ? Math.PI * A : 2 * (A + B);
      area = per * L / 1e6;
      route = shape.value === "round"
        ? [T("نشر", "Sawing"), T("خراطة CNC", "CNC turning"), T("تجليخ", "Grinding")]
        : [T("قص", "Cutting"), T("تجهيز أطراف", "End preparation"), T("لحام", "Welding")];
      lead = shape.value === "round" ? [10, 15] : [7, 12];
      if (shape.value === "shs" && A > 200) warn.push(T("أكبر من 200×200 مم — يُصنَّع من ألواح ملحومة، لا من مقطع جاهز.",
                                                        "Larger than 200×200 mm — built from welded plate, not stock section."));
      if (shape.value === "round" && A > 460) warn.push(T("القطر يتجاوز حد المخرطة 460 مم.", "Diameter is past the 460 mm lathe limit."));
      if (shape.value === "tube" && A > 219) warn.push(T("قطر خارج نطاق المواسير المتوفرة (219 مم).", "Diameter is past the stocked tube range (219 mm)."));
      sheets = 0;
    }
    var add = { none: 0, galv: 3, powder: 3, both: 5 }[f.value] || 0;
    var leadTxt = "\u2066" + nf(lead[0] + add) + "–" + nf(lead[1] + add) + "\u2069 " + T("يوم عمل", "working days");
    if (f.value === "galv") route.push(T("جلفنة (شريك)", "Galvanizing (partner)"));
    if (f.value === "powder") route.push(T("دهان بودرة", "Powder coating"));
    if (f.value === "both") route.push(T("جلفنة ثم دهان", "Galvanizing then coating"));

    $("#r-w").textContent = nf(w, w < 10 ? 2 : 1) + " kg";
    $("#r-total").textContent = nf(w * Q, 1) + " kg  (" + nf(w * Q / 1000, 2) + " t)";
    $("#r-area").textContent = nf(area * Q, 2) + " m²";
    $("#r-sheets").textContent = sheets ? nf(sheets) : "—";
    $("#r-route").textContent = route.join(" → ");
    $("#r-lead").textContent = leadTxt;
    $("#r-warn").textContent = warn.join(" ");
    $("#r-warn").style.color = warn.length ? "#a63d24" : "";
  }

  $$("#est-form input, #est-form select").forEach(function (el) {
    el.addEventListener("input", estimate);
    el.addEventListener("change", estimate);
  });
  if ($("#est-form")) estimate();

  /* ------------------------------------------------ stock filter */
  var st = $("#stock-table");
  if (st) {
    var rows = $$("tbody tr", st), active = "all";
    var count = $("#stock-count"), q = $("#stock-q");
    function apply() {
      var term = (q && q.value || "").trim().toLowerCase(), shown = 0;
      rows.forEach(function (r) {
        var okForm = active === "all" || r.getAttribute("data-form") === active;
        var okQ = !term || r.getAttribute("data-q").indexOf(term) >= 0;
        var show = okForm && okQ;
        r.style.display = show ? "" : "none";
        if (show) shown++;
      });
      if (count) count.textContent = nf(shown) + " / " + nf(rows.length) + " " + T("بندًا", "lines");
    }
    $$(".filters button").forEach(function (btn) {
      btn.addEventListener("click", function () {
        active = btn.getAttribute("data-form");
        $$(".filters button").forEach(function (o) { o.setAttribute("aria-pressed", o === btn ? "true" : "false"); });
        apply();
      });
    });
    if (q) q.addEventListener("input", apply);
    apply();
  }

  /* ------------------------------------------------ job lookup */
  var tf = $("#track-form");
  if (tf) {
    var msg = $("#track-msg"), cards = $$("#job-cards .card");
    tf.addEventListener("submit", function (e) {
      e.preventDefault();
      var v = ($("#jobno").value || "").trim().toUpperCase();
      if (!v) {
        cards.forEach(function (c_) { c_.style.display = ""; });
        msg.classList.add("hidden");
        return;
      }
      var hit = cards.filter(function (c_) { return c_.getAttribute("data-job") === v; });
      cards.forEach(function (c_) { c_.style.display = hit.length && hit[0] === c_ ? "" : "none"; });
      msg.classList.remove("hidden");
      msg.textContent = hit.length
        ? T("أمر واحد مطابق. الأرقام النموذجية: SALB-26-0418 · SALB-26-0421 · SALB-26-0426",
            "One matching job. Sample numbers: SALB-26-0418 · SALB-26-0421 · SALB-26-0426")
        : T("لا يوجد أمر بهذا الرقم في النماذج المعروضة. جرّب SALB-26-0418.",
            "No job with that number among the samples. Try SALB-26-0418.");
    });
  }

  /* ------------------------------------------------ RFQ builder */
  var rf = $("#rfq-form");
  if (rf) {
    var out = $("#rfq-out"), pre = $("#rfq-text");
    var line = function (k, v) { return k + ": " + (v || "—"); };
    rf.addEventListener("submit", function (e) {
      e.preventDefault();
      var shape = $("#est-shape"), grade = $("#est-grade"), t = $("#est-t"), a = $("#est-a"), b = $("#est-b"),
          l = $("#est-l"), q = $("#est-qty"), f = $("#est-fin");
      var lines = [
        "RFQ — SALB Metal Industries (demo)",
        "Date: " + new Date().toISOString().slice(0, 10),
        "",
        line(T("اسم القطعة", "Part"), $("#f-part").value),
        line(T("العائلة", "Family"), $("#f-family").value),
        line(T("الدرجة", "Grade"), $("#f-grade").value),
        line(T("الكمية", "Quantity"), $("#f-qty").value),
        line(T("التفاوت", "Tolerance"), $("#f-tol").value),
        line(T("المعالجة", "Finish"), $("#f-finish").value),
        line(T("رقم الرسم", "Drawing"), $("#f-drawing").value),
        line(T("التسليم المطلوب", "Required delivery"), $("#f-due").value),
        line(T("الشركة", "Company"), $("#f-company").value),
        line(T("جهة الاتصال", "Contact"), $("#f-contact").value),
        "",
        "— " + T("تقدير محسوب", "Calculated estimate") + " —",
        line(T("الشكل", "Shape"), shape.options[shape.selectedIndex].text),
        line(T("المقاسات (مم)", "Dimensions (mm)"),
             T("سمك ", "t ") + t.value + " · A " + a.value + " · B " + b.value + " · L " + l.value),
        line(T("وزن القطعة", "Weight per piece"), $("#r-w").textContent),
        line(T("وزن الدفعة", "Batch weight"), $("#r-total").textContent),
        line(T("المسار", "Route"), $("#r-route").textContent),
        line(T("مدة تقديرية", "Indicative lead time"), $("#r-lead").textContent),
        "",
        line(T("ملاحظات", "Notes"), $("#f-notes").value)
      ];
      pre.textContent = lines.join("\n");
      out.classList.remove("hidden");
    });
    var copy = $("#rfq-copy");
    if (copy) copy.addEventListener("click", function () {
      var txt = pre.textContent;
      if (!txt) { out.classList.remove("hidden"); }
      if (navigator.clipboard) {
        navigator.clipboard.writeText(txt).then(function () {
          copy.textContent = T("تم النسخ", "Copied");
        }, function () {});
      }
    });
  }
})();
