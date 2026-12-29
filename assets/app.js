(function () {
  "use strict";

  var E = window.MEESEngine;
  var RG = window.MEESReportGenerator;
  if (!E || !RG) return;

  var NUM = new Intl.NumberFormat("en-GB");
  var fmtGBP = E.formatGBP;

  function esc(str) {
    return String(str === null || str === undefined ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(msg) {
    var t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.classList.remove("show"); }, 2800);
  }

  function downloadBytes(bytes, filename, mime) {
    var blob = new Blob([bytes], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // ---- Mobile Nav ----
  var menuToggle = document.getElementById("menuToggle");
  var navLinks = document.getElementById("navLinks");
  if (menuToggle && navLinks) {
    menuToggle.addEventListener("click", function () {
      var isOpen = navLinks.classList.toggle("open");
      menuToggle.setAttribute("aria-expanded", isOpen ? "true" : "false");
    });
    navLinks.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () {
        navLinks.classList.remove("open");
        menuToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  // ---- Hero Snapshot Sync ----
  (function syncHeroSnapshot() {
    var assets = E.DEMO_PORTFOLIO;
    var fgAssets = assets.filter(function (a) { return a.epcRating === "F" || a.epcRating === "G"; });
    var watchAssets = assets.filter(function (a) { return a.floorAreaSqm > 1000 && a.epcRating !== "A" && a.epcRating !== "B"; });
    var fgCeiling = fgAssets.reduce(function (sum, a) {
      return sum + E.calcReg41Property({ rv: a.rateableValue, duration: "3_months_or_more" }).reg27Ceiling;
    }, 0);
    var heroFg = document.getElementById("heroFgCount");
    var heroWatch = document.getElementById("heroWatchCount");
    var heroCap = document.getElementById("heroCeiling");
    if (heroFg) heroFg.textContent = fgAssets.length + " / " + assets.length;
    if (heroWatch) heroWatch.textContent = watchAssets.length + " / " + assets.length;
    if (heroCap) heroCap.textContent = fmtGBP(fgCeiling);
  })();

  // ---- Phase 3: Regulation 41 Calculator ----
  var calcMode = "homogeneous";
  var activeTier = "3_months_or_more";
  var lastCalcSummary = "";

  var rvInput = document.getElementById("rvInput");
  var rvRange = document.getElementById("rvRange");
  var fgInput = document.getElementById("fgInput");
  var fgRange = document.getElementById("fgRange");
  var falseExCheck = document.getElementById("exemptionCheck");
  var compNoticeCheck = document.getElementById("complianceNoticeCheck");
  var tierShortBtn = document.getElementById("tierShort");
  var tierLongBtn = document.getElementById("tierLong");
  var homoPane = document.getElementById("calcHomoPane");
  var multiPane = document.getElementById("calcMultiPane");
  var multiListEl = document.getElementById("multiPropList");

  var multiProps = [
    { ref: "MR-101 (Demo)", rv: 485000, duration: "3_months_or_more", falseExemption: false, complianceNotice: false },
    { ref: "MR-102 (Demo)", rv: 165000, duration: "3_months_or_more", falseExemption: true, complianceNotice: false },
    { ref: "MR-103 (Demo)", rv: 74000, duration: "under_3_months", falseExemption: false, complianceNotice: false }
  ];

  function renderMultiPropRows() {
    if (!multiListEl) return;
    if (multiProps.length === 0) {
      multiListEl.innerHTML = '<div style="padding:14px;background:var(--bg);border:1px dashed var(--slate-300);border-radius:8px;font-size:13px;color:var(--slate-500);">No properties in schedule. Click "+ Add Property" below.</div>';
      return;
    }
    multiListEl.innerHTML = multiProps.map(function (p, idx) {
      return (
        '<div class="mp-row" data-mp-idx="' + idx + '">' +
          '<input type="text" class="mp-ref" value="' + esc(p.ref) + '" aria-label="Property reference row ' + (idx + 1) + '" placeholder="Ref">' +
          '<input type="number" class="mp-rv" min="0" max="100000000" step="1000" value="' + esc(p.rv) + '" aria-label="Rateable Value GBP row ' + (idx + 1) + '" placeholder="RV (£)">' +
          '<select class="mp-dur" aria-label="Breach duration row ' + (idx + 1) + '">' +
            '<option value="under_3_months"' + (p.duration === "under_3_months" ? " selected" : "") + '>&lt; 3 Months (10%)</option>' +
            '<option value="3_months_or_more"' + (p.duration === "3_months_or_more" ? " selected" : "") + '>3+ Months (20%)</option>' +
          '</select>' +
          '<label style="font-size:12px;display:flex;align-items:center;gap:5px;white-space:nowrap;cursor:pointer;">' +
            '<input type="checkbox" class="mp-anc"' + (p.falseExemption ? " checked" : "") + '> Reg 41(4)' +
          '</label>' +
          '<button type="button" class="btn btn-outline btn-xs mp-del" aria-label="Remove property row ' + (idx + 1) + '">&times;</button>' +
        '</div>'
      );
    }).join("");
  }

  function setCalcAlert(errList, warnList) {
    var errBox = document.getElementById("calcErrorBox");
    var warnBox = document.getElementById("calcWarnBox");
    if (errBox) {
      if (errList && errList.length > 0) {
        errBox.textContent = errList.join(" ");
        errBox.className = "calc-alert err";
      } else {
        errBox.textContent = "";
        errBox.className = "calc-alert";
      }
    }
    if (warnBox) {
      if ((!errList || errList.length === 0) && warnList && warnList.length > 0) {
        warnBox.textContent = warnList[0] + (warnList.length > 1 ? " (+" + (warnList.length - 1) + " more note)" : "");
        warnBox.className = "calc-alert warn";
      } else {
        warnBox.textContent = "";
        warnBox.className = "calc-alert";
      }
    }
  }

  function updateCalc() {
    var totalEl = document.getElementById("totalPenalty");
    var perUnitEl = document.getElementById("perUnitPenalty");
    var shortEl = document.getElementById("shortCompare");
    var ancEl = document.getElementById("ancillaryTotal");
    var clampEl = document.getElementById("clampingStatus");
    var barShortLbl = document.getElementById("barShortLbl");
    var barLongLbl = document.getElementById("barLongLbl");
    var barShort = document.getElementById("barShort");
    var barLong = document.getElementById("barLong");
    var formulaEl = document.getElementById("formulaNote");

    if (calcMode === "homogeneous") {
      var rvVal = rvInput.value;
      var fgVal = fgInput.value;
      var res = E.calcHomogeneousPortfolio({
        rv: rvVal,
        unitCount: fgVal,
        duration: activeTier,
        falseExemption: falseExCheck.checked,
        complianceNotice: compNoticeCheck.checked
      });

      var rvNum = Number(rvVal);
      if (Number.isFinite(rvNum) && rvNum >= 0) {
        document.getElementById("rvLabel").textContent = fmtGBP(rvNum);
      } else {
        document.getElementById("rvLabel").textContent = "Invalid input";
      }
      var fgNum = Number(fgVal);
      if (Number.isFinite(fgNum) && fgNum >= 0) {
        document.getElementById("fgLabel").textContent = Math.round(fgNum) + (Math.round(fgNum) === 1 ? " unit" : " units");
      } else {
        document.getElementById("fgLabel").textContent = "Invalid input";
      }

      if (!res.valid) {
        setCalcAlert(res.errors, []);
        totalEl.textContent = "Check inputs";
        perUnitEl.textContent = "—";
        shortEl.textContent = "—";
        ancEl.textContent = "—";
        clampEl.textContent = "Validation error";
        formulaEl.textContent = "Enter a valid non-negative Rateable Value and whole unit count to compute Regulation 41 statutory maximum ceilings.";
        lastCalcSummary = "";
        return;
      }

      setCalcAlert([], res.warnings);
      totalEl.textContent = fmtGBP(res.totalCombinedCeiling);
      perUnitEl.textContent = fmtGBP(res.unitCount > 0 ? res.perUnit.reg27Ceiling : 0);
      shortEl.textContent = fmtGBP(res.shortTierTotal);
      ancEl.textContent = fmtGBP(res.totalAncillaryCeiling);

      var clampMap = {
        below_threshold_floor: "Min Threshold Floor (" + fmtGBP(res.perUnit.thresholdFloor) + ")",
        percentage_of_rv: Math.round(res.perUnit.ratePct * 100) + "% RV Band",
        above_statutory_cap: "Max Cap Reached (" + fmtGBP(res.perUnit.statutoryCap) + ")"
      };
      clampEl.textContent = res.unitCount > 0 ? (clampMap[res.perUnit.clampingReason] || "Active") : "0 units selected";

      var maxBar = Math.max(res.longTierTotal, res.shortTierTotal, 1);
      barShortLbl.textContent = fmtGBP(res.shortTierTotal);
      barLongLbl.textContent = fmtGBP(res.longTierTotal);
      barShort.style.width = (res.shortTierTotal > 0 ? Math.max(3, (res.shortTierTotal / maxBar) * 100) : 0) + "%";
      barLong.style.width = (res.longTierTotal > 0 ? Math.max(3, (res.longTierTotal / maxBar) * 100) : 0) + "%";

      formulaEl.textContent = res.perUnit.methodologyNote +
        (res.totalAncillaryCeiling > 0 ? " Plus Reg 41(4) ancillary ceiling of " + fmtGBP(res.perUnit.ancillaryCeiling) + "/unit." : "") +
        " Aggregate across " + res.unitCount + " unit(s) = " + fmtGBP(res.totalCombinedCeiling) + ".";

      lastCalcSummary =
        "Reg 41 Scenario (" + (activeTier === "3_months_or_more" ? "3+ months" : "<3 months") + "): " +
        res.unitCount + " unit(s) @ RV " + fmtGBP(res.perUnit.rv) +
        " -> Reg 27 ceiling " + fmtGBP(res.totalReg27Ceiling) +
        (res.totalAncillaryCeiling > 0 ? " + Reg 41(4) ceiling " + fmtGBP(res.totalAncillaryCeiling) : "") +
        " (Combined statutory ceiling: " + fmtGBP(res.totalCombinedCeiling) + "; actual authority penalties vary).";
    } else {
      var mRes = E.calcReg41Portfolio(multiProps);
      if (!mRes.valid) {
        setCalcAlert(mRes.errors, []);
        totalEl.textContent = "Check inputs";
        perUnitEl.textContent = "—";
        shortEl.textContent = "—";
        ancEl.textContent = "—";
        clampEl.textContent = "Validation error";
        formulaEl.textContent = "Fix invalid Rateable Value rows in the multi-property schedule.";
        lastCalcSummary = "";
        return;
      }

      var shortAll = E.calcReg41Portfolio(multiProps.map(function (p) {
        return { ref: p.ref, rv: p.rv, duration: "under_3_months", falseExemption: p.falseExemption, complianceNotice: false };
      }));
      var longAll = E.calcReg41Portfolio(multiProps.map(function (p) {
        return { ref: p.ref, rv: p.rv, duration: "3_months_or_more", falseExemption: p.falseExemption, complianceNotice: false };
      }));

      setCalcAlert([], mRes.warnings);
      totalEl.textContent = fmtGBP(mRes.totalCombinedCeiling);
      var avgUnit = mRes.propertyCount > 0 ? Math.round(mRes.totalReg27Ceiling / mRes.propertyCount) : 0;
      perUnitEl.textContent = fmtGBP(avgUnit);
      shortEl.textContent = fmtGBP(shortAll.totalCombinedCeiling);
      ancEl.textContent = fmtGBP(mRes.totalAncillaryCeiling);
      clampEl.textContent = mRes.propertyCount + " individual property RVs";

      var maxBarM = Math.max(longAll.totalCombinedCeiling, mRes.totalCombinedCeiling, 1);
      barShortLbl.textContent = fmtGBP(shortAll.totalCombinedCeiling);
      barLongLbl.textContent = fmtGBP(longAll.totalCombinedCeiling);
      barShort.style.width = (shortAll.totalCombinedCeiling > 0 ? Math.max(3, (shortAll.totalCombinedCeiling / maxBarM) * 100) : 0) + "%";
      barLong.style.width = (longAll.totalCombinedCeiling > 0 ? Math.max(3, (longAll.totalCombinedCeiling / maxBarM) * 100) : 0) + "%";

      var lineBreakdown = mRes.items.map(function (it) {
        return it.ref + ": " + fmtGBP(it.result.combinedMaxCeiling);
      }).join(" | ");
      formulaEl.textContent = "Per-property ceilings: " + (lineBreakdown || "None") +
        ". Aggregate Reg 27 ceiling = " + fmtGBP(mRes.totalReg27Ceiling) +
        (mRes.totalAncillaryCeiling > 0 ? "; Reg 41(4) ceiling = " + fmtGBP(mRes.totalAncillaryCeiling) : "") + ".";

      lastCalcSummary =
        "Multi-Property Reg 41 Schedule (" + mRes.propertyCount + " units): Reg 27 ceiling " +
        fmtGBP(mRes.totalReg27Ceiling) + ", Reg 41(4) ceiling " + fmtGBP(mRes.totalAncillaryCeiling) +
        ", combined statutory ceiling " + fmtGBP(mRes.totalCombinedCeiling) + ".";
    }
  }

  document.querySelectorAll("[data-calc-mode]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      document.querySelectorAll("[data-calc-mode]").forEach(function (b) {
        b.classList.remove("active");
        b.setAttribute("aria-selected", "false");
      });
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");
      calcMode = btn.dataset.calcMode;
      homoPane.style.display = calcMode === "homogeneous" ? "block" : "none";
      multiPane.style.display = calcMode === "heterogeneous" ? "block" : "none";
      updateCalc();
    });
  });

  if (rvInput && rvRange) {
    rvInput.addEventListener("input", function () {
      var n = Number(rvInput.value);
      if (Number.isFinite(n) && n >= 0) {
        rvRange.value = Math.min(1500000, Math.max(0, n));
      }
      updateCalc();
    });
    rvRange.addEventListener("input", function () {
      rvInput.value = rvRange.value;
      updateCalc();
    });
  }
  if (fgInput && fgRange) {
    fgInput.addEventListener("input", function () {
      var n = Number(fgInput.value);
      if (Number.isFinite(n) && n >= 0) {
        fgRange.value = Math.min(40, Math.max(0, n));
      }
      updateCalc();
    });
    fgRange.addEventListener("input", function () {
      fgInput.value = fgRange.value;
      updateCalc();
    });
  }
  [falseExCheck, compNoticeCheck].forEach(function (el) {
    if (el) el.addEventListener("change", updateCalc);
  });
  if (tierShortBtn && tierLongBtn) {
    tierShortBtn.addEventListener("click", function () {
      activeTier = "under_3_months";
      tierShortBtn.classList.add("active");
      tierShortBtn.setAttribute("aria-pressed", "true");
      tierLongBtn.classList.remove("active");
      tierLongBtn.setAttribute("aria-pressed", "false");
      updateCalc();
    });
    tierLongBtn.addEventListener("click", function () {
      activeTier = "3_months_or_more";
      tierLongBtn.classList.add("active");
      tierLongBtn.setAttribute("aria-pressed", "true");
      tierShortBtn.classList.remove("active");
      tierShortBtn.setAttribute("aria-pressed", "false");
      updateCalc();
    });
  }

  if (multiListEl) {
    multiListEl.addEventListener("input", function (e) {
      var row = e.target.closest(".mp-row");
      if (!row) return;
      var idx = Number(row.dataset.mpIdx);
      if (e.target.classList.contains("mp-ref")) multiProps[idx].ref = e.target.value;
      if (e.target.classList.contains("mp-rv")) multiProps[idx].rv = e.target.value === "" ? NaN : Number(e.target.value);
      updateCalc();
    });
    multiListEl.addEventListener("change", function (e) {
      var row = e.target.closest(".mp-row");
      if (!row) return;
      var idx = Number(row.dataset.mpIdx);
      if (e.target.classList.contains("mp-dur")) multiProps[idx].duration = e.target.value;
      if (e.target.classList.contains("mp-anc")) multiProps[idx].falseExemption = e.target.checked;
      updateCalc();
    });
    multiListEl.addEventListener("click", function (e) {
      if (e.target.classList.contains("mp-del")) {
        var row = e.target.closest(".mp-row");
        var idx = Number(row.dataset.mpIdx);
        multiProps.splice(idx, 1);
        renderMultiPropRows();
        updateCalc();
      }
    });
    renderMultiPropRows();
  }

  var addPropBtn = document.getElementById("addMultiPropBtn");
  if (addPropBtn) {
    addPropBtn.addEventListener("click", function () {
      multiProps.push({
        ref: "Unit-" + (multiProps.length + 1),
        rv: 120000,
        duration: "3_months_or_more",
        falseExemption: false,
        complianceNotice: false
      });
      renderMultiPropRows();
      updateCalc();
    });
  }

  var attachCalcBtn = document.getElementById("attachCalcBtn");
  if (attachCalcBtn) {
    attachCalcBtn.addEventListener("click", function () {
      if (!lastCalcSummary) {
        showToast("Fix invalid calculator inputs first");
        return;
      }
      var notes = document.getElementById("fNotes");
      notes.value = lastCalcSummary + (notes.value.trim() ? "\n" + notes.value.trim() : "");
      document.getElementById("contact").scrollIntoView({ behavior: "smooth" });
      showToast("Exposure summary attached to Pilot Request");
    });
  }

  updateCalc();

  // ---- Phases 4, 5, 6: Dashboard Tabs, Portfolio, Timeline, Evidence ----
  document.querySelectorAll(".dash-tab").forEach(function (tab) {
    tab.addEventListener("click", function () {
      document.querySelectorAll(".dash-tab").forEach(function (t) {
        t.classList.remove("active");
        t.setAttribute("aria-selected", "false");
      });
      document.querySelectorAll(".dash-panel").forEach(function (p) {
        p.classList.remove("active");
      });
      tab.classList.add("active");
      tab.setAttribute("aria-selected", "true");
      var panel = document.getElementById(tab.getAttribute("aria-controls"));
      if (panel) panel.classList.add("active");
    });
  });

  var activeFilter = "all";
  var sortKey = "ref";
  var sortAsc = true;
  var filteredAssets = E.DEMO_PORTFOLIO.slice();
  var lastFocusedTrigger = null;

  function statusBadgeClass(st) {
    if (st === "VERIFIED") return "st-verified";
    if (st === "UNVERIFIED") return "st-unverified";
    if (st === "MISSING") return "st-missing";
    if (st === "EXPIRED") return "st-expired";
    return "st-review";
  }

  function bandBadgeClass(band) {
    if (!band || band === "Missing") return "band-missing";
    return "band-" + band.toLowerCase();
  }

  function renderPortfolio() {
    var q = (document.getElementById("sampleSearch").value || "").trim().toLowerCase();
    var secFilter = document.getElementById("sectorFilter").value;
    var verFilter = document.getElementById("verFilter").value;

    filteredAssets = E.DEMO_PORTFOLIO.filter(function (a) {
      var tl = E.classifyEpcTimeline(a, E.REFERENCE_DATE);
      if (activeFilter === "critical" && a.epcRating !== "F" && a.epcRating !== "G") return false;
      if (activeFilter === "watch2031" && !(a.floorAreaSqm > 1000 && a.epcRating !== "A" && a.epcRating !== "B")) return false;
      if (activeFilter === "expiry" && !(tl.status === "EXPIRED" || tl.status === "APPROACHING_EXPIRY" || tl.status === "MISSING")) return false;
      if (activeFilter === "compliant" && ["A", "B", "C"].indexOf(a.epcRating) === -1) return false;
      if (secFilter !== "ALL" && a.sector !== secFilter) return false;
      if (verFilter !== "ALL" && a.verificationStatus !== verFilter) return false;
      if (!q) return true;
      return (
        a.ref + " " + a.address + " " + a.city + " " + a.sector + " " +
        a.epcRating + " " + a.meesApplicability + " " + a.verificationStatus + " " + a.recommendedAction
      ).toLowerCase().indexOf(q) !== -1;
    });

    filteredAssets.sort(function (a, b) {
      var va, vb;
      if (sortKey === "floorAreaSqm" || sortKey === "rateableValue") {
        va = a[sortKey];
        vb = b[sortKey];
      } else if (sortKey === "reg41Ceiling") {
        va = (a.epcRating === "F" || a.epcRating === "G") ? E.calcReg41Property({ rv: a.rateableValue, duration: "3_months_or_more" }).reg27Ceiling : 0;
        vb = (b.epcRating === "F" || b.epcRating === "G") ? E.calcReg41Property({ rv: b.rateableValue, duration: "3_months_or_more" }).reg27Ceiling : 0;
      } else if (sortKey === "expiryDate") {
        va = a.expiryDate || "0000-00-00";
        vb = b.expiryDate || "0000-00-00";
      } else {
        va = String(a[sortKey] || "");
        vb = String(b[sortKey] || "");
      }
      if (va < vb) return sortAsc ? -1 : 1;
      if (va > vb) return sortAsc ? 1 : -1;
      return 0;
    });

    // Update KPI summary
    var totalRv = E.DEMO_PORTFOLIO.reduce(function (s, a) { return s + a.rateableValue; }, 0);
    var fgList = E.DEMO_PORTFOLIO.filter(function (a) { return a.epcRating === "F" || a.epcRating === "G"; });
    var fgCeiling = fgList.reduce(function (s, a) {
      return s + E.calcReg41Property({ rv: a.rateableValue, duration: "3_months_or_more" }).reg27Ceiling;
    }, 0);
    var expMissing = E.DEMO_PORTFOLIO.filter(function (a) {
      var t = E.classifyEpcTimeline(a, E.REFERENCE_DATE).status;
      return t === "EXPIRED" || t === "MISSING";
    }).length;
    var watch2031 = E.DEMO_PORTFOLIO.filter(function (a) {
      return a.floorAreaSqm > 1000 && a.epcRating !== "A" && a.epcRating !== "B";
    }).length;

    document.getElementById("kpiTotalAssets").textContent = String(E.DEMO_PORTFOLIO.length);
    document.getElementById("kpiFgFlagged").textContent = String(fgList.length);
    document.getElementById("kpiWatch2031").textContent = String(watch2031);
    document.getElementById("kpiExpMissing").textContent = String(expMissing);
    document.getElementById("kpiTotalCeiling").textContent = fmtGBP(fgCeiling);
    document.getElementById("kpiTotalRv").textContent = "Demo RV Sum: " + fmtGBP(totalRv);

    var body = document.getElementById("sampleBody");
    if (filteredAssets.length === 0) {
      body.innerHTML =
        '<tr><td colspan="10" style="text-align:center;padding:28px;color:var(--slate-500);">' +
        'No illustrative properties match your current filter criteria. ' +
        '<button type="button" class="btn btn-outline btn-xs" id="resetSampleInline">Reset Filters</button>' +
        "</td></tr>";
      var rBtn = document.getElementById("resetSampleInline");
      if (rBtn) rBtn.addEventListener("click", resetPortfolioFilters);
    } else {
      body.innerHTML = filteredAssets.map(function (a) {
        var isFg = a.epcRating === "F" || a.epcRating === "G";
        var ceiling = isFg ? fmtGBP(E.calcReg41Property({ rv: a.rateableValue, duration: "3_months_or_more" }).reg27Ceiling) : "—";
        return (
          '<tr data-ref="' + esc(a.ref) + '">' +
            '<td><button type="button" class="ref-link-btn" data-open-ref="' + esc(a.ref) + '">' + esc(a.ref) + "</button></td>" +
            "<td><strong>" + esc(a.address) + "</strong><br><span style=\"font-size:11.5px;color:var(--slate-500);\">" + esc(a.city) + " &middot; " + esc(a.sector) + "</span></td>" +
            '<td><span class="band-badge ' + bandBadgeClass(a.epcRating) + '">' + esc(a.epcRating) + "</span></td>" +
            '<td class="num">' + esc(a.lodgementDate || "Missing") + "<br><span style=\"font-size:11.5px;color:var(--slate-500);\">Exp: " + esc(a.expiryDate || "Missing") + "</span></td>" +
            '<td class="num">' + NUM.format(a.floorAreaSqm) + " m&sup2;</td>" +
            '<td class="num">' + fmtGBP(a.rateableValue) + "</td>" +
            "<td>" + esc(a.meesApplicability) + "</td>" +
            '<td><span class="badge-status ' + statusBadgeClass(a.verificationStatus) + '">' + esc(a.verificationStatus) + "</span></td>" +
            '<td class="num" style="font-weight:700;color:' + (isFg ? "var(--crimson)" : "var(--slate-500)") + ';">' + esc(ceiling) + "</td>" +
            "<td>" + esc(a.recommendedAction) + "</td>" +
          "</tr>"
        );
      }).join("");
    }
    document.getElementById("sampleCount").textContent = "Showing " + filteredAssets.length + " of " + E.DEMO_PORTFOLIO.length + " illustrative properties.";
  }

  function resetPortfolioFilters() {
    activeFilter = "all";
    document.querySelectorAll(".chip").forEach(function (c) {
      c.classList.toggle("active", c.dataset.filter === "all");
    });
    document.getElementById("sampleSearch").value = "";
    document.getElementById("sectorFilter").value = "ALL";
    document.getElementById("verFilter").value = "ALL";
    renderPortfolio();
  }

  document.querySelectorAll(".chip").forEach(function (btn) {
    btn.addEventListener("click", function () {
      document.querySelectorAll(".chip").forEach(function (c) { c.classList.remove("active"); });
      btn.classList.add("active");
      activeFilter = btn.dataset.filter;
      renderPortfolio();
    });
  });

  ["sampleSearch", "sectorFilter", "verFilter"].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.addEventListener(id === "sampleSearch" ? "input" : "change", renderPortfolio);
  });

  document.querySelectorAll("[data-sort]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var key = btn.dataset.sort;
      if (sortKey === key) sortAsc = !sortAsc;
      else { sortKey = key; sortAsc = true; }
      document.querySelectorAll("th[aria-sort]").forEach(function (th) { th.setAttribute("aria-sort", "none"); });
      var th = btn.closest("th");
      if (th) th.setAttribute("aria-sort", sortAsc ? "ascending" : "descending");
      renderPortfolio();
    });
  });

  document.getElementById("exportCsvBtn").addEventListener("click", function () {
    var csvStr = E.buildPortfolioCsv(filteredAssets, { includeMetadata: true });
    downloadBytes(new TextEncoder().encode(csvStr), "uk_meesradar_illustrative_portfolio.csv", "text/csv;charset=utf-8;");
    showToast("Exported filtered portfolio CSV (" + filteredAssets.length + " rows)");
  });

  // ---- Property Detail Modal (All 14 Fields + Individual Property Report Export) ----
  var activeModalAsset = null;
  function openAssetModal(ref, triggerEl) {
    var asset = E.DEMO_PORTFOLIO.find(function (a) { return a.ref === ref; });
    if (!asset) return;
    activeModalAsset = asset;
    lastFocusedTrigger = triggerEl || document.activeElement;

    var tl = E.classifyEpcTimeline(asset, E.REFERENCE_DATE);
    var isFg = asset.epcRating === "F" || asset.epcRating === "G";
    var shortC = E.calcReg41Property({ rv: asset.rateableValue, duration: "under_3_months" }).reg27Ceiling;
    var longC = E.calcReg41Property({ rv: asset.rateableValue, duration: "3_months_or_more" }).reg27Ceiling;

    document.getElementById("modalRef").textContent = asset.ref + " · ILLUSTRATIVE DEMO PROPERTY";
    document.getElementById("modalTitle").textContent = asset.address;
    var fields = [
      ["1. Property Reference", asset.ref],
      ["2. City & Sector", asset.city + " · " + asset.sector],
      ["3. EPC Rating", asset.epcRating],
      ["4. Lodgement Date", asset.lodgementDate || "Missing"],
      ["5. Expiry Date", (asset.expiryDate || "Missing") + " (" + tl.label + ")"],
      ["6. Floor Area", NUM.format(asset.floorAreaSqm) + " m²" + (asset.floorAreaSqm > 1000 ? " (>1,000 m² 2031 watch)" : " (<=1,000 m²)")],
      ["7. Est. Rateable Value", fmtGBP(asset.rateableValue)],
      ["8. MEES Applicability", asset.meesApplicability],
      ["9. Exemption Status", asset.exemptionStatus],
      ["10. Verification Status", asset.verificationStatus],
      ["11. Reg 41 Ceiling (<3m / 3+m)", isFg ? (fmtGBP(shortC) + " / " + fmtGBP(longC)) : "Not Band F/G today (Ref ceiling: " + fmtGBP(longC) + ")"],
      ["12. Management Ref", asset.evidence ? asset.evidence.managementRef : "Demo Desk"]
    ];
    document.getElementById("modalGrid").innerHTML = fields.map(function (kv) {
      return '<div class="m-kv"><span>' + esc(kv[0]) + '</span><strong>' + esc(kv[1]) + "</strong></div>";
    }).join("");
    document.getElementById("modalNote").innerHTML =
      "<strong>13. Potential Regulatory Risk:</strong> " + esc(asset.regulatoryRisk) +
      "<br><br><strong>14. Recommended Next Action:</strong> " + esc(asset.recommendedAction) +
      "<br><br><strong>Outstanding Evidence:</strong> " + esc(asset.evidence ? asset.evidence.outstandingInfo : "None");

    document.getElementById("assetModal").classList.add("open");
    document.getElementById("modalClose").focus();
  }

  function closeModal() {
    document.getElementById("assetModal").classList.remove("open");
    if (lastFocusedTrigger && typeof lastFocusedTrigger.focus === "function") {
      lastFocusedTrigger.focus();
    }
  }

  document.getElementById("sampleBody").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-open-ref]");
    var tr = e.target.closest("tr[data-ref]");
    if (btn) {
      openAssetModal(btn.dataset.openRef, btn);
    } else if (tr) {
      openAssetModal(tr.dataset.ref, tr.querySelector(".ref-link-btn"));
    }
  });
  document.getElementById("modalClose").addEventListener("click", closeModal);
  document.getElementById("modalCloseBtn").addEventListener("click", closeModal);
  document.getElementById("modalAuditBtn").addEventListener("click", closeModal);
  document.getElementById("assetModal").addEventListener("click", function (e) {
    if (e.target.id === "assetModal") closeModal();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeModal();
  });

  document.getElementById("modalDlPdf").addEventListener("click", function () {
    if (!activeModalAsset) return;
    var model = RG.buildReportModel("A", E.DEMO_PORTFOLIO, { propertyRef: activeModalAsset.ref });
    downloadBytes(RG.buildPdfBytes(model), "MEESRadar_Report_A_" + activeModalAsset.ref + ".pdf", "application/pdf");
    showToast("Downloaded Individual PDF Report for " + activeModalAsset.ref);
  });
  document.getElementById("modalDlXlsx").addEventListener("click", function () {
    if (!activeModalAsset) return;
    var model = RG.buildReportModel("A", E.DEMO_PORTFOLIO, { propertyRef: activeModalAsset.ref });
    downloadBytes(RG.buildXlsxBytes(model), "MEESRadar_Report_A_" + activeModalAsset.ref + ".xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    showToast("Downloaded Individual Excel Report for " + activeModalAsset.ref);
  });

  // ---- Phase 5: EPC Expiry & Timeline Renderer ----
  function renderTimeline() {
    var filterVal = document.getElementById("timelineFilter").value;
    var counts = { EXPIRED: 0, APPROACHING: 0, MISSING: 0, RECENT_UPDATE: 0, REVIEW: 0, VALID: 0 };
    var rows = [];
    E.DEMO_PORTFOLIO.forEach(function (a) {
      var tl = E.classifyEpcTimeline(a, E.REFERENCE_DATE);
      if (tl.status === "EXPIRED") counts.EXPIRED++;
      else if (tl.status === "APPROACHING_EXPIRY" || tl.status === "EXPIRING_12M") counts.APPROACHING++;
      else if (tl.status === "MISSING") counts.MISSING++;
      else if (tl.status === "RECENT_UPDATE") counts.RECENT_UPDATE++;
      else counts.VALID++;
      if (a.verificationStatus === "REQUIRES PROFESSIONAL REVIEW") counts.REVIEW++;

      if (filterVal !== "ALL") {
        if (filterVal === "APPROACHING" && tl.status !== "APPROACHING_EXPIRY" && tl.status !== "EXPIRING_12M") return;
        if (filterVal === "REVIEW" && a.verificationStatus !== "REQUIRES PROFESSIONAL REVIEW") return;
        if (filterVal !== "APPROACHING" && filterVal !== "REVIEW" && tl.status !== filterVal) return;
      }
      rows.push({ asset: a, tl: tl });
    });

    document.getElementById("tlExpiredCnt").textContent = String(counts.EXPIRED);
    document.getElementById("tlApproachingCnt").textContent = String(counts.APPROACHING);
    document.getElementById("tlMissingCnt").textContent = String(counts.MISSING);
    document.getElementById("tlRecentCnt").textContent = String(counts.RECENT_UPDATE);
    document.getElementById("tlReviewCnt").textContent = String(counts.REVIEW);

    var tb = document.getElementById("timelineBody");
    tb.innerHTML = rows.map(function (item) {
      var a = item.asset;
      var tl = item.tl;
      var badgeCls = tl.status === "EXPIRED" || tl.status === "MISSING" ? "st-expired" :
        (tl.status === "APPROACHING_EXPIRY" || tl.status === "EXPIRING_12M" ? "st-unverified" :
          (tl.status === "RECENT_UPDATE" ? "st-review" : "st-verified"));
      return (
        "<tr>" +
          '<td><strong class="num">' + esc(a.ref) + "</strong></td>" +
          "<td>" + esc(a.address) + "</td>" +
          '<td><span class="band-badge ' + bandBadgeClass(a.epcRating) + '">' + esc(a.epcRating) + "</span></td>" +
          '<td class="num">' + esc(a.lodgementDate || "Missing") + "</td>" +
          '<td class="num">' + esc(a.expiryDate || "Missing") + "</td>" +
          '<td><span class="badge-status ' + badgeCls + '">' + esc(tl.label) + "</span></td>" +
          "<td>" + esc(tl.legalNote) + "</td>" +
        "</tr>"
      );
    }).join("");
  }
  document.getElementById("timelineFilter").addEventListener("change", renderTimeline);

  // ---- Phase 6: Evidence Management Renderer ----
  function renderEvidence() {
    var evFilter = document.getElementById("evidenceFilter").value;
    var items = E.DEMO_PORTFOLIO.filter(function (a) {
      return evFilter === "ALL" || a.verificationStatus === evFilter;
    });
    var tb = document.getElementById("evidenceBody");
    tb.innerHTML = items.map(function (a) {
      var ev = a.evidence || {};
      var urlsHtml = (ev.sourceUrls || []).map(function (u, i) {
        return '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer" style="color:var(--emerald);font-weight:700;text-decoration:underline;">Source ' + (i + 1) + "</a>";
      }).join(" &middot; ");
      return (
        "<tr>" +
          '<td><strong class="num">' + esc(a.ref) + "</strong><br><span style=\"font-size:11.5px;color:var(--slate-500);\">" + esc(ev.managementRef || "") + "</span></td>" +
          '<td><span class="badge-status ' + statusBadgeClass(a.verificationStatus) + '">' + esc(a.verificationStatus) + "</span></td>" +
          '<td><span class="badge-status ' + statusBadgeClass(ev.epcCertificate) + '">' + esc(ev.epcCertificate) + "</span></td>" +
          '<td><span class="badge-status ' + statusBadgeClass(ev.floorAreaEvidence) + '">' + esc(ev.floorAreaEvidence) + "</span></td>" +
          "<td>" + esc(ev.rvSource || "") + "</td>" +
          '<td><span class="badge-status ' + statusBadgeClass(ev.exemptionEvidence) + '">' + esc(ev.exemptionEvidence) + "</span></td>" +
          '<td class="num">' + esc(ev.assessmentDate || "Missing") + "<br><span style=\"font-size:11.5px;color:var(--slate-500);\">Checked: " + esc(ev.lastVerifiedDate) + "</span></td>" +
          "<td>" + urlsHtml + "</td>" +
          "<td>" + esc(ev.outstandingInfo || "None") + "</td>" +
        "</tr>"
      );
    }).join("");
  }
  document.getElementById("evidenceFilter").addEventListener("change", renderEvidence);

  renderPortfolio();
  renderTimeline();
  renderEvidence();

  // ---- Phase 7: Report Generator Studio ----
  var repTypeSel = document.getElementById("reportTypeSelect");
  var repPropSel = document.getElementById("reportPropertySelect");
  var repPeriodIn = document.getElementById("reportPeriodInput");

  if (repPropSel) {
    repPropSel.innerHTML = E.DEMO_PORTFOLIO.map(function (a) {
      return '<option value="' + esc(a.ref) + '">' + esc(a.ref + " — " + a.city + " (" + a.sector + ", Band " + a.epcRating + ")") + "</option>";
    }).join("");
  }

  function currentReportModel() {
    var code = repTypeSel.value;
    if (repPropSel) {
      repPropSel.disabled = code !== "A";
    }
    return RG.buildReportModel(code, E.DEMO_PORTFOLIO, {
      propertyRef: repPropSel ? repPropSel.value : "MR-101",
      reportingPeriod: repPeriodIn && repPeriodIn.value.trim() ? repPeriodIn.value.trim() : "Q4 2026 Screening Baseline (England & Wales)"
    });
  }

  function renderReportPreview() {
    var m = currentReportModel();
    document.getElementById("repPrevTitle").textContent = "Report " + m.reportCode + ": " + m.title;
    document.getElementById("repPrevMeta").innerHTML =
      "<li><strong>Generated Date:</strong> " + esc(m.generatedDate) + "</li>" +
      "<li><strong>Reporting Period:</strong> " + esc(m.reportingPeriod) + "</li>" +
      "<li><strong>Property References:</strong> " + esc(m.propertyReferences.join(", ")) + "</li>" +
      "<li><strong>Verification Status:</strong> " + esc(m.verificationStatus) + "</li>" +
      "<li><strong>Data Sources:</strong> " + esc(m.dataSources[0]) + " (+ VOA &amp; PRS Register)</li>" +
      "<li><strong>Methodology &amp; Limitations:</strong> Included in all Excel tabs, PDF sections, and CSV footers.</li>";
  }

  if (repTypeSel) {
    [repTypeSel, repPropSel, repPeriodIn].forEach(function (el) {
      if (el) el.addEventListener("change", renderReportPreview);
    });
    document.getElementById("dlReportXlsx").addEventListener("click", function () {
      var m = currentReportModel();
      downloadBytes(RG.buildXlsxBytes(m), "UK_MEESRadar_Report_" + m.reportCode + ".xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      showToast("Downloaded Excel report (.xlsx)");
    });
    document.getElementById("dlReportPdf").addEventListener("click", function () {
      var m = currentReportModel();
      downloadBytes(RG.buildPdfBytes(m), "UK_MEESRadar_Report_" + m.reportCode + ".pdf", "application/pdf");
      showToast("Downloaded PDF report (.pdf)");
    });
    document.getElementById("dlReportCsv").addEventListener("click", function () {
      var m = currentReportModel();
      var csv = RG.buildCsvReport(m);
      downloadBytes(new TextEncoder().encode(csv), "UK_MEESRadar_Report_" + m.reportCode + ".csv", "text/csv;charset=utf-8;");
      showToast("Downloaded CSV report (.csv)");
    });
    var printBtn = document.getElementById("openPrintReport");
    if (printBtn) {
      printBtn.addEventListener("click", function () {
        var m = currentReportModel();
        var win = window.open("", "_blank", "noopener,noreferrer");
        if (win) {
          win.document.open();
          win.document.write(RG.buildPrintHtml(m));
          win.document.close();
        } else {
          showToast("Popup blocked — allow popups or use Download PDF");
        }
      });
    }
    renderReportPreview();
  }

  // ---- Phase 8: Pricing Currency & Package Selection ----
  document.querySelectorAll(".curr-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      document.querySelectorAll(".curr-btn").forEach(function (b) {
        b.classList.remove("active");
        b.setAttribute("aria-pressed", "false");
      });
      btn.classList.add("active");
      btn.setAttribute("aria-pressed", "true");
      var isUsd = btn.dataset.curr === "USD";
      document.querySelectorAll("[data-gbp]").forEach(function (el) {
        el.textContent = isUsd ? el.dataset.usd : el.dataset.gbp;
      });
    });
  });

  document.querySelectorAll("[data-select-pkg]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var sel = document.getElementById("fPkg");
      sel.value = btn.dataset.selectPkg;
      document.getElementById("contact").scrollIntoView({ behavior: "smooth" });
      showToast("Selected: " + btn.dataset.selectPkg.split(" (")[0]);
    });
  });

  // ---- Phase 9: Pilot Request Form ----
  var latestBriefText = "";
  var briefForm = document.getElementById("briefForm");
  var fieldMap = {
    fullName: "fName",
    businessEmail: "fEmail",
    organisation: "fFirm",
    portfolioSize: "fUnits",
    propertyLocation: "fLocation",
    requiredPackage: "fPkg",
    desiredDate: "fDate",
    humanAnswer: "fHuman"
  };

  function clearFieldErrors() {
    Object.keys(fieldMap).forEach(function (k) {
      var input = document.getElementById(fieldMap[k]);
      if (!input) return;
      input.setAttribute("aria-invalid", "false");
      var wrap = input.closest(".field");
      if (wrap) wrap.classList.remove("invalid");
    });
    var formErr = document.getElementById("formErr");
    if (formErr) { formErr.style.display = "none"; formErr.textContent = ""; }
  }

  if (briefForm) {
    briefForm.addEventListener("submit", function (e) {
      e.preventDefault();
      clearFieldErrors();
      var res = E.validatePilotForm({
        fullName: document.getElementById("fName").value,
        businessEmail: document.getElementById("fEmail").value,
        organisation: document.getElementById("fFirm").value,
        portfolioSize: document.getElementById("fUnits").value,
        propertyLocation: document.getElementById("fLocation").value,
        requiredPackage: document.getElementById("fPkg").value,
        desiredDate: document.getElementById("fDate").value,
        scopeNotes: document.getElementById("fNotes").value,
        honeypot: document.getElementById("fWebsiteTrap").value,
        humanAnswer: document.getElementById("fHuman").value
      });

      if (!res.valid) {
        Object.keys(res.fieldErrors).forEach(function (k) {
          if (k === "_form") {
            var fe = document.getElementById("formErr");
            fe.textContent = res.fieldErrors[k];
            fe.style.display = "block";
            return;
          }
          var inp = document.getElementById(fieldMap[k]);
          if (inp) {
            inp.setAttribute("aria-invalid", "true");
            var wrap = inp.closest(".field");
            if (wrap) {
              wrap.classList.add("invalid");
              var errSpan = wrap.querySelector(".field-err");
              if (errSpan) errSpan.textContent = res.fieldErrors[k];
            }
          }
        });
        var firstInv = briefForm.querySelector(".field.invalid input, .field.invalid select");
        if (firstInv) firstInv.focus();
        return;
      }

      latestBriefText = res.briefText;
      document.getElementById("briefText").textContent = res.briefText;
      document.getElementById("mailtoLink").href = res.mailtoHref;
      document.getElementById("briefOutput").style.display = "block";
      showToast("Email brief generated locally — send manually via your email client");
    });

    document.getElementById("copyBriefBtn").addEventListener("click", function () {
      if (!latestBriefText) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(latestBriefText).then(function () { showToast("Brief copied to clipboard"); });
      } else {
        var ta = document.createElement("textarea");
        ta.value = latestBriefText;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        showToast("Brief copied to clipboard");
      }
    });

    document.getElementById("dlBriefBtn").addEventListener("click", function () {
      if (!latestBriefText) return;
      downloadBytes(new TextEncoder().encode(latestBriefText), "meesradar_pilot_brief.txt", "text/plain;charset=utf-8;");
      showToast("Downloaded meesradar_pilot_brief.txt");
    });
  }

  // ---- FAQ Accordion ----
  document.querySelectorAll(".faq-q").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var item = btn.parentElement;
      var isOpen = item.classList.toggle("open");
      btn.setAttribute("aria-expanded", isOpen ? "true" : "false");
    });
  });
})();
