/**
 * swagger.js — OpenAPI 3.0 Specification for PowerPath AI
 *
 * Comprehensive API documentation covering all 41 endpoints across 10 modules.
 * Served via swagger-ui-express at /api-docs
 */

const swaggerSpec = {
  openapi: '3.0.3',
  info: {
    title: 'PowerPath AI — Renewable Energy Optimization Platform',
    version: '1.0.0',
    description:
      '**AI-driven Renewable Energy Optimization and Coordination Engine** aligned with **SDG 7** (Affordable & Clean Energy).\n\n' +
      'PowerPath AI goes beyond a simple CRUD dashboard — it embeds 5 intelligence modules:\n\n' +
      '1. **Multi-Factor Optimization Engine** — 6-constraint composite scoring for system recommendations\n' +
      '2. **Grid Stress Prediction** — EWMA + seasonal decomposition for 6-hour forecasts\n' +
      '3. **Subsidy Exhaustion Forecast** — burn-rate based budget projection\n' +
      '4. **Energy Equity Index** — Gini coefficient analysis for equitable distribution\n' +
      '5. **Admin Recommended Actions** — aggregated risk signals with prioritized actions\n\n' +
      '---\n\n' +
      '**Tech Stack:** Node.js · Express.js · SQLite (better-sqlite3) · Swagger UI\n\n' +
      '**Data:** 12 Indian regions, 6 central/state subsidy schemes, 288 hourly grid readings, 20 installations, 15 applications',
    contact: {
      name: 'PowerPath AI Team',
    },
    license: {
      name: 'ISC',
    },
  },
  servers: [
    {
      url: '/',
      description: 'Current server',
    },
  ],
  tags: [
    { name: 'Recommendation Engine', description: 'AI-optimized renewable energy recommendations & scenario simulation' },
    { name: 'Regions', description: 'Geographic region management & grid readiness tracking' },
    { name: 'Subsidies', description: 'Government subsidy scheme management & budget forecasting' },
    { name: 'Installations', description: 'Renewable energy installation lifecycle tracking (Kanban)' },
    { name: 'Grid Monitoring', description: 'Real-time grid load monitoring, simulation & predictive forecasting' },
    { name: 'Applications', description: 'Citizen/farmer subsidy application management' },
    { name: 'Policies', description: 'Government policy registry linked to subsidy schemes' },
    { name: 'Admin Dashboard', description: 'Admin KPIs, alerts, equity analysis & AI-driven recommended actions' },
    { name: 'Farmer Portal', description: 'PM-KUSUM focused farmer endpoints — schemes, vendors, needs assessment' },
    { name: 'Citizen Portal', description: 'Citizen journey tracking — application pathway & history' },
  ],
  paths: {
    // ═══════════════════════════════════════════════════════════════
    // RECOMMENDATION ENGINE
    // ═══════════════════════════════════════════════════════════════
    '/api/recommendation/generate': {
      post: {
        tags: ['Recommendation Engine'],
        summary: 'Generate AI-optimized renewable energy recommendation',
        description:
          'Uses a **6-constraint multi-factor optimization engine** that evaluates solar, wind, hybrid, and community solar options.\n\n' +
          '**Scoring Formula:** `composite = 0.25×cost + 0.20×payback + 0.20×carbon + 0.15×grid_safety + 0.10×subsidy_eff + 0.10×readiness`\n\n' +
          'Returns the best system type, matched subsidy scheme, financial projections, and alternative scenarios.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/RecommendationInput' },
              example: {
                state: 'Rajasthan',
                monthly_bill: 3000,
                roof_area_sqft: 800,
                property_type: 'independent_house',
                user_type: 'citizen',
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Optimized recommendation with alternatives',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/RecommendationResponse' },
              },
            },
          },
          400: { description: 'Validation error', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
          422: { description: 'No compatible system types found', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        },
      },
    },
    '/api/recommendation/simulate-scenarios': {
      post: {
        tags: ['Recommendation Engine'],
        summary: 'Compare 4 renewable energy strategies',
        description:
          'Generates side-by-side comparison of:\n' +
          '1. **Solar Only** — standard rooftop PV\n' +
          '2. **Solar + Battery** — energy independence + peak shaving\n' +
          '3. **Hybrid Wind-Solar** — coastal optimization\n' +
          '4. **Community Shared Solar** — virtual net metering\n\n' +
          'Each scenario includes cost, payback, carbon offset, sustainability score, and risk assessment.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/RecommendationInput' },
              example: {
                state: 'Rajasthan',
                monthly_bill: 3000,
                roof_area_sqft: 800,
                property_type: 'independent_house',
                user_type: 'citizen',
              },
            },
          },
        },
        responses: {
          200: {
            description: 'Four scenario comparisons with summary',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ScenarioResponse' },
              },
            },
          },
          400: { description: 'Validation error' },
        },
      },
    },
    '/api/recommendation/farmer': {
      post: {
        tags: ['Recommendation Engine'],
        summary: 'PM-KUSUM focused farmer recommendation',
        description: 'Calculates pump capacity, central + state subsidy breakdown, and returns nearest empaneled vendors.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/FarmerRecommendationInput' },
              example: {
                state: 'Rajasthan',
                acreage: 5,
                energy_needs: ['pump', 'lighting'],
              },
            },
          },
        },
        responses: {
          200: { description: 'Farmer-specific recommendation with vendor list' },
          400: { description: 'Validation error' },
        },
      },
    },

    // ═══════════════════════════════════════════════════════════════
    // REGIONS
    // ═══════════════════════════════════════════════════════════════
    '/api/regions': {
      get: {
        tags: ['Regions'],
        summary: 'List all regions',
        description: 'Filterable list of geographic regions sorted by readiness score (descending).',
        parameters: [
          { name: 'type', in: 'query', schema: { type: 'string', enum: ['urban', 'semi-urban', 'rural'] }, description: 'Region type filter' },
          { name: 'priority', in: 'query', schema: { type: 'string', enum: ['low', 'medium', 'high', 'critical'] }, description: 'Priority level filter' },
          { name: 'state', in: 'query', schema: { type: 'string' }, description: 'Indian state name' },
        ],
        responses: {
          200: {
            description: 'Region list',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    count: { type: 'integer' },
                    regions: { type: 'array', items: { $ref: '#/components/schemas/Region' } },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/regions/stats/summary': {
      get: {
        tags: ['Regions'],
        summary: 'Region aggregate statistics',
        description: 'Total count, average readiness score, breakdown by type and priority level.',
        responses: {
          200: {
            description: 'Region summary stats',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    total_regions: { type: 'integer' },
                    avg_readiness_score: { type: 'number' },
                    by_type: { type: 'array', items: { type: 'object', properties: { region_type: { type: 'string' }, count: { type: 'integer' } } } },
                    by_priority: { type: 'array', items: { type: 'object', properties: { priority_level: { type: 'string' }, count: { type: 'integer' } } } },
                    priority_flagged_count: { type: 'integer' },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/regions/{id}': {
      get: {
        tags: ['Regions'],
        summary: 'Get region details',
        description: 'Single region with computed live grid status (load percent, headroom, risk level).',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' }, description: 'Region ID (e.g. REG-RJ-JODH)' }],
        responses: {
          200: { description: 'Region detail with grid status' },
          404: { description: 'Region not found' },
        },
      },
    },
    '/api/regions/{id}/flag-priority': {
      patch: {
        tags: ['Regions'],
        summary: 'Toggle priority flag on a region',
        description: 'When flagging, elevates priority_level to "high". When unflagging, restores previous level.',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'Updated region with new priority flag status' },
          404: { description: 'Region not found' },
        },
      },
    },

    // ═══════════════════════════════════════════════════════════════
    // SUBSIDIES
    // ═══════════════════════════════════════════════════════════════
    '/api/subsidies': {
      get: {
        tags: ['Subsidies'],
        summary: 'List all subsidy schemes',
        description: 'Government subsidy/incentive programs filterable by target group, status, and state.',
        parameters: [
          { name: 'target', in: 'query', schema: { type: 'string', enum: ['farmer', 'citizen', 'commercial', 'all'] } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['active', 'draft', 'expired'] } },
          { name: 'state', in: 'query', schema: { type: 'string' }, description: 'State-specific filter' },
        ],
        responses: {
          200: {
            description: 'Subsidy scheme list',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    count: { type: 'integer' },
                    schemes: { type: 'array', items: { $ref: '#/components/schemas/SubsidyScheme' } },
                  },
                },
              },
            },
          },
        },
      },
      post: {
        tags: ['Subsidies'],
        summary: 'Create a new subsidy scheme',
        description: 'Admin endpoint to define a new government subsidy program.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/SubsidySchemeInput' },
              example: {
                name: 'New Solar Scheme',
                target_group: 'citizen',
                budget_allocated: 500000000,
                benefit_percentage: 40,
                max_benefit_amount: 78000,
                state_specific: 'all',
                description: 'Test scheme',
                status: 'draft',
              },
            },
          },
        },
        responses: {
          201: { description: 'Scheme created successfully' },
          400: { description: 'Validation error' },
        },
      },
    },
    '/api/subsidies/stats/utilization': {
      get: {
        tags: ['Subsidies'],
        summary: 'Budget utilization stats for all schemes',
        description: 'Returns each scheme with budget utilization percentage and risk classification (over-utilized >90%, under-utilized <30%, healthy).',
        responses: { 200: { description: 'Utilization analysis per scheme' } },
      },
    },
    '/api/subsidies/risk-forecast': {
      get: {
        tags: ['Subsidies'],
        summary: 'AI: Subsidy budget exhaustion forecast',
        description:
          '**AI Intelligence Module** — Projects when each active subsidy scheme\'s budget will be exhausted.\n\n' +
          '**Model:** Burn-rate calculation based on recent approvals over 30-day rolling window.\n\n' +
          '**Formula:** `days_to_exhaustion = budget_remaining / avg_daily_burn_rate`\n\n' +
          'Includes 6-month projection and risk classification (HEALTHY/MODERATE/NEARING_EXHAUSTION/CRITICAL).',
        responses: {
          200: {
            description: 'Exhaustion forecast for all active schemes',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/SubsidyForecastResponse' },
              },
            },
          },
        },
      },
    },
    '/api/subsidies/{id}': {
      get: {
        tags: ['Subsidies'],
        summary: 'Get single subsidy scheme',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' }, description: 'Scheme ID (e.g. SCH-PMSG)' }],
        responses: {
          200: { description: 'Full scheme details' },
          404: { description: 'Scheme not found' },
        },
      },
    },
    '/api/subsidies/{id}/risk-forecast': {
      get: {
        tags: ['Subsidies'],
        summary: 'AI: Single scheme exhaustion forecast',
        description: 'Budget exhaustion projection for a specific subsidy scheme with monthly projections.',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'Single scheme forecast' },
          404: { description: 'Scheme not found or no forecast available' },
        },
      },
    },
    '/api/subsidies/{id}/approve-batch': {
      post: {
        tags: ['Subsidies'],
        summary: 'Batch-approve pending applications',
        description: 'Approves `count` pending applications on a scheme. Updates counters and budget_used.',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { type: 'object', required: ['count'], properties: { count: { type: 'integer', minimum: 1 } } },
              example: { count: 5 },
            },
          },
        },
        responses: {
          200: { description: 'Applications approved' },
          404: { description: 'Scheme not found' },
        },
      },
    },

    // ═══════════════════════════════════════════════════════════════
    // INSTALLATIONS
    // ═══════════════════════════════════════════════════════════════
    '/api/installations': {
      get: {
        tags: ['Installations'],
        summary: 'List all installations',
        description: 'Filterable list of renewable energy installations sorted by creation date (descending).',
        parameters: [
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['pending', 'approved', 'in_progress', 'completed'] } },
          { name: 'region_id', in: 'query', schema: { type: 'string' } },
          { name: 'system_type', in: 'query', schema: { type: 'string', enum: ['solar', 'wind', 'biogas', 'hybrid'] } },
        ],
        responses: {
          200: {
            description: 'Installation list',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    count: { type: 'integer' },
                    installations: { type: 'array', items: { $ref: '#/components/schemas/Installation' } },
                  },
                },
              },
            },
          },
        },
      },
      post: {
        tags: ['Installations'],
        summary: 'Create a new installation',
        description: 'Creates an installation record. Auto-calculates subsidy_amount from the linked scheme.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/InstallationInput' },
              example: {
                applicant_name: 'Test User',
                user_id: 'USR-001',
                region_id: 'REG-RJ-JODH',
                system_type: 'solar',
                capacity_kw: 5,
                subsidy_scheme_id: 'SCH-PMSG',
              },
            },
          },
        },
        responses: {
          201: { description: 'Installation created' },
          404: { description: 'Subsidy scheme not found' },
        },
      },
    },
    '/api/installations/kanban/board': {
      get: {
        tags: ['Installations'],
        summary: 'Kanban board view',
        description: 'All installations grouped by status columns: pending, approved, in_progress, completed.',
        responses: {
          200: {
            description: 'Kanban board data',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    pending: { type: 'array', items: { $ref: '#/components/schemas/Installation' } },
                    approved: { type: 'array', items: { $ref: '#/components/schemas/Installation' } },
                    in_progress: { type: 'array', items: { $ref: '#/components/schemas/Installation' } },
                    completed: { type: 'array', items: { $ref: '#/components/schemas/Installation' } },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/installations/{id}': {
      get: {
        tags: ['Installations'],
        summary: 'Get installation details',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'Installation detail' },
          404: { description: 'Installation not found' },
        },
      },
    },
    '/api/installations/{id}/advance': {
      patch: {
        tags: ['Installations'],
        summary: 'Advance installation to next stage',
        description:
          'Moves installation through pipeline: `pending → approved → in_progress → completed`.\n\n' +
          'On completion, increments region renewable count and updates scheme budget_used.\n\n' +
          '**AI Enhancement:** Returns `grid_warning` if region load exceeds 85%.',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: {
            description: 'Installation advanced',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    message: { type: 'string' },
                    installation: { $ref: '#/components/schemas/Installation' },
                    grid_warning: { type: 'string', nullable: true, description: 'Warning if grid load >85%' },
                  },
                },
              },
            },
          },
          400: { description: 'Already completed' },
          404: { description: 'Installation not found' },
        },
      },
    },

    // ═══════════════════════════════════════════════════════════════
    // GRID MONITORING
    // ═══════════════════════════════════════════════════════════════
    '/api/grid/live': {
      get: {
        tags: ['Grid Monitoring'],
        summary: 'Live grid load for all regions',
        description: 'Real-time load, capacity, headroom, and risk level per region. Thresholds: <60% low, 60-80% medium, 80-90% high, >90% critical.',
        responses: {
          200: {
            description: 'Live grid data',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    regions: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          region_id: { type: 'string' },
                          name: { type: 'string' },
                          state: { type: 'string' },
                          current_load_kw: { type: 'number' },
                          grid_capacity_kw: { type: 'number' },
                          headroom_kw: { type: 'number' },
                          load_percent: { type: 'number' },
                          risk_level: { type: 'string', enum: ['low', 'medium', 'high', 'critical'] },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/grid/stats/stress-index': {
      get: {
        tags: ['Grid Monitoring'],
        summary: 'National grid stress index',
        description: 'Average load percentage across all regions as a single composite metric.',
        responses: {
          200: {
            description: 'Stress index value',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: { stress_index: { type: 'number', example: 68.8 } },
                },
              },
            },
          },
        },
      },
    },
    '/api/grid/predict-6h': {
      get: {
        tags: ['Grid Monitoring'],
        summary: 'AI: 6-hour grid stress prediction',
        description:
          '**AI Intelligence Module** — Forecasts grid load using:\n\n' +
          '- **EWMA** (Exponentially-Weighted Moving Average, α=0.95) on last 24 hourly readings\n' +
          '- **Seasonal multipliers** based on POSOCO Indian grid demand curves\n' +
          '- **Linear regression** trend extrapolation\n\n' +
          '**Formula:** `predicted_load(h) = base_load × seasonal_multiplier(h) + trend × h`\n\n' +
          'Risk levels: LOW (<50%), MODERATE (50-70%), HIGH (70-85%), CRITICAL (≥85%)',
        parameters: [
          { name: 'region_id', in: 'query', schema: { type: 'string' }, description: 'Optional — predict for single region' },
        ],
        responses: {
          200: {
            description: '6-hour forecast per region',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/GridPredictionResponse' },
              },
            },
          },
        },
      },
    },
    '/api/grid/{region_id}/24h': {
      get: {
        tags: ['Grid Monitoring'],
        summary: 'Get 24-hour readings for a region',
        parameters: [{ name: 'region_id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: '24 hourly readings' },
          404: { description: 'Region not found' },
        },
      },
    },
    '/api/grid/simulate-update': {
      post: {
        tags: ['Grid Monitoring'],
        summary: 'Simulate grid load fluctuation',
        description: 'Randomly varies each region\'s load by ±5%. Used to demo real-time grid monitoring.',
        responses: {
          200: {
            description: 'Simulated load updates',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    message: { type: 'string' },
                    updated: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          region_id: { type: 'string' },
                          previous_load_kw: { type: 'number' },
                          new_load_kw: { type: 'number' },
                          capacity_kw: { type: 'number' },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },

    // ═══════════════════════════════════════════════════════════════
    // APPLICATIONS
    // ═══════════════════════════════════════════════════════════════
    '/api/applications': {
      get: {
        tags: ['Applications'],
        summary: 'List all applications',
        description: 'Subsidy applications sorted by submission date (descending).',
        parameters: [
          { name: 'user_id', in: 'query', schema: { type: 'string' } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['submitted', 'under_review', 'approved', 'rejected', 'installation_scheduled'] } },
        ],
        responses: {
          200: {
            description: 'Application list',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    count: { type: 'integer' },
                    applications: { type: 'array', items: { $ref: '#/components/schemas/Application' } },
                  },
                },
              },
            },
          },
        },
      },
      post: {
        tags: ['Applications'],
        summary: 'Submit a new subsidy application',
        description: 'Auto-calculates estimated_cost, subsidy_eligible, and net_cost from the chosen scheme.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ApplicationInput' },
              example: {
                user_id: 'USR-001',
                subsidy_scheme_id: 'SCH-PMSG',
                state: 'Rajasthan',
                property_type: 'independent_house',
                income_group: 'middle',
                system_type: 'solar',
                capacity_kw: 3,
              },
            },
          },
        },
        responses: {
          201: { description: 'Application submitted' },
          404: { description: 'Subsidy scheme not found' },
        },
      },
    },
    '/api/applications/{id}': {
      get: {
        tags: ['Applications'],
        summary: 'Get application details',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'Application detail' },
          404: { description: 'Application not found' },
        },
      },
    },
    '/api/applications/{id}/status': {
      patch: {
        tags: ['Applications'],
        summary: 'Update application status',
        description: 'When approving, auto-updates the scheme\'s pending/approved counts and approval_rate.',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: {
                  status: { type: 'string', enum: ['submitted', 'under_review', 'approved', 'rejected', 'installation_scheduled'] },
                },
              },
              example: { status: 'approved' },
            },
          },
        },
        responses: {
          200: { description: 'Status updated' },
          404: { description: 'Application not found' },
        },
      },
    },

    // ═══════════════════════════════════════════════════════════════
    // POLICIES
    // ═══════════════════════════════════════════════════════════════
    '/api/policies': {
      get: {
        tags: ['Policies'],
        summary: 'List all policies',
        description: 'Government policies sorted by effective date (descending).',
        parameters: [
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['active', 'draft', 'expired'] } },
        ],
        responses: {
          200: {
            description: 'Policy list',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    count: { type: 'integer' },
                    policies: { type: 'array', items: { $ref: '#/components/schemas/Policy' } },
                  },
                },
              },
            },
          },
        },
      },
      post: {
        tags: ['Policies'],
        summary: 'Create a new policy',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/PolicyInput' },
              example: {
                title: 'Solar Mandate 2026',
                description: 'All new buildings must have rooftop solar',
                status: 'draft',
                effective_date: '2026-04-01',
              },
            },
          },
        },
        responses: { 201: { description: 'Policy created' } },
      },
    },
    '/api/policies/{id}': {
      get: {
        tags: ['Policies'],
        summary: 'Get policy details with linked subsidy scheme',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: { description: 'Policy with scheme info' },
          404: { description: 'Policy not found' },
        },
      },
    },
    '/api/policies/{id}/status': {
      patch: {
        tags: ['Policies'],
        summary: 'Update policy status',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { type: 'object', required: ['status'], properties: { status: { type: 'string', enum: ['active', 'draft', 'expired'] } } },
            },
          },
        },
        responses: {
          200: { description: 'Policy status updated' },
          404: { description: 'Policy not found' },
        },
      },
    },

    // ═══════════════════════════════════════════════════════════════
    // ADMIN DASHBOARD
    // ═══════════════════════════════════════════════════════════════
    '/api/admin/dashboard': {
      get: {
        tags: ['Admin Dashboard'],
        summary: 'Comprehensive admin dashboard KPIs',
        description:
          'Returns both traditional KPIs and **AI-augmented intelligence metrics**:\n\n' +
          '**Traditional:** installations count, subsidy totals, grid stress index, penetration %, pending approvals\n\n' +
          '**AI-Driven:**\n' +
          '- `forecasted_renewable_penetration_12m` — 12-month projectioncapacity growth\n' +
          '- `grid_overload_probability_6h` — % of regions predicted CRITICAL in 6h\n' +
          '- `projected_subsidy_exhaustion` — per-scheme exhaustion dates\n' +
          '- `equity_gap_score` — Gini coefficient of renewable distribution',
        responses: {
          200: {
            description: 'Dashboard KPIs with AI intelligence layer',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/DashboardResponse' },
              },
            },
          },
        },
      },
    },
    '/api/admin/alerts': {
      get: {
        tags: ['Admin Dashboard'],
        summary: 'Active system alerts',
        description: 'Grid stress alerts (>80% load), budget overuse alerts (>90% utilized), stale application alerts (>7 days pending).',
        responses: {
          200: {
            description: 'Alert list',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    total_alerts: { type: 'integer' },
                    alerts: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          type: { type: 'string', enum: ['grid_stress', 'budget_overuse', 'stale_application'] },
                          severity: { type: 'string', enum: ['critical', 'high', 'medium'] },
                          message: { type: 'string' },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/admin/equity-index': {
      get: {
        tags: ['Admin Dashboard'],
        summary: 'AI: Energy Equity Index analysis',
        description:
          '**AI Intelligence Module** — Computes per-region Energy Equity Index (EEI).\n\n' +
          '**Formula:** `equity_index = (installations / population_proxy × 1000) × region_weight`\n\n' +
          '**National Summary:**\n' +
          '- Gini coefficient of renewable energy distribution\n' +
          '- Underserved region identification\n' +
          '- 5-category policy recommendations\n\n' +
          '**SDG 7.1 Alignment:** Ensures equitable access to affordable energy.',
        responses: {
          200: {
            description: 'Equity index per region with national Gini coefficient',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/EquityIndexResponse' },
              },
            },
          },
        },
      },
    },
    '/api/admin/recommended-actions': {
      get: {
        tags: ['Admin Dashboard'],
        summary: 'AI: Prioritized recommended actions',
        description:
          '**AI Intelligence Module** — Aggregates 6 risk signal sources and produces prioritized actions:\n\n' +
          '1. Grid stress signals (per-region overload predictions)\n' +
          '2. Subsidy budget risks (exhaustion forecasts)\n' +
          '3. Equity gaps (underserved areas)\n' +
          '4. Application backlog (pending >7 days)\n' +
          '5. Installation pipeline stalls\n' +
          '6. Renewable penetration gap vs India 2030 target',
        responses: {
          200: {
            description: 'Prioritized action items sorted by severity',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/RecommendedActionsResponse' },
              },
            },
          },
        },
      },
    },

    // ═══════════════════════════════════════════════════════════════
    // FARMER PORTAL
    // ═══════════════════════════════════════════════════════════════
    '/api/farmer/vendors': {
      get: {
        tags: ['Farmer Portal'],
        summary: 'List empaneled vendors',
        description: 'Vendors sorted by distance. Optionally filter by state.',
        parameters: [{ name: 'state', in: 'query', schema: { type: 'string' } }],
        responses: {
          200: {
            description: 'Vendor list',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    count: { type: 'integer' },
                    vendors: { type: 'array', items: { $ref: '#/components/schemas/Vendor' } },
                  },
                },
              },
            },
          },
        },
      },
    },
    '/api/farmer/schemes': {
      get: {
        tags: ['Farmer Portal'],
        summary: 'Farmer-eligible subsidy schemes',
        description: 'Active schemes targeting farmers (or all groups), sorted by benefit percentage.',
        responses: { 200: { description: 'Farmer scheme list' } },
      },
    },
    '/api/farmer/needs-assessment': {
      post: {
        tags: ['Farmer Portal'],
        summary: 'Farmer needs assessment & PM-KUSUM recommendation',
        description: 'Identical to POST /api/recommendation/farmer — separate endpoint for the farmer portal frontend.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/FarmerRecommendationInput' },
              example: { state: 'Rajasthan', acreage: 5, energy_needs: ['pump', 'lighting'] },
            },
          },
        },
        responses: {
          200: { description: 'Farmer recommendation with vendor matching' },
          400: { description: 'Validation error' },
        },
      },
    },

    // ═══════════════════════════════════════════════════════════════
    // CITIZEN PORTAL
    // ═══════════════════════════════════════════════════════════════
    '/api/citizen/action-pathway/{application_id}': {
      get: {
        tags: ['Citizen Portal'],
        summary: 'Application journey pathway',
        description: '6-step journey tracker: Eligibility Check → Apply → Vendor Selection → Installation → Grid Connection → Savings Begin.',
        parameters: [{ name: 'application_id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: {
            description: 'Step-by-step pathway',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    application_id: { type: 'string' },
                    application_status: { type: 'string' },
                    steps: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          step: { type: 'integer' },
                          title: { type: 'string' },
                          status: { type: 'string', enum: ['completed', 'active', 'upcoming'] },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          404: { description: 'Application not found' },
        },
      },
    },
    '/api/citizen/my-applications/{user_id}': {
      get: {
        tags: ['Citizen Portal'],
        summary: 'User\'s application history',
        description: 'All applications for a user with subsidy scheme names joined.',
        parameters: [{ name: 'user_id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          200: {
            description: 'User applications with scheme details',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    count: { type: 'integer' },
                    applications: { type: 'array', items: { $ref: '#/components/schemas/Application' } },
                  },
                },
              },
            },
          },
        },
      },
    },
  },

  // ═══════════════════════════════════════════════════════════════
  // COMPONENT SCHEMAS
  // ═══════════════════════════════════════════════════════════════
  components: {
    schemas: {
      Error: {
        type: 'object',
        properties: {
          error: { type: 'string' },
          details: { type: 'array', items: { type: 'object' } },
        },
      },
      RecommendationInput: {
        type: 'object',
        required: ['state', 'monthly_bill', 'roof_area_sqft', 'property_type', 'user_type'],
        properties: {
          state: { type: 'string', description: 'Indian state name', example: 'Rajasthan' },
          monthly_bill: { type: 'number', minimum: 1, description: 'Monthly electricity bill in INR' },
          roof_area_sqft: { type: 'number', minimum: 1, description: 'Available roof area in square feet' },
          property_type: { type: 'string', example: 'independent_house' },
          user_type: { type: 'string', enum: ['citizen', 'farmer'], example: 'citizen' },
          region_id: { type: 'string', description: 'Optional: target specific region for grid-aware optimization' },
        },
      },
      RecommendationResponse: {
        type: 'object',
        properties: {
          recommendation: {
            type: 'object',
            properties: {
              state: { type: 'string' },
              system_type: { type: 'string', enum: ['solar', 'wind', 'hybrid', 'community_solar'] },
              system_kw: { type: 'number' },
              upfront_cost: { type: 'number' },
              subsidy_amount: { type: 'number' },
              net_cost: { type: 'number' },
              annual_savings: { type: 'number' },
              payback_years: { type: 'number' },
              carbon_offset_kg_per_year: { type: 'number' },
              composite_optimization_score: { type: 'number', description: '0-100 composite score' },
              risk_score: { type: 'number' },
              grid_warning: { type: 'string', nullable: true },
              best_scheme: { type: 'object' },
            },
          },
          alternative_scenarios: { type: 'array', items: { type: 'object' } },
          optimization_metadata: {
            type: 'object',
            properties: {
              region_id: { type: 'string' },
              scoring_formula: { type: 'string' },
              scoring_weights: { type: 'object' },
            },
          },
        },
      },
      ScenarioResponse: {
        type: 'object',
        properties: {
          scenarios: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                strategy: { type: 'string' },
                system_type: { type: 'string' },
                capacity_kw: { type: 'number' },
                net_cost: { type: 'number' },
                payback_years: { type: 'number' },
                carbon_offset_kg_per_year: { type: 'number' },
                sustainability_score: { type: 'integer' },
                risk_score: { type: 'number' },
              },
            },
          },
          comparison_summary: {
            type: 'object',
            properties: {
              lowest_cost: { type: 'string' },
              fastest_payback: { type: 'string' },
              highest_carbon_offset: { type: 'string' },
              most_sustainable: { type: 'string' },
            },
          },
        },
      },
      FarmerRecommendationInput: {
        type: 'object',
        required: ['state', 'acreage', 'energy_needs'],
        properties: {
          state: { type: 'string', example: 'Rajasthan' },
          acreage: { type: 'number', minimum: 0.1 },
          energy_needs: { type: 'array', items: { type: 'string' }, example: ['pump', 'lighting'] },
        },
      },
      Region: {
        type: 'object',
        properties: {
          id: { type: 'string', example: 'REG-RJ-JODH' },
          name: { type: 'string', example: 'Jodhpur Solar Zone' },
          state: { type: 'string', example: 'Rajasthan' },
          region_type: { type: 'string', enum: ['urban', 'semi-urban', 'rural'] },
          grid_capacity_kw: { type: 'number' },
          current_load_kw: { type: 'number' },
          renewable_installations: { type: 'integer' },
          readiness_score: { type: 'integer', minimum: 0, maximum: 100 },
          priority_level: { type: 'string', enum: ['low', 'medium', 'high', 'critical'] },
          is_priority_flagged: { type: 'integer', enum: [0, 1] },
        },
      },
      SubsidyScheme: {
        type: 'object',
        properties: {
          id: { type: 'string', example: 'SCH-PMSG' },
          name: { type: 'string', example: 'PM Surya Ghar' },
          target_group: { type: 'string', enum: ['citizen', 'farmer', 'commercial', 'all'] },
          budget_allocated: { type: 'number' },
          budget_used: { type: 'number' },
          benefit_percentage: { type: 'integer' },
          max_benefit_amount: { type: 'number' },
          status: { type: 'string', enum: ['active', 'expired', 'draft'] },
        },
      },
      SubsidySchemeInput: {
        type: 'object',
        required: ['name', 'target_group', 'budget_allocated', 'benefit_percentage', 'max_benefit_amount'],
        properties: {
          name: { type: 'string' },
          target_group: { type: 'string', enum: ['citizen', 'farmer', 'commercial', 'all'] },
          budget_allocated: { type: 'number', minimum: 1 },
          benefit_percentage: { type: 'integer', minimum: 0, maximum: 100 },
          max_benefit_amount: { type: 'number', minimum: 0 },
          state_specific: { type: 'string', default: 'all' },
          description: { type: 'string' },
          status: { type: 'string', enum: ['active', 'expired', 'draft'], default: 'draft' },
        },
      },
      SubsidyForecastResponse: {
        type: 'object',
        properties: {
          forecasts: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                scheme_id: { type: 'string' },
                scheme_name: { type: 'string' },
                budget_remaining: { type: 'number' },
                avg_daily_burn_rate: { type: 'number' },
                days_to_exhaustion: { type: 'integer' },
                projected_exhaustion_date: { type: 'string', nullable: true },
                risk_level: { type: 'string', enum: ['HEALTHY', 'MODERATE', 'NEARING_EXHAUSTION', 'CRITICAL'] },
                monthly_projection: { type: 'array', items: { type: 'object' } },
              },
            },
          },
          risk_summary: { type: 'object' },
          methodology: { type: 'object' },
        },
      },
      Installation: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          applicant_name: { type: 'string' },
          user_id: { type: 'string' },
          region_id: { type: 'string' },
          system_type: { type: 'string', enum: ['solar', 'wind', 'biogas', 'hybrid'] },
          capacity_kw: { type: 'number' },
          subsidy_scheme_id: { type: 'string' },
          subsidy_amount: { type: 'number' },
          status: { type: 'string', enum: ['pending', 'approved', 'in_progress', 'completed'] },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time' },
        },
      },
      InstallationInput: {
        type: 'object',
        required: ['applicant_name', 'user_id', 'region_id', 'system_type', 'capacity_kw', 'subsidy_scheme_id'],
        properties: {
          applicant_name: { type: 'string' },
          user_id: { type: 'string' },
          region_id: { type: 'string' },
          system_type: { type: 'string', enum: ['solar', 'wind', 'biogas', 'hybrid'] },
          capacity_kw: { type: 'number', minimum: 0.1 },
          subsidy_scheme_id: { type: 'string' },
        },
      },
      GridPredictionResponse: {
        type: 'object',
        properties: {
          predictions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                region_id: { type: 'string' },
                region_name: { type: 'string' },
                base_load_ema: { type: 'number' },
                trend_kw_per_hour: { type: 'number' },
                hourly_forecast: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      hour: { type: 'integer' },
                      hour_label: { type: 'string' },
                      predicted_load_kw: { type: 'number' },
                      load_pct: { type: 'number' },
                      risk_level: { type: 'string', enum: ['LOW', 'MODERATE', 'HIGH', 'CRITICAL'] },
                    },
                  },
                },
                aggregate_risk_level: { type: 'string' },
                recommendation: { type: 'string' },
              },
            },
          },
          risk_summary: { type: 'object' },
          methodology: {
            type: 'object',
            properties: {
              model: { type: 'string' },
              alpha: { type: 'number' },
              forecast_horizon: { type: 'string' },
            },
          },
        },
      },
      Application: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          user_id: { type: 'string' },
          subsidy_scheme_id: { type: 'string' },
          state: { type: 'string' },
          property_type: { type: 'string' },
          income_group: { type: 'string' },
          system_type: { type: 'string' },
          capacity_kw: { type: 'number' },
          estimated_cost: { type: 'number' },
          subsidy_eligible: { type: 'number' },
          net_cost: { type: 'number' },
          status: { type: 'string', enum: ['submitted', 'under_review', 'approved', 'rejected', 'installation_scheduled'] },
          submitted_at: { type: 'string', format: 'date-time' },
        },
      },
      ApplicationInput: {
        type: 'object',
        required: ['user_id', 'subsidy_scheme_id', 'state', 'property_type', 'income_group', 'system_type', 'capacity_kw'],
        properties: {
          user_id: { type: 'string' },
          subsidy_scheme_id: { type: 'string' },
          state: { type: 'string' },
          property_type: { type: 'string' },
          income_group: { type: 'string' },
          system_type: { type: 'string', enum: ['solar', 'wind', 'biogas', 'hybrid'] },
          capacity_kw: { type: 'number', minimum: 0.1 },
          notes: { type: 'string' },
        },
      },
      Policy: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          description: { type: 'string' },
          eligibility: { type: 'string' },
          linked_scheme_id: { type: 'string', nullable: true },
          compliance_rate: { type: 'number' },
          status: { type: 'string', enum: ['active', 'draft', 'expired'] },
          effective_date: { type: 'string', nullable: true },
          expiry_date: { type: 'string', nullable: true },
        },
      },
      PolicyInput: {
        type: 'object',
        required: ['title', 'description'],
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          eligibility: { type: 'string' },
          linked_scheme_id: { type: 'string' },
          status: { type: 'string', enum: ['active', 'draft', 'expired'], default: 'draft' },
          effective_date: { type: 'string' },
          expiry_date: { type: 'string' },
        },
      },
      Vendor: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          state: { type: 'string' },
          district: { type: 'string' },
          services: { type: 'string' },
          contact: { type: 'string' },
          distance_km: { type: 'number' },
          empaneled: { type: 'integer', enum: [0, 1] },
        },
      },
      DashboardResponse: {
        type: 'object',
        properties: {
          total_installations_this_month: { type: 'integer' },
          active_subsidies_count: { type: 'integer' },
          total_subsidy_allocated: { type: 'number' },
          total_subsidy_used: { type: 'number' },
          grid_stress_index: { type: 'number', description: 'Average load % across all regions' },
          renewable_penetration_percent: { type: 'number' },
          priority_regions_count: { type: 'integer' },
          pending_approvals: { type: 'integer' },
          recent_activity: { type: 'array', items: { type: 'object' } },
          forecasted_renewable_penetration_12m: { type: 'number', description: 'AI: 12-month renewable penetration projection' },
          grid_overload_probability_6h: { type: 'number', description: 'AI: Percentage of regions predicted CRITICAL in 6h' },
          grid_critical_regions_count: { type: 'integer' },
          projected_subsidy_exhaustion: {
            type: 'array',
            description: 'AI: Per-scheme exhaustion forecast',
            items: {
              type: 'object',
              properties: {
                scheme: { type: 'string' },
                days_remaining: { type: 'integer' },
                risk_level: { type: 'string' },
              },
            },
          },
          equity_gap_score: { type: 'number', description: 'AI: Gini coefficient (0 = perfect equality, 1 = maximum inequality)' },
          equity_gap_interpretation: { type: 'string' },
          underserved_regions_count: { type: 'integer' },
        },
      },
      EquityIndexResponse: {
        type: 'object',
        properties: {
          regions_equity: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                region_id: { type: 'string' },
                region_name: { type: 'string' },
                equity_index: { type: 'number' },
                renewable_penetration_pct: { type: 'number' },
                total_installations: { type: 'integer' },
                is_priority_flagged: { type: 'boolean' },
              },
            },
          },
          national_summary: {
            type: 'object',
            properties: {
              gini_coefficient: { type: 'number' },
              gini_interpretation: { type: 'string' },
              avg_equity_index: { type: 'number' },
              underserved_regions_count: { type: 'integer' },
            },
          },
          policy_recommendations: { type: 'array', items: { type: 'object' } },
        },
      },
      RecommendedActionsResponse: {
        type: 'object',
        properties: {
          recommended_actions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                category: { type: 'string', enum: ['GRID_STRESS', 'SUBSIDY_RISK', 'EQUITY_GAP', 'APPLICATION_BACKLOG', 'INSTALLATION_PIPELINE', 'RENEWABLE_PENETRATION'] },
                severity: { type: 'string', enum: ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] },
                title: { type: 'string' },
                recommendation: { type: 'string' },
                data_context: { type: 'object' },
                affected_entities: { type: 'array', items: { type: 'string' } },
                affected_count: { type: 'integer' },
              },
            },
          },
          generated_at: { type: 'string', format: 'date-time' },
          total_actions: { type: 'integer' },
        },
      },
    },
  },
};

module.exports = swaggerSpec;
