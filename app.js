// EcoTrack Real-time Application Logic
document.addEventListener("DOMContentLoaded", () => {
  initTelemetryChart();
  initWebSocket();
  loadInitialData();
  setupEventListeners();
});

let telemetryChart = null;
let ws = null;
let currentFacilityId = "fac-hq-01";
const maxChartPoints = 25;

// Initialize Chart.js Time-Series Graph
function initTelemetryChart() {
  const ctx = document.getElementById("telemetryChartCanvas").getContext("2d");
  
  const gradientPower = ctx.createLinearGradient(0, 0, 0, 250);
  gradientPower.addColorStop(0, "rgba(16, 185, 129, 0.4)");
  gradientPower.addColorStop(1, "rgba(16, 185, 129, 0.0)");

  const gradientCO2 = ctx.createLinearGradient(0, 0, 0, 250);
  gradientCO2.addColorStop(0, "rgba(6, 182, 212, 0.4)");
  gradientCO2.addColorStop(1, "rgba(6, 182, 212, 0.0)");

  telemetryChart = new Chart(ctx, {
    type: "line",
    data: {
      labels: [],
      datasets: [
        {
          label: "Active Power (kW)",
          data: [],
          borderColor: "#10b981",
          backgroundColor: gradientPower,
          borderWidth: 2.5,
          tension: 0.35,
          fill: true,
          pointRadius: 3,
          pointBackgroundColor: "#10b981",
          yAxisID: "yPower"
        },
        {
          label: "Ambient CO2 (ppm)",
          data: [],
          borderColor: "#06b6d4",
          backgroundColor: gradientCO2,
          borderWidth: 2,
          borderDash: [4, 4],
          tension: 0.35,
          fill: false,
          pointRadius: 2,
          pointBackgroundColor: "#06b6d4",
          yAxisID: "yCO2"
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: {
        mode: "index",
        intersect: false
      },
      plugins: {
        legend: {
          labels: {
            color: "#9ca3af",
            font: { family: "Inter", size: 12 }
          }
        },
        tooltip: {
          backgroundColor: "rgba(15, 23, 42, 0.9)",
          titleFont: { family: "Outfit", size: 13 },
          bodyFont: { family: "Inter", size: 12 },
          borderColor: "rgba(255,255,255,0.1)",
          borderWidth: 1
        }
      },
      scales: {
        x: {
          grid: { color: "rgba(255, 255, 255, 0.04)" },
          ticks: { color: "#6b7280", font: { size: 10 } }
        },
        yPower: {
          type: "linear",
          position: "left",
          title: { display: true, text: "Power (kW)", color: "#10b981" },
          grid: { color: "rgba(255, 255, 255, 0.04)" },
          ticks: { color: "#9ca3af" }
        },
        yCO2: {
          type: "linear",
          position: "right",
          title: { display: true, text: "CO2 (ppm)", color: "#06b6d4" },
          grid: { drawOnChartArea: false },
          ticks: { color: "#9ca3af" }
        }
      }
    }
  });
}

// WebSocket Connection to Real-Time Stream
function initWebSocket() {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  const wsUrl = `${protocol}//${window.location.host}/ws/telemetry`;

  ws = new WebSocket(wsUrl);

  ws.onopen = () => {
    console.log("Connected to EcoTrack Telemetry WebSocket.");
    document.getElementById("wsStatusText").innerText = "LIVE STREAM ACTIVE";
    document.getElementById("wsStatusDot").style.backgroundColor = "#10b981";
  };

  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      if (data.type === "telemetry_update") {
        handleIncomingTelemetry(data);
      }
    } catch (e) {
      console.error("Error parsing WebSocket message", e);
    }
  };

  ws.onclose = () => {
    document.getElementById("wsStatusText").innerText = "RECONNECTING...";
    document.getElementById("wsStatusDot").style.backgroundColor = "#f59e0b";
    setTimeout(initWebSocket, 3000);
  };
}

// Handle Real-Time Telemetry Payload
function handleIncomingTelemetry(payload) {
  const { device_id, facility_id, metrics, timestamp } = payload;
  
  if (facility_id !== currentFacilityId) return;

  const timeStr = new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  // Update chart
  if (metrics.power_kw !== undefined || metrics.co2_ppm !== undefined) {
    if (telemetryChart.data.labels.length >= maxChartPoints) {
      telemetryChart.data.labels.shift();
      telemetryChart.data.datasets[0].data.shift();
      telemetryChart.data.datasets[1].data.shift();
    }
    telemetryChart.data.labels.push(timeStr);
    telemetryChart.data.datasets[0].data.push(metrics.power_kw ?? null);
    telemetryChart.data.datasets[1].data.push(metrics.co2_ppm ?? null);
    telemetryChart.update("none");
  }

  // Update live card counters if device matches
  if (metrics.power_kw !== undefined) {
    const powerElem = document.getElementById("valPowerKw");
    if (powerElem) powerElem.innerText = metrics.power_kw.toFixed(1);
  }
  if (metrics.co2_ppm !== undefined) {
    const co2Elem = document.getElementById("valCo2Ppm");
    if (co2Elem) co2Elem.innerText = metrics.co2_ppm.toFixed(0);
  }
  if (metrics.water_lpm !== undefined) {
    const waterElem = document.getElementById("valWaterLpm");
    if (waterElem) waterElem.innerText = metrics.water_lpm.toFixed(1);
  }
}

// Load Initial API Data
async function loadInitialData() {
  await fetchFacilities();
  await fetchScoring(currentFacilityId);
  await fetchAlerts();
}

