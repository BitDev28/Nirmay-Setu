// ==========================================================================
// Swasthya Setu — Vanilla JavaScript Controller (No Frameworks)
// ==========================================================================

const state = {
  lang: 'en',
  cornerLocation: LOCATIONS[0].name,
  selectedVillage: 'all',
  fontStep: 0, // -1 (A-), 0 (A), 1 (A+), 2 (A++)
  portalMode: 'citizen', // 'citizen' | 'staff'
  staffAuthenticated: false,
  activeView: 'home',
  searchQuery: '',

  // Symptom & Scheme Router State
  selectedSymptom: 'fever',
  customSymptomText: '',
  selectedScheme: 'swasthya_sathi',
  routerResult: null,

  // Directory Sub-States
  doctorTab: 'private',
  docSpecFilter: 'All',
  hospTypeFilter: 'All',
  selectedTestId: 'cbc',
  labSearchQuery: '',
  selectedBloodGroup: 'O-',
  ambOxTab: 'ambulance',
  campVillageFilter: 'all',

  // Staff Live Synced State
  hospitals: JSON.parse(JSON.stringify(INITIAL_HOSPITALS)),
  bloodBanks: JSON.parse(JSON.stringify(BLOOD_BANKS)),
  oxygenSuppliers: JSON.parse(JSON.stringify(OXYGEN_SUPPLIERS)),
  ambulances: JSON.parse(JSON.stringify(AMBULANCES)),
  staffHospId: 'hosp-1',
  staffBloodBankId: 'bb-1',
  staffBloodGroup: 'O-',
  staffRole: 'hospital', // 'hospital' | 'blood' | 'oxygen' | 'admin'
  staffTab: 'beds', // 'beds' | 'blood' | 'oxygen'

  // First-Aid & AI Chat
  selectedProtocolId: 'snake',
  chatMessages: [
    {
      role: 'bot',
      text: 'Namaskar! I am the Swasthya Setu First-Aid & Health Assistant. Ask about first-aid steps (snake bite, bleeding, chest pain, burns, heatstroke, choking) or nearby ICU/blood/doctors. Note: I am not a doctor and cannot diagnose or prescribe.'
    }
  ],

  // Map Output State
  mapFocus: null
};

// --------------------------------------------------------------------------
// Utility Helpers
// --------------------------------------------------------------------------
function showToast(msg) {
  const el = document.getElementById('toast-root');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
}

function getDistrictVillages() {
  return VILLAGES_BY_DISTRICT[state.cornerLocation] || VILLAGES_BY_DISTRICT['Howrah, West Bengal'];
}

function getVillageObj(id) {
  const list = getDistrictVillages();
  return list.find((v) => v.id === id) || list[0];
}

function getCornerLocObj() {
  return LOCATIONS.find((l) => l.name === state.cornerLocation) || LOCATIONS[0];
}

// Haversine distance in km
function calcDistanceKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return (R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1);
}

function getActiveOrigin() {
  return state.selectedVillage !== 'all' ? getVillageObj(state.selectedVillage) : getCornerLocObj();
}

