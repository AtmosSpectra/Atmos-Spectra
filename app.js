const API_BASE = "https://api.open-meteo.com/v1/forecast";
const GEO_API = "https://geocoding-api.open-meteo.com/v1/search";

let weatherData = null;
let selectedDay = 0; // 0 = today

/* SAFE DOM HELPER */
function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

/* WEATHER ICONS */
function weatherIcon(code, isDay = true) {
  if ([95, 96, 99].includes(code)) return "⛈️";
  if ([71, 73, 75, 77, 85, 86].includes(code)) return "❄️";
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return "🌧️";
  if ([45, 48].includes(code)) return "🌫️";
  if ([2, 3].includes(code)) return "☁️";
  if (code === 1) return isDay ? "🌤️" : "☁️";
  if (code === 0) return isDay ? "☀️" : "🌙";
  return "☁️";
}

function weatherText(code) {
  const map = {
    0: "Clear",
    1: "Sunny intervals",
    2: "Cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Fog",
    51: "Drizzle",
    53: "Drizzle",
    55: "Drizzle",
    61: "Light rain",
    63: "Rain",
    65: "Heavy rain",
    71: "Snow",
    73: "Snow",
    75: "Heavy snow",
    80: "Light showers",
    81: "Showers",
    82: "Heavy showers",
    95: "Thunderstorm"
  };
  return map[code] || "Unknown";
}