async function fetchFacilities() {
  try {
    const res = await fetch("/api/v1/facilities");
    const data = await res.json();
    
    const container = document.getElementById("facilitiesList");
    if (!container) return;
    
    container.innerHTML = "";
    
    let grandTotalKw = 0;
    let grandTotalSolar = 0;

    data.forEach(fac => {
      grandTotalKw += fac.total_power_kw;
      grandTotalSolar += fac.solar_power_kw;

      const div = document.createElement("div");
      div.className = `facility-row ${fac.id === currentFacilityId ? 'selected-fac' : ''}`;
      div.onclick = () => selectFacility(fac.id);
      
      div.innerHTML = `
        <div class="fac-info">
          <h4>${fac.name}</h4>
          <p>📍 ${fac.location} • ${fac.facility_type} (${fac.area_sqm.toLocaleString()} m²)</p>
        </div>
        <div class="fac-stats">
          <div class="stat-item">
            <div class="val" style="color: ${fac.solar_power_kw > 0 ? '#10b981' : '#f3f4f6'};">${fac.total_power_kw > 0 ? fac.total_power_kw + ' kW' : fac.solar_power_kw + ' kW (Solar)'}</div>
            <div class="lbl">${fac.active_devices_count} IoT Devices</div>
          </div>
          <div class="stat-item">
            <div class="val" style="color: #10b981;">${fac.latest_grade}</div>
            <div class="lbl">${fac.latest_score.toFixed(0)} Score</div>
          </div>
        </div>
      `;
      container.appendChild(div);
    });

    // Update Header Metric Cards
    document.getElementById("valTotalPower").innerText = grandTotalKw.toFixed(1);
    document.getElementById("valSolarPower").innerText = grandTotalSolar.toFixed(1);

  } catch (e) {
    console.error("Error fetching facilities", e);
  }
}

async function fetchScoring(facId) {
  try {
    const res = await fetch(`/api/v1/scoring/${facId}`);
    const data = await res.json();

    if (data.error) return;

    // Update overall score panel
    document.getElementById("valScoreGrade").innerText = data.grade;
    document.getElementById("valScoreNum").innerText = `${data.overall_score} / 100`;

    // Progress Bars
    document.getElementById("fillEnergy").style.width = `${data.sub_scores.energy_efficiency}%`;
    document.getElementById("valScoreEnergy").innerText = `${data.sub_scores.energy_efficiency}%`;

    document.getElementById("fillCarbon").style.width = `${data.sub_scores.carbon_intensity}%`;
    document.getElementById("valScoreCarbon").innerText = `${data.sub_scores.carbon_intensity}%`;

    document.getElementById("fillWater").style.width = `${data.sub_scores.water_conservation}%`;
    document.getElementById("valScoreWater").innerText = `${data.sub_scores.water_conservation}%`;

    // Populate Recommendations
    const recContainer = document.getElementById("recommendationsList");
    recContainer.innerHTML = "";

    data.recommendations.forEach(rec => {
      const card = document.createElement("div");
      card.className = "recommendation-card";
      card.innerHTML = `
        <div class="rec-title">
          <span>⚡ ${rec.action}</span>
          <span style="font-size:0.7rem; background:rgba(245,158,11,0.2); padding:2px 6px; border-radius:4px;">${rec.priority}</span>
        </div>
        <div class="rec-detail">${rec.detail}</div>
      `;
      recContainer.appendChild(card);
    });

  } catch (e) {
    console.error("Error fetching scoring analysis", e);
  }
}

async function fetchAlerts() {
  try {
    const res = await fetch("/api/v1/alerts");
    const data = await res.json();

    const container = document.getElementById("alertsList");
    container.innerHTML = "";

    data.forEach(a => {
      const div = document.createElement("div");
      div.className = "alert-item";
      const sevClass = a.severity === 'critical' ? 'badge-critical' : (a.severity === 'warning' ? 'badge-warning' : 'badge-info');
      div.innerHTML = `
        <span class="${sevClass}">[${a.severity.toUpperCase()}]</span>
        <span style="color:#e5e7eb; font-weight:500;">${a.title}:</span>
        <span style="color:#9ca3af;">${a.message}</span>
      `;
      container.appendChild(div);
    });
  } catch (e) {
    console.error("Error loading alerts", e);
  }
}

function selectFacility(facId) {
  currentFacilityId = facId;
  telemetryChart.data.labels = [];
  telemetryChart.data.datasets[0].data = [];
  telemetryChart.data.datasets[1].data = [];
  telemetryChart.update();
  
  fetchFacilities();
  fetchScoring(facId);
}

function setupEventListeners() {
  // Manual Telemetry Simulator Form
  const simForm = document.getElementById("telemetrySimForm");
  if (simForm) {
    simForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const devId = document.getElementById("simDeviceId").value;
      const powerKw = parseFloat(document.getElementById("simPowerKw").value);
      const co2Ppm = parseFloat(document.getElementById("simCo2Ppm").value);

      try {
        await fetch("/api/v1/simulate/telemetry", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            device_id: devId,
            facility_id: currentFacilityId,
            metrics: { power_kw: powerKw, co2_ppm: co2Ppm }
          })
        });
        alert(`Telemetry Injected for ${devId}!`);
      } catch (err) {
        alert("Failed to inject telemetry: " + err);
      }
    });
  }

  // Carbon Offset Calculator Slider
  const slider = document.getElementById("solarOffsetSlider");
  if (slider) {
    slider.addEventListener("input", (e) => {
      const val = parseInt(e.target.value);
      document.getElementById("solarOffsetVal").innerText = `${val}% Solar Offset`;
      const co2Saved = (val * 14.5).toFixed(1);
      document.getElementById("solarCo2Saved").innerText = `~${co2Saved} tons CO2e avoided/yr`;
    });
  }
}
