/* ============================================================
   PowerPath AI — Chatbot Widget
   FAQ-based bot for solar energy questions with region awareness
   ============================================================ */

(function() {
    'use strict';

    // --- Knowledge Base ---
    const KB = {
        // Solar panel costs per region
        costs: {
            'rajasthan': { per_kw: 42000, per_sqft: 420, irradiance: 'Very High (5.8+ kWh/m²/day)' },
            'gujarat': { per_kw: 44000, per_sqft: 440, irradiance: 'Very High (5.6+ kWh/m²/day)' },
            'karnataka': { per_kw: 45000, per_sqft: 450, irradiance: 'High (5.2+ kWh/m²/day)' },
            'maharashtra': { per_kw: 46000, per_sqft: 460, irradiance: 'High (5.0+ kWh/m²/day)' },
            'tamil nadu': { per_kw: 44000, per_sqft: 440, irradiance: 'High (5.3+ kWh/m²/day)' },
            'madhya pradesh': { per_kw: 43000, per_sqft: 430, irradiance: 'High (5.4+ kWh/m²/day)' },
            'uttar pradesh': { per_kw: 47000, per_sqft: 470, irradiance: 'Moderate (4.5+ kWh/m²/day)' },
            'bihar': { per_kw: 48000, per_sqft: 480, irradiance: 'Moderate (4.3+ kWh/m²/day)' },
            'punjab': { per_kw: 45000, per_sqft: 450, irradiance: 'Moderate-High (5.0+ kWh/m²/day)' },
            'haryana': { per_kw: 45000, per_sqft: 450, irradiance: 'High (5.1+ kWh/m²/day)' },
            'telangana': { per_kw: 44000, per_sqft: 440, irradiance: 'High (5.3+ kWh/m²/day)' },
            'andhra pradesh': { per_kw: 44000, per_sqft: 440, irradiance: 'High (5.2+ kWh/m²/day)' },
            'kerala': { per_kw: 48000, per_sqft: 480, irradiance: 'Moderate (4.2+ kWh/m²/day)' },
            'west bengal': { per_kw: 47000, per_sqft: 470, irradiance: 'Moderate (4.4+ kWh/m²/day)' },
            'odisha': { per_kw: 46000, per_sqft: 460, irradiance: 'Moderate-High (4.8+ kWh/m²/day)' },
            'default': { per_kw: 45000, per_sqft: 450, irradiance: 'Average (4.5-5.5 kWh/m²/day)' },
        },
        subsidy: {
            residential: { upto3kw: '40% central subsidy', upto10kw: '20% for 3-10 kW portion', above10kw: 'No subsidy above 10 kW' },
            farmer: { componentA: 'PPA model, no upfront cost', componentB: '30% CFA + 30% state = 60% subsidy', componentC: '30% CFA + 30% state = 60% subsidy' }
        },
        faqs: [
            { q: /how\s*much\s*(does|do|will)?\s*(a\s*)?(solar\s*panel|solar|panel).*cost/i, a: 'costPerRegion' },
            { q: /cost\s*per\s*(sq\s*ft|sqft|square\s*f)/i, a: 'costPerSqft' },
            { q: /cost\s*per\s*kw|price\s*per\s*kw/i, a: 'costPerKw' },
            { q: /(what|how).*(subsidy|scheme|incentive)/i, a: 'subsidyInfo' },
            { q: /pm[\s-]?kusum/i, a: 'pmkusum' },
            { q: /pm[\s-]?surya|surya\s*ghar/i, a: 'pmSurya' },
            { q: /(how\s*(many|much)|what)\s*(panel|solar).*(need|require)/i, a: 'panelCount' },
            { q: /net\s*meter/i, a: 'netMeter' },
            { q: /payback|roi|return\s*on\s*invest/i, a: 'roi' },
            { q: /(roof|area|space).*need/i, a: 'roofArea' },
            { q: /maintenance|maintain|clean/i, a: 'maintenance' },
            { q: /lifes?pan|last|durability|warranty/i, a: 'lifespan' },
            { q: /battery|storage/i, a: 'battery' },
            { q: /grid\s*connect/i, a: 'gridConnect' },
            { q: /document|paper|apply|application/i, a: 'documents' },
            { q: /vendor|installer|company/i, a: 'vendor' },
            { q: /save|saving|bill\s*reduc/i, a: 'savings' },
            { q: /(hello|hi|hey|namaste)/i, a: 'greeting' },
            { q: /(help|what\s*can\s*you)/i, a: 'help' },
            { q: /(thank|thanks|dhanyavad)/i, a: 'thanks' },
        ]
    };

    // --- Detect region from user message ---
    function detectRegion(msg) {
        const lower = msg.toLowerCase();
        for (const state of Object.keys(KB.costs)) {
            if (state !== 'default' && lower.includes(state)) return state;
        }
        return null;
    }

    let lastRegion = null;

    // --- Response generators ---
    const responses = {
        costPerRegion(msg) {
            const region = detectRegion(msg) || lastRegion;
            if (region) lastRegion = region;
            const data = KB.costs[region] || KB.costs['default'];
            const name = region ? region.charAt(0).toUpperCase() + region.slice(1) : 'India (average)';
            return `☀️ **Solar Panel Costs in ${name}:**\n\n` +
                `• Per kW: ₹${data.per_kw.toLocaleString()}\n` +
                `• Per sq ft: ₹${data.per_sqft}\n` +
                `• Solar Irradiance: ${data.irradiance}\n\n` +
                `A typical 3 kW residential system costs around ₹${(data.per_kw * 3).toLocaleString()} before subsidy.\n` +
                `With PM Surya Ghar subsidy (40%), you'd pay ~₹${Math.round(data.per_kw * 3 * 0.6).toLocaleString()}.`;
        },
        costPerSqft(msg) {
            const region = detectRegion(msg) || lastRegion;
            if (region) lastRegion = region;
            const data = KB.costs[region] || KB.costs['default'];
            const name = region ? region.charAt(0).toUpperCase() + region.slice(1) : 'India (average)';
            return `📐 **Cost per sq ft in ${name}: ₹${data.per_sqft}**\n\n` +
                `This includes panels, inverter, wiring & mounting. Each sq ft of panel generates about 15-18 watts of power.\n` +
                `For a 100 sq ft area, you can install ~1.5 kW system costing ~₹${(data.per_sqft * 100).toLocaleString()}.`;
        },
        costPerKw(msg) {
            const region = detectRegion(msg) || lastRegion;
            if (region) lastRegion = region;
            const data = KB.costs[region] || KB.costs['default'];
            const name = region ? region.charAt(0).toUpperCase() + region.slice(1) : 'India (average)';
            return `⚡ **Cost per kW in ${name}: ₹${data.per_kw.toLocaleString()}**\n\n` +
                `1 kW system = ~3 panels (335W each) = 60-70 sq ft roof space.\n` +
                `Generates ~4-5 units/day (1200-1500 kWh/year).`;
        },
        subsidyInfo() {
            return `💰 **Solar Subsidies in India (2024-25):**\n\n` +
                `**For Residential (PM Surya Ghar):**\n` +
                `• Up to 3 kW: **40% central subsidy**\n` +
                `• 3-10 kW: **20% on additional capacity**\n` +
                `• Max subsidy: ₹78,000 (3kW) / ₹1,18,000 (10kW)\n\n` +
                `**For Farmers (PM-KUSUM):**\n` +
                `• Component B & C: **60% subsidy** (30% central + 30% state)\n\n` +
                `Apply online at pmsuryaghar.gov.in or your state DISCOM portal.`;
        },
        pmkusum() {
            return `🌾 **PM-KUSUM Scheme:**\n\n` +
                `**Component A:** 10 GW solar power plants on barren/fallow land (up to 2 MW each)\n\n` +
                `**Component B:** Standalone solar pumps (up to 7.5 HP) — **60% subsidy**\n\n` +
                `**Component C:** Solarise existing grid-connected pumps — **60% subsidy**\n\n` +
                `Farmer's share is 40% (bank loan available). Apply through your state agriculture/energy department.`;
        },
        pmSurya() {
            return `🏠 **PM Surya Ghar (Muft Bijli Yojana):**\n\n` +
                `• Target: 1 crore households with rooftop solar\n` +
                `• Subsidy: 40% up to 3 kW, 20% for 3-10 kW\n` +
                `• Get 300 units FREE electricity per month!\n` +
                `• Apply at **pmsuryaghar.gov.in**\n\n` +
                `Documents needed: Electricity bill, Aadhaar, bank passbook, roof photo.`;
        },
        panelCount() {
            return `🔢 **How many panels do you need?**\n\n` +
                `Rule of thumb:\n` +
                `• Monthly bill ₹1,000 → ~1 kW (3 panels)\n` +
                `• Monthly bill ₹2,500 → ~3 kW (9 panels)\n` +
                `• Monthly bill ₹5,000 → ~5 kW (15 panels)\n\n` +
                `Each 335W panel = ~20 sq ft roof space. Tell me your monthly bill and I'll calculate more precisely!`;
        },
        netMeter() {
            return `🔌 **Net Metering:**\n\n` +
                `• Excess solar power is exported to the grid\n` +
                `• Your meter runs backward, reducing your bill\n` +
                `• Available for systems up to your sanctioned load\n` +
                `• DISCOM provides a bidirectional meter\n` +
                `• Settlement happens monthly/annually\n\n` +
                `This means you earn credits for unused solar energy!`;
        },
        roi() {
            return `📈 **Return on Investment (ROI):**\n\n` +
                `• Typical payback period: **3-5 years** (with subsidy)\n` +
                `• Without subsidy: 5-7 years\n` +
                `• 25-year savings: ₹5-8 lakh (for 3 kW system)\n` +
                `• Annual returns: ~15-20% on investment\n\n` +
                `Solar panels last 25+ years, so after payback it's essentially free electricity!`;
        },
        roofArea() {
            return `📐 **Roof Space Requirements:**\n\n` +
                `• 1 kW system: ~60-70 sq ft\n` +
                `• 3 kW (average home): ~200 sq ft\n` +
                `• 5 kW: ~350 sq ft\n` +
                `• 10 kW: ~700 sq ft\n\n` +
                `Roof should be shadow-free from 9 AM to 4 PM. South-facing roofs get maximum sunlight in India.`;
        },
        maintenance() {
            return `🧹 **Solar Panel Maintenance:**\n\n` +
                `• Clean panels with water 2-3 times/month\n` +
                `• Annual maintenance cost: ₹1,000-2,000\n` +
                `• No moving parts = minimal maintenance\n` +
                `• Check inverter display for any errors\n` +
                `• Trim nearby trees that may cause shading\n\n` +
                `Most issues are covered under 5-10 year warranty.`;
        },
        lifespan() {
            return `⏳ **Solar Panel Lifespan:**\n\n` +
                `• Solar panels: **25-30 years** (with warranty)\n` +
                `• Inverter: **10-15 years**\n` +
                `• Efficiency degradation: ~0.5% per year\n` +
                `• After 25 years, still produces ~87% of original output\n\n` +
                `Manufacturer warranty: 10 yrs product + 25 yrs performance.`;
        },
        battery() {
            return `🔋 **Battery Storage:**\n\n` +
                `• Not required for grid-connected systems (use net metering instead)\n` +
                `• For off-grid: Lithium-ion batteries ₹40,000-60,000 per kWh\n` +
                `• Lead-acid: ₹15,000-25,000 per kWh (shorter life)\n` +
                `• Battery needed mainly for areas with frequent power cuts\n\n` +
                `For most urban homes, grid-connected WITHOUT battery is most cost-effective.`;
        },
        gridConnect() {
            return `🔌 **Grid-Connected Solar:**\n\n` +
                `• Most popular for homes & businesses\n` +
                `• No battery needed — use grid as virtual storage\n` +
                `• Net metering credits for excess generation\n` +
                `• Requires DISCOM approval (usually 2-4 weeks)\n` +
                `• Subsidy available under PM Surya Ghar`;
        },
        documents() {
            return `📄 **Documents for Solar Application:**\n\n` +
                `**Residential:**\n` +
                `1. Latest electricity bill\n2. Aadhaar card\n3. PAN card\n4. Bank passbook\n5. Roof ownership proof\n6. Passport photo\n\n` +
                `**Farmer (PM-KUSUM):**\n` +
                `1. Land records (7/12 extract)\n2. Aadhaar + PAN\n3. Bank details\n4. Electricity connection proof\n5. Farmer declaration form`;
        },
        vendor() {
            return `🏪 **Finding a Vendor:**\n\n` +
                `• Use our Vendor Directory to find verified installers in your area\n` +
                `• Look for BIS-certified panels and MNRE-empanelled vendors\n` +
                `• Compare at least 3 quotes before selecting\n` +
                `• Check warranty terms and after-sales service\n\n` +
                `Visit the "Vendor Directory" section in the Farmer or Citizen portal.`;
        },
        savings() {
            return `💰 **Monthly Savings with Solar:**\n\n` +
                `• 1 kW system: Save ₹800-1,200/month\n` +
                `• 3 kW system: Save ₹2,500-3,500/month\n` +
                `• 5 kW system: Save ₹4,000-6,000/month\n\n` +
                `Plus, with net metering you can earn money by exporting excess power to the grid!`;
        },
        greeting() {
            return `👋 Namaste! I'm the PowerPath AI assistant.\n\nI can help you with:\n` +
                `• Solar panel costs in your region\n` +
                `• Government subsidy information\n` +
                `• PM-KUSUM and PM Surya Ghar details\n` +
                `• ROI calculations and more!\n\n` +
                `Ask me anything about solar energy! 🌞`;
        },
        help() {
            return `🤖 **I can help with:**\n\n` +
                `• "How much does solar cost in Rajasthan?"\n` +
                `• "What is the cost per sq ft?"\n` +
                `• "Tell me about PM-KUSUM"\n` +
                `• "What subsidy can I get?"\n` +
                `• "How many panels do I need?"\n` +
                `• "What documents are needed?"\n` +
                `• "What is the ROI?"\n\n` +
                `Just type your question below! 💬`;
        },
        thanks() {
            return `🙏 You're welcome! Happy to help you on your solar journey.\n\nFeel free to ask more questions anytime. Let's power India with clean energy! ☀️`;
        }
    };

    // --- Get response ---
    function getResponse(msg) {
        for (const faq of KB.faqs) {
            if (faq.q.test(msg)) {
                const handler = responses[faq.a];
                if (typeof handler === 'function') return handler(msg);
                return handler;
            }
        }
        // Check if it's a region mention with cost query intent
        const region = detectRegion(msg);
        if (region) {
            lastRegion = region;
            return responses.costPerRegion(msg);
        }
        return `🤔 I'm not sure about that. Try asking about:\n\n` +
            `• Solar panel **costs** in a specific state\n` +
            `• Government **subsidies** and schemes\n` +
            `• **PM-KUSUM** or **PM Surya Ghar**\n` +
            `• **ROI** and payback period\n` +
            `• **Documents** needed for application\n\n` +
            `Or type "help" to see all topics I can assist with!`;
    }

    // --- Format markdown-like text to HTML ---
    function formatMsg(text) {
        return text
            .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
            .replace(/\n/g, '<br>');
    }

    // --- Build & Inject Chatbot UI ---
    function createChatbot() {
        // FAB
        const fab = document.createElement('button');
        fab.className = 'chatbot-fab';
        fab.id = 'chatbot-fab';
        fab.innerHTML = '💬';
        fab.title = 'Chat with PowerPath AI';
        document.body.appendChild(fab);

        // Panel
        const panel = document.createElement('div');
        panel.className = 'chatbot-panel';
        panel.id = 'chatbot-panel';
        panel.innerHTML = `
      <div class="chatbot-header">
        <div class="cb-avatar">🤖</div>
        <div class="cb-info">
          <h4>PowerPath AI Assistant</h4>
          <p>Ask about solar costs, subsidies & more</p>
        </div>
      </div>
      <div class="chatbot-messages" id="cb-messages">
        <div class="cb-msg bot">
          👋 Namaste! I'm your solar energy assistant.<br><br>
          Ask me about <strong>solar panel costs</strong>, <strong>subsidies</strong>, <strong>PM-KUSUM</strong>, or any renewable energy question!
        </div>
      </div>
      <div class="cb-quick-actions" id="cb-quick">
        <button class="cb-quick-btn" data-q="How much does solar cost in Rajasthan?">☀️ Solar Cost</button>
        <button class="cb-quick-btn" data-q="What subsidies are available?">💰 Subsidies</button>
        <button class="cb-quick-btn" data-q="Tell me about PM-KUSUM">🌾 PM-KUSUM</button>
        <button class="cb-quick-btn" data-q="What is the ROI of solar?">📈 ROI</button>
        <button class="cb-quick-btn" data-q="Cost per sq ft in Maharashtra?">📐 Cost/sqft</button>
      </div>
      <div class="chatbot-input">
        <input type="text" id="cb-input" placeholder="Ask about solar costs, subsidies..." autocomplete="off">
        <button id="cb-send" title="Send">➤</button>
      </div>
    `;
        document.body.appendChild(panel);

        // --- Event Handlers ---
        fab.addEventListener('click', () => {
            const isOpen = panel.classList.toggle('open');
            fab.classList.toggle('open', isOpen);
            fab.innerHTML = isOpen ? '✕' : '💬';
            if (isOpen) document.getElementById('cb-input').focus();
        });

        const sendMsg = () => {
            const input = document.getElementById('cb-input');
            const msg = input.value.trim();
            if (!msg) return;
            addMessage(msg, 'user');
            input.value = '';
            // Typing indicator
            const typing = addTyping();
            setTimeout(() => {
                typing.remove();
                const reply = getResponse(msg);
                addMessage(reply, 'bot');
            }, 600 + Math.random() * 500);
        };

        document.getElementById('cb-send').addEventListener('click', sendMsg);
        document.getElementById('cb-input').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') sendMsg();
        });

        // Quick action buttons
        panel.querySelectorAll('.cb-quick-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const q = btn.getAttribute('data-q');
                document.getElementById('cb-input').value = q;
                sendMsg();
            });
        });
    }

    function addMessage(text, type) {
        const container = document.getElementById('cb-messages');
        const div = document.createElement('div');
        div.className = 'cb-msg ' + type;
        div.innerHTML = type === 'bot' ? formatMsg(text) : text;
        container.appendChild(div);
        container.scrollTop = container.scrollHeight;
        return div;
    }

    function addTyping() {
        const container = document.getElementById('cb-messages');
        const div = document.createElement('div');
        div.className = 'cb-msg bot';
        div.innerHTML = '<div class="typing-dots"><span></span><span></span><span></span></div>';
        container.appendChild(div);
        container.scrollTop = container.scrollHeight;
        return div;
    }

    // --- Initialize on DOM ready ---
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', createChatbot);
    } else {
        createChatbot();
    }
})();