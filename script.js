"use strict";

const CACHE_DURATION = 30 * 60 * 1000;
const CACHE_PREFIX = "weather-forecast:";
const RECENT_CITIES_KEY = "weather-recent-cities";
const MAX_RECENT_CITIES = 5;
const UNIT_KEY = "weather-temperature-unit";
let temperatureUnit = "celsius";
try {
  if (localStorage.getItem(UNIT_KEY) === "fahrenheit") temperatureUnit = "fahrenheit";
} catch {
  // اگر مرورگر ذخیره‌سازی را بسته باشد، سلسیوس پیش‌فرض می‌ماند.
}

//از این مپ برای نگاشت هر label به یک کد استفاده میکنیم 
const WEATHER_CODES = new Map([
  [0, { label: "صاف", symbol: "☀️" }],
  [1, { label: "کمی ابری", symbol: "🌤️" }],
  [2, { label: "کمی ابری", symbol: "⛅" }],
  [3, { label: "ابری", symbol: "☁️" }],
  [45, { label: "مه", symbol: "🌫️" }],
  [48, { label: "مه", symbol: "🌫️" }],
  [51, { label: "نم‌نم باران", symbol: "🌦️" }],
  [53, { label: "نم‌نم باران", symbol: "🌦️" }],
  [55, { label: "نم‌نم باران", symbol: "🌧️" }],
  [56, { label: "نم‌نم باران", symbol: "🌧️" }],
  [57, { label: "نم‌نم باران", symbol: "🌧️" }],
  [61, { label: "باران", symbol: "🌧️" }],
  [63, { label: "باران", symbol: "🌧️" }],
  [65, { label: "باران", symbol: "🌧️" }],
  [66, { label: "باران", symbol: "🌧️" }],
  [67, { label: "باران", symbol: "🌧️" }],
  [71, { label: "برف", symbol: "🌨️" }],
  [73, { label: "برف", symbol: "🌨️" }],
  [75, { label: "برف", symbol: "❄️" }],
  [77, { label: "برف", symbol: "❄️" }],
  [80, { label: "رگبار باران", symbol: "🌦️" }],
  [81, { label: "رگبار باران", symbol: "🌧️" }],
  [82, { label: "رگبار باران", symbol: "🌧️" }],
  [85, { label: "رگبار برف", symbol: "🌨️" }],
  [86, { label: "رگبار برف", symbol: "🌨️" }],
  [95, { label: "رعد و برق", symbol: "⛈️" }],
  [96, { label: "رعد و برق", symbol: "⛈️" }],
  [99, { label: "رعد و برق", symbol: "⛈️" }],
]);

const elements = {
  form: document.querySelector("#search-form"),
  input: document.querySelector("#city-input"),
  searchButton: document.querySelector("#search-button"),
  message: document.querySelector("#search-message"),
  results: document.querySelector("#city-results"),
  recentSection: document.querySelector("#recent-cities"),
  recentList: document.querySelector("#recent-list"),
  weatherContent: document.querySelector("#weather-content"),
  currentCard: document.querySelector("#current-card"),
  cityName: document.querySelector("#city-name"),
  locationDetail: document.querySelector("#location-detail"),
  currentSymbol: document.querySelector("#current-symbol"),
  currentTemperature: document.querySelector("#current-temperature"),
  apparentTemperature: document.querySelector("#apparent-temperature"),
  currentCondition: document.querySelector("#current-condition"),
  currentHumidity: document.querySelector("#current-humidity"),
  currentWind: document.querySelector("#current-wind"),
  dataNote: document.querySelector("#data-note"),
  forecastGrid: document.querySelector("#forecast-grid"),
  unitToggle: document.querySelector("#unit-toggle"),
};

let activeRequest = 0;
let displayedCity = null;
let displayedWeather = null;
let displayedNote = "";

//این تابع برای نمایش یک پیام به کاربر استفاده میشود، پیامی مثل ارور
function showMessage(message, kind = "info") {
  elements.message.textContent = message;
  elements.message.dataset.kind = kind;
}

//وقتی که در حال لودینگ باشد عملگر سرچ را غیرفعال میکنیم
function setLoading(isLoading, message) {
  elements.searchButton.disabled = isLoading;
  elements.input.setAttribute("aria-busy", String(isLoading));
  for (const button of elements.recentList.querySelectorAll("button")) {
    button.disabled = isLoading;
  }
  if (message !== undefined) showMessage(message);
}

//اگر کشوری ناموجود باشد نام آن را حذف میکنیم از بین نتایج
function formatLocation(parts) {
  return parts.filter((part) => typeof part === "string" && part.trim()).join("، ");
}

// اگر پاسخ هر چیزی به جز 200 باشد آن را با پیام خطای زیر برمیگردانیم
async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`درخواست با کد ${response.status} ناموفق بود.`);
  }
  return response.json();
}

