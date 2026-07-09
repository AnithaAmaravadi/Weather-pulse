 // ===== DOM Elements =====
const searchInput = document.getElementById('city-input');
const searchBtn = document.getElementById('search-btn');
const locationBtn = document.getElementById('location-btn');
const suggestionsEl = document.getElementById('suggestions');
const loadingEl = document.getElementById('loading');
const errorEl = document.getElementById('error-message');
const dashboardEl = document.getElementById('dashboard');

// ===== Weather Code Mapping =====
const weatherCodes = {
    0: { desc: 'Clear Sky', icon: '☀️' },
    1: { desc: 'Mainly Clear', icon: '🌤️' },
    2: { desc: 'Partly Cloudy', icon: '⛅' },
    3: { desc: 'Overcast', icon: '☁️' },
    45: { desc: 'Foggy', icon: '🌫️' },
    48: { desc: 'Rime Fog', icon: '🌫️' },
    51: { desc: 'Light Drizzle', icon: '🌦️' },
    53: { desc: 'Moderate Drizzle', icon: '🌦️' },
    55: { desc: 'Dense Drizzle', icon: '🌧️' },
    61: { desc: 'Slight Rain', icon: '🌧️' },
    63: { desc: 'Moderate Rain', icon: '🌧️' },
    65: { desc: 'Heavy Rain', icon: '🌧️' },
    71: { desc: 'Slight Snow', icon: '🌨️' },
    73: { desc: 'Moderate Snow', icon: '❄️' },
    75: { desc: 'Heavy Snow', icon: '❄️' },
    80: { desc: 'Rain Showers', icon: '🌦️' },
    95: { desc: 'Thunderstorm', icon: '⛈️' },
    96: { desc: 'Thunderstorm with Hail', icon: '⛈️' }
};

// ===== Event Listeners =====
searchBtn.addEventListener('click', () => handleSearch());
locationBtn.addEventListener('click', () => getLocationWeather());
searchInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleSearch();
});

// Live search suggestions (debounced)
let searchTimeout;
searchInput.addEventListener('input', () => {
    clearTimeout(searchTimeout);
    const query = searchInput.value.trim();
    
    if (query.length < 2) {
        suggestionsEl.classList.add('hidden');
        return;
    }
    
    searchTimeout = setTimeout(() => fetchSuggestions(query), 300);
});

// Close suggestions when clicking outside
document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-section')) {
        suggestionsEl.classList.add('hidden');
    }
});

function handleSearch() {
    const city = searchInput.value.trim();
    if (city) {
        fetchWeather(city);
        suggestionsEl.classList.add('hidden');
    }
}

// ===== Fetch Search Suggestions (Using OpenStreetMap Nominatim) =====
async function fetchSuggestions(query) {
    try {
        // OpenStreetMap Nominatim API - much more comprehensive!
        const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=8&addressdetails=1&accept-language=en`;
        
        const response = await fetch(url, {
            headers: {
                'User-Agent': 'WeatherDashboard/1.0' // Required by Nominatim
            }
        });
        
        if (!response.ok) {
            console.error('Geocoding API error');
            return;
        }
        
        const data = await response.json();
        
        if (!data || data.length === 0) {
            suggestionsEl.classList.add('hidden');
            return;
        }
        
        suggestionsEl.innerHTML = '';
        data.forEach(result => {
            const item = document.createElement('div');
            item.className = 'suggestion-item';
            
            // Build detailed location string
            const address = result.address || {};
            const city = address.city || address.town || address.village || address.hamlet || result.name;
            const state = address.state || address.region || '';
            const country = address.country || '';
            
            let locationText = city;
            if (state && state !== city) locationText += `, ${state}`;
            if (country) locationText += `, ${country}`;
            
            item.innerHTML = `
                <strong>${result.display_name.split(',').slice(0, 2).join(',')}</strong>
                <span>${locationText}</span>
            `;
            
            item.addEventListener('click', () => {
                searchInput.value = result.display_name.split(',')[0];
                fetchWeatherByCoords(parseFloat(result.lat), parseFloat(result.lon), locationText);
                suggestionsEl.classList.add('hidden');
            });
            
            suggestionsEl.appendChild(item);
        });
        
        suggestionsEl.classList.remove('hidden');
    } catch (error) {
        console.error('Error fetching suggestions:', error);
    }
}

// ===== Get Weather by GPS Location =====
function getLocationWeather() {
    if (!navigator.geolocation) {
        showError('Geolocation is not supported by your browser.');
        return;
    }
    
    showLoading();
    navigator.geolocation.getCurrentPosition(
        async (position) => {
            const { latitude, longitude } = position.coords;
            try {
                // Reverse geocode using Nominatim
                const geoUrl = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&addressdetails=1&accept-language=en`;
                const geoResponse = await fetch(geoUrl, {
                    headers: { 'User-Agent': 'WeatherDashboard/1.0' }
                });
                const geoData = await geoResponse.json();
                
                const address = geoData.address || {};
                const city = address.city || address.town || address.village || address.hamlet || 'Your Location';
                const state = address.state || address.region || '';
                const country = address.country || '';
                
                let locationText = city;
                if (state && state !== city) locationText += `, ${state}`;
                if (country) locationText += `, ${country}`;
                
                await fetchWeatherByCoords(latitude, longitude, locationText);
            } catch (error) {
                showError('Failed to get location name. Showing weather for your coordinates.');
                await fetchWeatherByCoords(latitude, longitude, 'Your Location');
            }
        },
        (error) => {
            hideLoading();
            if (error.code === 1) {
                showError('Location access denied. Please enable location permissions or search for a city manually.');
            } else if (error.code === 2) {
                showError('Location unavailable. Please try again or search for a city manually.');
            } else {
                showError('Location request timed out. Please try again.');
            }
        }
    );
}

