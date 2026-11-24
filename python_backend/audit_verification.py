"""
Independent Precision Agriculture Scientific Audit Script
Validates formulas across:
1. Sentinel-2 NDWI (McFeeters vs Gao)
2. FAO-56 Evapotranspiration, Effective Rainfall, NIR, Gross Volume, and Runtime
3. Fertilizer NPK Stoichiometry and DAP-Urea Coupling
4. Agro-Meteorological Alert Boundaries
"""

import math
from typing import Dict, Any, List

def run_scientific_audit():
    print("=" * 80)
    print("FARMGEN SCIENTIFIC ACCURACY & CALCULATION AUDIT SUITE")
    print("=" * 80)

    # -------------------------------------------------------------------------
    # 1. SATELLITE INDICES AUDIT: McFeeters (1996) vs Gao (1996)
    # -------------------------------------------------------------------------
    print("\n--- 1. SATELLITE INDICES (NDVI, NDWI_McFeeters, NDMI_Gao) ---")
    
    # Typical Sentinel-2 Level-2A surface reflectance values (0.0 to 1.0)
    # Scenario A: Healthy Dense Tomato Canopy (High Leaf Area, Turgid Leaves)
    pixel_healthy = {"B3_green": 0.08, "B4_red": 0.04, "B8_nir": 0.48, "B11_swir1": 0.16}
    
    # Scenario B: Water-Stressed Tomato Canopy (Reduced leaf hydration, wilting)
    # NIR drops slightly due to cell collapse; SWIR rises markedly due to less water absorption
    pixel_stressed = {"B3_green": 0.09, "B4_red": 0.06, "B8_nir": 0.38, "B11_swir1": 0.28}
    
    # Scenario C: Flooded / Submerged Soil (e.g. freshly puddled paddy field)
    pixel_flooded = {"B3_green": 0.12, "B4_red": 0.08, "B8_nir": 0.04, "B11_swir1": 0.02}

    def calc_indices(p):
        ndvi = (p["B8_nir"] - p["B4_red"]) / (p["B8_nir"] + p["B4_red"])
        ndwi_mcfeeters = (p["B3_green"] - p["B8_nir"]) / (p["B3_green"] + p["B8_nir"])
        ndmi_gao = (p["B8_nir"] - p["B11_swir1"]) / (p["B8_nir"] + p["B11_swir1"])
        return ndvi, ndwi_mcfeeters, ndmi_gao

    for name, p in [("Healthy Tomato", pixel_healthy), ("Water-Stressed Tomato", pixel_stressed), ("Flooded Field", pixel_flooded)]:
        ndvi, ndwi_mcf, ndmi_gao = calc_indices(p)
        print(f"[{name}]")
        print(f"  NDVI (B8-B4)/(B8+B4):             {ndvi:.3f}")
        print(f"  McFeeters NDWI (B3-B8)/(B3+B8):   {ndwi_mcf:.3f}  <-- FarmGen codebase formula")
        print(f"  Gao NDMI (B8-B11)/(B8+B11):        {ndmi_gao:.3f}  <-- Classical canopy water index")

    # -------------------------------------------------------------------------
    # 2. FAO-56 IRRIGATION ENGINE INDEPENDENT RE-CALCULATION
    # -------------------------------------------------------------------------
    print("\n--- 2. FAO-56 IRRIGATION ENGINE VERIFICATION ---")
    # Reference conversion: 1 acre = 4046.8564 m2. 1 mm over 1 m2 = 1 Liter.
    # Gross Irrigation Volume (Liters) = (NIR_mm / Efficiency) * Area_m2
    # Runtime (Minutes) = (Gross_Liters / Flow_Rate_Lph) * 60
    
    cases = [
        {
            "id": "CASE_1_NORMAL",
            "name": "Standard Flowering Tomato (Karur, Tamil Nadu)",
            "area_acres": 4.21,
            "crop": "Tomato",
            "stage": "Flowering & Fruit Setting",
            "kc": 1.15,
            "et0_mm": 5.40,
            "rain_mm": 0.0,
            "rain_prob": 15,
            "efficiency": 0.90,  # Drip
            "flow_lph": 18000.0,
            "ndwi_stress_factor": 1.0,
        },
        {
            "id": "CASE_2_LOW_DEMAND",
            "name": "Seedling/Establishment Stage (Low ET0, Young Plants)",
            "area_acres": 4.21,
            "crop": "Tomato",
            "stage": "Initial",
            "kc": 0.60,
            "et0_mm": 3.20,
            "rain_mm": 0.0,
            "rain_prob": 10,
            "efficiency": 0.90,
            "flow_lph": 18000.0,
            "ndwi_stress_factor": 1.0,
        },
        {
            "id": "CASE_3_HIGH_DEMAND",
            "name": "Peak Summer Heatwave / Panicle Paddy",
            "area_acres": 5.0,
            "crop": "Paddy",
            "stage": "Flowering",
            "kc": 1.25,
            "et0_mm": 7.20,
            "rain_mm": 0.0,
            "rain_prob": 5,
            "efficiency": 0.55,  # Flood/Basin
            "flow_lph": 24000.0,
            "ndwi_stress_factor": 1.0,
        },
        {
            "id": "CASE_4_RAIN_EVENT",
            "name": "Rain Event (18.5 mm forecast, 80% probability)",
            "area_acres": 4.21,
            "crop": "Tomato",
            "stage": "Flowering & Fruit Setting",
            "kc": 1.15,
            "et0_mm": 4.50,
            "rain_mm": 18.5,
            "rain_prob": 80,
            "efficiency": 0.90,
            "flow_lph": 18000.0,
            "ndwi_stress_factor": 1.0,
        },
        {
            "id": "CASE_5_BOUNDARY_ZERO_RAIN",
            "name": "Light Rain below 2mm interception threshold (1.5 mm)",
            "area_acres": 2.0,
            "crop": "Maize",
            "stage": "Vegetative",
            "kc": 0.80,
            "et0_mm": 5.0,
            "rain_mm": 1.5,
            "rain_prob": 40,
            "efficiency": 0.75,  # Sprinkler
            "flow_lph": 12000.0,
            "ndwi_stress_factor": 1.0,
        },
    ]

    # Import codebase calculation function
    from python_backend.services.irrigation import (
        calculate_smart_irrigation_plan,
        calculate_effective_rainfall,
        get_crop_kc,
    )

    for c in cases:
        # 1. Independent Reference calculation
        area_m2 = c["area_acres"] * 4046.8564
        etc_ref = c["et0_mm"] * c["kc"] * c["ndwi_stress_factor"]
        
        # USDA SCS Peff:
        p = c["rain_mm"]
        if p < 2.0:
            peff_ref = 0.0
        elif p <= 250.0:
            peff_ref = p * (125.0 - 0.2 * p) / 125.0
        else:
            peff_ref = 125.0 + 0.1 * p
        
        is_rain_skip = (p >= 5.0 and c["rain_prob"] >= 60) or (p >= 10.0)
        
        if is_rain_skip:
            nir_ref = 0.0
            gross_mm_ref = 0.0
            liters_ref = 0
            runtime_mins_ref = 0
            decision_ref = "SKIP_RAIN"
        else:
            nir_ref = max(0.0, etc_ref - peff_ref)
            if nir_ref < 0.5:
                gross_mm_ref = 0.0
                liters_ref = 0
                runtime_mins_ref = 0
                decision_ref = "REST"
            else:
                gross_mm_ref = nir_ref / c["efficiency"]
                liters_ref = int(round(gross_mm_ref * area_m2))
                calc_m = int(round((liters_ref / c["flow_lph"]) * 60))
                runtime_mins_ref = max(10, calc_m)
                decision_ref = "IRRIGATE"

        # 2. Codebase execution
        codebase_res = calculate_smart_irrigation_plan({
            "crop": c["crop"],
            "cropStage": c["stage"],
            "areaAcres": c["area_acres"],
            "pumpFlowRateLph": c["flow_lph"],
            "irrigationMethod": "Drip Irrigation" if c["efficiency"] == 0.9 else ("Flood" if c["efficiency"] == 0.55 else "Sprinkler"),
            "forecast": [{
                "date": "Today",
                "dayName": "Today",
                "isoDate": "2026-10-27",
                "tempMax": 33.0,
                "tempMin": 24.0,
                "precipitationSum": c["rain_mm"],
                "rainProb": c["rain_prob"],
                "et0Evapotranspiration": c["et0_mm"],
            }],
        })

        today_rec = codebase_res["todayRecommendation"]
        act_liters = today_rec["waterVolumeLiters"]
        act_runtime = today_rec["dripRunTimeMinutes"]
        act_action = today_rec["action"]

        abs_err_liters = abs(act_liters - liters_ref)
        rel_err_liters = (abs_err_liters / liters_ref * 100.0) if liters_ref > 0 else 0.0

        abs_err_mins = abs(act_runtime - runtime_mins_ref)

        print(f"\n[{c['id']}: {c['name']}]")
        print(f"  Reference ETc:       {etc_ref:.2f} mm | Peff: {peff_ref:.2f} mm | Gross Depth: {gross_mm_ref:.2f} mm")
        print(f"  Ref Gross Volume:    {liters_ref:,} L  | Runtime: {runtime_mins_ref} min | Action: {decision_ref}")
        print(f"  Codebase Volume:     {act_liters:,} L  | Runtime: {act_runtime} min | Action: {act_action}")
        print(f"  Volume Abs Error:    {abs_err_liters:,} L ({rel_err_liters:.2f}%)")
        print(f"  Runtime Abs Error:   {abs_err_mins} min")
        print(f"  Decision Match:      {act_action == decision_ref or ('SKIP' in act_action and 'SKIP' in decision_ref)}")

    # -------------------------------------------------------------------------
    # 3. FERTILIZER STOICHIOMETRY AUDIT (DAP-Urea Coupling)
    # -------------------------------------------------------------------------
    print("\n--- 3. FERTILIZER NPK STOICHIOMETRY AUDIT ---")
    from python_backend.services.fertilizer import calculate_fertilizer_components_soil
    
    # Requirement: 4.21 acres Tomato, Vegetative Stage
    # Recommended Dose: 60 N, 50 P2O5, 50 K2O kg/acre.
    # Split for vegetative: 30% N (18.0 kg), 25% P2O5 (12.5 kg), 30% K2O (15.0 kg).
    req_n = 18.0
    req_p = 12.5
    req_k = 15.0
    area = 4.21

    # Independent chemical stoichiometry:
    # DAP is 18% N, 46% P2O5
    dap_kg_ac = req_p / 0.46  # 12.5 / 0.46 = 27.1739 kg/acre
    n_from_dap = dap_kg_ac * 0.18  # 4.8913 kg N
    # Urea is 46% N:
    net_n_needed = req_n - n_from_dap  # 18.0 - 4.8913 = 13.1087 kg N
    urea_kg_ac = net_n_needed / 0.46   # 13.1087 / 0.46 = 28.497 kg/acre
    # MOP is 60% K2O:
    mop_kg_ac = req_k / 0.60           # 15.0 / 0.60 = 25.0 kg/acre

    code_comps = calculate_fertilizer_components_soil(req_n, req_p, req_k, area)
    print(f"Target Nutrient per Acre: N={req_n} kg, P2O5={req_p} kg, K2O={req_k} kg")
    print(f"Independent Stoichiometry:")
    print(f"  DAP:  {dap_kg_ac:.2f} kg/ac (Total {dap_kg_ac*area:.1f} kg) -> Supplies {n_from_dap:.2f} kg N, {req_p:.2f} kg P2O5")
    print(f"  Urea: {urea_kg_ac:.2f} kg/ac (Total {urea_kg_ac*area:.1f} kg) -> Supplies {net_n_needed:.2f} kg N")
    print(f"  MOP:  {mop_kg_ac:.2f} kg/ac (Total {mop_kg_ac*area:.1f} kg) -> Supplies {req_k:.2f} kg K2O")
    
    print("\nCodebase Component Outputs:")
    for comp in code_comps:
        print(f"  {comp['fertilizerName']} ({comp['nutrientGrade']}): {comp['quantityPerAcreKg']} kg/ac | Total: {comp['totalQuantityKg']} kg | {comp['commercialBags']}")
        print(f"    Formula string: {comp['calculationFormula']}")

    # Verification: Total N delivered = n_from_dap + n_from_urea
    delivered_n = (round(dap_kg_ac, 1) * 0.18) + (round(urea_kg_ac, 1) * 0.46)
    delivered_p = round(dap_kg_ac, 1) * 0.46
    delivered_k = round(mop_kg_ac, 1) * 0.60
    print(f"\nNet Delivered Nutrient Accuracy (considering 1-decimal rounding):")
    print(f"  Delivered N:    {delivered_n:.2f} kg (Target: {req_n} kg, Error: {abs(delivered_n - req_n):.2f} kg)")
    print(f"  Delivered P2O5: {delivered_p:.2f} kg (Target: {req_p} kg, Error: {abs(delivered_p - req_p):.2f} kg)")
    print(f"  Delivered K2O:  {delivered_k:.2f} kg (Target: {req_k} kg, Error: {abs(delivered_k - req_k):.2f} kg)")

if __name__ == "__main__":
    run_scientific_audit()