// اگر چند شهر هم نام داشته باشیم نام کشورش بعلاوه نام استان آن را کنار اسم شهر append میکنیم
function renderCityResults(cities) {
  elements.results.replaceChildren();

  // اگر نام و تقسیمات اداری یکسان‌اند، مختصات دو نتیجه را متمایز می‌کند.
  const locations = cities.map((city) =>
    formatLocation([...new Set([city.admin3, city.admin2, city.admin1, city.country])]),
  );
  const coordinateFormat = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 4 });

  cities.forEach((city, index) => {
    const button = document.createElement("button");
    const name = document.createElement("span");
    const detail = document.createElement("span");

    button.type = "button";
    button.className = "city-option";
    name.className = "city-option-name";
    detail.className = "city-option-detail";
    name.textContent = city.name;
    detail.textContent = locations[index];
    if (cities.some((other, otherIndex) =>
      otherIndex !== index && other.name === city.name && locations[otherIndex] === locations[index],
    )) {
      detail.append(` • عرض ${coordinateFormat.format(city.latitude)}، طول ${coordinateFormat.format(city.longitude)}`);
    }
    button.append(name, detail);
    button.addEventListener("click", () => loadWeather(city));
    elements.results.append(button);
  });
}

// مختصات شهر هم کلید کش‌اند و هم شناسه‌ای یکتا برای انتخاب دوبارهٔ همان شهر.
function getCityKey(city) {
  return `${Number(city.latitude).toFixed(4)},${Number(city.longitude).toFixed(4)}`;
}

// کش خراب یا در دسترس نبودن localStorage نباید امکان دریافت زندهٔ هوا را بگیرد.
function readCache(city) {
  try {
    const saved = localStorage.getItem(`${CACHE_PREFIX}${getCityKey(city)}`);
    return saved ? JSON.parse(saved) : null;
  } catch {
    return null;
  }
}

// فقط پاسخ هوا و زمان دریافتش ذخیره می‌شوند تا سن داده پس از بارگذاری هم دقیق بماند.
function writeCache(city, weather, fetchedAt) {
  try {
    localStorage.setItem(`${CACHE_PREFIX}${getCityKey(city)}`, JSON.stringify({ weather, fetchedAt }));
  } catch {
    // اگر فضای ذخیره‌سازی در دسترس نباشد، همین پاسخ در صفحه نمایش داده می‌شود.
  }
}

// سن کش به دقیقه گرد می‌شود تا منبع و تازگی داده برای کاربر روشن بماند.
function getCacheNote(fetchedAt) {
  const ageInMinutes = Math.max(0, Math.floor((Date.now() - fetchedAt) / 60000));
  return `از حافظهٔ موقت، دریافت‌شده ${new Intl.NumberFormat("fa-IR").format(ageInMinutes)} دقیقه پیش`;
}

// اگر شبکه به خطا بخورد فقط اجازهٔ استفاده از کش همان مختصات را می‌دهد تا شهرها با هم قاطی نشوند.
function getWeatherFallback(city) {
  const saved = readCache(city);
  if (!saved) return null;
  return { weather: saved.weather, note: "دادهٔ قدیمی" };
}

// تاریخ ISO بدون شیفت منطقهٔ زمانی محلی به روز هفتهٔ فارسی تبدیل می‌شود.
function getWeekday(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);
  const localDate = new Date(year, month - 1, day, 12);
  return new Intl.DateTimeFormat("fa-IR", { weekday: "long" }).format(localDate);
}

// دمای صفر و مقادیر منفی معتبر می‌مانند و هیچ‌کدام به حالت خالی تبدیل نمی‌شوند.
function formatTemperature(value) {
  if (!Number.isFinite(value)) return "—";
  const useFahrenheit = temperatureUnit === "fahrenheit";
  const converted = useFahrenheit ? value * 9 / 5 + 32 : value;
  const temperature = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 0 }).format(converted);
  return `${temperature}°${useFahrenheit ? "F" : "C"}`;
}

// رشته‌های مقدار فقط از متن داده ساخته می‌شوند تا در چیدمان راست‌به‌چپ جابه‌جا نشوند.
function getWeatherInfo(code) {
  return WEATHER_CODES.get(Number(code)) ?? { label: "نامشخص", symbol: "🌡️" };
}