// ===== Core Async Function =====
async function fetchWeather(city) {
    showLoading();
    hideError();
    hideDashboard();

    try {
        // Use Nominatim for geocoding (much more comprehensive)
        const geoUrl = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(city)}&limit=1&addressdetails=1&accept-language=en`;
        const geoResponse = await fetch(geoUrl, {
            headers: { 'User-Agent': 'WeatherDashboard/1.0' }
        });
        
        if (!geoResponse.ok) throw new Error('Failed to fetch location data.');
        
        const geoData = await geoResponse.json();
        
        if (!geoData || geoData.length === 0) {
            throw new Error('CityNotFound');
        }
        
        const location = geoData[0];
        const latitude = parseFloat(location.lat);
        const longitude = parseFloat(location.lon);
        
        // Build detailed location name
        const address = location.address || {};
        const cityName = address.city || address.town || address.village || address.hamlet || location.name;
        const state = address.state || address.region || '';
        const country = address.country || '';
        
        let locationText = cityName;
        if (state && state !== cityName) locationText += `, ${state}`;
        if (country) locationText += `, ${country}`;

        // Fetch Weather Data
        const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,surface_pressure&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum&timezone=auto&forecast_days=7`;
        const weatherResponse = await fetch(weatherUrl);
        
        if (!weatherResponse.ok) throw new Error('Failed to fetch weather data.');
        
        const weatherData = await weatherResponse.json();
        
        // Render to DOM
        renderWeather(weatherData, { name: locationText });
        showDashboard();

    } catch (error) {
        if (error.message === 'CityNotFound') {
            showError(`Sorry, we couldn't find "${city}". Try searching for:
            • A city name (e.g., "Hyderabad", "Mumbai")
            • A district (e.g., "Warangal", "Karimnagar")
            • A state or region
            • Or click the 📍 button to use your current location`);
        } else if (error instanceof TypeError) {
            showError('Network error. Please check your internet connection and try again.');
        } else {
            showError(`An unexpected error occurred: ${error.message}`);
        }
    } finally {
        hideLoading();
    }
}