/* FETCH WEATHER DATA */
async function fetchWeather(lat, lon) {
  try {
    const url = `${API_BASE}?latitude=${lat}&longitude=${lon}&timezone=auto&current_weather=true&hourly=temperature_2m,apparent_temperature,weathercode,precipitation_probability,relativehumidity_2m,visibility,windspeed_10m&daily=weathercode,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("Weather fetch failed");
    weatherData = await res.json();
    renderAll();
    fetchUKWarnings();
  } catch (err) {
    console.error("Error fetching weather:", err);
    alert("Failed to load weather data. Check your connection.");
  }
}

/* RENDER NEXT HOUR — FIXED */
function renderNextHour() {
  if (!weatherData) return;

  const now = new Date();
  const hourly = weatherData.hourly;

  // find the next *upcoming* hour index
  const nextIndex = hourly.time.findIndex(t => new Date(t) > now);
  if (nextIndex === -1) return;

  const nextTemp = Math.round(hourly.temperature_2m[nextIndex]);
  const nextFeels = Math.round(hourly.apparent_temperature[nextIndex]);
  const nextCode = hourly.weathercode[nextIndex];
  const nextRain = hourly.precipitation_probability[nextIndex];
  const nextWind = hourly.windspeed_10m[nextIndex];

  setText("currentTemp", `${nextTemp}°C`);
  setText("currentCondition", weatherText(nextCode));
  setText("feelsLike", `${nextFeels}°`);
  setText("rainChance", `${nextRain}%`);
  setText("windGust", nextWind ? `${Math.round(nextWind)} mph` : "-- mph");
}

/* RENDER 7-DAY FORECAST */
function renderDaily() {
  const dailyEl = document.getElementById("dailyForecast");
  if (!dailyEl) return;

  dailyEl.innerHTML = "";

  weatherData.daily.time.forEach((date, i) => {
    const code = weatherData.daily.weathercode[i];
    const div = document.createElement("div");
    div.className = "day-card";
    if (i === selectedDay) div.classList.add("active");

    div.innerHTML = `
      <div>${i === 0 ? "Today" : new Date(date).toLocaleDateString("en-GB", { weekday: "short" })}</div>
      <div class="icon">${weatherIcon(code)}</div>
      <div>${weatherText(code)}</div>
      <div>${Math.round(weatherData.daily.temperature_2m_max[i])}° / ${Math.round(weatherData.daily.temperature_2m_min[i])}°</div>
    `;

    div.onclick = () => {
      selectedDay = i;
      renderHourly();
      renderExtras();
      renderDaily();
    };

    dailyEl.appendChild(div);
  });
}

/* RENDER HOURLY FORECAST */
function renderHourly() {
  const hourlyEl = document.getElementById("hourlyForecast");
  if (!hourlyEl) return;

  hourlyEl.innerHTML = "";

  const now = new Date();
  const currentHour = now.getHours();

  weatherData.hourly.time.forEach((timeStr, i) => {
    const time = new Date(timeStr);
    const dayIndex = Math.floor((time - new Date(weatherData.daily.time[0])) / 86400000);

    if (dayIndex !== selectedDay) return;
    if (selectedDay === 0 && time.getHours() < currentHour) return;

    const isDay = time.getHours() >= 6 && time.getHours() <= 18;

    const div = document.createElement("div");
    div.className = "hour-card";

    div.innerHTML = `
      <div>${time.getHours()}:00</div>
      <div class="icon">${weatherIcon(weatherData.hourly.weathercode[i], isDay)}</div>
      <div>${weatherText(weatherData.hourly.weathercode[i])}</div>
      <div>${Math.round(weatherData.hourly.temperature_2m[i])}°</div>
      <div>${weatherData.hourly.precipitation_probability[i]}%</div>
    `;

    hourlyEl.appendChild(div);
  });
}

/* RENDER TODAY DETAILS */
function renderExtras() {
  const now = new Date();
  const hour = now.getHours();
  const dayIndex = selectedDay;

  const uv = weatherData.daily.uv_index_max[dayIndex];
  setText("uv", hour < 6 || hour > 18 ? "None" : uv <= 2 ? "Low" : uv <= 5 ? "Moderate" : "High");

  setText(
    "sunTimes",
    `${weatherData.daily.sunrise[dayIndex].slice(11, 16)} / ${weatherData.daily.sunset[dayIndex].slice(11, 16)}`
  );

  const humidity = [];
  const visibility = [];

  weatherData.hourly.time.forEach((t, i) => {
    const d = Math.floor((new Date(t) - new Date(weatherData.daily.time[0])) / 86400000);
    if (d === dayIndex) {
      humidity.push(weatherData.hourly.relativehumidity_2m[i]);
      visibility.push(weatherData.hourly.visibility[i] / 1000);
    }
  });

  setText("humidity", humidity.length ? `${Math.max(...humidity)}% / ${Math.min(...humidity)}%` : "—");
  setText(
    "visibility",
    visibility.length ? `${Math.max(...visibility).toFixed(0)} km / ${Math.min(...visibility).toFixed(0)} km` : "—"
  );
}

/* RENDER EVERYTHING */
function renderAll() {
  renderNextHour();
  renderDaily();
  renderHourly();
  renderExtras();
}

/* --- WARNINGS (UNCHANGED) --- */
let map, warningLayer;
let firstWarning = null;

/* STATIC TEST WARNINGS */
function fetchUKWarnings() {
  const warnings = [
    {
      level: "Yellow",
      type: "Rain",
      areas: ["Dorset", "Hampshire"],
      start: "2026-02-05 06:00",
      end: "2026-02-05 21:00",
      details: "Expect heavy rain in these areas.",
      coordinates: [
        [50.5, -2.0],
        [50.5, -1.0],
        [51.5, -1.0],
        [51.5, -2.0]
      ]
    }
  ];

  if (!map) {
    map = L.map("warningMap").setView([52.5, -1.5], 6);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png").addTo(map);
  }

  if (warningLayer) warningLayer.clearLayers();
  warningLayer = L.layerGroup().addTo(map);

  warnings.forEach(w => {
    const poly = L.polygon(w.coordinates, {
      color: "yellow",
      fillColor: "yellow",
      fillOpacity: 0.4
    }).addTo(warningLayer);

    poly.bindPopup(`
      <strong>${w.level} ${w.type} Warning</strong><br>
      Areas: ${w.areas.join(", ")}<br>
      From: ${w.start}<br>
      Until: ${w.end}<br>
      ${w.details}
    `);
  });

  map.fitBounds(warnings[0].coordinates);
}

/* --- SEARCH --- */
const searchInput = document.getElementById("locationInput");
const suggestionsEl = document.createElement("ul");
searchInput.insertAdjacentElement("afterend", suggestionsEl);

const lastLocation = JSON.parse(localStorage.getItem("lastLocation"));
if (lastLocation) {
  searchInput.value = lastLocation.name;
  fetchWeather(lastLocation.latitude, lastLocation.longitude);
}

searchInput.addEventListener("input", async () => {
  const q = searchInput.value.trim();
  if (!q) return;

  const res = await fetch(`${GEO_API}?name=${encodeURIComponent(q)}&count=5`);
  const data = await res.json();
  suggestionsEl.innerHTML = "";

  data.results?.forEach(loc => {
    const li = document.createElement("li");
    li.textContent = `${loc.name}, ${loc.country}`;
    li.onclick = () => fetchWeather(loc.latitude, loc.longitude);
    suggestionsEl.appendChild(li);
  });
});

// Default London
if (!lastLocation) fetchWeather(51.5072, -0.1276);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js')
    .then(() => console.log('Service Worker registered'))
    .catch(err => console.error('SW registration failed:', err));
}