function buildMapsUrl(queryText, lat, lng) {
  if (lat && lng) {
    return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(queryText)}`;
}

function setView(view) {
  state.portalMode = 'citizen';
  state.activeView = view;
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Intelligent Custom Symptom Analyzer (Protocols + Doctor Category Matching)
function analyzeCustomSymptom(text) {
  const q = (text || '').trim().toLowerCase();
  if (!q) return null;

  // 1. Check 6 Offline First-Aid Protocols
  const matchedProtocol = FIRST_AID_PROTOCOLS.find((p) =>
    p.keywords.some((kw) => q.includes(kw))
  );

  // 2. Check Doctor Category Recommendations
  let matchedSpec = null;
  if (q.includes('heart') || q.includes('chest') || q.includes('bp') || q.includes('pressure')) {
    matchedSpec = 'Cardiologist';
  } else if (q.includes('pregnan') || q.includes('maternal') || q.includes('period') || q.includes('gynae')) {
    matchedSpec = 'Gynaecologist';
  } else if (q.includes('child') || q.includes('baby') || q.includes('kid') || q.includes('paed')) {
    matchedSpec = 'Paediatrician';
  } else if (q.includes('fever') || q.includes('cold') || q.includes('cough') || q.includes('pain') || q.includes('headache') || q.includes('weak')) {
    matchedSpec = 'General Physician';
  }

  const matchedDoctors = matchedSpec
    ? DOCTORS.filter((d) => d.specialisation === matchedSpec)
    : DOCTORS.filter((d) => d.availableToday).slice(0, 2);

  return {
    query: text,
    protocol: matchedProtocol || null,
    specialisation: matchedSpec || 'General Physician',
    doctors: matchedDoctors
  };
}

function renderMapOutputCard() {
  const origin = getActiveOrigin();
  const focus = state.mapFocus;
  const targetName = focus ? focus.name : `${origin.name} (${state.cornerLocation})`;
  const targetLat = focus ? focus.lat : origin.lat;
  const targetLng = focus ? focus.lng : origin.lng;
  const distText = focus
    ? `${calcDistanceKm(origin.lat, origin.lng, focus.lat, focus.lng)} km from ${origin.name}`
    : `Showing verified services near ${origin.name}`;

  return `
    <div class="map-output">
      <div>
        <div class="badge badge-navy">LOCAL MAP &amp; DISTANCE OUTPUT</div>
        <div style="font-weight:800; margin-top:4px;">${targetName}</div>
        <div style="font-size:12px; color:var(--text-muted);">${distText} • Coordinates: ${targetLat.toFixed(4)}°N, ${targetLng.toFixed(4)}°E</div>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <a href="${buildMapsUrl(targetName, targetLat, targetLng)}" target="_blank" rel="noopener noreferrer" class="btn btn-navy">
          Open in Google Maps →
        </a>
        ${focus ? `<button class="btn btn-outline" onclick="state.mapFocus=null; render();">Reset Pin</button>` : ''}
      </div>
    </div>
  `;
}

// --------------------------------------------------------------------------
// Render Views
// --------------------------------------------------------------------------
function renderHomeView() {
  const origin = getActiveOrigin();
  const filteredHosp = state.hospitals.filter(
    (h) => state.selectedVillage === 'all' || h.village === state.selectedVillage
  );
  const filteredDocs = DOCTORS.filter(
    (d) => state.selectedVillage === 'all' || d.village === state.selectedVillage
  );

  // Custom symptom analysis if chosen
  const customAnalysis =
    state.selectedSymptom === 'custom' ? analyzeCustomSymptom(state.customSymptomText) : null;

  // Scheme "Don't have a scheme" notice
  const noSchemeBanner =
    state.selectedScheme === 'none'
      ? `
      <div class="alert-box alert-amber" style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px;">
        <div>
          <strong>Don't have a health scheme yet?</strong> You may qualify for cashless care up to ₹5 Lakh under <strong>Swasthya Sathi</strong> or <strong>Ayushman Bharat PM-JAY</strong>.
        </div>
        <button class="btn btn-navy" onclick="setView('schemes')">View Govt Schemes &amp; Helplines →</button>
      </div>
    `
      : '';

  // Router Result HTML
  let routerHtml = '';
  if (state.routerResult) {
    if (state.routerResult.isEmergency) {
      const nearestEr = state.hospitals.find((h) => h.icuBeds > 0) || state.hospitals[0];
      routerHtml = `
        <div class="alert-box alert-red">
          <div style="font-weight:800; font-size:15px;">EMERGENCY DETECTED — DO NOT WAIT IN A CLINIC QUEUE</div>
          <p style="margin:6px 0;">Nearest Open ER/ICU: <strong>${nearestEr.name}</strong> (${nearestEr.icuBeds} ICU beds, ${nearestEr.emergencyBeds} ER beds).</p>
          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:8px;">
            <button class="btn btn-emergency" onclick="openEmergencyModal()">Call 108 Ambulance Now</button>
            <button class="btn btn-outline" onclick="setView('firstAid')">Open Offline First-Aid Protocols</button>
          </div>
        </div>
      `;
    } else if (state.routerResult.match) {
      const m = state.routerResult.match;
      routerHtml = `
        <div class="alert-box alert-green">
          <div class="badge badge-green">"BRING THIS" READINESS SLIP (OFFLINE READY)</div>
          <div style="font-weight:800; font-size:16px; margin-top:6px;">Best Verified Match: ${m.name}</div>
          <p style="font-size:13px; margin:4px 0;">Location: ${m.address || m.chamber} • Distance: ${calcDistanceKm(origin.lat, origin.lng, m.lat, m.lng)} km</p>
          <ul style="margin:8px 0 8px 18px; font-size:13px;">
            <li><strong>Carry Documents:</strong> Aadhaar / Voter ID ${state.selectedScheme === 'swasthya_sathi' ? '+ Swasthya Sathi Smart Card' : ''}</li>
            <li><strong>Expected Cost:</strong> ${state.selectedScheme === 'swasthya_sathi' || state.selectedScheme === 'pmjay' ? '₹0 (Cashless / Govt Free)' : (m.charges || '₹' + m.fee)}</li>
            <li><strong>Tip:</strong> Carry previous prescriptions &amp; arrive 20 mins before OPD slot.</li>
          </ul>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <!-- <button class="btn btn-navy" onclick="state.mapFocus={name:'${m.name.replace(/'/g, '')}', lat:${m.lat}, lng:${m.lng}}; render();">Show on Map</button> -->
            <button class="btn btn-outline" onclick="setView('diagnostics')">Need Lab Tests After Visit?</button>
          </div>
        </div>
      `;
    }
  }

  // Search results HTML
  let searchHtml = '';
  const q = state.searchQuery.trim().toLowerCase();
  if (q) {
    const mDocs = DOCTORS.filter((d) => d.name.toLowerCase().includes(q) || d.specialisation.toLowerCase().includes(q));
    const mHosp = state.hospitals.filter((h) => h.name.toLowerCase().includes(q) || (q.includes('icu') && h.icuBeds > 0));
    const mTests = DIAGNOSTIC_TESTS.filter((t) => t.name.toLowerCase().includes(q) || t.aliases.some((a) => q.includes(a)));
    searchHtml = `
      <div style="margin-top:12px; padding-top:12px; border-top:1px solid var(--border-color);">
        <div style="font-size:12px; font-weight:700; color:var(--text-muted); margin-bottom:8px;">
          QUICK SEARCH RESULTS (${mDocs.length + mHosp.length + mTests.length})
        </div>
        <div class="grid-2">
          ${mDocs.map((d) => `<button class="btn btn-outline" style="justify-content:space-between;" onclick="setView('doctors')"><span>${d.name} (${d.specialisation})</span><span>₹${d.fee} →</span></button>`).join('')}
          ${mHosp.map((h) => `<button class="btn btn-outline" style="justify-content:space-between;" onclick="setView('hospitals')"><span>${h.name}</span><span>ICU: ${h.icuBeds} →</span></button>`).join('')}
          ${mTests.map((t) => `<button class="btn btn-outline" style="justify-content:space-between;" onclick="state.selectedTestId='${t.id}'; setView('diagnostics');"><span>${t.name}</span><span>Compare →</span></button>`).join('')}
        </div>
      </div>
    `;
  }

  const t = TRANSLATIONS[state.lang];
  return `
    <!-- Top Camp Announcement Link -->
    <div class="notice-strip">
      <button class="camp-link" onclick="setView('camps')">
        <strong>${t.campNoticePrefix}</strong> ${t.campNoticeText}
      </button>
    </div>

    <!-- Emergency SOS Banner -->
    <button class="sos-banner" onclick="openEmergencyModal()">
      <div>
        <div style="font-size:17px; font-weight:800;">${t.emergencyTitle}</div>
        <div style="font-size:13px; opacity:0.95;">${t.emergencySub}</div>
      </div>
      <span class="sos-pill">${t.sosBtn} →</span>
    </button>

    <!-- Village Filter & Smart Symptom + Chatbot Router -->
    <section class="card">
      <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px;">
        <div>
          <h2 class="card-title">${t.routerTitle}</h2>
          <p style="font-size:13px; color:var(--text-muted);">${t.routerSub}</p>
        </div>
        <span class="badge badge-navy">One Single Trip Planner</span>
      </div>

      <div class="form-grid">
        <div>
          <label class="field-label" for="village-select">${t.villageLabel}</label>
          <select id="village-select" class="select-box full-width" onchange="state.selectedVillage=this.value; state.mapFocus=null; render();">
            ${getDistrictVillages().map((v) => `<option value="${v.id}" ${state.selectedVillage === v.id ? 'selected' : ''}>${v.name}</option>`).join('')}
          </select>
        </div>

        <div>
          <label class="field-label" for="symptom-select">${t.symptomLabel}</label>
          <select id="symptom-select" class="select-box full-width" onchange="state.selectedSymptom=this.value; state.routerResult=null; render();">
            <option value="fever" ${state.selectedSymptom === 'fever' ? 'selected' : ''}>Fever / Cold / Body Ache</option>
            <option value="heart" ${state.selectedSymptom === 'heart' ? 'selected' : ''}>Heart / BP Checkup</option>
            <option value="maternal" ${state.selectedSymptom === 'maternal' ? 'selected' : ''}>Pregnancy / Maternal Care</option>
            <option value="child" ${state.selectedSymptom === 'child' ? 'selected' : ''}>Child Health / Vaccination</option>
            <option value="red_chest" ${state.selectedSymptom === 'red_chest' ? 'selected' : ''}>⚠️ Chest Pain / Breathing Trouble</option>
            <option value="red_bleed" ${state.selectedSymptom === 'red_bleed' ? 'selected' : ''}>⚠️ Heavy Bleeding / Accident</option>
            <option value="red_snake" ${state.selectedSymptom === 'red_snake' ? 'selected' : ''}>⚠️ Snakebite Emergency</option>
            <option value="custom" ${state.selectedSymptom === 'custom' ? 'selected' : ''}>💬 Custom Symptom / Ask Assistant...</option>
          </select>
        </div>

        <div>
          <label class="field-label" for="scheme-select">${t.schemeLabel}</label>
          <select id="scheme-select" class="select-box full-width" onchange="state.selectedScheme=this.value; render();">
            <option value="swasthya_sathi" ${state.selectedScheme === 'swasthya_sathi' ? 'selected' : ''}>Swasthya Sathi / Govt Free</option>
            <option value="pmjay" ${state.selectedScheme === 'pmjay' ? 'selected' : ''}>Ayushman Bharat (PM-JAY)</option>
            <option value="private" ${state.selectedScheme === 'private' ? 'selected' : ''}>Private / Paid Chamber</option>
            <option value="none" ${state.selectedScheme === 'none' ? 'selected' : ''}>Don't have a scheme</option>
          </select>
        </div>
      </div>

      ${noSchemeBanner}

      <!-- Custom Symptom Chatbot Integration Box -->
      ${state.selectedSymptom === 'custom' ? `
        <div class="alert-box alert-navy" style="margin-top:12px;">
          <label class="field-label" for="custom-symptom-input">Describe your symptom (triggers offline First-Aid &amp; Doctor recommendations)</label>
          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:6px;">
            <input id="custom-symptom-input" type="text" class="input-box" style="flex:1; min-width:220px;"
              value="${state.customSymptomText.replace(/"/g, '&quot;')}"
              placeholder="e.g., snake bite, severe bleeding, high fever, chest pain, pregnancy..."
              oninput="state.customSymptomText=this.value;" />
            <button class="btn btn-navy" onclick="render()">Analyze Symptom</button>
          </div>
          ${customAnalysis ? `
            <div style="margin-top:12px; padding-top:10px; border-top:1px solid #93C5FD;">
              ${customAnalysis.protocol ? `
                <div class="alert-box alert-red" style="margin-bottom:10px;">
                  <strong>Offline Protocol Match: ${customAnalysis.protocol.title} (${customAnalysis.protocol.severity})</strong>
                  <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:8px;">
                    <button class="btn btn-emergency" onclick="state.selectedProtocolId='${customAnalysis.protocol.id}'; setView('firstAid');">
                      Open ${customAnalysis.protocol.title} Protocol →
                    </button>
                    <button class="btn btn-outline" onclick="openAssistantWithSymptom('${customAnalysis.query.replace(/'/g, '')}')">
                      Ask Safe AI First-Aid Chat
                    </button>
                  </div>
                </div>
              ` : `
                <div style="margin-bottom:10px; display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                  <span style="font-size:13px;">Want step-by-step guidance or protocol check?</span>
                  <button class="btn btn-outline" style="min-height:36px;" onclick="openAssistantWithSymptom('${customAnalysis.query.replace(/'/g, '')}')">
                    Open in Safe AI First-Aid Chat →
                  </button>
                  <button class="btn btn-outline" style="min-height:36px;" onclick="setView('firstAid')">
                    Browse 6 Offline Protocols
                  </button>
                </div>
              `}

              <div style="font-weight:800; font-size:13px; margin-bottom:6px;">
                Recommended Verified Doctors (${customAnalysis.specialisation}):
              </div>
              <div class="grid-2">
                ${customAnalysis.doctors.map((d) => `
                  <div class="card" style="margin-bottom:0; padding:12px;">
                    <div style="font-weight:800;">${d.name} <span class="badge badge-green">Verified</span></div>
                    <div style="font-size:12px; color:var(--text-muted);">${d.specialisation} • ${d.chamber}</div>
                    <div style="font-size:12px; font-weight:700; margin:6px 0;">Fee: ₹${d.fee} • Wait: ~${d.waitMins} mins</div>
                    <div style="display:flex; gap:6px;">
                      <button class="btn btn-outline" style="flex:1; min-height:36px;" onclick="showToast('Calling ${d.name} (${d.phone})')">Call</button>
                      <button class="btn btn-primary" style="flex:1; min-height:36px;" onclick="openApptModal('${d.id}')">Request Appt</button>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      ` : ''}

      <div style="margin-top:12px; display:flex; gap:8px; flex-wrap:wrap;">
        <button class="btn btn-primary" onclick="runSymptomRouter()">${t.btnMatch}</button>
        <button class="btn btn-outline" onclick="setView('diagnostics')">${t.btnAfterVisit}</button>
      </div>

      ${routerHtml}
    </section>

    <!-- Map & Village Distance Output -->
    <!-- Google Maps Output commented out for now: ${renderMapOutputCard()} -->

    <!-- Filtered Nearby Availability Summary -->
    <h2 class="section-heading">${t.nearbyHeading} (${getVillageObj(state.selectedVillage).name})</h2>
    <div class="grid-2">
      ${(filteredHosp.length ? filteredHosp.slice(0, 2) : state.hospitals.slice(0, 2)).map((h) => `
        <div class="card" style="margin-bottom:0;">
          <div class="card-body">
            <div style="display:flex; justify-content:space-between; gap:8px;">
              <span class="badge badge-navy">${h.type}</span>
              <span class="badge badge-green">Updated ${h.lastUpdated}</span>
            </div>
            <div class="card-title one-line" style="margin-top:8px;" title="${h.name}">${h.name}</div>
            <div class="one-line" style="font-size:12px; color:var(--text-muted);">${h.address} • ${calcDistanceKm(origin.lat, origin.lng, h.lat, h.lng)} km</div>
            <div class="metric-row">
              <div class="metric-box"><div class="metric-val">${h.generalBeds}</div><div class="metric-lbl">GENERAL</div></div>
              <div class="metric-box"><div class="metric-val" style="color:var(--verified-green);">${h.icuBeds}</div><div class="metric-lbl">ICU</div></div>
              <div class="metric-box"><div class="metric-val" style="color:var(--emergency-red);">${h.emergencyBeds}</div><div class="metric-lbl">ER</div></div>
            </div>
          </div>
          <div class="card-footer">
            <button class="btn btn-navy full-width" onclick="setView('hospitals')">${t.viewBedsBtn}</button>
          </div>
        </div>
      `).join('')}
    </div>
    <div class="grid-2">
      ${(filteredDocs.length ? filteredDocs.slice(0, 2) : DOCTORS.slice(0, 2)).map((d) => `
        <div class="card" style="margin-bottom:0;">
          <div class="card-body">
            <div style="display:flex; justify-content:space-between; gap:8px;">
              <span class="badge badge-teal">${d.specialisation} • ${d.experience} yrs exp</span>
              <span class="badge ${d.availableToday ? 'badge-green' : 'badge-amber'}">${d.availableToday ? 'Available Today' : 'Next Slot Tomorrow'}</span>
            </div>
            <div class="card-title one-line" style="margin-top:8px;">${d.name}</div>
            <div class="one-line" style="font-size:12px; color:var(--text-muted);">${d.chamber} • ${calcDistanceKm(origin.lat, origin.lng, d.lat, d.lng)} km</div>
            <div class="one-line" style="font-size:13px; font-weight:700; margin-top:10px;">Fee: ₹${d.fee} • ${d.hours}</div>
          </div>
          <div class="card-footer">
            <button class="btn btn-primary full-width" onclick="openApptModal('${d.id}')">${t.requestApptBtn}</button>
          </div>
        </div>
      `).join('')}
    </div>

    <!-- Universal Search Card -->
    <section class="card">
      <label class="field-label" for="universal-search">${t.quickSearchLabel}</label>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <input id="universal-search" type="text" class="input-box" style="flex:1; min-width:220px;"
          value="${state.searchQuery.replace(/"/g, '&quot;')}"
          placeholder="${t.searchPlaceholder}"
          oninput="state.searchQuery=this.value; render();" />
        ${state.searchQuery ? `<button class="btn btn-outline" onclick="state.searchQuery=''; render();">Clear</button>` : ''}
      </div>
      <div class="chip-row" style="margin-top:10px; align-items:center;">
        <span style="font-size:12px; font-weight:700; color:var(--text-muted);">Trending Searches:</span>
        ${['ICU', 'Cardiologist', 'CBC', 'Sugar'].map((term) => `
          <button class="lab-pill" onclick="state.searchQuery='${term}'; render();">${term}</button>
        `).join('')}
      </div>
      ${searchHtml}
    </section>

    <!-- Compact Civic Summary Strip (India.gov.in inspired) -->
    <div class="civic-stats-strip">
      <div class="civic-stat-item">
        <span class="civic-stat-num">${state.hospitals.length}</span>
        <span class="civic-stat-lbl">Verified Hospitals</span>
      </div>
      <div class="civic-stat-item">
        <span class="civic-stat-num" style="color:var(--verified-green);">${state.hospitals.reduce((sum, h) => sum + h.icuBeds, 0)}</span>
        <span class="civic-stat-lbl">Live ICU Beds Open</span>
      </div>
      <div class="civic-stat-item">
        <span class="civic-stat-num">${state.hospitals.reduce((sum, h) => sum + h.generalBeds + h.icuBeds + h.emergencyBeds, 0)}</span>
        <span class="civic-stat-lbl">Total Beds Available</span>
      </div>
      <div class="civic-stat-item">
        <span class="civic-stat-num" style="color:var(--emergency-red);">108 / 102</span>
        <span class="civic-stat-lbl">24x7 Free Helplines</span>
      </div>
    </div>

    <!-- Service Categories -->
    <h2 class="section-heading">${t.categoriesTitle}</h2>
    <div class="grid-5">
      <button class="cat-card" onclick="state.doctorTab='private'; setView('doctors')"><span class="cat-icon">🩺</span>Doctors</button>
      <button class="cat-card" onclick="state.doctorTab='rural'; setView('doctors')"><span class="cat-icon">🏥</span>Rural ANM/PHC</button>
      <button class="cat-card" onclick="setView('hospitals')"><span class="cat-icon">🛏️</span>Live ICU Beds</button>
      <button class="cat-card" onclick="setView('diagnostics')"><span class="cat-icon">🔬</span>Find a Lab</button>
      <button class="cat-card" onclick="setView('blood')"><span class="cat-icon">🩸</span>Blood Banks</button>
      <button class="cat-card" onclick="state.ambOxTab='ambulance'; setView('ambulance')"><span class="cat-icon">🚑</span>Ambulance</button>
      <button class="cat-card" onclick="state.ambOxTab='oxygen'; setView('ambulance')"><span class="cat-icon">💨</span>Oxygen</button>
      <button class="cat-card" onclick="setView('firstAid')"><span class="cat-icon">🩹</span>First-Aid &amp; AI</button>
      <button class="cat-card" onclick="setView('camps')"><span class="cat-icon">📅</span>Health Camps</button>
      <button class="cat-card" onclick="setView('schemes')"><span class="cat-icon">🏛️</span>Govt Schemes</button>
    </div>

  `;
}

function renderDoctorsView() {
  const origin = getActiveOrigin();
  const specs = ['All', 'Cardiologist', 'Gynaecologist', 'General Physician', 'Paediatrician'];
  const list = DOCTORS.filter(
    (d) =>
      (state.selectedVillage === 'all' || d.village === state.selectedVillage) &&
      (state.docSpecFilter === 'All' || d.specialisation === state.docSpecFilter)
  );
  const ruralList = RURAL_PROVIDERS.filter(
    (r) => state.selectedVillage === 'all' || r.village === state.selectedVillage
  );

  return `
    <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:10px; margin-bottom:12px;">
      <div>
        <h2 class="card-title" style="font-size:20px;">Doctors &amp; Rural Healthcare Providers</h2>
        <p style="font-size:13px; color:var(--text-muted);">Verified WBMC credentials, experience, and transparent rural care.</p>
      </div>
      <div class="chip-row" style="margin:0;">
        <button class="chip-btn ${state.doctorTab === 'private' ? 'active' : ''}" onclick="state.doctorTab='private'; render();">Private Doctors</button>
        <button class="chip-btn ${state.doctorTab === 'rural' ? 'active' : ''}" onclick="state.doctorTab='rural'; render();">Rural ANM / PHC</button>
      </div>
    </div>

    <!-- Separate Filter Card (matching Find a Lab style) -->
    <div class="lab-filter-panel">
      <div class="form-grid" style="margin-top:0;">
        <div>
          <label class="field-label" for="doc-village-select">Filter by Village / Area</label>
          <select id="doc-village-select" class="select-box full-width" onchange="state.selectedVillage=this.value; render();">
            ${getDistrictVillages().map((v) => `<option value="${v.id}" ${state.selectedVillage === v.id ? 'selected' : ''}>${v.name}</option>`).join('')}
          </select>
        </div>
      </div>
      ${state.doctorTab === 'private' ? `
        <div class="lab-pill-row">
          ${specs.map((sp) => `
            <button class="lab-pill ${sp === 'All' ? 'show-all' : ''} ${state.docSpecFilter === sp ? 'active' : ''}"
              onclick="state.docSpecFilter='${sp}'; render();">${sp === 'All' ? 'All Specialisations' : sp}</button>
          `).join('')}
        </div>
      ` : ''}
    </div>

    <!-- Google Maps Output commented out for now: ${renderMapOutputCard()} -->

    ${state.doctorTab === 'private' ? `
      <div class="grid-2">
        ${(list.length ? list : DOCTORS).map((d) => `
          <div class="card" style="margin-bottom:0;">
            <div class="card-body">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                <span class="badge badge-teal">${d.specialisation} • ${d.experience} yrs exp</span>
                <span class="badge ${d.availableToday ? 'badge-green' : 'badge-amber'}">${d.availableToday ? 'Available Today' : 'Next Slot Tomorrow'}</span>
              </div>
              <div class="card-title one-line" style="margin-top:10px;">${d.name}</div>
              <div class="one-line" style="font-size:12px; color:var(--text-muted);">${d.qualifications} • ${d.regNo}</div>
              <div class="one-line" style="font-size:12px; margin-top:8px;"><strong>Chamber:</strong> ${d.chamber} (${calcDistanceKm(origin.lat, origin.lng, d.lat, d.lng)} km)</div>
              <div class="one-line" style="font-size:13px; font-weight:700; margin-top:6px;">Fee: ₹${d.fee} • ${d.hours}</div>
            </div>
            <div class="card-footer" style="display:flex; gap:8px;">
              <button class="btn btn-outline" style="flex:1;" onclick="showToast('Calling ${d.name} (${d.phone})')">Call</button>
              <button class="btn btn-primary" style="flex:1;" onclick="openApptModal('${d.id}')">Request Appt</button>
            </div>
          </div>
        `).join('')}
      </div>
    ` : `
      <div class="alert-box alert-amber">
        <strong>Qualification &amp; Scope Transparency:</strong> Swasthya Setu clearly distinguishes Registered Medical Practitioners (MBBS/AYUSH), Government ANM/ASHA Health Workers, and Sub-Health Centres.
      </div>
      <div class="grid-3">
        ${(ruralList.length ? ruralList : RURAL_PROVIDERS).map((r) => `
          <div class="card" style="margin-bottom:0;">
            <div class="card-body">
              <span class="badge badge-teal">${r.category}</span>
              <div class="card-title one-line" style="margin-top:10px;">${r.name}</div>
              <div class="one-line" style="font-size:12px; color:var(--text-muted);">${r.qualifications}</div>
              <div class="one-line" style="font-size:12px; margin-top:8px;"><strong>Services:</strong> ${r.services.slice(0, 2).join(', ')}</div>
              <div class="one-line" style="font-size:12px; margin-top:4px;"><strong>Hours:</strong> ${r.hours}</div>
            </div>
            <div class="card-footer">
              <button class="btn btn-teal full-width" onclick="showToast('Calling ${r.name} (${r.phone})')">Call ${r.phone}</button>
            </div>
          </div>
        `).join('')}
      </div>
    `}
  `;
}

function renderHospitalsView() {
  const origin = getActiveOrigin();
  const list = state.hospitals.filter(
    (h) =>
      (state.selectedVillage === 'all' || h.village === state.selectedVillage) &&
      (state.hospTypeFilter === 'All' || h.type === state.hospTypeFilter)
  );

  return `
    <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:10px; margin-bottom:12px;">
      <div>
        <h2 class="card-title" style="font-size:20px;">Hospitals &amp; Live Bed Availability</h2>
        <p style="font-size:13px; color:var(--text-muted);">Real-time General, ICU &amp; Emergency beds synced with Hospital Staff Dashboard.</p>
      </div>
      <div class="chip-row" style="margin:0;">
        ${['All', 'Govt Hospital', 'Private Hospital', 'PHC/CHC'].map((t) => `
          <button class="chip-btn ${state.hospTypeFilter === t ? 'active' : ''}" onclick="state.hospTypeFilter='${t}'; render();">${t}</button>
        `).join('')}
      </div>
    </div>

    <!-- Google Maps Output commented out for now: ${renderMapOutputCard()} -->

    <div class="grid-2">
      ${(list.length ? list : state.hospitals).map((h) => `
        <div class="card" style="margin-bottom:0;">
          <div class="card-body">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
              <span class="badge badge-navy">${h.type}</span>
              <span class="badge badge-green">Updated ${h.lastUpdated}</span>
            </div>
            <div class="card-title one-line" style="margin-top:8px;" title="${h.name}">${h.name}</div>
            <div class="one-line" style="font-size:12px; color:var(--text-muted);">${h.address} • ${calcDistanceKm(origin.lat, origin.lng, h.lat, h.lng)} km</div>
            <div class="metric-row">
              <div class="metric-box"><div class="metric-val">${h.generalBeds}</div><div class="metric-lbl">GENERAL</div></div>
              <div class="metric-box"><div class="metric-val" style="color:var(--verified-green);">${h.icuBeds}</div><div class="metric-lbl">ICU</div></div>
              <div class="metric-box"><div class="metric-val" style="color:var(--emergency-red);">${h.emergencyBeds}</div><div class="metric-lbl">EMERGENCY</div></div>
            </div>
            <div class="one-line" style="font-size:12px;">
              <strong>OT:</strong> ${h.otAvailable ? 'Active' : 'N/A'} • <strong>O₂:</strong> ${h.oxygenAvailable ? 'Yes' : 'N/A'} • ${h.charges}
            </div>
          </div>
          <div class="card-footer">
            <button class="btn btn-emergency full-width" onclick="showToast('Calling Emergency Desk: ${h.emergencyPhone}')">Call Emergency (${h.emergencyPhone})</button>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

function renderDiagnosticsView() {
  const q = state.labSearchQuery.trim().toLowerCase();
  const pills = [
    { id: 'sugar', label: 'Blood Sugar' },
    { id: 'cbc', label: 'CBC (Blood Count)' },
    { id: 'thyroid', label: 'Thyroid (TSH)' },
    { id: 'ecg', label: 'ECG' },
    { id: 'xray', label: 'X-Ray' },
    { id: 'usg', label: 'Ultrasound (USG)' },
    { id: 'urine', label: 'Urine Routine' },
    { id: 'all', label: 'Show All Labs' }
  ];

  let matchedTests = DIAGNOSTIC_TESTS;
  if (q) {
    const byQuery = DIAGNOSTIC_TESTS.filter(
      (t) => t.name.toLowerCase().includes(q) || t.aliases.some((a) => q.includes(a))
    );
    matchedTests = byQuery.length ? byQuery : DIAGNOSTIC_TESTS;
  } else if (state.selectedTestId !== 'all') {
    matchedTests = DIAGNOSTIC_TESTS.filter((t) => t.id === state.selectedTestId);
  }

  // Flatten cards when showing all, or show selected test cards
  const cards = [];
  matchedTests.forEach((test) => {
    const lowest = Math.min(...test.labs.map((l) => l.price));
    test.labs.forEach((lab) => {
      if (state.selectedVillage === 'all' || lab.village === state.selectedVillage) {
        cards.push({ test, lab, isLowest: lab.price === lowest });
      }
    });
  });

  // Fallback if village filter yields empty for a specific test
  const displayCards = cards.length
    ? cards
    : matchedTests.flatMap((test) => {
        const lowest = Math.min(...test.labs.map((l) => l.price));
        return test.labs.map((lab) => ({ test, lab, isLowest: lab.price === lowest }));
      });

  const activeTest = matchedTests.length === 1 ? matchedTests[0] : null;
  const gridClass = displayCards.length === 2 ? 'grid-2' : (displayCards.length === 1 ? 'grid-2' : 'grid-3');

  return `
    <h2 class="card-title" style="font-size:20px;">Find a Lab — Post-Visit Diagnostics &amp; Price Compare</h2>
    <p style="font-size:13px; color:var(--text-muted); margin-bottom:12px;">Filter by your area, ask the Lab Assistant (sugar, FBS, CBC, TSH, ECG, USG), or tap a test tag below.</p>

    <div class="lab-filter-panel">
      <div class="form-grid" style="margin-top:0;">
        <div>
          <label class="field-label" for="lab-village-select">Your Current Location / Chamber Area</label>
          <select id="lab-village-select" class="select-box full-width" onchange="state.selectedVillage=this.value; render();">
            ${getDistrictVillages().map((v) => `<option value="${v.id}" ${state.selectedVillage === v.id ? 'selected' : ''}>${v.name}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="field-label" for="lab-assistant-input">Ask Lab Assistant</label>
          <div style="display:flex; gap:8px;">
            <input id="lab-assistant-input" type="text" class="input-box" style="flex:1;"
              value="${state.labSearchQuery.replace(/"/g, '&quot;')}"
              placeholder="e.g. sugar, FBS, CBC, TSH, ECG, USG..."
              oninput="state.labSearchQuery=this.value; render();" />
            ${state.labSearchQuery ? `<button class="btn btn-outline" onclick="state.labSearchQuery=''; render();">Clear</button>` : ''}
          </div>
        </div>
      </div>

      <div class="lab-pill-row">
        ${pills.map((p) => `
          <button class="lab-pill ${p.id === 'all' ? 'show-all' : ''} ${!q && state.selectedTestId === p.id ? 'active' : ''}"
            onclick="state.selectedTestId='${p.id}'; state.labSearchQuery=''; render();">${p.label}</button>
        `).join('')}
      </div>
    </div>

    ${activeTest ? `
      <div class="alert-box alert-amber">
        <strong>Prep &amp; Cutoff Warning (${activeTest.name}):</strong> ${activeTest.prepNote} • <strong>${activeTest.cutoffTime}</strong>
      </div>
    ` : ''}

    <div class="${gridClass}">
      ${displayCards.map(({ test, lab, isLowest }) => `
        <div class="card" style="margin-bottom:0; ${isLowest ? 'border:2px solid var(--verified-green);' : ''}">
          <div class="card-body">
            <div style="display:flex; justify-content:space-between; gap:6px; flex-wrap:wrap;">
              <span class="badge badge-navy">${test.name}</span>
              ${isLowest ? '<span class="badge badge-green">Lowest Price</span>' : '<span class="badge badge-green">NABL</span>'}
            </div>
            <div class="card-title one-line" style="margin-top:8px;" title="${lab.lab}">${lab.lab}</div>
            <div class="one-line" style="font-size:12px; color:var(--text-muted);">${lab.location}</div>
            <div style="font-size:26px; font-weight:800; color:var(--navy-dark); margin:10px 0;">₹${lab.price}</div>
            <p style="font-size:12px;">
              <strong>Home Collection:</strong> ${lab.homeCollection ? 'Available' : 'Walk-in Only'}<br/>
              <strong>Report Time:</strong> ${lab.reportTime}<br/>
              <strong>Cutoff:</strong> ${test.cutoffTime}
            </p>
          </div>
          <div class="card-footer">
            <button class="btn btn-primary full-width" onclick="showToast('Calling ${lab.lab} (${lab.phone})')">1-Tap Call Lab</button>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

function renderBloodView() {
  return `
    <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:10px; margin-bottom:12px;">
      <div>
        <h2 class="card-title" style="font-size:20px;">Blood Bank &amp; Voluntary Donor Network</h2>
        <p style="font-size:13px; color:var(--text-muted);">Live blood component stock and privacy-protected donor requests.</p>
      </div>
      <button class="btn btn-emergency" onclick="openDonorModal()">Request Voluntary Donor (${state.selectedBloodGroup})</button>
    </div>

    <div class="alert-box alert-amber">
      <strong>Medical Disclaimer:</strong> Displayed stock is indicative. Swasthya Setu does not guarantee availability or cross-match compatibility. Confirm directly with the blood bank.
    </div>

    <div class="chip-row">
      ${['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map((bg) => `
        <button class="chip-btn ${state.selectedBloodGroup === bg ? 'active' : ''}" onclick="state.selectedBloodGroup='${bg}'; render();">${bg}</button>
      `).join('')}
    </div>

    <div class="grid-2">
      ${state.bloodBanks.map((bb) => {
        const st = bb.stock[state.selectedBloodGroup];
        return `
          <div class="card" style="margin-bottom:0;">
            <div style="display:flex; justify-content:space-between;">
              <span class="badge badge-red">${bb.type}</span>
              <span style="font-size:12px; color:var(--text-muted);">${bb.updated}</span>
            </div>
            <div class="card-title" style="margin-top:6px;">${bb.name}</div>
            <div style="font-size:12px; color:var(--text-muted); margin-bottom:10px;">${bb.location}</div>
            <div class="grid-2" style="gap:8px; margin-bottom:12px;">
              <div class="metric-box"><div class="metric-val">${st.whole}</div><div class="metric-lbl">WHOLE BLOOD</div></div>
              <div class="metric-box"><div class="metric-val">${st.prbc}</div><div class="metric-lbl">PRBC</div></div>
              <div class="metric-box"><div class="metric-val">${st.platelets}</div><div class="metric-lbl">PLATELETS</div></div>
              <div class="metric-box"><div class="metric-val">${st.plasma}</div><div class="metric-lbl">PLASMA</div></div>
            </div>
            <button class="btn btn-navy full-width" onclick="showToast('Calling ${bb.name} (${bb.phone})')">Call Blood Bank</button>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function renderAmbulanceView() {
  return `
    <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:10px; margin-bottom:12px;">
      <h2 class="card-title" style="font-size:20px;">Ambulance &amp; 24x7 Oxygen Services</h2>
      <div class="chip-row" style="margin:0;">
        <button class="chip-btn ${state.ambOxTab === 'ambulance' ? 'active' : ''}" onclick="state.ambOxTab='ambulance'; render();">Ambulance (BLS/ALS)</button>
        <button class="chip-btn ${state.ambOxTab === 'oxygen' ? 'active' : ''}" onclick="state.ambOxTab='oxygen'; render();">Oxygen Cylinders</button>
      </div>
    </div>

    ${state.ambOxTab === 'ambulance' ? `
      <div class="grid-3">
        ${state.ambulances.map((a) => `
          <div class="card" style="margin-bottom:0;">
            <div class="card-body">
              <div style="display:flex; justify-content:space-between; gap:6px;">
                <span class="badge badge-red">${a.type}</span>
                <span class="badge ${a.available ? 'badge-green' : 'badge-amber'}">${a.available ? 'Available' : 'On Trip'}</span>
              </div>
              <div class="card-title one-line" style="margin-top:8px;">${a.name}</div>
              <p style="font-size:12px; margin:8px 0;"><strong>Area:</strong> ${a.area}<br/><strong>ETA:</strong> ${a.eta}<br/><strong>Charges:</strong> ${a.charges}</p>
            </div>
            <div class="card-footer">
              <button class="btn btn-emergency full-width" onclick="showToast('Dialing ${a.phone}')">Call ${a.phone}</button>
            </div>
          </div>
        `).join('')}
      </div>
    ` : `
      <div class="grid-2">
        ${state.oxygenSuppliers.map((o) => `
          <div class="card" style="margin-bottom:0;">
            <div class="card-body">
              <div style="display:flex; justify-content:space-between; gap:6px;">
                <span class="badge ${o.cylinders > 0 ? 'badge-teal' : 'badge-red'}">${o.cylinders > 0 ? o.cylinders + ' Cylinders In Stock' : 'Out of Stock'}</span>
              </div>
              <div class="card-title one-line" style="margin-top:8px;">${o.name}</div>
              <p style="font-size:12px; margin:8px 0;"><strong>Capacity:</strong> ${o.capacity}<br/><strong>Rent:</strong> ${o.rent} • <strong>Refill:</strong> ${o.refill}<br/><strong>Delivery:</strong> ${o.delivery}</p>
            </div>
            <div class="card-footer">
              <button class="btn btn-teal full-width" onclick="showToast('Calling ${o.phone}')">Call ${o.phone}</button>
            </div>
          </div>
        `).join('')}
      </div>
    `}
  `;
}

function renderFirstAidView() {
  const proto = FIRST_AID_PROTOCOLS.find((p) => p.id === state.selectedProtocolId) || FIRST_AID_PROTOCOLS[0];

  return `
    <div class="alert-box alert-red">
      <strong>STRICT SAFETY NOTICE (NOT A DOCTOR):</strong> This tool provides medically reviewed first-aid steps and healthcare discovery only. It does not diagnose diseases or prescribe medicines. In emergencies, call <strong>108</strong> immediately.
    </div>

    <div class="grid-2">
      <div>
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <h2 class="card-title">6 Offline-Ready First-Aid Protocols</h2>
          <span class="badge badge-green">Works Offline</span>
        </div>
        <div class="chip-row">
          ${FIRST_AID_PROTOCOLS.map((p) => `
            <button class="chip-btn ${proto.id === p.id ? 'active' : ''}" onclick="state.selectedProtocolId='${p.id}'; render();">${p.title}</button>
          `).join('')}
        </div>
        <div class="card">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
            <div class="card-title">${proto.title} — Immediate Steps</div>
            <span class="badge badge-red">${proto.severity}</span>
          </div>
          <ol style="margin-left:18px; font-size:14px;">
            ${proto.steps.map((s) => `<li style="margin-bottom:8px;">${s}</li>`).join('')}
          </ol>
          <button class="btn btn-emergency full-width" style="margin-top:8px;" onclick="openEmergencyModal()">Call 108 Ambulance Now</button>
        </div>
      </div>

      <div class="chat-window">
        <div class="chat-header">Swasthya AI First-Aid &amp; Triage Assistant</div>
        <div id="chat-messages-box" class="chat-messages">
          ${state.chatMessages.map((m) => `
            <div class="msg-bubble ${m.role === 'user' ? 'msg-user' : 'msg-bot'}">${m.text}</div>
          `).join('')}
        </div>
        <form class="chat-form" onsubmit="handleChatSubmit(event)">
          <input id="chat-input-field" type="text" class="input-box" style="flex:1;" placeholder="Ask: Snake bite, bleeding, chest pain, nearest ICU..." />
          <button type="submit" class="btn btn-primary">Send</button>
        </form>
      </div>
    </div>
  `;
}

function renderCampsView() {
  const list = HEALTH_ANNOUNCEMENTS.filter(
    (c) => state.campVillageFilter === 'all' || c.village === state.campVillageFilter
  );

  return `
    <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:10px; margin-bottom:12px;">
      <div>
        <h2 class="card-title" style="font-size:20px;">District Health Camps &amp; Announcements</h2>
        <p style="font-size:13px; color:var(--text-muted);">Verified free screening, blood donation, and vaccination camps.</p>
      </div>
      <select class="select-box" onchange="state.campVillageFilter=this.value; render();">
        ${getDistrictVillages().map((v) => `<option value="${v.id}" ${state.campVillageFilter === v.id ? 'selected' : ''}>${v.name}</option>`).join('')}
      </select>
    </div>

    <div class="grid-3">
      ${(list.length ? list : HEALTH_ANNOUNCEMENTS).map((c) => `
        <div class="card" style="margin-bottom:0;">
          <div class="card-body">
            <span class="badge badge-teal">${c.tag}</span>
            <div class="card-title" style="margin-top:8px;">${c.title}</div>
            <div style="font-size:12px; font-weight:700; color:var(--text-muted); margin-bottom:8px;">${c.org}</div>
            <p style="font-size:12px;">
              <strong>Date:</strong> ${c.date}<br/>
              <strong>Venue:</strong> ${c.location}<br/>
              <strong>Services:</strong> ${c.services}<br/>
              <strong>Bring Along:</strong> ${c.bringAlong}
            </p>
          </div>
          <div class="card-footer">
            <button class="btn btn-navy full-width" onclick="showToast('Reminder saved for ${c.title}')">Set Reminder</button>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

function renderSchemesView() {
  return `
    <h2 class="card-title" style="font-size:20px;">Government Healthcare Schemes &amp; Helplines</h2>
    <p style="font-size:13px; color:var(--text-muted); margin-bottom:14px;">Dedicated eligibility cards and toll-free helplines for cashless treatment.</p>
    <div class="grid-3">
      ${GOVT_SCHEMES.map((s) => `
        <div class="card" style="margin-bottom:0;">
          <div class="card-body">
            <span class="badge badge-navy">${s.coverage}</span>
            <div class="card-title" style="margin-top:8px;">${s.name}</div>
            <p style="font-size:13px; margin:10px 0;">
              <strong>Eligibility:</strong> ${s.eligibility}<br/><br/>
              <strong>Benefits:</strong> ${s.benefits}
            </p>
          </div>
          <div class="card-footer">
            <button class="btn btn-primary full-width" onclick="showToast('Dialing Scheme Helpline: ${s.helpline}')">Call Helpline: ${s.helpline}</button>
          </div>
        </div>
      `).join('')}
    </div>
  `;
}

function renderStaffDashboard() {
  const canBeds = state.staffRole === 'hospital' || state.staffRole === 'admin';
  const canBlood = state.staffRole === 'blood' || state.staffRole === 'admin';
  const canOxygen = state.staffRole === 'oxygen' || state.staffRole === 'admin';

  const roleLabels = {
    hospital: 'Hospital Bed Manager',
    blood: 'Blood Bank Officer',
    oxygen: 'Oxygen & Ambulance Coordinator',
    admin: 'Super Admin (All Portals)'
  };

  const h = state.hospitals.find((x) => x.id === state.staffHospId) || state.hospitals[0];
  const bb = state.bloodBanks.find((x) => x.id === state.staffBloodBankId) || state.bloodBanks[0];
  const st = bb.stock[state.staffBloodGroup];

  return `
    <div class="card" style="border-left:4px solid var(--teal-rural);">
      <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:10px;">
        <div>
          <span class="badge badge-teal">ROLE: ${roleLabels[state.staffRole] || 'STAFF'}</span>
          <div class="card-title" style="margin-top:6px;">Authorised Live Status Updater</div>
          <p style="font-size:13px; color:var(--text-muted);">Every update syncs immediately with the Citizen App.</p>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button class="btn btn-outline" onclick="state.staffAuthenticated=false; openStaffGateModal();">Switch Role</button>
          <button class="btn btn-navy" onclick="setView('home')">View Citizen App →</button>
        </div>
      </div>

      <div class="lab-pill-row">
        ${canBeds ? `<button class="lab-pill ${state.staffTab === 'beds' ? 'active' : ''}" onclick="state.staffTab='beds'; render();">Hospital Beds &amp; Facilities</button>` : ''}
        ${canBlood ? `<button class="lab-pill ${state.staffTab === 'blood' ? 'active' : ''}" onclick="state.staffTab='blood'; render();">Live Blood Bank Stock</button>` : ''}
        ${canOxygen ? `<button class="lab-pill ${state.staffTab === 'oxygen' ? 'active' : ''}" onclick="state.staffTab='oxygen'; render();">Oxygen &amp; Ambulances</button>` : ''}
      </div>
    </div>

    ${state.staffTab === 'beds' && canBeds ? `
      <div class="chip-row">
        ${state.hospitals.map((item) => `
          <button class="chip-btn ${item.id === h.id ? 'active' : ''}" onclick="state.staffHospId='${item.id}'; render();">${item.name}</button>
        `).join('')}
      </div>
      <div class="card">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
          <div class="card-title">${h.name}</div>
          <span class="badge badge-green">Updated: ${h.lastUpdated}</span>
        </div>
        <div class="grid-3">
          ${[
            { key: 'generalBeds', label: 'General Beds' },
            { key: 'icuBeds', label: 'ICU Beds' },
            { key: 'emergencyBeds', label: 'Emergency Beds' }
          ].map((b) => `
            <div class="metric-box">
              <div class="metric-lbl">${b.label}</div>
              <div class="metric-val" style="margin:8px 0;">${h[b.key]}</div>
              <div style="display:flex; justify-content:center; gap:8px;">
                <button class="btn btn-outline" onclick="updateStaffBed('${h.id}', '${b.key}', -1)">−</button>
                <button class="btn btn-navy" onclick="updateStaffBed('${h.id}', '${b.key}', 1)">+</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    ` : ''}

    ${state.staffTab === 'blood' && canBlood ? `
      <div class="chip-row">
        ${state.bloodBanks.map((item) => `
          <button class="chip-btn ${item.id === bb.id ? 'active' : ''}" onclick="state.staffBloodBankId='${item.id}'; render();">${item.name}</button>
        `).join('')}
      </div>
      <div class="card">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
          <div class="card-title">${bb.name}</div>
          <span class="badge badge-green">Updated: ${bb.updated}</span>
        </div>
        <div class="chip-row">
          ${['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map((bg) => `
            <button class="chip-btn ${state.staffBloodGroup === bg ? 'active' : ''}" onclick="state.staffBloodGroup='${bg}'; render();">${bg}</button>
          `).join('')}
        </div>
        <div class="grid-2" style="margin-top:10px;">
          ${[
            { key: 'whole', label: 'Whole Blood Units' },
            { key: 'prbc', label: 'PRBC Units' },
            { key: 'platelets', label: 'Platelets Units' },
            { key: 'plasma', label: 'Plasma Units' }
          ].map((comp) => `
            <div class="metric-box">
              <div class="metric-lbl">${state.staffBloodGroup} • ${comp.label}</div>
              <div class="metric-val" style="margin:8px 0;">${st[comp.key]}</div>
              <div style="display:flex; justify-content:center; gap:8px;">
                <button class="btn btn-outline" onclick="updateStaffBlood('${bb.id}', '${state.staffBloodGroup}', '${comp.key}', -1)">−</button>
                <button class="btn btn-emergency" onclick="updateStaffBlood('${bb.id}', '${state.staffBloodGroup}', '${comp.key}', 1)">+</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    ` : ''}

    ${state.staffTab === 'oxygen' && canOxygen ? `
      <h3 class="section-heading">Live Oxygen Cylinder Stock</h3>
      <div class="grid-2">
        ${state.oxygenSuppliers.map((o) => `
          <div class="card" style="margin-bottom:0;">
            <div class="card-body">
              <span class="badge ${o.cylinders > 0 ? 'badge-teal' : 'badge-red'}">${o.cylinders > 0 ? 'In Stock' : 'Empty'}</span>
              <div class="card-title one-line" style="margin-top:8px;">${o.name}</div>
              <div class="metric-box" style="margin-top:10px;">
                <div class="metric-lbl">CYLINDERS AVAILABLE</div>
                <div class="metric-val" style="margin:6px 0;">${o.cylinders}</div>
                <div style="display:flex; justify-content:center; gap:8px;">
                  <button class="btn btn-outline" onclick="updateStaffOxygen('${o.id}', -1)">−</button>
                  <button class="btn btn-teal" onclick="updateStaffOxygen('${o.id}', 1)">+</button>
                </div>
              </div>
            </div>
          </div>
        `).join('')}
      </div>

      <h3 class="section-heading">Live Ambulance Dispatch Status</h3>
      <div class="grid-3">
        ${state.ambulances.map((a) => `
          <div class="card" style="margin-bottom:0;">
            <div class="card-body">
              <span class="badge ${a.available ? 'badge-green' : 'badge-amber'}">${a.available ? 'Available' : 'On Trip'}</span>
              <div class="card-title one-line" style="margin-top:8px;">${a.name}</div>
              <p style="font-size:12px; color:var(--text-muted); margin-top:4px;">${a.area}</p>
            </div>
            <div class="card-footer">
              <button class="btn ${a.available ? 'btn-outline' : 'btn-primary'} full-width" onclick="toggleStaffAmbulance('${a.id}')">
                ${a.available ? 'Mark On Trip' : 'Mark Available'}
              </button>
            </div>
          </div>
        `).join('')}
      </div>
    ` : ''}
  `;
}

// --------------------------------------------------------------------------
// Actions & Modals
// --------------------------------------------------------------------------
function runSymptomRouter() {
  if (state.selectedSymptom.startsWith('red_')) {
    state.routerResult = { isEmergency: true };
  } else if (state.selectedSymptom === 'custom') {
    const analysis = analyzeCustomSymptom(state.customSymptomText);
    if (analysis && analysis.protocol && analysis.protocol.severity === 'CRITICAL') {
      state.routerResult = { isEmergency: true };
    } else {
      const match = state.hospitals.find((h) => state.selectedVillage === 'all' || h.village === state.selectedVillage) || state.hospitals[0];
      state.routerResult = { isEmergency: false, match };
    }
  } else {
    const match =
      state.selectedScheme === 'swasthya_sathi' || state.selectedScheme === 'pmjay'
        ? state.hospitals.find((h) => h.swasthyaSathi && (state.selectedVillage === 'all' || h.village === state.selectedVillage)) || state.hospitals[0]
        : DOCTORS.find((d) => state.selectedVillage === 'all' || d.village === state.selectedVillage) || DOCTORS[0];
    state.routerResult = { isEmergency: false, match };
  }
  render();
}

function updateStaffBed(hospId, field, delta) {
  state.hospitals = state.hospitals.map((h) =>
    h.id === hospId ? { ...h, [field]: Math.max(0, h[field] + delta), lastUpdated: 'Just now' } : h
  );
  render();
}

function updateStaffBlood(bbId, group, comp, delta) {
  state.bloodBanks = state.bloodBanks.map((bb) => {
    if (bb.id !== bbId) return bb;
    const nextStock = { ...bb.stock };
    nextStock[group] = { ...nextStock[group], [comp]: Math.max(0, nextStock[group][comp] + delta) };
    return { ...bb, stock: nextStock, updated: 'Just now' };
  });
  render();
}

function updateStaffOxygen(oxId, delta) {
  state.oxygenSuppliers = state.oxygenSuppliers.map((o) =>
    o.id === oxId ? { ...o, cylinders: Math.max(0, o.cylinders + delta) } : o
  );
  render();
}

function toggleStaffAmbulance(ambId) {
  state.ambulances = state.ambulances.map((a) =>
    a.id === ambId ? { ...a, available: !a.available } : a
  );
  render();
}

function processChatReply(text) {
  const lower = text.toLowerCase();
  const proto = FIRST_AID_PROTOCOLS.find((p) => p.keywords.some((kw) => lower.includes(kw)));
  if (proto) {
    return `${proto.title.toUpperCase()}: ${proto.steps.join(' ')}`;
  }
  if (lower.includes('icu') || lower.includes('bed') || lower.includes('hospital')) {
    const h = state.hospitals.find((x) => x.icuBeds > 0) || state.hospitals[0];
    return `Nearest ICU Availability: ${h.name} currently has ${h.icuBeds} ICU beds and ${h.emergencyBeds} Emergency beds.`;
  }
  if (lower.includes('prescribe') || lower.includes('medicine') || lower.includes('diagnose')) {
    return 'SAFETY NOTICE: I am not a doctor and cannot diagnose conditions or prescribe medicines. Please consult a verified doctor.';
  }
  return 'I can guide you on the 6 offline first-aid protocols (snake bite, bleeding, chest pain, heatstroke, burns, choking) or help locate ICU beds, blood banks, and doctors.';
}

function openAssistantWithSymptom(symptomText) {
  const clean = (symptomText || '').trim();
  if (clean) {
    state.chatMessages.push({ role: 'user', text: clean });
    state.chatMessages.push({ role: 'bot', text: processChatReply(clean) });
  }
  setView('firstAid');
}

function handleChatSubmit(e) {
  e.preventDefault();
  const input = document.getElementById('chat-input-field');
  const val = input.value.trim();
  if (!val) return;
  state.chatMessages.push({ role: 'user', text: val });
  state.chatMessages.push({ role: 'bot', text: processChatReply(val) });
  render();
}

function openStaffGateModal() {
  document.getElementById('modal-root').innerHTML = `
    <div class="modal-backdrop" onclick="if(event.target===this) closeModal()">
      <div class="modal-box">
        <div class="modal-head">
          <strong>Staff Portal Login Gate</strong>
          <button class="util-btn" onclick="closeModal()">✕</button>
        </div>
        <form class="modal-body" onsubmit="verifyStaffPin(event)">
          <p style="font-size:13px; color:var(--text-muted);">
            Select your department or enter your 4-digit PIN to update live resources.
          </p>
          <div>
            <label class="field-label" for="staff-role-select">Department / Role</label>
            <select id="staff-role-select" class="select-box full-width" onchange="const map={hospital:'1234',blood:'2222',oxygen:'3333',admin:'9999'}; document.getElementById('staff-pin-hint').textContent='Demo PIN for this role: ' + map[this.value];">
              <option value="hospital">Hospital Bed Manager (PIN: 1234)</option>
              <option value="blood">Blood Bank Officer (PIN: 2222)</option>
              <option value="oxygen">Oxygen &amp; Ambulance Coordinator (PIN: 3333)</option>
              <option value="admin">Super Admin — All Portals (PIN: 9999)</option>
            </select>
          </div>
          <div>
            <label class="field-label" for="staff-pin-input">Enter 4-Digit Staff PIN</label>
            <input id="staff-pin-input" type="password" inputmode="numeric" maxlength="4" class="input-box full-width" placeholder="1234" required />
            <div id="staff-pin-hint" style="font-size:11px; color:var(--text-muted); margin-top:4px;">Demo PIN for this role: 1234</div>
          </div>
          <div id="staff-pin-error" style="font-size:12px; color:var(--emergency-red); font-weight:700;" class="hidden">
            Incorrect PIN for the selected role.
          </div>
          <button type="submit" class="btn btn-navy full-width">Unlock Staff Portal</button>
        </form>
      </div>
    </div>
  `;
  const pinInput = document.getElementById('staff-pin-input');
  if (pinInput) pinInput.focus();
}

function verifyStaffPin(e) {
  e.preventDefault();
  const role = document.getElementById('staff-role-select')?.value || 'hospital';
  const val = (document.getElementById('staff-pin-input')?.value || '').trim();
  const pins = { hospital: '1234', blood: '2222', oxygen: '3333', admin: '9999' };
  const defaultTabs = { hospital: 'beds', blood: 'blood', oxygen: 'oxygen', admin: 'beds' };

  if (val === pins[role] || val === '9999') {
    state.staffAuthenticated = true;
    state.staffRole = val === '9999' ? 'admin' : role;
    state.staffTab = defaultTabs[state.staffRole];
    state.portalMode = 'staff';
    closeModal();
    showToast('Staff Portal unlocked');
    render();
  } else {
    document.getElementById('staff-pin-error')?.classList.remove('hidden');
  }
}

function closeModal() {
  document.getElementById('modal-root').innerHTML = '';
}

function openEmergencyModal() {
  document.getElementById('modal-root').innerHTML = `
    <div class="modal-backdrop" onclick="if(event.target===this) closeModal()">
      <div class="modal-box">
        <div class="modal-head red">
          <strong>Emergency Assistance (${state.cornerLocation})</strong>
          <button class="util-btn" onclick="closeModal()">✕</button>
        </div>
        <div class="modal-body">
          <button class="btn btn-emergency" onclick="showToast('Dialing 108 Free Emergency Ambulance...')">Call 108 Ambulance (FREE)</button>
          <button class="btn btn-outline" onclick="showToast('Dialing 102 Maternal &amp; Newborn Ambulance...')">Call 102 (Pregnancy / Newborn)</button>
          <button class="btn btn-navy" onclick="closeModal(); setView('hospitals')">View Nearest ER &amp; Live ICU Beds →</button>
          <button class="btn btn-teal" onclick="closeModal(); setView('firstAid')">Open 6 Offline First-Aid Steps →</button>
        </div>
      </div>
    </div>
  `;
}

function openDonorModal() {
  document.getElementById('modal-root').innerHTML = `
    <div class="modal-backdrop" onclick="if(event.target===this) closeModal()">
      <div class="modal-box">
        <div class="modal-head">
          <strong>Privacy-Safe Voluntary Donor Request</strong>
          <button class="util-btn" onclick="closeModal()">✕</button>
        </div>
        <div class="modal-body">
          <div class="alert-box alert-navy" style="margin:0;">Donor phone numbers are never publicly exposed. Requests are routed securely.</div>
          <input type="text" class="input-box" readonly value="Blood Group: ${state.selectedBloodGroup}" />
          <input type="text" class="input-box" placeholder="Hospital / Blood Bank Name" />
          <button class="btn btn-emergency" onclick="closeModal(); showToast('Privacy-protected ${state.selectedBloodGroup} donor request sent!')">Send Request</button>
        </div>
      </div>
    </div>
  `;
}

function openApptModal(docId) {
  const doc = DOCTORS.find((d) => d.id === docId) || DOCTORS[0];
  document.getElementById('modal-root').innerHTML = `
    <div class="modal-backdrop" onclick="if(event.target===this) closeModal()">
      <div class="modal-box">
        <div class="modal-head">
          <strong>Request Appointment</strong>
          <button class="util-btn" onclick="closeModal()">✕</button>
        </div>
        <div class="modal-body">
          <div style="font-weight:800;">${doc.name}</div>
          <div style="font-size:12px; color:var(--text-muted);">${doc.chamber} • Fee: ₹${doc.fee}</div>
          <input type="text" class="input-box" placeholder="Patient Full Name" />
          <input type="tel" class="input-box" placeholder="Mobile Number" />
          <button class="btn btn-primary" onclick="closeModal(); showToast('Appointment request sent to ${doc.name}')">Confirm Request</button>
        </div>
      </div>
    </div>
  `;
}

// --------------------------------------------------------------------------
// Main Render & Event Wiring
// --------------------------------------------------------------------------
function render() {
  const activeEl = document.activeElement;
  const focusId = activeEl && activeEl.id ? activeEl.id : null;
  const selStart = activeEl && typeof activeEl.selectionStart === 'number' ? activeEl.selectionStart : null;
  const t = TRANSLATIONS[state.lang];
  document.getElementById('txt-lang-label').textContent = t.langLabel;
  document.getElementById('txt-app-name').textContent = t.appName;
  document.getElementById('txt-tagline').textContent = t.tagline;
  document.getElementById('btn-header-sos').textContent = t.sosBtn;
  document.getElementById('btn-portal-toggle').textContent =
    state.portalMode === 'citizen' ? t.staffPortal : t.citizenPortal;

  const fontSizes = { '-1': '14px', '0': '16px', '1': '18px', '2': '20px' };
  document.body.style.setProperty('--base-font', fontSizes[String(state.fontStep)] || '15px');
  document.getElementById('btn-font-dec').classList.toggle('active', state.fontStep < 0);
  document.getElementById('btn-font-reset').classList.toggle('active', state.fontStep === 0);
  document.getElementById('btn-font-inc').classList.toggle('active', state.fontStep > 0);
  document.getElementById('btn-portal-toggle').classList.toggle('staff-active', state.portalMode === 'staff');

  document.querySelectorAll('#desktop-nav .nav-tab').forEach((btn) => {
    const k = btn.dataset.view;
    if (t.nav && t.nav[k]) btn.textContent = t.nav[k];
  });
  document.querySelectorAll('#mobile-nav .mobile-nav-btn').forEach((btn) => {
    const k = btn.dataset.view;
    if (t.mobileNav && t.mobileNav[k]) btn.textContent = t.mobileNav[k];
  });

  document.querySelectorAll('[data-lang]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.lang === state.lang);
  });

  document.getElementById('desktop-nav').classList.toggle('hidden', state.portalMode === 'staff');
  document.getElementById('mobile-nav').classList.toggle('hidden', state.portalMode === 'staff');

  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === state.activeView);
  });

  const mainEl = document.getElementById('app-main');
  if (state.portalMode === 'staff') {
    mainEl.innerHTML = renderStaffDashboard();
    return;
  }

  switch (state.activeView) {
    case 'doctors':
      mainEl.innerHTML = renderDoctorsView();
      break;
    case 'hospitals':
      mainEl.innerHTML = renderHospitalsView();
      break;
    case 'diagnostics':
      mainEl.innerHTML = renderDiagnosticsView();
      break;
    case 'blood':
      mainEl.innerHTML = renderBloodView();
      break;
    case 'ambulance':
      mainEl.innerHTML = renderAmbulanceView();
      break;
    case 'firstAid':
      mainEl.innerHTML = renderFirstAidView();
      break;
    case 'camps':
      mainEl.innerHTML = renderCampsView();
      break;
    case 'schemes':
      mainEl.innerHTML = renderSchemesView();
      break;
    default:
      mainEl.innerHTML = renderHomeView();
  }
  if (focusId) {
    const nextEl = document.getElementById(focusId);
    if (nextEl) {
      nextEl.focus();
      if (selStart !== null && typeof nextEl.setSelectionRange === 'function') {
        nextEl.setSelectionRange(selStart, selStart);
      }
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const cornerSel = document.getElementById('corner-location-select');
  cornerSel.innerHTML = LOCATIONS.map((l) => `<option value="${l.name}">${l.name}</option>`).join('');
  cornerSel.addEventListener('change', (e) => {
    state.cornerLocation = e.target.value;
    state.selectedVillage = 'all';
    state.campVillageFilter = 'all';
    state.mapFocus = null;
    showToast(`Location set to ${state.cornerLocation}`);
    render();
  });

  document.querySelectorAll('[data-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.lang = btn.dataset.lang;
      render();
    });
  });

  document.getElementById('btn-font-dec').addEventListener('click', () => {
    state.fontStep = Math.max(-1, state.fontStep - 1);
    render();
  });
  document.getElementById('btn-font-reset').addEventListener('click', () => {
    state.fontStep = 0;
    render();
  });
  document.getElementById('btn-font-inc').addEventListener('click', () => {
    state.fontStep = Math.min(2, state.fontStep + 1);
    render();
  });

  document.getElementById('btn-portal-toggle').addEventListener('click', () => {
    if (state.portalMode === 'staff') {
      state.portalMode = 'citizen';
      render();
      return;
    }
    if (state.staffAuthenticated) {
      state.portalMode = 'staff';
      render();
    } else {
      openStaffGateModal();
    }
  });

  document.getElementById('btn-brand-home').addEventListener('click', () => setView('home'));
  document.getElementById('btn-header-sos').addEventListener('click', openEmergencyModal);

  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => setView(btn.dataset.view));
  });

  render();
});