// هر کارت پیش‌بینی فیلدهای روزانه را از اندیس یکسان آرایه‌های Open-Meteo می‌خواند.
function createForecastCard(daily, index) {
  const card = document.createElement("article");
  const day = document.createElement("h3");
  const icon = document.createElement("span");
  const condition = document.createElement("p");
  const temperatures = document.createElement("p");
  const high = document.createElement("span");
  const low = document.createElement("span");
  const rain = document.createElement("p");
  const info = getWeatherInfo(daily.weather_code[index]);
  const isToday = index === 0;

  card.className = "forecast-card";
  day.className = "forecast-day";
  icon.className = "weather-symbol forecast-symbol";
  condition.className = "forecast-condition";
  temperatures.className = "forecast-temperatures";
  high.dir = "ltr";
  low.dir = "ltr";
  low.className = "forecast-low";
  rain.className = "forecast-rain";
  day.textContent = isToday ? "امروز" : getWeekday(daily.time[index]);
  icon.textContent = info.symbol;
  icon.setAttribute("aria-hidden", "true");
  condition.textContent = info.label;
  high.textContent = formatTemperature(daily.temperature_2m_max[index]);
  low.textContent = formatTemperature(daily.temperature_2m_min[index]);
  high.setAttribute("aria-label", `بیشینه ${high.textContent}`);
  low.setAttribute("aria-label", `کمینه ${low.textContent}`);
  temperatures.append(high, low);
  const rainChance = daily.precipitation_probability_max[index];
  rain.textContent = Number.isFinite(rainChance)
    ? `بارش ${new Intl.NumberFormat("fa-IR").format(rainChance)}٪`
    : "بارش —";
  card.append(day, icon, condition, temperatures, rain);
  return card;
}

// اطلاعات روزانه در کارت‌های یکسان می‌آیند تا مقایسهٔ دمای شب و روز آسان بماند.
function renderForecast(daily) {
  elements.forecastGrid.replaceChildren();
  const daysToShow = Math.min(7, daily.time?.length ?? 0);

  for (let index = 0; index < daysToShow; index += 1) {
    elements.forecastGrid.append(createForecastCard(daily, index));
  }
}

// کارت اصلی و پیش‌بینی با هم از پاسخ یک شهر پر می‌شوند.
function renderWeather(city, weather, note = "") {
  const current = weather.current;
  const isNight = Number(current.is_day) === 0;
  const timeOfDay = isNight ? "night" : "day";
  document.body.dataset.time = timeOfDay;
  const temperature = current.temperature_2m;
  // رنگ‌ها بر اساس سلسیوس تعیین می‌شوند تا تغییر واحد ظاهر صفحه را عوض نکند.
  let temperatureTone = "mild";
  if (Number.isFinite(temperature)) {
    if (temperature < 10) temperatureTone = "cold";
    if (temperature >= 25) temperatureTone = "warm";
  }
  document.body.dataset.temperature = temperatureTone;

  const windUnit = weather.current_units?.wind_speed_10m ?? "km/h";
  const info = getWeatherInfo(current.weather_code);

  elements.cityName.textContent = city.name;
  elements.locationDetail.textContent = formatLocation([city.admin1, city.country]);
  elements.currentSymbol.textContent = info.symbol;
  elements.currentTemperature.textContent = formatTemperature(current.temperature_2m);
  elements.apparentTemperature.textContent = formatTemperature(current.apparent_temperature);
  elements.unitToggle.setAttribute("aria-pressed", String(temperatureUnit === "fahrenheit"));
  if (isNight && current.weather_code === 0) {
    elements.currentSymbol.textContent = "🌙";
  }
  elements.currentCondition.textContent = info.label;
  elements.currentHumidity.textContent = `${new Intl.NumberFormat("fa-IR").format(current.relative_humidity_2m)}٪`;
  elements.currentWind.textContent = `${new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 }).format(current.wind_speed_10m)} ${windUnit}`;
  elements.currentCard.dataset.time = timeOfDay;
  elements.dataNote.hidden = !note;
  elements.dataNote.textContent = note;
  renderForecast(weather.daily);
  elements.weatherContent.hidden = false;
  displayedCity = city;
  displayedWeather = weather;
  displayedNote = note;
}

// پنج شهر اخیر در صورت موجود بودن با مختصات ذخیره می‌شوند تا جست‌وجوی دوباره لازم نباشد.
function readRecentCities() {
  try {
    const cities = JSON.parse(localStorage.getItem(RECENT_CITIES_KEY) ?? "[]");
    return Array.isArray(cities) ? cities.filter((city) => city && Number.isFinite(Number(city.latitude)) && Number.isFinite(Number(city.longitude))) : [];
  } catch {
    return [];
  }
}

// شهر بازشده را به ابتدای فهرست می‌بریم و نسخهٔ تکراری همان مختصات را حذف می‌کنیم.
function saveRecentCity(city) {
  const recent = readRecentCities().filter((savedCity) => getCityKey(savedCity) !== getCityKey(city));
  recent.unshift({ name: city.name, country: city.country, admin1: city.admin1, latitude: city.latitude, longitude: city.longitude });

  try {
    localStorage.setItem(RECENT_CITIES_KEY, JSON.stringify(recent.slice(0, MAX_RECENT_CITIES)));
  } catch {
    // فهرست شهرهای اخیر کمکی است و نبود فضای ذخیره‌سازی جلوی نمایش هوا را نمی‌گیرد.
  }
}

