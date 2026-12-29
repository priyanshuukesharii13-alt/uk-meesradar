(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./mees-engine.js"));
  } else {
    root.MEESReportGenerator = factory(root.MEESEngine);
  }
})(typeof self !== "undefined" ? self : this, function (Engine) {
  "use strict";

  var REPORT_TYPES = {
    A: { code: "A", name: "Individual Property Risk Report" },
    B: { code: "B", name: "Portfolio Summary Report" },
    C: { code: "C", name: "EPC Expiry Report" },
    D: { code: "D", name: "Regulation 41 Exposure Report" },
    E: { code: "E", name: "Missing Evidence Report" },
    F: { code: "F", name: "Management Executive Summary" }
  };

  function todayISO() {
    return (Engine && Engine.REFERENCE_DATE) || new Date().toISOString().slice(0, 10);
  }

  function formatMoney(n) {
    return Engine ? Engine.formatGBP(n) : ("GBP " + Math.round(Number(n) || 0));
  }

  /**
   * Build a standardized structured report model for Report Types A-F.
   */
  function buildReportModel(typeCode, portfolio, options) {
    var opts = options || {};
    var assets = Array.isArray(portfolio) && portfolio.length > 0 ? portfolio : (Engine ? Engine.DEMO_PORTFOLIO : []);
    var code = String(typeCode || "B").toUpperCase();
    if (!REPORT_TYPES[code]) code = "B";

    var generatedDate = opts.generatedDate || todayISO();
    var reportingPeriod = opts.reportingPeriod || "Q4 2026 Screening Baseline (England & Wales)";
    var selectedRef = opts.propertyRef || (assets[0] ? assets[0].ref : "MR-101");
    var dataNotice = opts.dataNotice || "ILLUSTRATIVE DEMO DATASET — Fictional property records for product demonstration only.";

    var targetAssets = assets;
    if (code === "A") {
      var found = assets.filter(function (a) { return a.ref === selectedRef; });
      targetAssets = found.length > 0 ? found : [assets[0]];
    }

    var propertyRefs = targetAssets.map(function (a) { return a.ref; });
    var totalArea = 0;
    var totalRv = 0;
    var fgAssets = [];
    var expiredCount = 0;
    var approachingCount = 0;
    var missingCount = 0;
    var verifiedCount = 0;
    var needsReviewCount = 0;
    var totalShortCeiling = 0;
    var totalLongCeiling = 0;

    for (var i = 0; i < targetAssets.length; i++) {
      var a = targetAssets[i];
      totalArea += Number(a.floorAreaSqm) || 0;
      totalRv += Number(a.rateableValue) || 0;
      var tl = Engine.classifyEpcTimeline(a, generatedDate);
      if (tl.status === "EXPIRED") expiredCount++;
      if (tl.status === "APPROACHING_EXPIRY" || tl.status === "EXPIRING_12M") approachingCount++;
      if (tl.status === "MISSING") missingCount++;
      if (a.verificationStatus === "VERIFIED") verifiedCount++;
      if (a.verificationStatus !== "VERIFIED") needsReviewCount++;
      if (a.epcRating === "F" || a.epcRating === "G") {
        fgAssets.push(a);
        totalShortCeiling += Engine.calcReg41Property({ rv: a.rateableValue, duration: "under_3_months" }).reg27Ceiling;
        totalLongCeiling += Engine.calcReg41Property({ rv: a.rateableValue, duration: "3_months_or_more" }).reg27Ceiling;
      }
    }

    var dataSources = [
      "GOV.UK Non-Domestic Energy Performance Certificate (EPC) Register (England & Wales) — Illustrative Demo Snapshot",
      "Valuation Office Agency (VOA) Non-Domestic Rating List — Illustrative Demo Values",
      "GOV.UK PRS Exemptions Register — Public Screening Reference",
      "SI 2015/962 Reg 41 Statutory Formula & DESNZ 18 June 2026 Interim Response / 4 Nov 2026 Bill Factsheet"
    ];

    var calculationMethodology = [
      "1. Regulation 41(2) (<3 months Reg 27 breach): Statutory maximum financial penalty ceiling = min(£50,000, max(£5,000, 10% x Rateable Value)).",
      "2. Regulation 41(3) (3+ months Reg 27 breach): Statutory maximum financial penalty ceiling = min(£150,000, max(£10,000, 20% x Rateable Value)).",
      "3. Regulation 41(4) (False/misleading exemption registration under Reg 36(2) or compliance notice breach under Reg 37): up to £5,000 ceiling + publication penalty.",
      "4. Policy Watchlist (>1,000 m2): Flagged separately against DESNZ 18 June 2026 policy intention for 2031 EPC B (pending secondary legislation); <=1,000 m2 retains EPC E intent."
    ];

    var assumptions = [
      "All sample addresses, UPRNs, EPC ratings, dates, and Rateable Values in demo mode are fictional illustrative placeholders.",
      "Regulation 41 calculations show maximum statutory penalty ceilings only; actual penalties are set at local enforcement authority discretion.",
      "An expired EPC does NOT automatically prove a legal MEES breach without verifying tenancy, EPC requirement, and exemptions."
    ];

    var limitations = [
      "Public-data screening only: UK MEESRadar is independent and NOT affiliated with GOV.UK, DESNZ, or VOA.",
      "This report does NOT constitute legal advice, RICS valuation advice, or an accredited Non-Domestic EPC assessment.",
      "Lease exclusions (<=6 months or >99 years), unregistered works, and unlodged exemptions require solicitor/surveyor verification."
    ];

    var verificationSummary = verifiedCount + " of " + targetAssets.length + " asset record(s) marked VERIFIED; " +
      needsReviewCount + " asset(s) require evidence review, renewal, or missing-record investigation.";

    var summaryRows = [
      ["Report Type", code + " - " + REPORT_TYPES[code].name],
      ["Generated Date", generatedDate],
      ["Reporting Period", reportingPeriod],
      ["Portfolio / Property Scope", propertyRefs.join(", ")],
      ["Illustrative Notice", dataNotice],
      ["Total Assets Included", String(targetAssets.length)],
      ["Total Floor Area (m2)", String(totalArea)],
      ["Aggregate Rateable Value", formatMoney(totalRv)],
      ["Band F/G Assets Flagged", String(fgAssets.length)],
      ["Expired / Missing EPCs", expiredCount + " expired / " + missingCount + " missing"],
      ["Verification Status Summary", verificationSummary]
    ];

    var tableHeaders = [];
    var tableRows = [];

    if (code === "A") {
      var prop = targetAssets[0];
      var tlProp = Engine.classifyEpcTimeline(prop, generatedDate);
      var regShort = Engine.calcReg41Property({ rv: prop.rateableValue, duration: "under_3_months" });
      var regLong = Engine.calcReg41Property({ rv: prop.rateableValue, duration: "3_months_or_more" });
      var isSubstandard = prop.epcRating === "F" || prop.epcRating === "G";
      tableHeaders = ["Attribute", "Property Value / Assessment"];
      tableRows = [
        ["Property Reference", prop.ref],
        ["Address (Illustrative)", prop.address],
        ["City / Sector", prop.city + " / " + prop.sector],
        ["EPC Rating", prop.epcRating],
        ["Lodgement / Expiry Date", (prop.lodgementDate || "Missing") + " / " + (prop.expiryDate || "Missing")],
        ["EPC Timeline Status", tlProp.label + " — " + tlProp.legalNote],
        ["Floor Area (m2)", String(prop.floorAreaSqm)],
        ["Estimated Rateable Value", formatMoney(prop.rateableValue)],
        ["MEES Applicability", prop.meesApplicability],
        ["Exemption Information", prop.exemptionStatus],
        ["Data Verification Status", prop.verificationStatus],
        ["Reg 41 Max Ceiling (<3m / 3+m)", isSubstandard ? (formatMoney(regShort.reg27Ceiling) + " / " + formatMoney(regLong.reg27Ceiling)) : "N/A (Not Band F/G today; illustrative RV ceiling would be " + formatMoney(regLong.reg27Ceiling) + " if sub-standard)"],
        ["Potential Regulatory Risk", prop.regulatoryRisk],
        ["Evidence Outstanding", prop.evidence ? prop.evidence.outstandingInfo : "Verify records"],
        ["Recommended Next Action", prop.recommendedAction]
      ];
    } else if (code === "B") {
      tableHeaders = [
        "Ref", "Address (Illustrative)", "City", "Sector", "EPC", "Expiry", "Area m2",
        "Est. RV", "MEES Status", "Verification", "Max Reg 41 (3+m)", "Recommended Action"
      ];
      tableRows = targetAssets.map(function (item) {
        var isFg = item.epcRating === "F" || item.epcRating === "G";
        var maxCap = isFg ? formatMoney(Engine.calcReg41Property({ rv: item.rateableValue, duration: "3_months_or_more" }).reg27Ceiling) : "£0 (Band A-E/Verify)";
        return [
          item.ref, item.address, item.city, item.sector, item.epcRating, item.expiryDate || "Missing",
          String(item.floorAreaSqm), formatMoney(item.rateableValue), item.meesApplicability,
          item.verificationStatus, maxCap, item.recommendedAction
        ];
      });
    } else if (code === "C") {
      tableHeaders = ["Ref", "Address (Illustrative)", "EPC", "Lodgement", "Expiry", "Timeline Status", "Days Remaining", "Legal Distinction Note"];
      tableRows = targetAssets.map(function (item) {
        var tlC = Engine.classifyEpcTimeline(item, generatedDate);
        return [
          item.ref, item.address, item.epcRating, item.lodgementDate || "Missing", item.expiryDate || "Missing",
          tlC.label, tlC.daysRemaining === null ? "N/A" : String(tlC.daysRemaining), tlC.legalNote
        ];
      });
    } else if (code === "D") {
      tableHeaders = ["Ref", "Address (Illustrative)", "EPC", "Est. RV", "Reg 41 <3m Ceiling", "Reg 41 3+m Ceiling", "Reg 41(4) Ceiling", "Floor Area (>1,000m2 Watch)"];
      tableRows = targetAssets.map(function (item) {
        var s = Engine.calcReg41Property({ rv: item.rateableValue, duration: "under_3_months" });
        var l = Engine.calcReg41Property({ rv: item.rateableValue, duration: "3_months_or_more" });
        var isFg = item.epcRating === "F" || item.epcRating === "G";
        return [
          item.ref,
          item.address,
          item.epcRating,
          formatMoney(item.rateableValue),
          isFg ? formatMoney(s.reg27Ceiling) : "N/A today (" + formatMoney(s.reg27Ceiling) + " ref)",
          isFg ? formatMoney(l.reg27Ceiling) : "N/A today (" + formatMoney(l.reg27Ceiling) + " ref)",
          "Up to £5,000 (if applicable)",
          item.floorAreaSqm > 1000 ? "Yes (" + item.floorAreaSqm + " m2 - 2031 EPC B Intent)" : "No (" + item.floorAreaSqm + " m2 - EPC E Intent)"
        ];
      });
      summaryRows.push(["Aggregate Band F/G <3m Ceiling", formatMoney(totalShortCeiling)]);
      summaryRows.push(["Aggregate Band F/G 3+m Ceiling", formatMoney(totalLongCeiling)]);
    } else if (code === "E") {
      tableHeaders = ["Ref", "Address (Illustrative)", "Overall Evidence Status", "EPC Cert", "Floor Area", "Exemption Evidence", "Last Verified", "Outstanding Information"];
      tableRows = targetAssets.map(function (item) {
        var ev = item.evidence || {};
        return [
          item.ref,
          item.address,
          item.verificationStatus,
          ev.epcCertificate || "UNVERIFIED",
          ev.floorAreaEvidence || "UNVERIFIED",
          ev.exemptionEvidence || "UNVERIFIED",
          ev.lastVerifiedDate || generatedDate,
          ev.outstandingInfo || "Verify public records"
        ];
      });
    } else if (code === "F") {
      var over1000 = targetAssets.filter(function (x) { return x.floorAreaSqm > 1000; }).length;
      var over1000BelowB = targetAssets.filter(function (x) { return x.floorAreaSqm > 1000 && x.epcRating !== "A" && x.epcRating !== "B"; }).length;
      summaryRows.push(["Band F/G Max Ceiling (<3m / 3+m)", formatMoney(totalShortCeiling) + " / " + formatMoney(totalLongCeiling)]);
      summaryRows.push(["Assets > 1,000 m2 (2031 EPC B Intent)", over1000 + " total (" + over1000BelowB + " currently below Band B or Missing)"]);
      tableHeaders = ["Executive Metric", "Current Portfolio Finding", "Board / Management Action"];
      tableRows = [
        ["Immediate Band F/G Exposure (Law in Force)", fgAssets.length + " assets flagged; Reg 41 3+m ceiling total " + formatMoney(totalLongCeiling), "Verify leases/exemptions & commission accredited EPC / CapEx scope"],
        ["Certificate Expiry & Missing EPCs", expiredCount + " expired, " + approachingCount + " expiring within 12m, " + missingCount + " missing", "Schedule re-assessments; note expired EPC does not automatically establish MEES breach"],
        ["Evidence & Verification Readiness", verifiedCount + " VERIFIED, " + needsReviewCount + " requiring review/missing", "Close missing PRS Exemption quotes, UPRN matches, and heritage/lease checks"],
        ["2031 Policy Direction (>1,000 m2 EPC B)", over1000BelowB + " assets >1,000 m2 currently below Band B", "Plan phased CapEx around lease events; monitor secondary legislation & 7-year payback rules"],
        ["Smaller Assets (<=1,000 m2)", (targetAssets.length - over1000) + " assets <=1,000 m2 (2026 intent retains EPC E)", "Maintain Band E compliance and valid 10-year EPC coverage"]
      ];
    }

    return {
      reportCode: code,
      title: REPORT_TYPES[code].name,
      generatedDate: generatedDate,
      reportingPeriod: reportingPeriod,
      dataNotice: dataNotice,
      dataSources: dataSources,
      propertyReferences: propertyRefs,
      calculationMethodology: calculationMethodology,
      assumptions: assumptions,
      verificationStatus: verificationSummary,
      limitations: limitations,
      summaryRows: summaryRows,
      tableHeaders: tableHeaders,
      tableRows: tableRows
    };
  }

  function buildCsvReport(model) {
    var lines = [];
    var cell = Engine.csvCell;
    lines.push([cell("UK MEESRadar Report"), cell(model.title)].join(","));
    for (var i = 0; i < model.summaryRows.length; i++) {
      lines.push([cell(model.summaryRows[i][0]), cell(model.summaryRows[i][1])].join(","));
    }
    lines.push("");
    lines.push(model.tableHeaders.map(cell).join(","));
    for (var r = 0; r < model.tableRows.length; r++) {
      lines.push(model.tableRows[r].map(cell).join(","));
    }
    lines.push("");
    lines.push([cell("Data Sources")].join(","));
    for (var s = 0; s < model.dataSources.length; s++) {
      lines.push([cell(model.dataSources[s])].join(","));
    }
    lines.push([cell("Calculation Methodology")].join(","));
    for (var m = 0; m < model.calculationMethodology.length; m++) {
      lines.push([cell(model.calculationMethodology[m])].join(","));
    }
    lines.push([cell("Assumptions & Important Limitations")].join(","));
    for (var a = 0; a < model.assumptions.length; a++) {
      lines.push([cell(model.assumptions[a])].join(","));
    }
    for (var l = 0; l < model.limitations.length; l++) {
      lines.push([cell(model.limitations[l])].join(","));
    }
    return lines.join("\r\n");
  }

  // ---- Pure-JS OOXML (.xlsx) ZIP Builder ----
  function xmlEsc(str) {
    return String(str === null || str === undefined ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function colLetters(idxZeroBased) {
    var s = "";
    var n = idxZeroBased + 1;
    while (n > 0) {
      var rem = (n - 1) % 26;
      s = String.fromCharCode(65 + rem) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function buildWorksheetXml(rows, colWidths) {
    var xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">';
    if (colWidths && colWidths.length > 0) {
      xml += "<cols>";
      for (var c = 0; c < colWidths.length; c++) {
        xml += '<col min="' + (c + 1) + '" max="' + (c + 1) + '" width="' + colWidths[c] + '" customWidth="1"/>';
      }
      xml += "</cols>";
    }
    xml += "<sheetData>";
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r];
      xml += '<row r="' + (r + 1) + '">';
      for (var ci = 0; ci < row.length; ci++) {
        var val = row[ci];
        var ref = colLetters(ci) + (r + 1);
        var style = r === 0 ? ' s="1"' : "";
        if (typeof val === "number" && Number.isFinite(val)) {
          xml += '<c r="' + ref + '"' + style + '><v>' + val + "</v></c>";
        } else {
          var txt = val === null || val === undefined ? "" : String(val);
          xml += '<c r="' + ref + '" t="inlineStr"' + style + '><is><t>' + xmlEsc(txt) + "</t></is></c>";
        }
      }
      xml += "</row>";
    }
    xml += "</sheetData></worksheet>";
    return xml;
  }

  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var i = 0; i < 256; i++) {
      var c = i;
      for (var k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    var c = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== "undefined") {
      return new TextEncoder().encode(str);
    }
    if (typeof Buffer !== "undefined") {
      return new Uint8Array(Buffer.from(str, "utf8"));
    }
    var arr = [];
    for (var i = 0; i < str.length; i++) {
      var code = str.charCodeAt(i);
      if (code < 0x80) arr.push(code);
      else if (code < 0x800) arr.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
      else arr.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
    return new Uint8Array(arr);
  }

  function createZipStore(entries) {
    var parts = [];
    var central = [];
    var offset = 0;

    for (var i = 0; i < entries.length; i++) {
      var nameBytes = utf8Bytes(entries[i].name);
      var dataBytes = entries[i].data;
      var crc = crc32(dataBytes);

      var lfh = new Uint8Array(30 + nameBytes.length);
      var dv = new DataView(lfh.buffer);
      dv.setUint32(0, 0x04034b50, true);
      dv.setUint16(4, 20, true);
      dv.setUint16(6, 0x0800, true); // UTF-8 filename flag
      dv.setUint16(8, 0, true); // Store
      dv.setUint16(10, 0, true);
      dv.setUint16(12, 0x5421, true);
      dv.setUint32(14, crc, true);
      dv.setUint32(18, dataBytes.length, true);
      dv.setUint32(22, dataBytes.length, true);
      dv.setUint16(26, nameBytes.length, true);
      dv.setUint16(28, 0, true);
      lfh.set(nameBytes, 30);

      parts.push(lfh, dataBytes);

      var cdh = new Uint8Array(46 + nameBytes.length);
      var cdv = new DataView(cdh.buffer);
      cdv.setUint32(0, 0x02014b50, true);
      cdv.setUint16(4, 20, true);
      cdv.setUint16(6, 20, true);
      cdv.setUint16(8, 0x0800, true);
      cdv.setUint16(10, 0, true);
      cdv.setUint16(12, 0, true);
      cdv.setUint16(14, 0x5421, true);
      cdv.setUint32(16, crc, true);
      cdv.setUint32(20, dataBytes.length, true);
      cdv.setUint32(24, dataBytes.length, true);
      cdv.setUint16(28, nameBytes.length, true);
      cdv.setUint16(30, 0, true);
      cdv.setUint16(32, 0, true);
      cdv.setUint16(34, 0, true);
      cdv.setUint16(36, 0, true);
      cdv.setUint32(38, 0, true);
      cdv.setUint32(42, offset, true);
      cdh.set(nameBytes, 46);
      central.push(cdh);

      offset += lfh.length + dataBytes.length;
    }

    var centralSize = central.reduce(function (acc, c) { return acc + c.length; }, 0);
    var eocd = new Uint8Array(22);
    var ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    var totalLen = offset + centralSize + eocd.length;
    var out = new Uint8Array(totalLen);
    var pos = 0;
    for (var p = 0; p < parts.length; p++) {
      out.set(parts[p], pos);
      pos += parts[p].length;
    }
    for (var q = 0; q < central.length; q++) {
      out.set(central[q], pos);
      pos += central[q].length;
    }
    out.set(eocd, pos);
    return out;
  }

  function buildXlsxBytes(model) {
    var sheet1Rows = [["UK MEESRadar — " + model.title, ""]].concat(model.summaryRows);
    var sheet2Rows = [model.tableHeaders].concat(model.tableRows);
    var sheet3Rows = [["Section", "Detail"]];
    model.dataSources.forEach(function (d) { sheet3Rows.push(["Data Source", d]); });
    model.calculationMethodology.forEach(function (m) { sheet3Rows.push(["Methodology", m]); });
    model.assumptions.forEach(function (a) { sheet3Rows.push(["Assumption", a]); });
    model.limitations.forEach(function (l) { sheet3Rows.push(["Limitation", l]); });

    var contentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      "</Types>";

    var rootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      "</Relationships>";

    var wbXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      "<sheets>" +
      '<sheet name="Report_Metadata" sheetId="1" r:id="rId1"/>' +
      '<sheet name="Data_Schedule" sheetId="2" r:id="rId2"/>' +
      '<sheet name="Methodology_Limits" sheetId="3" r:id="rId3"/>' +
      "</sheets></workbook>";

    var wbRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/>' +
      '<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      "</Relationships>";

    var stylesXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="2"><font><sz val="10"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>' +
      '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF072A2E"/></patternFill></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      "</styleSheet>";

    var colW2 = model.tableHeaders.map(function (h) { return Math.min(44, Math.max(14, h.length + 6)); });
    return createZipStore([
      { name: "[Content_Types].xml", data: utf8Bytes(contentTypes) },
      { name: "_rels/.rels", data: utf8Bytes(rootRels) },
      { name: "xl/workbook.xml", data: utf8Bytes(wbXml) },
      { name: "xl/_rels/workbook.xml.rels", data: utf8Bytes(wbRels) },
      { name: "xl/styles.xml", data: utf8Bytes(stylesXml) },
      { name: "xl/worksheets/sheet1.xml", data: utf8Bytes(buildWorksheetXml(sheet1Rows, [32, 72])) },
      { name: "xl/worksheets/sheet2.xml", data: utf8Bytes(buildWorksheetXml(sheet2Rows, colW2)) },
      { name: "xl/worksheets/sheet3.xml", data: utf8Bytes(buildWorksheetXml(sheet3Rows, [24, 96])) }
    ]);
  }

  // ---- Pure-JS Multi-Page PDF 1.4 Generator ----
  function pdfCleanText(str) {
    return String(str === null || str === undefined ? "" : str)
      .replace(/\u2014|\u2013/g, "-")
      .replace(/\u2264/g, "<=")
      .replace(/\u2265/g, ">=")
      .replace(/\u00b2/g, "2")
      .replace(/\u00d7/g, "x")
      .replace(/\u2192/g, "->")
      .replace(/\u00a3/g, "\xA3");
  }

  function pdfEscapeLiteral(str) {
    var s = pdfCleanText(str);
    var out = "";
    for (var i = 0; i < s.length; i++) {
      var code = s.charCodeAt(i);
      if (code === 0x5c) out += "\\\\";
      else if (code === 0x28) out += "\\(";
      else if (code === 0x29) out += "\\)";
      else if (code === 0xa3) out += "\\243";
      else if (code >= 32 && code <= 126) out += s[i];
      else out += " ";
    }
    return out;
  }

  function wrapLines(text, maxChars) {
    var words = pdfCleanText(text).split(/\s+/);
    var lines = [];
    var cur = "";
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (!w) continue;
      if ((cur + (cur ? " " : "") + w).length > maxChars) {
        if (cur) lines.push(cur);
        while (w.length > maxChars) {
          lines.push(w.slice(0, maxChars));
          w = w.slice(maxChars);
        }
        cur = w;
      } else {
        cur = cur ? cur + " " + w : w;
      }
    }
    if (cur) lines.push(cur);
    return lines.length > 0 ? lines : [""];
  }

  function buildPdfBytes(model) {
    var lineItems = [];
    function pushSection(heading) {
      lineItems.push({ kind: "spacer" });
      lineItems.push({ kind: "heading", text: heading });
    }
    function pushText(text, bold) {
      var wrapped = wrapLines(text, bold ? 82 : 90);
      for (var i = 0; i < wrapped.length; i++) {
        lineItems.push({ kind: bold ? "bold" : "body", text: wrapped[i] });
      }
    }

    lineItems.push({ kind: "title", text: "UK MEESRadar - " + model.title });
    lineItems.push({ kind: "subtitle", text: "Generated: " + model.generatedDate + " | " + model.reportingPeriod });
    lineItems.push({ kind: "notice", text: model.dataNotice });

    pushSection("1. Report Metadata & Summary");
    for (var s = 0; s < model.summaryRows.length; s++) {
      pushText(model.summaryRows[s][0] + ": " + model.summaryRows[s][1], false);
    }

    pushSection("2. Schedule & Findings");
    for (var r = 0; r < model.tableRows.length; r++) {
      var row = model.tableRows[r];
      if (model.tableHeaders.length === 2) {
        pushText(row[0] + ": " + row[1], false);
      } else {
        var pairParts = [];
        for (var c = 0; c < model.tableHeaders.length; c++) {
          pairParts.push(model.tableHeaders[c] + "=" + (row[c] || ""));
        }
        pushText("[" + (r + 1) + "] " + pairParts.join(" | "), false);
      }
    }

    pushSection("3. Data Sources");
    model.dataSources.forEach(function (src) { pushText("- " + src, false); });

    pushSection("4. Calculation Methodology");
    model.calculationMethodology.forEach(function (m) { pushText(m, false); });

    pushSection("5. Verification Status & Assumptions");
    pushText("Verification Summary: " + model.verificationStatus, true);
    model.assumptions.forEach(function (a) { pushText("- " + a, false); });

    pushSection("6. Important Limitations");
    model.limitations.forEach(function (l) { pushText("- " + l, false); });

    // Paginate onto A4 portrait (595 x 842 pt)
    var pages = [];
    var curStream = [];
    var y = 790;

    function newPage() {
      if (curStream.length > 0) pages.push(curStream);
      curStream = [];
      // Top teal header bar
      curStream.push("0.027 0.165 0.180 rg 40 806 515 20 re f");
      curStream.push("BT /F2 9 Tf 1 1 1 rg 48 812 Td (UK MEESRadar | England & Wales Commercial MEES Screening Report) Tj ET");
      y = 784;
    }

    newPage();
    for (var i = 0; i < lineItems.length; i++) {
      var item = lineItems[i];
      var step = item.kind === "title" ? 20 : item.kind === "heading" ? 16 : item.kind === "spacer" ? 8 : 13;
      if (y - step < 54) {
        newPage();
      }
      if (item.kind === "spacer") {
        y -= step;
        continue;
      }
      var escTxt = pdfEscapeLiteral(item.text);
      if (item.kind === "title") {
        curStream.push("BT /F2 15 Tf 0.027 0.165 0.180 rg 40 " + y + " Td (" + escTxt + ") Tj ET");
      } else if (item.kind === "subtitle") {
        curStream.push("BT /F1 9.5 Tf 0.25 0.32 0.35 rg 40 " + y + " Td (" + escTxt + ") Tj ET");
      } else if (item.kind === "notice") {
        curStream.push("BT /F2 9 Tf 0.57 0.25 0.05 rg 40 " + y + " Td (" + escTxt + ") Tj ET");
      } else if (item.kind === "heading") {
        curStream.push("BT /F2 11.5 Tf 0.027 0.165 0.180 rg 40 " + y + " Td (" + escTxt + ") Tj ET");
      } else if (item.kind === "bold") {
        curStream.push("BT /F2 9.5 Tf 0.08 0.12 0.14 rg 40 " + y + " Td (" + escTxt + ") Tj ET");
      } else {
        curStream.push("BT /F1 9 Tf 0.12 0.16 0.20 rg 40 " + y + " Td (" + escTxt + ") Tj ET");
      }
      y -= step;
    }
    if (curStream.length > 0) pages.push(curStream);

    // Add page footers
    for (var p = 0; p < pages.length; p++) {
      pages[p].push("BT /F1 8 Tf 0.35 0.44 0.46 rg 40 28 Td (Page " + (p + 1) + " of " + pages.length + " | Independent public-data screening only - NOT legal advice or accredited EPC) Tj ET");
    }

    // Assemble PDF objects
    var objects = [];
    // 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold
    var pageObjNums = [];
    var nextId = 5;
    for (var pi = 0; pi < pages.length; pi++) {
      pageObjNums.push(nextId);
      nextId += 2; // page + content stream
    }

    objects.push({ id: 1, body: "<< /Type /Catalog /Pages 2 0 R >>" });
    objects.push({ id: 2, body: "<< /Type /Pages /Kids [" + pageObjNums.map(function (n) { return n + " 0 R"; }).join(" ") + "] /Count " + pages.length + " >>" });
    objects.push({ id: 3, body: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>" });
    objects.push({ id: 4, body: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>" });

    for (var pj = 0; pj < pages.length; pj++) {
      var pageId = pageObjNums[pj];
      var contentId = pageId + 1;
      var streamStr = pages[pj].join("\n");
      objects.push({
        id: pageId,
        body: "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents " + contentId + " 0 R >>"
      });
      objects.push({
        id: contentId,
        body: "<< /Length " + streamStr.length + " >>\nstream\n" + streamStr + "\nendstream"
      });
    }

    var chunks = ["%PDF-1.4\n"];
    var offsets = [0];
    var bytePos = chunks[0].length;
    for (var oi = 0; oi < objects.length; oi++) {
      offsets.push(bytePos);
      var objText = objects[oi].id + " 0 obj\n" + objects[oi].body + "\nendobj\n";
      chunks.push(objText);
      bytePos += objText.length;
    }

    var xrefStart = bytePos;
    var xref = ["xref\n0 " + (objects.length + 1) + "\n", "0000000000 65535 f \n"];
    for (var xi = 1; xi < offsets.length; xi++) {
      var offStr = String(offsets[xi]).padStart(10, "0");
      xref.push(offStr + " 00000 n \n");
    }
    var trailer = "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xrefStart + "\n%%EOF\n";
    var fullPdf = chunks.join("") + xref.join("") + trailer;

    // Encode byte-for-byte Latin-1 so \243 and offsets stay exact
    var bytes = new Uint8Array(fullPdf.length);
    for (var bi = 0; bi < fullPdf.length; bi++) {
      bytes[bi] = fullPdf.charCodeAt(bi) & 0xff;
    }
    return bytes;
  }

  function buildPrintHtml(model) {
    function hEsc(s) {
      return String(s === null || s === undefined ? "" : s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }
    var sumRows = model.summaryRows.map(function (r) {
      return "<tr><th>" + hEsc(r[0]) + "</th><td>" + hEsc(r[1]) + "</td></tr>";
    }).join("");
    var headCols = model.tableHeaders.map(function (h) { return "<th>" + hEsc(h) + "</th>"; }).join("");
    var bodyRows = model.tableRows.map(function (row) {
      return "<tr>" + row.map(function (c) { return "<td>" + hEsc(c) + "</td>"; }).join("") + "</tr>";
    }).join("");
    return "<!doctype html><html lang=\"en-GB\"><head><meta charset=\"utf-8\"><title>" + hEsc(model.title) + "</title>" +
      "<style>body{font-family:Segoe UI,Arial,sans-serif;color:#0c2024;margin:28px;font-size:12px;line-height:1.45;}h1{color:#072a2e;margin:0 0 4px;font-size:20px;}h2{color:#072a2e;font-size:14px;margin:18px 0 6px;border-bottom:1px solid #cbd5e1;padding-bottom:3px;}table{width:100%;border-collapse:collapse;margin:8px 0;}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;vertical-align:top;}th{background:#f1f5f9;color:#072a2e;}.notice{background:#fffbeb;border:1px solid #fde68a;padding:8px 10px;border-radius:6px;margin:10px 0;font-weight:600;color:#92400e;}@media print{button{display:none;}body{margin:10mm;}}</style></head><body>" +
      "<button onclick=\"window.print()\" style=\"padding:8px 14px;background:#072a2e;color:#fff;border:none;border-radius:6px;cursor:pointer;margin-bottom:12px;\">Print / Save as PDF</button>" +
      "<h1>UK MEESRadar — " + hEsc(model.title) + "</h1>" +
      "<div>Generated: " + hEsc(model.generatedDate) + " | " + hEsc(model.reportingPeriod) + "</div>" +
      "<div class=\"notice\">" + hEsc(model.dataNotice) + "</div>" +
      "<h2>1. Report Metadata &amp; Summary</h2><table>" + sumRows + "</table>" +
      "<h2>2. Schedule &amp; Findings</h2><table><thead><tr>" + headCols + "</tr></thead><tbody>" + bodyRows + "</tbody></table>" +
      "<h2>3. Data Sources</h2><ul>" + model.dataSources.map(function (s) { return "<li>" + hEsc(s) + "</li>"; }).join("") + "</ul>" +
      "<h2>4. Calculation Methodology</h2><ul>" + model.calculationMethodology.map(function (s) { return "<li>" + hEsc(s) + "</li>"; }).join("") + "</ul>" +
      "<h2>5. Verification Status &amp; Assumptions</h2><p><strong>" + hEsc(model.verificationStatus) + "</strong></p><ul>" + model.assumptions.map(function (s) { return "<li>" + hEsc(s) + "</li>"; }).join("") + "</ul>" +
      "<h2>6. Important Limitations</h2><ul>" + model.limitations.map(function (s) { return "<li>" + hEsc(s) + "</li>"; }).join("") + "</ul>" +
      "</body></html>";
  }

  return {
    REPORT_TYPES: REPORT_TYPES,
    buildReportModel: buildReportModel,
    buildCsvReport: buildCsvReport,
    buildXlsxBytes: buildXlsxBytes,
    buildPdfBytes: buildPdfBytes,
    buildPrintHtml: buildPrintHtml
  };
});
