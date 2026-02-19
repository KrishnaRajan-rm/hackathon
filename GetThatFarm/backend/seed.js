/**
 * seed.js — Populate PowerPath AI database with realistic India-specific dummy data
 *
 * Run automatically on first server start (when DB is empty) or manually:
 *   node seed.js
 *
 * Data includes:
 *   5 users, 12 regions, 6 subsidy schemes, 20 installations,
 *   15 applications, 5 policies, 24 grid readings per region, 10 vendors
 */

const { v4: uuidv4 } = require('uuid');
const { getDb, initializeDatabase, isDatabaseEmpty } = require('./database');

function seed() {
    const db = getDb();

    // ──────────────────────────────────────────────
    // USERS — 2 citizens, 2 farmers, 1 admin
    // ──────────────────────────────────────────────
    const users = [
        { id: uuidv4(), name: 'Aarav Sharma', role: 'citizen', state: 'Maharashtra', district: 'Pune' },
        { id: uuidv4(), name: 'Priya Reddy', role: 'citizen', state: 'Telangana', district: 'Hyderabad' },
        { id: uuidv4(), name: 'Ramesh Patel', role: 'farmer', state: 'Gujarat', district: 'Ahmedabad' },
        { id: uuidv4(), name: 'Sunita Devi', role: 'farmer', state: 'Rajasthan', district: 'Jodhpur' },
        { id: uuidv4(), name: 'Vikram Singh', role: 'admin', state: 'Delhi', district: 'New Delhi' },
    ];

    const insertUser = db.prepare(
        `INSERT INTO users (id, name, role, state, district, created_at) VALUES (?, ?, ?, ?, ?, datetime('now'))`
    );
    for (const u of users) insertUser.run(u.id, u.name, u.role, u.state, u.district);

    // ──────────────────────────────────────────────
    // REGIONS — 12 across India (mix of types)
    // ──────────────────────────────────────────────
    const regions = [
        { id: 'REG-MH-PUNE', name: 'Pune Metro', state: 'Maharashtra', region_type: 'urban', grid_capacity_kw: 50000, current_load_kw: 38000, renewable_installations: 120, readiness_score: 78, priority_level: 'medium', is_priority_flagged: 0 },
        { id: 'REG-MH-NASHIK', name: 'Nashik Rural', state: 'Maharashtra', region_type: 'rural', grid_capacity_kw: 15000, current_load_kw: 11000, renewable_installations: 30, readiness_score: 45, priority_level: 'high', is_priority_flagged: 1 },
        { id: 'REG-RJ-JODH', name: 'Jodhpur District', state: 'Rajasthan', region_type: 'semi-urban', grid_capacity_kw: 25000, current_load_kw: 18000, renewable_installations: 85, readiness_score: 70, priority_level: 'medium', is_priority_flagged: 0 },
        { id: 'REG-RJ-JAIS', name: 'Jaisalmer Solar Zone', state: 'Rajasthan', region_type: 'rural', grid_capacity_kw: 40000, current_load_kw: 12000, renewable_installations: 200, readiness_score: 92, priority_level: 'low', is_priority_flagged: 0 },
        { id: 'REG-GJ-AHMD', name: 'Ahmedabad Urban', state: 'Gujarat', region_type: 'urban', grid_capacity_kw: 60000, current_load_kw: 48000, renewable_installations: 150, readiness_score: 65, priority_level: 'high', is_priority_flagged: 1 },
        { id: 'REG-GJ-KACH', name: 'Kutch Wind Zone', state: 'Gujarat', region_type: 'rural', grid_capacity_kw: 35000, current_load_kw: 10000, renewable_installations: 300, readiness_score: 88, priority_level: 'low', is_priority_flagged: 0 },
        { id: 'REG-TG-HYD', name: 'Hyderabad Metro', state: 'Telangana', region_type: 'urban', grid_capacity_kw: 55000, current_load_kw: 42000, renewable_installations: 95, readiness_score: 60, priority_level: 'medium', is_priority_flagged: 0 },
        { id: 'REG-KA-BANG', name: 'Bengaluru Urban', state: 'Karnataka', region_type: 'urban', grid_capacity_kw: 70000, current_load_kw: 58000, renewable_installations: 180, readiness_score: 72, priority_level: 'high', is_priority_flagged: 1 },
        { id: 'REG-MP-BHOPAL', name: 'Bhopal Semi-Urban', state: 'Madhya Pradesh', region_type: 'semi-urban', grid_capacity_kw: 20000, current_load_kw: 14000, renewable_installations: 40, readiness_score: 50, priority_level: 'medium', is_priority_flagged: 0 },
        { id: 'REG-TN-CHEN', name: 'Chennai Coastal', state: 'Tamil Nadu', region_type: 'urban', grid_capacity_kw: 65000, current_load_kw: 52000, renewable_installations: 110, readiness_score: 68, priority_level: 'high', is_priority_flagged: 0 },
        { id: 'REG-UP-LUCK', name: 'Lucknow District', state: 'Uttar Pradesh', region_type: 'semi-urban', grid_capacity_kw: 30000, current_load_kw: 25000, renewable_installations: 25, readiness_score: 35, priority_level: 'critical', is_priority_flagged: 1 },
        { id: 'REG-KL-KOCHI', name: 'Kochi Coastal', state: 'Kerala', region_type: 'semi-urban', grid_capacity_kw: 22000, current_load_kw: 16000, renewable_installations: 55, readiness_score: 62, priority_level: 'medium', is_priority_flagged: 0 },
    ];

    const insertRegion = db.prepare(
        `INSERT INTO regions (id, name, state, region_type, grid_capacity_kw, current_load_kw,
      renewable_installations, readiness_score, priority_level, is_priority_flagged)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const r of regions) {
        insertRegion.run(r.id, r.name, r.state, r.region_type, r.grid_capacity_kw, r.current_load_kw,
            r.renewable_installations, r.readiness_score, r.priority_level, r.is_priority_flagged);
    }

    // ──────────────────────────────────────────────
    // SUBSIDY SCHEMES — 6 real Indian schemes
    // ──────────────────────────────────────────────
    const schemes = [{
            id: 'SCH-PMSG',
            name: 'PM Surya Ghar',
            target_group: 'citizen',
            budget_allocated: 750000000,
            budget_used: 320000000,
            applications_pending: 4500,
            applications_approved: 12000,
            approval_rate: 72.7,
            deadline: '2027-03-31',
            state_specific: 'all',
            description: 'Free electricity up to 300 units/month by installing rooftop solar panels for households.',
            eligibility_criteria: 'Indian citizen with own house, valid electricity connection, roof ownership',
            benefit_percentage: 40,
            max_benefit_amount: 78000,
            status: 'active'
        },
        {
            id: 'SCH-KUSUM-B',
            name: 'PM-KUSUM Component B',
            target_group: 'farmer',
            budget_allocated: 500000000,
            budget_used: 180000000,
            applications_pending: 2300,
            applications_approved: 5600,
            approval_rate: 70.9,
            deadline: '2026-12-31',
            state_specific: 'Rajasthan,Gujarat,Maharashtra,Madhya Pradesh,Uttar Pradesh',
            description: 'Standalone solar-powered agriculture pumps of up to 7.5 HP capacity for individual farmers.',
            eligibility_criteria: 'Individual farmer with cultivable land, no existing grid-connected pump',
            benefit_percentage: 60,
            max_benefit_amount: 200000,
            status: 'active'
        },
        {
            id: 'SCH-KUSUM-C',
            name: 'PM-KUSUM Component C',
            target_group: 'farmer',
            budget_allocated: 400000000,
            budget_used: 150000000,
            applications_pending: 1800,
            applications_approved: 4200,
            approval_rate: 70.0,
            deadline: '2026-12-31',
            state_specific: 'Rajasthan,Gujarat,Maharashtra,Madhya Pradesh,Uttar Pradesh,Telangana',
            description: 'Solarisation of existing grid-connected agriculture pumps to generate and sell surplus power.',
            eligibility_criteria: 'Farmer with existing grid-connected pump, willing to solarise',
            benefit_percentage: 50,
            max_benefit_amount: 150000,
            status: 'active'
        },
        {
            id: 'SCH-MNRE-RT',
            name: 'MNRE Rooftop Phase 2',
            target_group: 'all',
            budget_allocated: 1000000000,
            budget_used: 620000000,
            applications_pending: 8000,
            applications_approved: 22000,
            approval_rate: 73.3,
            deadline: '2026-06-30',
            state_specific: 'all',
            description: 'Grid-connected rooftop solar programme for residential, institutional, and commercial sectors.',
            eligibility_criteria: 'Any building owner with adequate roof space and grid connection',
            benefit_percentage: 30,
            max_benefit_amount: 60000,
            status: 'active'
        },
        {
            id: 'SCH-STATE-AG',
            name: 'State Solar Agriculture Scheme',
            target_group: 'farmer',
            budget_allocated: 200000000,
            budget_used: 45000000,
            applications_pending: 900,
            applications_approved: 1500,
            approval_rate: 62.5,
            deadline: '2026-09-30',
            state_specific: 'Rajasthan,Gujarat',
            description: 'State-level add-on subsidy for solar agriculture pumps and cold storage units.',
            eligibility_criteria: 'Farmer in Rajasthan or Gujarat with land holding, BPL preference',
            benefit_percentage: 10,
            max_benefit_amount: 50000,
            status: 'active'
        },
        {
            id: 'SCH-BIOGAS',
            name: 'Biogas Deen Dayal Scheme',
            target_group: 'all',
            budget_allocated: 100000000,
            budget_used: 30000000,
            applications_pending: 600,
            applications_approved: 2100,
            approval_rate: 77.8,
            deadline: '2026-03-31',
            state_specific: 'all',
            description: 'Promotes family-type biogas plants to provide clean cooking fuel and organic manure.',
            eligibility_criteria: 'Rural household with cattle, available space for biogas plant',
            benefit_percentage: 50,
            max_benefit_amount: 35000,
            status: 'active'
        },
    ];

    const insertScheme = db.prepare(
        `INSERT INTO subsidy_schemes (id, name, target_group, budget_allocated, budget_used,
      applications_pending, applications_approved, approval_rate, deadline, state_specific,
      description, eligibility_criteria, benefit_percentage, max_benefit_amount, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const s of schemes) {
        insertScheme.run(s.id, s.name, s.target_group, s.budget_allocated, s.budget_used,
            s.applications_pending, s.applications_approved, s.approval_rate, s.deadline,
            s.state_specific, s.description, s.eligibility_criteria, s.benefit_percentage,
            s.max_benefit_amount, s.status);
    }

    // ──────────────────────────────────────────────
    // INSTALLATIONS — 20 across various statuses
    // ──────────────────────────────────────────────
    const statuses = ['pending', 'approved', 'in_progress', 'completed'];
    const systemTypes = ['solar', 'wind', 'biogas', 'hybrid'];
    const installationData = [
        { applicant: 'Aarav Sharma', uid: users[0].id, rid: 'REG-MH-PUNE', type: 'solar', kw: 3, scheme: 'SCH-PMSG', status: 'completed' },
        { applicant: 'Priya Reddy', uid: users[1].id, rid: 'REG-TG-HYD', type: 'solar', kw: 5, scheme: 'SCH-PMSG', status: 'in_progress' },
        { applicant: 'Ramesh Patel', uid: users[2].id, rid: 'REG-GJ-AHMD', type: 'solar', kw: 7.5, scheme: 'SCH-KUSUM-B', status: 'approved' },
        { applicant: 'Sunita Devi', uid: users[3].id, rid: 'REG-RJ-JODH', type: 'solar', kw: 5, scheme: 'SCH-KUSUM-B', status: 'pending' },
        { applicant: 'Mohan Das', uid: users[0].id, rid: 'REG-MH-NASHIK', type: 'biogas', kw: 2, scheme: 'SCH-BIOGAS', status: 'completed' },
        { applicant: 'Lakshmi Iyer', uid: users[1].id, rid: 'REG-TN-CHEN', type: 'hybrid', kw: 4, scheme: 'SCH-MNRE-RT', status: 'in_progress' },
        { applicant: 'Rajiv Meena', uid: users[2].id, rid: 'REG-RJ-JAIS', type: 'solar', kw: 10, scheme: 'SCH-STATE-AG', status: 'completed' },
        { applicant: 'Kavita Singh', uid: users[3].id, rid: 'REG-MP-BHOPAL', type: 'solar', kw: 3, scheme: 'SCH-KUSUM-C', status: 'pending' },
        { applicant: 'Deepak Yadav', uid: users[0].id, rid: 'REG-UP-LUCK', type: 'solar', kw: 4, scheme: 'SCH-PMSG', status: 'approved' },
        { applicant: 'Neha Gupta', uid: users[1].id, rid: 'REG-KA-BANG', type: 'solar', kw: 6, scheme: 'SCH-MNRE-RT', status: 'in_progress' },
        { applicant: 'Arun Kumar', uid: users[2].id, rid: 'REG-GJ-KACH', type: 'wind', kw: 15, scheme: 'SCH-MNRE-RT', status: 'completed' },
        { applicant: 'Sita Ram', uid: users[3].id, rid: 'REG-RJ-JODH', type: 'solar', kw: 5, scheme: 'SCH-KUSUM-B', status: 'approved' },
        { applicant: 'Pooja Verma', uid: users[0].id, rid: 'REG-MH-PUNE', type: 'hybrid', kw: 8, scheme: 'SCH-PMSG', status: 'pending' },
        { applicant: 'Ravi Shankar', uid: users[1].id, rid: 'REG-TG-HYD', type: 'solar', kw: 3, scheme: 'SCH-PMSG', status: 'completed' },
        { applicant: 'Ganga Prasad', uid: users[2].id, rid: 'REG-GJ-AHMD', type: 'solar', kw: 5, scheme: 'SCH-KUSUM-C', status: 'in_progress' },
        { applicant: 'Meera Bai', uid: users[3].id, rid: 'REG-RJ-JAIS', type: 'solar', kw: 4, scheme: 'SCH-STATE-AG', status: 'pending' },
        { applicant: 'Suresh Reddy', uid: users[0].id, rid: 'REG-KL-KOCHI', type: 'hybrid', kw: 6, scheme: 'SCH-MNRE-RT', status: 'approved' },
        { applicant: 'Anita Kumari', uid: users[1].id, rid: 'REG-KA-BANG', type: 'solar', kw: 3, scheme: 'SCH-PMSG', status: 'completed' },
        { applicant: 'Baljeet Kaur', uid: users[2].id, rid: 'REG-MP-BHOPAL', type: 'biogas', kw: 2, scheme: 'SCH-BIOGAS', status: 'in_progress' },
        { applicant: 'Dinesh Chandra', uid: users[3].id, rid: 'REG-UP-LUCK', type: 'solar', kw: 5, scheme: 'SCH-KUSUM-B', status: 'pending' },
    ];

    const insertInstallation = db.prepare(
        `INSERT INTO installations (id, applicant_name, user_id, region_id, system_type,
      capacity_kw, subsidy_scheme_id, subsidy_amount, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
    );

    for (const inst of installationData) {
        // Calculate subsidy_amount from the scheme's benefit_percentage
        const scheme = schemes.find(s => s.id === inst.scheme);
        const costPerKw = inst.type === 'solar' ? 50000 : inst.type === 'wind' ? 60000 : inst.type === 'hybrid' ? 55000 : 40000;
        const totalCost = inst.kw * costPerKw;
        const subsidyAmt = Math.min(totalCost * (scheme.benefit_percentage / 100), scheme.max_benefit_amount);

        insertInstallation.run(
            uuidv4(), inst.applicant, inst.uid, inst.rid, inst.type,
            inst.kw, inst.scheme, subsidyAmt, inst.status
        );
    }

    // ──────────────────────────────────────────────
    // APPLICATIONS — 15 across users
    // ──────────────────────────────────────────────
    const applicationData = [
        { uid: users[0].id, scheme: 'SCH-PMSG', state: 'Maharashtra', propType: 'independent_house', income: 'middle', sysType: 'solar', kw: 3, status: 'approved' },
        { uid: users[0].id, scheme: 'SCH-MNRE-RT', state: 'Maharashtra', propType: 'apartment', income: 'middle', sysType: 'hybrid', kw: 5, status: 'submitted' },
        { uid: users[1].id, scheme: 'SCH-PMSG', state: 'Telangana', propType: 'independent_house', income: 'high', sysType: 'solar', kw: 5, status: 'under_review' },
        { uid: users[1].id, scheme: 'SCH-MNRE-RT', state: 'Telangana', propType: 'independent_house', income: 'high', sysType: 'solar', kw: 8, status: 'approved' },
        { uid: users[1].id, scheme: 'SCH-BIOGAS', state: 'Telangana', propType: 'independent_house', income: 'high', sysType: 'biogas', kw: 2, status: 'installation_scheduled' },
        { uid: users[2].id, scheme: 'SCH-KUSUM-B', state: 'Gujarat', propType: 'farmland', income: 'low', sysType: 'solar', kw: 7.5, status: 'approved' },
        { uid: users[2].id, scheme: 'SCH-KUSUM-C', state: 'Gujarat', propType: 'farmland', income: 'low', sysType: 'solar', kw: 5, status: 'under_review' },
        { uid: users[2].id, scheme: 'SCH-STATE-AG', state: 'Gujarat', propType: 'farmland', income: 'low', sysType: 'solar', kw: 10, status: 'submitted' },
        { uid: users[3].id, scheme: 'SCH-KUSUM-B', state: 'Rajasthan', propType: 'farmland', income: 'low', sysType: 'solar', kw: 5, status: 'submitted' },
        { uid: users[3].id, scheme: 'SCH-KUSUM-C', state: 'Rajasthan', propType: 'farmland', income: 'low', sysType: 'solar', kw: 5, status: 'approved' },
        { uid: users[3].id, scheme: 'SCH-STATE-AG', state: 'Rajasthan', propType: 'farmland', income: 'low', sysType: 'solar', kw: 4, status: 'under_review' },
        { uid: users[0].id, scheme: 'SCH-PMSG', state: 'Maharashtra', propType: 'independent_house', income: 'middle', sysType: 'solar', kw: 4, status: 'installation_scheduled' },
        { uid: users[1].id, scheme: 'SCH-PMSG', state: 'Karnataka', propType: 'apartment', income: 'high', sysType: 'solar', kw: 3, status: 'submitted' },
        { uid: users[2].id, scheme: 'SCH-BIOGAS', state: 'Gujarat', propType: 'farmland', income: 'low', sysType: 'biogas', kw: 2, status: 'submitted' },
        { uid: users[3].id, scheme: 'SCH-BIOGAS', state: 'Rajasthan', propType: 'farmland', income: 'low', sysType: 'biogas', kw: 2, status: 'approved' },
    ];

    const insertApplication = db.prepare(
        `INSERT INTO applications (id, user_id, subsidy_scheme_id, state, property_type,
      income_group, system_type, capacity_kw, estimated_cost, subsidy_eligible, net_cost,
      status, submitted_at, updated_at, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'), ?)`
    );

    for (const app of applicationData) {
        const scheme = schemes.find(s => s.id === app.scheme);
        const costPerKw = app.sysType === 'solar' ? 50000 : app.sysType === 'wind' ? 60000 : app.sysType === 'hybrid' ? 55000 : 40000;
        const estimatedCost = app.kw * costPerKw;
        const subsidyEligible = Math.min(estimatedCost * (scheme.benefit_percentage / 100), scheme.max_benefit_amount);
        const netCost = estimatedCost - subsidyEligible;

        insertApplication.run(
            uuidv4(), app.uid, app.scheme, app.state, app.propType,
            app.income, app.sysType, app.kw, estimatedCost, subsidyEligible, netCost,
            app.status, null
        );
    }

    // ──────────────────────────────────────────────
    // POLICIES — 5 linked to schemes
    // ──────────────────────────────────────────────
    const policies = [{
            id: uuidv4(),
            title: 'National Rooftop Solar Policy 2024',
            description: 'Mandates net metering for all rooftop solar installations under 10 kW capacity.',
            eligibility: 'All residential buildings with sanctioned grid connection',
            linked_scheme_id: 'SCH-PMSG',
            compliance_rate: 82.5,
            status: 'active',
            effective_date: '2024-04-01',
            expiry_date: '2027-03-31'
        },
        {
            id: uuidv4(),
            title: 'PM-KUSUM Implementation Guidelines',
            description: 'Detailed guidelines for component B & C under PM-KUSUM for state nodal agencies.',
            eligibility: 'State nodal agencies and registered farmers',
            linked_scheme_id: 'SCH-KUSUM-B',
            compliance_rate: 68.0,
            status: 'active',
            effective_date: '2023-01-01',
            expiry_date: '2026-12-31'
        },
        {
            id: uuidv4(),
            title: 'Grid Integration Standards for DRE',
            description: 'Technical standards for connecting distributed renewable energy systems to the grid.',
            eligibility: 'All DISCOMs and renewable energy installers',
            linked_scheme_id: 'SCH-MNRE-RT',
            compliance_rate: 74.3,
            status: 'active',
            effective_date: '2024-01-01',
            expiry_date: '2028-12-31'
        },
        {
            id: uuidv4(),
            title: 'Biogas Plant Safety Standards',
            description: 'Safety and quality standards for family-type biogas plants installed under DDBS.',
            eligibility: 'Biogas plant manufacturers and installers',
            linked_scheme_id: 'SCH-BIOGAS',
            compliance_rate: 91.0,
            status: 'active',
            effective_date: '2023-06-01',
            expiry_date: '2026-05-31'
        },
        {
            id: uuidv4(),
            title: 'Draft Solar Agriculture Export Policy',
            description: 'Proposed policy allowing farmers to export surplus solar electricity at preferential tariffs.',
            eligibility: 'Farmers with solarised pumps under component C',
            linked_scheme_id: 'SCH-KUSUM-C',
            compliance_rate: 0,
            status: 'draft',
            effective_date: '2026-04-01',
            expiry_date: '2030-03-31'
        },
    ];

    const insertPolicy = db.prepare(
        `INSERT INTO policies (id, title, description, eligibility, linked_scheme_id,
      compliance_rate, status, effective_date, expiry_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const p of policies) {
        insertPolicy.run(p.id, p.title, p.description, p.eligibility, p.linked_scheme_id,
            p.compliance_rate, p.status, p.effective_date, p.expiry_date);
    }

    // ──────────────────────────────────────────────
    // GRID READINGS — 24 per region (one full day)
    // ──────────────────────────────────────────────
    const insertReading = db.prepare(
        `INSERT INTO grid_readings (id, region_id, hour, load_kw, capacity_kw, recorded_at)
     VALUES (?, ?, ?, ?, ?, datetime('now'))`
    );

    for (const region of regions) {
        for (let hour = 0; hour < 24; hour++) {
            // Simulate realistic load curve: low at night, peak afternoon
            const baseLoad = region.current_load_kw;
            let loadMultiplier;
            if (hour >= 0 && hour < 6) loadMultiplier = 0.5 + Math.random() * 0.15; // night: 50-65%
            else if (hour >= 6 && hour < 10) loadMultiplier = 0.7 + Math.random() * 0.15; // morning ramp
            else if (hour >= 10 && hour < 14) loadMultiplier = 0.9 + Math.random() * 0.1; // midday
            else if (hour >= 14 && hour < 18) loadMultiplier = 1.0 + Math.random() * 0.05; // peak
            else if (hour >= 18 && hour < 22) loadMultiplier = 0.85 + Math.random() * 0.1; // evening
            else loadMultiplier = 0.6 + Math.random() * 0.1; // late night

            const load_kw = Math.round(baseLoad * loadMultiplier);
            insertReading.run(uuidv4(), region.id, hour, load_kw, region.grid_capacity_kw);
        }
    }

    // ──────────────────────────────────────────────
    // VENDORS — 10 across states
    // ──────────────────────────────────────────────
    const vendors = [
        { name: 'SunTech Solar Solutions', state: 'Maharashtra', district: 'Pune', services: 'solar,hybrid,maintenance', contact: '+91-9876543210', distance_km: 5.2, empaneled: 1 },
        { name: 'GreenFarm Energy Pvt Ltd', state: 'Rajasthan', district: 'Jodhpur', services: 'solar,pump,installation', contact: '+91-9876543211', distance_km: 12.8, empaneled: 1 },
        { name: 'Tata Power Solar', state: 'Gujarat', district: 'Ahmedabad', services: 'solar,wind,hybrid,EPC', contact: '+91-9876543212', distance_km: 3.5, empaneled: 1 },
        { name: 'Vikram Solar Installers', state: 'Telangana', district: 'Hyderabad', services: 'solar,rooftop,net-metering', contact: '+91-9876543213', distance_km: 8.0, empaneled: 1 },
        { name: 'Biogas India Foundation', state: 'Karnataka', district: 'Bengaluru', services: 'biogas,organic-manure', contact: '+91-9876543214', distance_km: 15.3, empaneled: 1 },
        { name: 'Rajasthan Renewable Corp', state: 'Rajasthan', district: 'Jaisalmer', services: 'solar,wind,large-scale', contact: '+91-9876543215', distance_km: 22.0, empaneled: 1 },
        { name: 'KutchWind Energy Services', state: 'Gujarat', district: 'Kutch', services: 'wind,hybrid,maintenance', contact: '+91-9876543216', distance_km: 18.5, empaneled: 1 },
        { name: 'MP Solar Urja', state: 'Madhya Pradesh', district: 'Bhopal', services: 'solar,pump,installation', contact: '+91-9876543217', distance_km: 10.0, empaneled: 1 },
        { name: 'Surya Kiran Enterprises', state: 'Uttar Pradesh', district: 'Lucknow', services: 'solar,rooftop', contact: '+91-9876543218', distance_km: 7.5, empaneled: 0 },
        { name: 'Kerala GreenTech Solutions', state: 'Kerala', district: 'Kochi', services: 'solar,hybrid,wind,net-metering', contact: '+91-9876543219', distance_km: 6.0, empaneled: 1 },
    ];

    const insertVendor = db.prepare(
        `INSERT INTO vendors (id, name, state, district, services, contact, distance_km, empaneled)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const v of vendors) {
        insertVendor.run(uuidv4(), v.name, v.state, v.district, v.services, v.contact, v.distance_km, v.empaneled);
    }

    console.log('[SEED] Database seeded successfully with Indian demo data.');
    console.log('       5 users · 12 regions · 6 schemes · 20 installations · 15 applications · 5 policies · 288 grid readings · 10 vendors');
}

// Allow running directly: node seed.js
if (require.main === module) {
    initializeDatabase();
    if (isDatabaseEmpty()) {
        seed();
    } else {
        console.log('[SEED] Database already has data — skipping.');
    }
}

module.exports = { seed };