// دکمه‌های شهر اخیر از همان مسیر نمایش و کش شهرهای جست‌وجوشده عبور می‌کنند.
function renderRecentCities() {
  const recent = readRecentCities();
  elements.recentList.replaceChildren();
  elements.recentSection.hidden = recent.length === 0;

  recent.forEach((city) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "recent-city";
    button.textContent = formatLocation([city.name, city.country]);
    button.addEventListener("click", () => loadWeather(city));
    elements.recentList.append(button);
  });
}

// کش تازه را نشان می‌دهیم و برای کش قدیمی تلاش آنلاین می‌کنیم تا داده جدید جایگزین شود.
async function getWeather(city) {
  const cached = readCache(city);
  if (cached && Date.now() - cached.fetchedAt < CACHE_DURATION) {
    return { weather: cached.weather, note: getCacheNote(cached.fetchedAt) };
  }

  const params = new URLSearchParams({
    latitude: city.latitude,
    longitude: city.longitude,
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    timezone: "auto",
    forecast_days: "7",
  });

  try {
    const weather = await fetchJson(`https://api.open-meteo.com/v1/forecast?${params}`);
    writeCache(city, weather, Date.now());
    return { weather, note: "" };
  } catch {
    const fallback = getWeatherFallback(city);
    if (fallback) return fallback;
    throw new Error("دریافت وضعیت هوا ناموفق بود.");
  }
}

// انتخاب شهر و جست‌وجوی مستقیم به یک نقطه می‌رسند تا هر دو رفتار یکسانی داشته باشند.
async function loadWeather(city) {
  const requestId = ++activeRequest;
  setLoading(true, "در حال دریافت وضعیت هوا…");
  elements.results.replaceChildren();

  try {
    const result = await getWeather(city);
    if (requestId !== activeRequest) return;
    renderWeather(city, result.weather, result.note);
    saveRecentCity(city);
    renderRecentCities();
    showMessage("");
    if ([document.body, elements.input].includes(document.activeElement)) {
      elements.cityName.focus();
    }
  } catch {
    if (requestId !== activeRequest) return;
    showMessage("وضعیت هوا دریافت نشد. اتصال را بررسی کنید و دوباره تلاش کنید.", "error");
  } finally {
    if (requestId === activeRequest) setLoading(false);
  }
}

//اگر فرم خالی باشد همانجا پیام خطا نمایش میدهیم و امکان جستجوی بیشتر از 5 شهر وجود ندارد
async function handleSearch(event) {
  event.preventDefault();
  if (elements.searchButton.disabled) return;
  const query = elements.input.value.trim();

  if (!query) {
    showMessage("نام شهر را وارد کنید.", "error");
    elements.input.focus();
    return;
  }

  const requestId = ++activeRequest;
  setLoading(true, "در حال پیدا کردن شهر…");
  elements.results.replaceChildren();

  const params = new URLSearchParams({ name: query, count: "5", language: "fa" });

  try {
    const data = await fetchJson(`https://geocoding-api.open-meteo.com/v1/search?${params}`);
    if (requestId !== activeRequest) return;

    const cities = Array.isArray(data.results) ? data.results : [];
    if (cities.length === 0) {
      showMessage("شهری با این نام پیدا نشد.", "error");
    } else if (cities.length === 1) {
      await loadWeather(cities[0]);
    } else {
      renderCityResults(cities);
      showMessage("شهر موردنظرتان را از فهرست انتخاب کنید.");
      if ([document.body, elements.input].includes(document.activeElement)) {
        elements.results.querySelector("button")?.focus();
      }
    }
  } catch {
    if (requestId === activeRequest) {
      showMessage("جست‌وجوی شهر انجام نشد. اتصال را بررسی کنید و دوباره تلاش کنید.", "error");
    }
  } finally {
    if (requestId === activeRequest) setLoading(false);
  }
}

// ارسال فرم با Enter و کلیک دکمه، هر دو به همین جست‌وجوی قابل بازبینی می‌رسند.
elements.form.addEventListener("submit", handleSearch);
// تغییر واحد فقط کارت‌های همین پاسخ را دوباره می‌سازد.
elements.unitToggle.addEventListener("click", () => {
  temperatureUnit = temperatureUnit === "celsius" ? "fahrenheit" : "celsius";
  try {
    localStorage.setItem(UNIT_KEY, temperatureUnit);
  } catch {
    // انتخاب واحد در همین صفحه اعمال می‌شود حتی اگر ذخیرهٔ مرورگر در دسترس نباشد.
  }
  if (displayedCity && displayedWeather) renderWeather(displayedCity, displayedWeather, displayedNote);
});
renderRecentCities();