async function fetchWeatherByCoords(lat, lon, locationName) {
    showLoading();
    hideError();
    hideDashboard();

    try {
        const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,surface_pressure&hourly=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum&timezone=auto&forecast_days=7`;
        const weatherResponse = await fetch(weatherUrl);
        
        if (!weatherResponse.ok) throw new Error('Failed to fetch weather data.');
        
        const weatherData = await weatherResponse.json();
        renderWeather(weatherData, { name: locationName });
        showDashboard();
    } catch (error) {
        showError(`Failed to fetch weather data: ${error.message}`);
    } finally {
        hideLoading();
    }
}

// ===== UI Rendering =====
function renderWeather(data, location) {
    const current = data.current;
    const hourly = data.hourly;
    const daily = data.daily;
    
    const code = current.weather_code;
    const weatherInfo = weatherCodes[code] || { desc: 'Unknown', icon: '🌡️' };

    // Update Main Card
    document.getElementById('city-name').textContent = location.name;
    document.getElementById('local-time').textContent = new Date().toLocaleString('en-US', { 
        weekday: 'long', 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
    document.getElementById('weather-icon').textContent = weatherInfo.icon;
    document.getElementById('weather-desc').textContent = weatherInfo.desc;
    document.getElementById('temp').textContent = `${Math.round(current.temperature_2m)}°C`;
    document.getElementById('feels-like').textContent = `Feels like ${Math.round(current.apparent_temperature)}°C`;
    
    // Update Metrics Grid
    document.getElementById('humidity-val').textContent = `${current.relative_humidity_2m}%`;
    document.getElementById('wind-val').textContent = `${Math.round(current.wind_speed_10m)} km/h`;
    document.getElementById('wind-dir-val').textContent = `${Math.round(current.wind_direction_10m)}°`;
    document.getElementById('pressure-val').textContent = `${Math.round(current.surface_pressure)} hPa`;
    
    // UV Index
    const uvIndex = daily.uv_index_max[0];
    let uvLabel = 'Low';
    if (uvIndex >= 3 && uvIndex < 6) uvLabel = 'Moderate';
    else if (uvIndex >= 6 && uvIndex < 8) uvLabel = 'High';
    else if (uvIndex >= 8 && uvIndex < 11) uvLabel = 'Very High';
    else if (uvIndex >= 11) uvLabel = 'Extreme';
    document.getElementById('uv-val').textContent = `${Math.round(uvIndex)} (${uvLabel})`;
    
    // Visibility (not available in Open-Meteo)
    document.getElementById('visibility-val').textContent = 'N/A';
    
    // Sunrise/Sunset
    const sunrise = new Date(daily.sunrise[0]);
    const sunset = new Date(daily.sunset[0]);
    document.getElementById('sunrise-val').textContent = sunrise.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    document.getElementById('sunset-val').textContent = sunset.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    
    // Render Forecasts
    renderHourlyForecast(hourly);
    renderDailyForecast(daily);
}

function renderHourlyForecast(hourly) {
    const container = document.getElementById('hourly-forecast');
    container.innerHTML = '';
    
    const now = new Date();
    const currentHour = now.getHours();
    
    const times = hourly.time.map(t => new Date(t));
    let startIndex = times.findIndex(t => t.getHours() === currentHour && t.getDate() === now.getDate());
    if (startIndex === -1) startIndex = 0;
    
    for (let i = startIndex; i < startIndex + 24 && i < hourly.time.length; i++) {
        const time = new Date(hourly.time[i]);
        const temp = Math.round(hourly.temperature_2m[i]);
        const code = hourly.weather_code[i];
        const weatherInfo = weatherCodes[code] || { icon: '🌡️' };
        
        const item = document.createElement('div');
        item.className = 'hourly-item';
        item.innerHTML = `
            <div class="hourly-time">${time.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</div>
            <div class="hourly-icon">${weatherInfo.icon}</div>
            <div class="hourly-temp">${temp}°C</div>
        `;
        container.appendChild(item);
    }
}

function renderDailyForecast(daily) {
    const container = document.getElementById('daily-forecast');
    container.innerHTML = '';
    
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    
    for (let i = 0; i < 7 && i < daily.time.length; i++) {
        const date = new Date(daily.time[i]);
        const dayName = i === 0 ? 'Today' : days[date.getDay()];
        const maxTemp = Math.round(daily.temperature_2m_max[i]);
        const minTemp = Math.round(daily.temperature_2m_min[i]);
        const code = daily.weather_code[i];
        const weatherInfo = weatherCodes[code] || { icon: '🌡️' };
        
        const item = document.createElement('div');
        item.className = 'daily-item';
        item.innerHTML = `
            <div class="daily-day">${dayName}</div>
            <div class="daily-icon">${weatherInfo.icon}</div>
            <div class="daily-temps">${maxTemp}° <span>/ ${minTemp}°</span></div>
        `;
        container.appendChild(item);
    }
}

// ===== UI State Helpers =====
function showLoading() { loadingEl.classList.remove('hidden'); }
function hideLoading() { loadingEl.classList.add('hidden'); }
function showDashboard() { dashboardEl.classList.remove('hidden'); }
function hideDashboard() { dashboardEl.classList.add('hidden'); }

function showError(message) {
    errorEl.textContent = message;
    errorEl.classList.remove('hidden');
}
function hideError() { errorEl.classList.add('hidden'); }