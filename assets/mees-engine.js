(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.MEESEngine = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var REFERENCE_DATE = "2026-12-29";

  var EVIDENCE_STATUSES = [
    "VERIFIED",
    "UNVERIFIED",
    "MISSING",
    "EXPIRED",
    "REQUIRES PROFESSIONAL REVIEW"
  ];

  var REGULATORY_CATEGORIES = {
    A_IN_FORCE: {
      code: "A",
      label: "Currently in Force",
      summary: "Energy Efficiency (Private Rented Property) (England and Wales) Regulations 2015 (SI 2015/962): Minimum EPC Band E for new leases (1 Apr 2018) and continuing to let existing leases (1 Apr 2023)."
    },
    B_POLICY_INTENTION: {
      code: "B",
      label: "Government Policy Intention",
      summary: "DESNZ Interim Response (18 Jun 2026): Intention to require EPC B by 2031 for non-domestic PRS buildings > 1,000 m² (where cost-effective), retain EPC E for buildings <= 1,000 m², drop the 2027 EPC C milestone, and retain the 7-year payback test and exemptions. Subject to secondary legislation."
    },
    C_PROPOSED_LEGISLATION: {
      code: "C",
      label: "Proposed Legislation",
      summary: "Energy Independence Bill [2026–27] (introduced 4 Nov 2026; Second Reading 3 Dec 2026; Committee Stage): Proposes inspection powers, a central compliance database, mandatory enforcement reporting, and widened enforcement bodies. Not yet enacted."
    },
    D_ENACTED_UNCOMMENCED: {
      code: "D",
      label: "Enacted Not Yet Commenced",
      summary: "No separate enacted-but-uncommenced non-domestic MEES standard uplifts identified as of 29 Dec 2026; 2031 EPC B requires secondary legislation and the Energy Independence Bill has not yet received Royal Assent."
    },
    E_UNVERIFIED: {
      code: "E",
      label: "Case-Specific / Unverified",
      summary: "Final Statutory Instrument wording, exact 2031 commencement date, lease exclusions, property-level exemptions, and local authority penalty discretion cannot be established from public data alone."
    }
  };

  function formatGBP(value) {
    var num = Number(value);
    if (!Number.isFinite(num)) return "£0";
    return new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency: "GBP",
      maximumFractionDigits: 0
    }).format(Math.round(num));
  }

  function parseStrictNumber(raw) {
    if (raw === null || raw === undefined) return NaN;
    if (typeof raw === "string" && raw.trim() === "") return NaN;
    var n = Number(raw);
    return Number.isFinite(n) ? n : NaN;
  }

  /**
   * Calculate Regulation 41 statutory maximum penalty ceilings for a single non-domestic property.
   * Note: Regulation 41 specifies statutory MAXIMUM ceilings ("not exceeding"), NOT mandatory minimum fines.
   */
  function calcReg41Property(input) {
    var cfg = input || {};
    var errors = [];
    var warnings = [];

    var rv = parseStrictNumber(cfg.rv);
    if (!Number.isFinite(rv)) {
      errors.push("Rateable Value must be a valid finite number.");
    } else if (rv < 0) {
      errors.push("Rateable Value cannot be negative.");
    } else if (rv > 100000000) {
      errors.push("Rateable Value exceeds realistic single-hereditament bounds (£100,000,000).");
    }

    var duration = cfg.duration || "3_months_or_more";
    if (duration !== "under_3_months" && duration !== "3_months_or_more") {
      errors.push("Breach duration must be 'under_3_months' or '3_months_or_more'.");
    }

    var falseExemption = Boolean(cfg.falseExemption);
    var complianceNotice = Boolean(cfg.complianceNotice);

    if (errors.length > 0) {
      return {
        valid: false,
        errors: errors,
        warnings: warnings,
        rv: Number.isFinite(rv) ? rv : null,
        duration: duration,
        reg27Ceiling: 0,
        falseExemptionCeiling: 0,
        complianceNoticeCeiling: 0,
        ancillaryCeiling: 0,
        combinedMaxCeiling: 0
      };
    }

    var isLong = duration === "3_months_or_more";
    var ratePct = isLong ? 0.20 : 0.10;
    var thresholdFloor = isLong ? 10000 : 5000;
    var statutoryCap = isLong ? 150000 : 50000;
    var rawPctAmount = rv * ratePct;
    var reg27Ceiling = Math.min(statutoryCap, Math.max(thresholdFloor, rawPctAmount));

    var clampingReason = "percentage_of_rv";
    if (rawPctAmount < thresholdFloor) {
      clampingReason = "below_threshold_floor";
    } else if (rawPctAmount > statutoryCap) {
      clampingReason = "above_statutory_cap";
    }

    if (rv === 0) {
      warnings.push("Rateable Value is £0. Verify VOA rating list entry; if a Reg 27 breach is established, the statutory ceiling still defaults to the " + formatGBP(thresholdFloor) + " threshold.");
    } else if (rawPctAmount < thresholdFloor) {
      warnings.push(Math.round(ratePct * 100) + "% of RV (" + formatGBP(rawPctAmount) + ") is below " + formatGBP(thresholdFloor) + "; under Reg 41, the statutory maximum ceiling is " + formatGBP(thresholdFloor) + " (this is a cap, not a mandatory minimum fine).");
    } else if (rawPctAmount > statutoryCap) {
      warnings.push(Math.round(ratePct * 100) + "% of RV (" + formatGBP(rawPctAmount) + ") exceeds the " + formatGBP(statutoryCap) + " statutory ceiling under Reg 41, so the maximum Reg 27 penalty is capped at " + formatGBP(statutoryCap) + ".");
    }

    var falseExemptionCeiling = falseExemption ? 5000 : 0;
    var complianceNoticeCeiling = complianceNotice ? 5000 : 0;
    var ancillaryCeiling = falseExemptionCeiling + complianceNoticeCeiling;
    var combinedMaxCeiling = reg27Ceiling + ancillaryCeiling;

    return {
      valid: true,
      errors: [],
      warnings: warnings,
      rv: rv,
      duration: duration,
      durationLabel: isLong ? "3 months or more (Reg 41(3))" : "Less than 3 months (Reg 41(2))",
      ratePct: ratePct,
      thresholdFloor: thresholdFloor,
      statutoryCap: statutoryCap,
      rawPctAmount: Math.round(rawPctAmount * 100) / 100,
      reg27Ceiling: Math.round(reg27Ceiling),
      clampingReason: clampingReason,
      falseExemptionCeiling: falseExemptionCeiling,
      complianceNoticeCeiling: complianceNoticeCeiling,
      ancillaryCeiling: ancillaryCeiling,
      combinedMaxCeiling: Math.round(combinedMaxCeiling),
      publicationPenaltyApplies: true,
      methodologyNote: "Reg 41(" + (isLong ? "3" : "2") + ") ceiling = min(" + formatGBP(statutoryCap) + ", max(" + formatGBP(thresholdFloor) + ", " + Math.round(ratePct * 100) + "% x " + formatGBP(rv) + ")) = " + formatGBP(reg27Ceiling) + ". Statutory maximum only; local authorities set actual penalties at their discretion."
    };
  }

  /**
   * Calculate portfolio aggregate Regulation 41 ceilings across heterogeneous or homogeneous properties.
   */
  function calcReg41Portfolio(properties) {
    if (!Array.isArray(properties)) {
      return {
        valid: false,
        errors: ["Portfolio property list must be an array."],
        warnings: [],
        propertyCount: 0,
        items: [],
        totalReg27Ceiling: 0,
        totalFalseExemptionCeiling: 0,
        totalComplianceNoticeCeiling: 0,
        totalAncillaryCeiling: 0,
        totalCombinedCeiling: 0
      };
    }

    var items = [];
    var errors = [];
    var warnings = [];
    var totalReg27 = 0;
    var totalFalseEx = 0;
    var totalCompNotice = 0;

    for (var i = 0; i < properties.length; i++) {
      var p = properties[i] || {};
      var res = calcReg41Property({
        rv: p.rv,
        duration: p.duration || "3_months_or_more",
        falseExemption: Boolean(p.falseExemption),
        complianceNotice: Boolean(p.complianceNotice)
      });
      var label = p.ref || ("Property #" + (i + 1));
      if (!res.valid) {
        for (var e = 0; e < res.errors.length; e++) {
          errors.push(label + ": " + res.errors[e]);
        }
      } else {
        totalReg27 += res.reg27Ceiling;
        totalFalseEx += res.falseExemptionCeiling;
        totalCompNotice += res.complianceNoticeCeiling;
        for (var w = 0; w < res.warnings.length; w++) {
          warnings.push(label + ": " + res.warnings[w]);
        }
      }
      items.push({
        ref: label,
        address: p.address || "",
        result: res
      });
    }

    return {
      valid: errors.length === 0,
      errors: errors,
      warnings: warnings,
      propertyCount: properties.length,
      items: items,
      totalReg27Ceiling: totalReg27,
      totalFalseExemptionCeiling: totalFalseEx,
      totalComplianceNoticeCeiling: totalCompNotice,
      totalAncillaryCeiling: totalFalseEx + totalCompNotice,
      totalCombinedCeiling: totalReg27 + totalFalseEx + totalCompNotice
    };
  }

  function calcHomogeneousPortfolio(input) {
    var cfg = input || {};
    var errors = [];
    var countRaw = parseStrictNumber(cfg.unitCount);
    if (!Number.isFinite(countRaw) || countRaw < 0 || !Number.isInteger(countRaw)) {
      errors.push("Affected unit count must be a whole number of 0 or greater.");
    } else if (countRaw > 1000) {
      errors.push("Affected unit count exceeds calculator bound (1,000 units).");
    }

    var single = calcReg41Property({
      rv: cfg.rv,
      duration: cfg.duration || "3_months_or_more",
      falseExemption: Boolean(cfg.falseExemption),
      complianceNotice: Boolean(cfg.complianceNotice)
    });

    if (!single.valid) {
      errors = errors.concat(single.errors);
    }

    if (errors.length > 0) {
      return {
        valid: false,
        errors: errors,
        warnings: single.warnings || [],
        unitCount: Number.isFinite(countRaw) ? countRaw : 0,
        perUnit: single,
        totalReg27Ceiling: 0,
        totalAncillaryCeiling: 0,
        totalCombinedCeiling: 0,
        shortTierTotal: 0,
        longTierTotal: 0
      };
    }

    var count = countRaw;
    var shortSingle = calcReg41Property({
      rv: cfg.rv,
      duration: "under_3_months",
      falseExemption: Boolean(cfg.falseExemption),
      complianceNotice: Boolean(cfg.complianceNotice)
    });
    var longSingle = calcReg41Property({
      rv: cfg.rv,
      duration: "3_months_or_more",
      falseExemption: Boolean(cfg.falseExemption),
      complianceNotice: Boolean(cfg.complianceNotice)
    });

    return {
      valid: true,
      errors: [],
      warnings: count === 0 ? ["Affected unit count is 0; statutory exposure ceiling is £0."] : single.warnings,
      unitCount: count,
      perUnit: single,
      totalReg27Ceiling: count * single.reg27Ceiling,
      totalFalseExemptionCeiling: count * single.falseExemptionCeiling,
      totalComplianceNoticeCeiling: count * single.complianceNoticeCeiling,
      totalAncillaryCeiling: count * single.ancillaryCeiling,
      totalCombinedCeiling: count * single.combinedMaxCeiling,
      shortTierTotal: count * shortSingle.combinedMaxCeiling,
      longTierTotal: count * longSingle.combinedMaxCeiling
    };
  }

  /**
   * Classify EPC certificate expiry status separately from legal MEES compliance.
   */
  function classifyEpcTimeline(asset, referenceDateStr) {
    var refDate = new Date((referenceDateStr || REFERENCE_DATE) + "T00:00:00Z");
    if (!asset.epcRating || asset.epcRating === "Missing" || !asset.expiryDate) {
      return {
        status: "MISSING",
        label: "Missing EPC Record",
        daysRemaining: null,
        requiresUrgentCheck: true,
        legalNote: "No public EPC lodgement located. Verify whether a valid EPC is legally required for the current letting or building category."
      };
    }
    var exp = new Date(asset.expiryDate + "T00:00:00Z");
    var diffDays = Math.round((exp.getTime() - refDate.getTime()) / 86400000);
    if (diffDays < 0) {
      return {
        status: "EXPIRED",
        label: "Expired EPC (" + Math.abs(diffDays) + "d ago)",
        daysRemaining: diffDays,
        requiresUrgentCheck: true,
        legalNote: "An expired EPC does NOT automatically establish a MEES breach; however, a new EPC is required before a new letting or sale, and underlying rating risk must be verified."
      };
    }
    if (diffDays <= 180) {
      return {
        status: "APPROACHING_EXPIRY",
        label: "Expiring Soon (" + diffDays + "d)",
        daysRemaining: diffDays,
        requiresUrgentCheck: true,
        legalNote: "Certificate expires within 6 months. Schedule re-assessment before lease event; updated SBEM assessment may change EPC band."
      };
    }
    if (diffDays <= 365) {
      return {
        status: "EXPIRING_12M",
        label: "Expiring within 12m (" + diffDays + "d)",
        daysRemaining: diffDays,
        requiresUrgentCheck: false,
        legalNote: "Plan assessor check alongside upcoming lease/rent-review dates."
      };
    }
    if (asset.lodgementDate) {
      var lodged = new Date(asset.lodgementDate + "T00:00:00Z");
      var ageDays = Math.round((refDate.getTime() - lodged.getTime()) / 86400000);
      if (ageDays <= 180 && ageDays >= 0) {
        return {
          status: "RECENT_UPDATE",
          label: "Recently Lodged (" + ageDays + "d ago)",
          daysRemaining: diffDays,
          requiresUrgentCheck: false,
          legalNote: "Recent EPC lodgement on register; verify whether latest certificate reflects current demise."
        };
      }
    }
    return {
      status: "VALID",
      label: "Valid Certificate",
      daysRemaining: diffDays,
      requiresUrgentCheck: false,
      legalNote: "Certificate currently within 10-year statutory validity period."
    };
  }

  /**
   * 12 fictional illustrative demo assets covering England & Wales commercial sectors,
   * all 14 intelligence attributes, timeline states, and evidence tracking records.
   */
  var DEMO_PORTFOLIO = [
    {
      ref: "MR-101",
      address: "Example House, 14 Holborn Way, WC1V 6EX (Illustrative)",
      city: "London",
      sector: "Office",
      epcRating: "G",
      lodgementDate: "2015-08-14",
      expiryDate: "2025-08-13",
      floorAreaSqm: 1420,
      rateableValue: 485000,
      meesApplicability: "In Scope — Existing Commercial Letting (Band E applies)",
      exemptionStatus: "None found on public PRS Exemptions check",
      verificationStatus: "EXPIRED",
      regulatoryRisk: "High — Band G on last EPC + >1,000 m² (2031 EPC B intent)",
      recommendedAction: "Confirm tenancy status, check unrecorded exemptions, commission accredited EPC & retrofit appraisal",
      group: "critical",
      evidence: {
        epcCertificate: "EXPIRED",
        floorAreaEvidence: "VERIFIED",
        rvSource: "VOA 2023 Rating List (Illustrative)",
        exemptionEvidence: "MISSING",
        managementRef: "Asset Mgr Desk A (Demo)",
        assessmentDate: "2015-08-14",
        sourceUrls: ["https://www.gov.uk/find-energy-certificate", "https://www.gov.uk/find-business-rates"],
        lastVerifiedDate: "2026-12-20",
        outstandingInfo: "Current tenancy confirmation, valid post-2025 EPC, and any exemption filing receipt",
        overallStatus: "EXPIRED"
      }
    },
    {
      ref: "MR-102",
      address: "Unit 4B Northgate Trade Park, B7 4AA (Illustrative)",
      city: "Birmingham",
      sector: "Industrial",
      epcRating: "F",
      lodgementDate: "2017-05-19",
      expiryDate: "2027-05-18",
      floorAreaSqm: 2150,
      rateableValue: 165000,
      meesApplicability: "In Scope — Existing Commercial Letting (Band E applies)",
      exemptionStatus: "7-Year Payback exemption claimed — pending supporting quotes",
      verificationStatus: "REQUIRES PROFESSIONAL REVIEW",
      regulatoryRisk: "High — Band F active EPC; >1,000 m² (2031 EPC B intent); nearing expiry",
      recommendedAction: "Verify PRS Exemptions Register filing & 7-year payback evidence with surveyor",
      group: "critical",
      evidence: {
        epcCertificate: "VERIFIED",
        floorAreaEvidence: "VERIFIED",
        rvSource: "VOA 2023 Rating List (Illustrative)",
        exemptionEvidence: "REQUIRES PROFESSIONAL REVIEW",
        managementRef: "Midlands Industrial Mandate (Demo)",
        assessmentDate: "2017-05-19",
        sourceUrls: ["https://www.gov.uk/find-energy-certificate", "https://prsregister.beis.gov.uk/"],
        lastVerifiedDate: "2026-12-22",
        outstandingInfo: "Accredited 7-year payback calculation & 3 contractor quotes",
        overallStatus: "REQUIRES PROFESSIONAL REVIEW"
      }
    },
    {
      ref: "MR-103",
      address: "18 St Mary Corner, CF10 1AT (Illustrative)",
      city: "Cardiff",
      sector: "Retail",
      epcRating: "F",
      lodgementDate: "2017-02-10",
      expiryDate: "2027-02-09",
      floorAreaSqm: 390,
      rateableValue: 74000,
      meesApplicability: "In Scope — Wales Non-Domestic PRS (Band E applies)",
      exemptionStatus: "None registered on public check",
      verificationStatus: "UNVERIFIED",
      regulatoryRisk: "High — Band F active EPC + expiry in <60 days (<=1,000 m² retains E post-2031 intent)",
      recommendedAction: "Urgent EPC re-assessment before Feb 2027 expiry & check lease renewal terms",
      group: "critical",
      evidence: {
        epcCertificate: "VERIFIED",
        floorAreaEvidence: "UNVERIFIED",
        rvSource: "VOA 2023 Rating List (Illustrative)",
        exemptionEvidence: "MISSING",
        managementRef: "Wales High Street Unit (Demo)",
        assessmentDate: "2017-02-10",
        sourceUrls: ["https://www.gov.uk/find-energy-certificate"],
        lastVerifiedDate: "2026-12-18",
        outstandingInfo: "Confirm floor area GIA/NIA alignment and lease term exclusion status",
        overallStatus: "UNVERIFIED"
      }
    },
    {
      ref: "MR-104",
      address: "Arndale Terrace Suite 12, M1 2WD (Illustrative)",
      city: "Manchester",
      sector: "Retail",
      epcRating: "E",
      lodgementDate: "2017-04-04",
      expiryDate: "2027-04-03",
      floorAreaSqm: 510,
      rateableValue: 112000,
      meesApplicability: "Compliant Today (Band E) — Expiring within 4 months",
      exemptionStatus: "Not required under current Band E rule",
      verificationStatus: "VERIFIED",
      regulatoryRisk: "Medium — EPC expires Apr 2027; <=1,000 m² retains Band E under 2026 policy intent",
      recommendedAction: "Schedule precautionary EPC re-assessment prior to Apr 2027 expiry",
      group: "watchlist",
      evidence: {
        epcCertificate: "VERIFIED",
        floorAreaEvidence: "VERIFIED",
        rvSource: "VOA 2023 Rating List (Illustrative)",
        exemptionEvidence: "VERIFIED",
        managementRef: "North West Retail Fund (Demo)",
        assessmentDate: "2017-04-04",
        sourceUrls: ["https://www.gov.uk/find-energy-certificate"],
        lastVerifiedDate: "2026-12-27",
        outstandingInfo: "Re-assessment quote prior to Apr 2027 expiry",
        overallStatus: "VERIFIED"
      }
    },
    {
      ref: "MR-105",
      address: "Thameside Tech Chambers, RG1 3EU (Illustrative)",
      city: "Reading",
      sector: "Office",
      epcRating: "E",
      lodgementDate: "2018-02-22",
      expiryDate: "2028-02-21",
      floorAreaSqm: 1180,
      rateableValue: 218000,
      meesApplicability: "Compliant Today (Band E) — >1,000 m² Policy Watch",
      exemptionStatus: "Not required today; 2031 EPC B readiness review needed",
      verificationStatus: "VERIFIED",
      regulatoryRisk: "Medium — >1,000 m² building exposed to proposed 2031 EPC B uplift (subject to legislation)",
      recommendedAction: "Include in 2027–2030 CapEx lifecycle plan; review cost-effective HVAC/lighting upgrades",
      group: "watchlist",
      evidence: {
        epcCertificate: "VERIFIED",
        floorAreaEvidence: "VERIFIED",
        rvSource: "VOA 2023 Rating List (Illustrative)",
        exemptionEvidence: "VERIFIED",
        managementRef: "Thames Valley Core Office (Demo)",
        assessmentDate: "2018-02-22",
        sourceUrls: ["https://www.gov.uk/find-energy-certificate"],
        lastVerifiedDate: "2026-12-26",
        outstandingInfo: "CapEx feasibility study for 2031 EPC B target",
        overallStatus: "VERIFIED"
      }
    },
    {
      ref: "MR-106",
      address: "Quayside Business Court, BS1 6QU (Illustrative)",
      city: "Bristol",
      sector: "Office",
      epcRating: "D",
      lodgementDate: "2019-09-12",
      expiryDate: "2029-09-11",
      floorAreaSqm: 1490,
      rateableValue: 242000,
      meesApplicability: "Compliant Today (Band D) — >1,000 m² Policy Watch",
      exemptionStatus: "Not required today",
      verificationStatus: "VERIFIED",
      regulatoryRisk: "Medium — >1,000 m² Band D requires 2-band improvement if 2031 EPC B passes into law",
      recommendedAction: "Model Band B pathway around 2028/29 lease break; monitor secondary legislation",
      group: "watchlist",
      evidence: {
        epcCertificate: "VERIFIED",
        floorAreaEvidence: "VERIFIED",
        rvSource: "VOA 2023 Rating List (Illustrative)",
        exemptionEvidence: "VERIFIED",
        managementRef: "South West Office Holdings (Demo)",
        assessmentDate: "2019-09-12",
        sourceUrls: ["https://www.gov.uk/find-energy-certificate"],
        lastVerifiedDate: "2026-12-24",
        outstandingInfo: "None for current Band E compliance; 2031 CapEx modelling optional",
        overallStatus: "VERIFIED"
      }
    },
    {
      ref: "MR-107",
      address: "Unit 9 Steelworks Road, S9 1US (Illustrative)",
      city: "Sheffield",
      sector: "Industrial",
      epcRating: "Missing",
      lodgementDate: null,
      expiryDate: null,
      floorAreaSqm: 1640,
      rateableValue: 95000,
      meesApplicability: "Unverified — No public EPC record located",
      exemptionStatus: "Cannot assess until EPC / exemption status confirmed",
      verificationStatus: "MISSING",
      regulatoryRisk: "Review — Missing public EPC (>1,000 m²); verify whether building is heated/conditioned or exempt",
      recommendedAction: "Verify address/UPRN against VOA rating list & confirm if EPC is legally required",
      group: "critical",
      evidence: {
        epcCertificate: "MISSING",
        floorAreaEvidence: "UNVERIFIED",
        rvSource: "VOA 2023 Rating List (Illustrative)",
        exemptionEvidence: "MISSING",
        managementRef: "Yorkshire Industrial Desk (Demo)",
        assessmentDate: null,
        sourceUrls: ["https://www.gov.uk/find-business-rates"],
        lastVerifiedDate: "2026-12-28",
        outstandingInfo: "UPRN verification, building conditioning check, and historical EPC PDF if lodged under former address",
        overallStatus: "MISSING"
      }
    },
    {
      ref: "MR-108",
      address: "Dockside Logistics Bay 3, LS10 1AG (Illustrative)",
      city: "Leeds",
      sector: "Logistics",
      epcRating: "C",
      lodgementDate: "2022-03-15",
      expiryDate: "2032-03-14",
      floorAreaSqm: 3400,
      rateableValue: 275000,
      meesApplicability: "Compliant Today (Band C) — >1,000 m² Policy Watch",
      exemptionStatus: "Not required today",
      verificationStatus: "VERIFIED",
      regulatoryRisk: "Low-Medium — Compliant today; 1 band below proposed 2031 EPC B target (>1,000 m²)",
      recommendedAction: "Track secondary legislation; include solar/LED review at next lease event",
      group: "watchlist",
      evidence: {
        epcCertificate: "VERIFIED",
        floorAreaEvidence: "VERIFIED",
        rvSource: "VOA 2023 Rating List (Illustrative)",
        exemptionEvidence: "VERIFIED",
        managementRef: "Northern Logistics Portfolio (Demo)",
        assessmentDate: "2022-03-15",
        sourceUrls: ["https://www.gov.uk/find-energy-certificate"],
        lastVerifiedDate: "2026-12-28",
        outstandingInfo: "None today",
        overallStatus: "VERIFIED"
      }
    },
    {
      ref: "MR-109",
      address: "Harbour View Chambers, SO14 2AR (Illustrative)",
      city: "Southampton",
      sector: "Office",
      epcRating: "B",
      lodgementDate: "2026-09-18",
      expiryDate: "2036-09-17",
      floorAreaSqm: 980,
      rateableValue: 184000,
      meesApplicability: "Compliant Today (Band B)",
      exemptionStatus: "Not applicable",
      verificationStatus: "VERIFIED",
      regulatoryRisk: "Low — Meets Band E today and proposed 2031 EPC B benchmark (recently lodged)",
      recommendedAction: "Retain recent Sep 2026 certificate in compliance archive",
      group: "compliant",
      evidence: {
        epcCertificate: "VERIFIED",
        floorAreaEvidence: "VERIFIED",
        rvSource: "VOA 2023 Rating List (Illustrative)",
        exemptionEvidence: "VERIFIED",
        managementRef: "South Coast Core Fund (Demo)",
        assessmentDate: "2026-09-18",
        sourceUrls: ["https://www.gov.uk/find-energy-certificate"],
        lastVerifiedDate: "2026-12-28",
        outstandingInfo: "None",
        overallStatus: "VERIFIED"
      }
    },
    {
      ref: "MR-110",
      address: "Eastgate Flex Hub, NG2 3AA (Illustrative)",
      city: "Nottingham",
      sector: "Industrial",
      epcRating: "A",
      lodgementDate: "2025-10-09",
      expiryDate: "2035-10-08",
      floorAreaSqm: 1850,
      rateableValue: 138000,
      meesApplicability: "Compliant Today (Band A)",
      exemptionStatus: "Not applicable",
      verificationStatus: "VERIFIED",
      regulatoryRisk: "Low — Best-in-class rating; meets current law and 2031 policy direction",
      recommendedAction: "No MEES action required; retain in portfolio benchmark",
      group: "compliant",
      evidence: {
        epcCertificate: "VERIFIED",
        floorAreaEvidence: "VERIFIED",
        rvSource: "VOA 2023 Rating List (Illustrative)",
        exemptionEvidence: "VERIFIED",
        managementRef: "East Midlands Flex (Demo)",
        assessmentDate: "2025-10-09",
        sourceUrls: ["https://www.gov.uk/find-energy-certificate"],
        lastVerifiedDate: "2026-12-27",
        outstandingInfo: "None",
        overallStatus: "VERIFIED"
      }
    },
    {
      ref: "MR-111",
      address: "Guildhall Heritage Arcade, EX1 1HP (Illustrative)",
      city: "Exeter",
      sector: "Retail",
      epcRating: "E",
      lodgementDate: "2016-11-02",
      expiryDate: "2026-11-01",
      floorAreaSqm: 440,
      rateableValue: 68000,
      meesApplicability: "Verify Listed-Building & EPC Renewal Status",
      exemptionStatus: "Listed building consent review flagged",
      verificationStatus: "REQUIRES PROFESSIONAL REVIEW",
      regulatoryRisk: "Review — Expired EPC (Nov 2026) does NOT prove MEES breach alone; heritage status requires review",
      recommendedAction: "Verify listed-building EPC obligation & heritage consent exemption with solicitor/assessor",
      group: "watchlist",
      evidence: {
        epcCertificate: "EXPIRED",
        floorAreaEvidence: "VERIFIED",
        rvSource: "VOA 2023 Rating List (Illustrative)",
        exemptionEvidence: "REQUIRES PROFESSIONAL REVIEW",
        managementRef: "Heritage Retail Trust (Demo)",
        assessmentDate: "2016-11-02",
        sourceUrls: ["https://www.gov.uk/find-energy-certificate"],
        lastVerifiedDate: "2026-12-21",
        outstandingInfo: "Heritage listing check and confirmation of whether valid EPC is required on renewal",
        overallStatus: "REQUIRES PROFESSIONAL REVIEW"
      }
    },
    {
      ref: "MR-112",
      address: "Tyne Business Pavilion, NE1 4ST (Illustrative)",
      city: "Newcastle upon Tyne",
      sector: "Office",
      epcRating: "B",
      lodgementDate: "2026-10-14",
      expiryDate: "2036-10-13",
      floorAreaSqm: 2240,
      rateableValue: 310000,
      meesApplicability: "Compliant Today (Band B)",
      exemptionStatus: "Not applicable",
      verificationStatus: "VERIFIED",
      regulatoryRisk: "Low — Compliant today and aligned with 2031 >1,000 m² EPC B policy intention",
      recommendedAction: "No immediate action; monitor annual VOA / lease events",
      group: "compliant",
      evidence: {
        epcCertificate: "VERIFIED",
        floorAreaEvidence: "VERIFIED",
        rvSource: "VOA 2023 Rating List (Illustrative)",
        exemptionEvidence: "VERIFIED",
        managementRef: "North East Commercial (Demo)",
        assessmentDate: "2026-10-14",
        sourceUrls: ["https://www.gov.uk/find-energy-certificate"],
        lastVerifiedDate: "2026-12-28",
        outstandingInfo: "None",
        overallStatus: "VERIFIED"
      }
    }
  ];

  function csvCell(val) {
    var s = String(val === null || val === undefined ? "" : val);
    if (/^[=+\-@\t\r]/.test(s)) {
      s = "'" + s;
    }
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function buildPortfolioCsv(assets, options) {
    var opts = options || {};
    var includeMeta = opts.includeMetadata !== false;
    var lines = [];
    if (includeMeta) {
      lines.push([csvCell("Report"), csvCell("UK MEESRadar Illustrative Portfolio Triage Export")].join(","));
      lines.push([csvCell("Generated_Date"), csvCell(opts.generatedDate || REFERENCE_DATE)].join(","));
      lines.push([csvCell("Data_Notice"), csvCell("ILLUSTRATIVE DEMO DATA ONLY — Public-data triage is not legal advice or an accredited EPC")].join(","));
      lines.push("");
    }
    var headers = [
      "Ref",
      "Illustrative_Property",
      "City",
      "Sector",
      "EPC_Rating",
      "EPC_Lodgement_Date",
      "EPC_Expiry_Date",
      "Floor_Area_Sqm",
      "Est_RV_GBP",
      "MEES_Applicability",
      "Exemption_Status",
      "Data_Verification_Status",
      "Max_Reg41_Ceiling_3mo_GBP",
      "Potential_Regulatory_Risk",
      "Recommended_Next_Action"
    ];
    lines.push(headers.map(csvCell).join(","));

    for (var i = 0; i < assets.length; i++) {
      var a = assets[i];
      var isFg = a.epcRating === "F" || a.epcRating === "G";
      var ceiling = isFg ? calcReg41Property({ rv: a.rateableValue, duration: "3_months_or_more" }).reg27Ceiling : 0;
      lines.push([
        a.ref,
        a.address,
        a.city,
        a.sector,
        a.epcRating,
        a.lodgementDate || "Missing",
        a.expiryDate || "Missing",
        a.floorAreaSqm,
        a.rateableValue,
        a.meesApplicability,
        a.exemptionStatus,
        a.verificationStatus,
        ceiling,
        a.regulatoryRisk,
        a.recommendedAction
      ].map(csvCell).join(","));
    }
    return lines.join("\r\n");
  }

  /**
   * Validate Pilot Request Form & build local email brief (no backend submission).
   */
  function validatePilotForm(input) {
    var d = input || {};
    var fieldErrors = {};

    var fullName = String(d.fullName || "").trim();
    var businessEmail = String(d.businessEmail || "").trim();
    var organisation = String(d.organisation || "").trim();
    var portfolioSize = String(d.portfolioSize || "").trim();
    var propertyLocation = String(d.propertyLocation || "").trim();
    var requiredPackage = String(d.requiredPackage || "").trim();
    var scopeNotes = String(d.scopeNotes || "").trim();
    var desiredDate = String(d.desiredDate || "").trim();
    var honeypot = String(d.honeypot || "").trim();
    var humanAnswer = String(d.humanAnswer || "").trim();

    if (honeypot) {
      return {
        valid: false,
        spamBlocked: true,
        fieldErrors: { _form: "Automated submission detected. Please clear hidden fields and retry." },
        briefText: "",
        mailtoHref: ""
      };
    }

    if (fullName.length < 2) {
      fieldErrors.fullName = "Please enter your full name (at least 2 characters).";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(businessEmail)) {
      fieldErrors.businessEmail = "Please enter a valid business email address.";
    }
    if (organisation.length < 2) {
      fieldErrors.organisation = "Please enter your organisation or firm name.";
    }
    if (!portfolioSize) {
      fieldErrors.portfolioSize = "Please select an approximate portfolio size.";
    }
    if (propertyLocation.length < 2) {
      fieldErrors.propertyLocation = "Please specify property location(s) (e.g. England & Wales, London, Midlands).";
    }
    if (!requiredPackage) {
      fieldErrors.requiredPackage = "Please select a triage package.";
    }
    if (desiredDate && !/^\d{4}-\d{2}-\d{2}$/.test(desiredDate)) {
      fieldErrors.desiredDate = "Desired completion date must use YYYY-MM-DD format.";
    }
    if (humanAnswer !== "7") {
      fieldErrors.humanAnswer = "Please answer the anti-spam check (3 + 4 = 7).";
    }

    if (Object.keys(fieldErrors).length > 0) {
      return {
        valid: false,
        spamBlocked: false,
        fieldErrors: fieldErrors,
        briefText: "",
        mailtoHref: ""
      };
    }

    var briefLines = [
      "UK MEESRadar — Pilot Triage Request Brief",
      "==================================================",
      "IMPORTANT: Generated locally in browser. Send manually by email.",
      "--------------------------------------------------",
      "Full Name          : " + fullName,
      "Business Email     : " + businessEmail,
      "Organisation       : " + organisation,
      "Portfolio Size     : " + portfolioSize,
      "Property Location  : " + propertyLocation,
      "Required Package   : " + requiredPackage,
      "Desired Completion : " + (desiredDate || "Standard 48-72 hr window after scope confirmation"),
      "Scope Notes        : " + (scopeNotes || "None specified"),
      "--------------------------------------------------",
      "Data Handling Note : Please attach only commercial postcodes/addresses/UPRNs.",
      "Do NOT include confidential leases, tenant names, or rent rolls."
    ];
    var briefText = briefLines.join("\n");
    var pkgShort = requiredPackage.split(" (")[0];
    var subject = "UK MEESRadar Enquiry — " + organisation + " (" + pkgShort + ")";
    var mailtoHref =
      "mailto:priyanshuukesharii13@gmail.com?subject=" +
      encodeURIComponent(subject) +
      "&body=" +
      encodeURIComponent(briefText);

    return {
      valid: true,
      spamBlocked: false,
      fieldErrors: {},
      briefText: briefText,
      subject: subject,
      mailtoHref: mailtoHref
    };
  }

  return {
    REFERENCE_DATE: REFERENCE_DATE,
    EVIDENCE_STATUSES: EVIDENCE_STATUSES,
    REGULATORY_CATEGORIES: REGULATORY_CATEGORIES,
    DEMO_PORTFOLIO: DEMO_PORTFOLIO,
    formatGBP: formatGBP,
    parseStrictNumber: parseStrictNumber,
    calcReg41Property: calcReg41Property,
    calcReg41Portfolio: calcReg41Portfolio,
    calcHomogeneousPortfolio: calcHomogeneousPortfolio,
    classifyEpcTimeline: classifyEpcTimeline,
    csvCell: csvCell,
    buildPortfolioCsv: buildPortfolioCsv,
    validatePilotForm: validatePilotForm
  };
});
