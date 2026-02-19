# PowerPath AI — AI-Driven Renewable Energy Optimization & Coordination Engine

> **SDG 7 Aligned** | Multi-Factor Optimization | Predictive Analytics | Energy Equity  
> Node.js + Express + SQLite prototype backend

---

## Architecture Overview

PowerPath AI is an **AI-driven Renewable Energy Optimization and Coordination Engine** that transforms renewable energy adoption in India through intelligent decision support. It goes beyond traditional CRUD dashboards by integrating:

- **Multi-Factor Optimization Engine** — 6-constraint system sizing with composite scoring
- **Predictive Grid Stress Model** — 6-hour lookahead using EWMA + seasonal decomposition
- **Subsidy Budget Utilization Forecasting** — Burn-rate projection with exhaustion date estimation
- **Energy Equity Index** — Gini coefficient-based inequality measurement with policy recommendations
- **Admin Recommended Actions Engine** — Aggregated risk analysis across 6 signal sources

```
┌─────────────────────────────────────────────────────────┐
│                    PowerPath AI                         │
├──────────┬──────────┬──────────┬────────────────────────┤
│ Frontend │  Routes  │ Services │      Database          │
│ (HTML/   │ (API     │ (AI      │      (SQLite)          │
│  CSS/JS) │  Layer)  │  Layer)  │                        │
│          │          │          │  ┌─────────────────┐   │
│          │ admin    │optimizer │  │ users           │   │
│          │ grid     │forecast  │  │ regions         │   │
│          │ subsidy  │equity    │  │ subsidy_schemes │   │
│          │ installs │riskAnlzr │  │ installations   │   │
│          │ recom    │          │  │ applications    │   │
│          │ citizen  │          │  │ policies        │   │
│          │ farmer   │          │  │ grid_readings   │   │
│          │ policy   │          │  │ vendors         │   │
└──────────┴──────────┴──────────┴──┴─────────────────┘   │
                                                          │
```

---

## Intelligence Modules

### 1. Multi-Factor Optimization Engine (`services/optimizer.js`)

**What it replaces:** Simple `monthly_bill / 6` system sizing formula.

**What it does:** Evaluates 5 competing objectives simultaneously across 4 system types (solar, wind, hybrid, community_solar).

**Optimization Objectives:**
| Objective | Direction | Weight |
|-----------|-----------|--------|
| Net Cost | MINIMIZE | 25% |
| Payback Period | MINIMIZE | 20% |
| Carbon Offset | MAXIMIZE | 20% |
| Grid Safety | MAXIMIZE | 15% |
| Subsidy Efficiency | MAXIMIZE | 10% |
| Regional Readiness | MAXIMIZE | 10% |

**Scoring Formula:**
```
composite_score = 0.25 × cost_score + 0.20 × payback_score
                + 0.20 × carbon_score + 0.15 × grid_safety_score
                + 0.10 × subsidy_efficiency_score + 0.10 × readiness_score
```

Each sub-score is normalized to [0, 1] where 1 = best.

**Constraints Evaluated:**
1. Roof area physical capacity limit
2. Regional grid headroom (if >85% loaded, reduce recommended size by 20%)
3. Regional readiness score (infrastructure maturity)
4. Subsidy budget remaining (skip schemes >95% exhausted)
5. User type-specific cost models (citizen vs farmer)
6. Geographic tech suitability (coastal = wind/hybrid, solar belt = solar)

**SDG Alignment:** SDG 7.1 (cost minimization → affordable access), SDG 7.2 (carbon maximization → renewable share), SDG 7.b (readiness weighting → infrastructure in developing areas)

---

### 2. Predictive Grid Stress Model (`services/forecast.js` — Module 1)

**Model:** Exponentially-Weighted Moving Average (EWMA) + Seasonal Decomposition + Linear Trend

**Methodology:**
```
predicted_load(h) = base_load × seasonal_multiplier(h) + trend_kw_per_hour × h

Where:
  base_load = EWMA(last 24 readings, α=0.95)
  seasonal_multiplier = POSOCO-based Indian demand curve (24-hour cycle)
  trend = linear regression slope on 24h readings
```

**Seasonal Demand Curve (Indian Grid):**
- Night trough (00:00-05:00): multiplier 0.63-0.72
- Morning ramp (06:00-11:00): multiplier 0.80-1.18
- Afternoon (12:00-17:00): multiplier 1.00-1.08
- Evening peak (18:00-21:00): multiplier 1.10-1.28 (highest demand)

