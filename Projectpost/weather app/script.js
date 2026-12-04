/* =========================================================
   WEATHER APP — script.js
   ---------------------------------------------------------
   Fixes vs. the old version:
   1. The fetch URL was broken (missing the API path)   → fixed.
   2. `img.src` typo in the default case                → now uses
      OpenWeatherMap's own icon endpoint for every condition.
   3. `document.querySelector('info-weather')` etc. were
      missing the "." so they returned null and crashed → fixed.
   4. `forecastBox` was used but never defined          → fixed.
   5. Wind speed was labelled "km/hr" but the API returns
      m/s                                               → converted (× 3.6).
   6. Fragile clone-animation code removed — clean CSS
      animations are used instead.
   New features:
   • 5-day forecast           • Feels-like temperature
   • City + country name      • Enter-key search
   • Loading spinner          • Shake animation on empty input
   • Friendly error messages (city not found / bad key / offline)
   ========================================================= */

// 1) Your OpenWeatherMap API key (keep this private!)
const API_KEY = 'f2afcd8339e482c7da236801d420dd0a';

const BASE_URL = 'https://api.openweathermap.org/data/2.5';
const ICON_URL = 'https://openweathermap.org/img/wn';

// ---------- Element references ----------
const container         = document.querySelector('.container');
const searchBtn         = document.querySelector('.search-box button');
const searchInput       = document.querySelector('.search-box input');
const weatherBox        = document.querySelector('.weather-box');
const weatherDetails    = document.querySelector('.weather-details');
const forecastBox       = document.querySelector('.forecast-box');
const forecastContainer = document.querySelector('.forecast-container');
const error404          = document.querySelector('.not-found');
const errorMessage      = document.querySelector('.error-message');
const cityNameEl        = document.querySelector('.city-name');
const weatherIcon       = document.querySelector('.weather-icon');
const temperatureEl     = document.querySelector('.temperature');
const descriptionEl     = document.querySelector('.description');
const humidityEl        = document.querySelector('.info-humidity span');
const windEl            = document.querySelector('.info-wind span');
const feelsEl           = document.querySelector('.info-feels span');

const COLLAPSED_HEIGHT = 120; // must match .container height in style.css

// ---------- UI helpers ----------
function expandContainer() {
  // scrollHeight = full content height even while the card is still small;
  // offsetHeight - clientHeight = the 2px top + bottom borders.
  const borders = container.offsetHeight - container.clientHeight;
  container.style.height = container.scrollHeight + borders + 'px';
}

function showWeather() {
  error404.classList.remove('active');
  weatherBox.classList.add('active');
  weatherDetails.classList.add('active');
  forecastBox.classList.add('active');
  expandContainer();
}

function showError(message) {
  weatherBox.classList.remove('active');
  weatherDetails.classList.remove('active');
  forecastBox.classList.remove('active');
  errorMessage.textContent = message;
  error404.classList.add('active');
  expandContainer();
}

function setLoading(isLoading) {
  searchBtn.className = isLoading ? 'bx bx-loader-alt bx-spin' : 'bx bx-search';
  searchBtn.disabled = isLoading;
}

// ---------- 5-day forecast ----------
// The /forecast endpoint returns 40 readings, one every 3 hours.
// We group them by calendar day and take the min/max temperature,
// using the reading closest to 1 PM for the icon.
function buildForecast(list) {
  const days = new Map();

  list.forEach((entry) => {
    const date = new Date(entry.dt * 1000);
    const key = date.toDateString();
    if (!days.has(key)) days.set(key, { date, entries: [] });
    days.get(key).entries.push(entry);
  });

  return Array.from(days.values())
    .slice(0, 5)
    .map(({ date, entries }) => {
      const temps = entries.map((e) => e.main.temp);

      let iconEntry = entries[0];
      let bestDiff = Infinity;
      entries.forEach((e) => {
        const diff = Math.abs(new Date(e.dt * 1000).getHours() - 13);
        if (diff < bestDiff) {
          bestDiff = diff;
          iconEntry = e;
        }
      });

      const isToday = date.toDateString() === new Date().toDateString();

      return {
        weekday: isToday ? 'Today' : date.toLocaleDateString('en-US', { weekday: 'short' }),
        dateText: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        icon: iconEntry.weather[0].icon,
        min: Math.round(Math.min(...temps)),
        max: Math.round(Math.max(...temps)),
      };
    });
}

function renderForecast(days) {
  forecastContainer.innerHTML = days
    .map(
      (d) => `
        <div class="forecast-card">
          <p class="f-day">${d.weekday}</p>
          <p class="f-date">${d.dateText}</p>
          <img src="${ICON_URL}/${d.icon}@2x.png" alt="Forecast icon">
          <p class="f-temp">${d.max}°<span> / ${d.min}°</span></p>
        </div>`
    )
    .join('');
}

// ---------- Main function ----------
async function getWeather(city) {
  if (!city) {
    searchInput.classList.add('shake');
    searchInput.placeholder = 'Please enter a city name';
    return;
  }

  setLoading(true);

  try {
    // --- current weather ---
    const currentRes = await fetch(
      `${BASE_URL}/weather?q=${encodeURIComponent(city)}&units=metric&appid=${API_KEY}`
    );
    const current = await currentRes.json();

    if (String(current.cod) === '404') {
      showError(`Couldn't find "${city}". Check the spelling and try again.`);
      return;
    }
    if (String(current.cod) !== '200') {
      // e.g. 401 = wrong / not-yet-activated API key, 429 = call limit reached
      showError(current.message || 'Something went wrong. Please try again.');
      return;
    }

    // --- 5-day forecast ---
    const forecastRes = await fetch(
      `${BASE_URL}/forecast?q=${encodeURIComponent(city)}&units=metric&appid=${API_KEY}`
    );
    const forecast = await forecastRes.json();

    // --- fill in the current-weather card ---
    cityNameEl.textContent = `${current.name}, ${current.sys.country}`;
    weatherIcon.src = `${ICON_URL}/${current.weather[0].icon}@4x.png`;
    temperatureEl.innerHTML = `${Math.round(current.main.temp)}<span>°C</span>`;
    descriptionEl.textContent = current.weather[0].description;
    humidityEl.textContent = `${current.main.humidity}%`;
    windEl.textContent = `${(current.wind.speed * 3.6).toFixed(1)} Km/h`;
    feelsEl.textContent = `${Math.round(current.main.feels_like)}°C`;

    // --- fill in the forecast ---
    if (forecast && forecast.list) {
      renderForecast(buildForecast(forecast.list));
    } else {
      forecastContainer.innerHTML = '<p class="f-error">Forecast unavailable right now.</p>';
    }

    showWeather();
  } catch (err) {
    showError('Network error. Check your internet connection and try again.');
  } finally {
    setLoading(false);
  }
}

// ---------- Events ----------
searchBtn.addEventListener('click', () => getWeather(searchInput.value.trim()));

searchInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') getWeather(searchInput.value.trim());
});

searchInput.addEventListener('input', () => {
  searchInput.placeholder = 'Enter your location';
});

searchInput.addEventListener('animationend', () => {
  searchInput.classList.remove('shake');
});