**Risk Classification:**
| Load % | Risk Level |
|--------|-----------|
| < 50% | LOW |
| 50-70% | MODERATE |
| 70-85% | HIGH |
| ≥ 85% | CRITICAL |

---

### 3. Subsidy Utilization Forecast (`services/forecast.js` — Module 2)

**Model:** Approval-based daily burn rate projection

**Formula:**
```
avg_daily_burn = total_approved_subsidy_amount / active_period_days
days_to_exhaustion = remaining_budget / avg_daily_burn
projected_exhaustion_date = today + days_to_exhaustion
```

**Risk Thresholds:**
| Days Remaining | Risk Level |
|---------------|------------|
| > 180 days | HEALTHY |
| 90-180 days | MODERATE |
| 30-90 days | NEARING_EXHAUSTION |
| < 30 days | CRITICAL |

**Proactive Value:** Enables budget reallocation BEFORE exhaustion, ensuring SDG 7.1 continuity.

---

### 4. Energy Equity Index (`services/equity.js`)

**Purpose:** Identifies underserved regions needing urgent policy intervention.

**Formula:**
```
equity_index = (installations / population_proxy × 1000) × region_type_weight

Where:
  population_proxy = grid_capacity_kw × 0.5 (DISCOM-calibrated)
  region_type_weight = { rural: 1.3, semi_urban: 1.0, urban: 0.8 }
```

- A **LOWER** equity_index = more underserved.
- Regions below the national median are flagged as underserved.

**Gini Coefficient:**
```
G = Σ_i Σ_j |x_i - x_j| / (2 × n² × mean)
```
- G < 0.3 → Low inequality
- 0.3 ≤ G < 0.5 → Moderate inequality
- G ≥ 0.5 → High inequality

**SDG Alignment:** SDG 7.1 (universal access), SDG 7.b (infrastructure expansion), SDG 10.2 (inequality reduction)

---

### 5. Admin Recommended Actions Engine (`services/riskAnalyzer.js`)

**Risk Signal Sources (6):**
1. Grid stress predictions (6h forecast → CRITICAL/HIGH regions)
2. Subsidy budget utilization (exhaustion forecasts → CRITICAL/NEARING)
3. Energy equity gaps (Gini coefficient, zero-installation regions)
4. Application backlog (pending >7 days)
5. Installation pipeline (approved but not started >14 days)
6. Renewable penetration assessment (vs India's 50% by 2030 target)

**Overall Risk Score:**
```
risk = CRITICAL×25 + HIGH×15 + MEDIUM×8 + LOW×3 + INFO×1 (capped at 100)
```

**Output:** Prioritized list of structured actions with category, severity, recommendation, and affected entities.

---

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Start in development mode (auto-restart on changes)
npm run dev

# 3. Or start in production mode
npm start
```

The server starts on **http://localhost:5000** by default (configurable in `.env`).  
On first startup the database is created and seeded automatically with Indian demo data.

---

## Environment Variables

| Variable  | Default           | Description          |
|-----------|-------------------|----------------------|
| `PORT`    | `5000`            | Server listen port   |
| `DB_PATH` | `./powerpath.db`  | SQLite database file |

---

## API Endpoints

### AI Intelligence Endpoints (NEW)

| Method | Path | Description |
|--------|------|-------------|
| POST   | `/api/recommendation/generate` | **Multi-factor optimized** recommendation (6-constraint optimizer) |
| POST   | `/api/recommendation/simulate-scenarios` | 4-strategy comparison (Solar, Solar+Battery, Hybrid, Community) |
| GET    | `/api/grid/predict-6h` | 6-hour grid stress prediction (EWMA + seasonal model) |
| GET    | `/api/subsidies/risk-forecast` | Budget exhaustion forecast for all schemes |
| GET    | `/api/subsidies/:id/risk-forecast` | Single scheme exhaustion forecast |
| GET    | `/api/admin/equity-index` | Energy Equity Index with Gini coefficient |
| GET    | `/api/admin/recommended-actions` | AI-driven prioritized admin actions |
| GET    | `/api/admin/dashboard` | **Enhanced** KPIs with forecasts + equity gap score |

### Health Check

| Method | Path | Description |
|--------|------|-------------|
| GET    | `/`  | Server status & version |

---

### Recommendation Engine — `/api/recommendation`

| Method | Path | Description |
|--------|------|-------------|
| POST   | `/api/recommendation/generate` | Personalised renewable energy recommendation for citizens |
| POST   | `/api/recommendation/farmer`   | PM-KUSUM-focused recommendation for farmers |

---

### Regions — `/api/regions`

| Method | Path | Description |
|--------|------|-------------|
| GET    | `/api/regions`                  | List all regions (filter: `?type=urban&priority=high&state=Maharashtra`) |
| GET    | `/api/regions/stats/summary`    | Aggregate stats: totals, averages, counts by type/priority |
| GET    | `/api/regions/:id`              | Single region with live grid status |
| PATCH  | `/api/regions/:id/flag-priority`| Toggle priority flag |

---

### Subsidies — `/api/subsidies`

| Method | Path | Description |
|--------|------|-------------|
| GET    | `/api/subsidies`                     | List all schemes (filter: `?target=farmer&status=active&state=Gujarat`) |
| GET    | `/api/subsidies/stats/utilization`   | Budget utilization % and risk per scheme |
| GET    | `/api/subsidies/:id`                 | Single scheme detail |
| POST   | `/api/subsidies`                     | Create new scheme (admin) |
| POST   | `/api/subsidies/:id/approve-batch`   | Batch-approve pending applications |

---

### Installations — `/api/installations`

| Method | Path | Description |
|--------|------|-------------|
| GET    | `/api/installations`               | List all (filter: `?status=pending&region_id=x&system_type=solar`) |
| GET    | `/api/installations/kanban/board`  | Kanban board — installations grouped by status |
| GET    | `/api/installations/:id`           | Single installation |
| POST   | `/api/installations`               | Create new installation |
| PATCH  | `/api/installations/:id/advance`   | Advance status: pending→approved→in_progress→completed |

---

### Grid Monitoring — `/api/grid`

| Method | Path | Description |
|--------|------|-------------|
| GET    | `/api/grid/live`                | Live load/capacity/headroom for all regions |
| GET    | `/api/grid/stats/stress-index`  | Overall grid stress index (avg load %) |
| GET    | `/api/grid/:region_id/24h`      | 24-hour load profile for a region |
| POST   | `/api/grid/simulate-update`     | Randomly vary load ±5% (simulates real-time) |

---

### Applications — `/api/applications`

| Method | Path | Description |
|--------|------|-------------|
| GET    | `/api/applications`              | List all (filter: `?user_id=x&status=submitted`) |
| GET    | `/api/applications/:id`          | Single application |
| POST   | `/api/applications`              | Submit new application |
| PATCH  | `/api/applications/:id/status`   | Update application status |

---

### Policies — `/api/policies`

| Method | Path | Description |
|--------|------|-------------|
| GET    | `/api/policies`             | List all (filter: `?status=active`) |
| GET    | `/api/policies/:id`         | Single policy with linked scheme info |
| POST   | `/api/policies`             | Create draft policy |
| PATCH  | `/api/policies/:id/status`  | Update policy status |

---

### Admin Dashboard — `/api/admin`

| Method | Path | Description |
|--------|------|-------------|
| GET    | `/api/admin/dashboard` | All KPIs in one call (installations, subsidies, grid, penetration) |
| GET    | `/api/admin/alerts`    | Active alerts: grid stress, budget overuse, stale applications |

---

### Farmer Portal — `/api/farmer`

| Method | Path | Description |
|--------|------|-------------|
| GET    | `/api/farmer/vendors`          | Empaneled vendors (filter: `?state=Rajasthan`) |
| GET    | `/api/farmer/schemes`          | Active farmer-targeted schemes |
| POST   | `/api/farmer/needs-assessment` | PM-KUSUM needs assessment & recommendation |

---

### Citizen Portal — `/api/citizen`

| Method | Path | Description |
|--------|------|-------------|
| GET    | `/api/citizen/action-pathway/:application_id` | Step-by-step progress pathway |
| GET    | `/api/citizen/my-applications/:user_id`        | All applications for a user |

---

## Sample Request & Response

### POST `/api/recommendation/generate`

**Request:**

```json
{
  "state": "Rajasthan",
  "monthly_bill": 3000,
  "roof_area_sqft": 800,
  "property_type": "independent_house",
  "user_type": "citizen"
}
```

**Response:**

```json
{
  "recommendation": {
    "state": "Rajasthan",
    "property_type": "independent_house",
    "user_type": "citizen",
    "system_type": "solar",
    "system_kw": 5,
    "upfront_cost": 250000,
    "subsidy_amount": 78000,
    "net_cost": 172000,
    "monthly_savings": 2550,
    "annual_savings": 30600,
    "payback_years": 5.6,
    "carbon_offset_kg_per_year": 7000,
    "best_scheme": {
      "id": "SCH-PMSG",
      "name": "PM Surya Ghar",
      "benefit_percentage": 40,
      "max_benefit_amount": 78000
    },
    "notes": "Based on ₹3000/month bill and 800 sqft roof in Rajasthan. Recommended solar system of 5 kW."
  }
}
```

### POST `/api/recommendation/farmer`

**Request:**

```json
{
  "state": "Rajasthan",
  "acreage": 10,
  "energy_needs": ["pump", "lighting"]
}
```

**Response:**

```json
{
  "recommendation": {
    "state": "Rajasthan",
    "acreage": 10,
    "energy_needs": ["pump", "lighting"],
    "pump_capacity_kw": 5,
    "additional_kw": 1,
    "total_system_kw": 6,
    "system_type": "solar",
    "total_cost": 300000,
    "central_subsidy_pct": 60,
    "state_subsidy_pct": 10,
    "total_subsidy_pct": 70,
    "subsidy_amount": 210000,
    "farmer_contribution": 90000,
    "scheme": {
      "id": "SCH-KUSUM-B",
      "name": "PM-KUSUM Component B",
      "description": "Standalone solar-powered agriculture pumps...",
      "deadline": "2026-12-31"
    },
    "state_addon_scheme": {
      "id": "SCH-STATE-AG",
      "name": "State Solar Agriculture Scheme"
    },
    "nearest_vendors": [ ... ],
    "notes": "For 10 acres in Rajasthan: 6 kW solar system recommended. PM-KUSUM covers 60% centrally + 10% state add-on."
  }
}
```

---

## Database

SQLite database file: `powerpath.db` (auto-created on first run).

### Tables

| Table | Description |
|-------|-------------|
| `users` | Citizens, farmers, admin users |
| `regions` | Geographic regions with grid & readiness data |
| `subsidy_schemes` | Government subsidy/incentive programmes |
| `installations` | Individual renewable energy installations |
| `applications` | Citizen/farmer subsidy applications |
| `policies` | Government policies linked to schemes |
| `grid_readings` | Hourly load/capacity snapshots per region |
| `vendors` | Empaneled solar/renewable vendors |

---

## Tech Stack

- **Runtime:** Node.js
- **Framework:** Express.js
- **Database:** SQLite via `better-sqlite3`
- **Validation:** express-validator
- **Other:** cors, dotenv, uuid, body-parser

---

## SDG 7 Alignment Summary

| SDG Target | How PowerPath AI Addresses It |
|-----------|-------------------------------|
| **7.1** Universal access to affordable energy | Multi-factor cost optimization, subsidy auto-matching, equity index for underserved regions |
| **7.2** Increase share of renewable energy | Carbon offset maximization, renewable penetration tracking, 12-month projection |
| **7.b** Expand infrastructure in developing areas | Readiness scoring, rural region weighting, policy recommendations for zero-access areas |
| **7.a** Enhance international cooperation | Structured data for cross-region comparison, Gini coefficient for inequality measurement |

---

## Key Differentiators

1. **Multi-Objective Optimization** — Not rule-based; evaluates 6 constraints with weighted composite scoring
2. **Predictive Analytics** — EWMA + seasonal model for grid stress; burn-rate projection for subsidies
3. **Equity-First Design** — Gini coefficient, population-proxy model, rural weighting for underserved identification
4. **Decision Support** — Admin gets prioritized, actionable recommendations from 6 risk signal sources
5. **India-Specific** — POSOCO demand curves, MNRE benchmark costs, PM-KUSUM/PM Surya Ghar integration
6. **Scenario Simulation** — Compare Solar vs Solar+Battery vs Hybrid vs Community Solar with risk/cost/carbon tradeoffs

---

## License

ISC
