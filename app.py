"""SkyCast: local, current weather forecasts and a separate history explorer."""

from pathlib import Path
from html import escape

import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import streamlit as st

from weather_service import WeatherServiceError, describe_weather, get_forecast, search_locations

st.set_page_config(page_title="SkyCast — Weather, where you are", page_icon="⛅", layout="wide")
ROOT = Path(__file__).resolve().parent
DATA_CANDIDATES = (ROOT / "data" / "weather.csv", ROOT / "project DAE" / "weather.csv")
INK, MUTED, GREEN = "#14201d", "#77847e", "#176b50"

st.markdown("""
<style>
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap');
:root{--ink:#14201d;--muted:#77847e;--paper:#f6f7f2;--green:#176b50;--gold:#e2b65b}
.stApp{background:var(--paper);color:var(--ink);font-family:'DM Sans',sans-serif}
[data-testid="stHeader"]{background:transparent}
[data-testid="stMainBlockContainer"]{max-width:1420px;padding-top:1.5rem;padding-bottom:3.5rem}
h1,h2,h3{font-family:'Manrope',sans-serif!important;letter-spacing:-.045em;color:var(--ink)}
.brand{font:800 18px 'Manrope',sans-serif;letter-spacing:-.04em;color:var(--ink);padding:5px 0 14px}
.brand em{font-style:normal;color:var(--green)}
.eyebrow{font-size:10px;font-weight:700;letter-spacing:.15em;text-transform:uppercase;color:var(--muted)}
.hero{background:linear-gradient(125deg,#18382f,#1b5341 57%,#34705a);color:white;border-radius:25px;padding:30px 34px;margin:10px 0 19px;position:relative;overflow:hidden;min-height:201px}
.hero:after{content:'☀';position:absolute;right:40px;top:-51px;font-size:220px;line-height:1;color:#ffffff0c}
.hero .eyebrow{color:#c5d7c9}.hero h1{color:white!important;font-size:clamp(30px,4vw,48px)!important;margin:12px 0 5px!important}.hero p{color:#d9e7dc;margin:0;font-size:14px}
.hero-temp{font:500 66px 'Manrope',sans-serif;letter-spacing:-.08em;color:#fff;text-align:right;position:relative;z-index:1}.hero-temp small{font-size:22px;vertical-align:top;letter-spacing:0}.hero-condition{text-align:right;color:#e2eee5;font-size:14px;position:relative;z-index:1}.hero-feels{text-align:right;color:#c5d7c9;font-size:12px;margin-top:5px;position:relative;z-index:1}
.section-title{font:700 20px 'Manrope',sans-serif;letter-spacing:-.04em;margin:24px 0 3px;color:var(--ink)}.section-note{font-size:13px;color:var(--muted);margin-bottom:13px}
[data-testid="stMetric"]{background:#fff;border:1px solid #e9ece5;border-radius:16px;padding:15px 18px;box-shadow:0 2px 12px #1b33250a;min-height:100px}
[data-testid="stMetricLabel"]{color:var(--muted)!important;font-size:11px!important;font-weight:600!important}
[data-testid="stMetricValue"]{color:var(--ink)!important;font:700 25px 'Manrope',sans-serif!important;letter-spacing:-.05em}
[data-testid="stVerticalBlockBorderWrapper"]{background:#fff;border-color:#e9ece5!important;border-radius:18px!important;padding:0 16px 8px!important;box-shadow:0 2px 12px #1b33250a}
[data-testid="stSidebar"]{background:#eef1e9;border-right:1px solid #e5e9e0}
[data-testid="stSidebar"] [data-testid="stMarkdownContainer"] p{font-size:13px;color:#52625a}
.stButton>button,.stDownloadButton>button{border-radius:10px;border:1px solid #dfe5dc;font-weight:600}
div[data-baseweb="select"]>div{border-radius:10px}
hr{border-color:#e6e9e2}.footer{color:var(--muted);font-size:11px;padding-top:13px}
@media(max-width:700px){[data-testid="stMainBlockContainer"]{padding:.9rem}.hero{padding:23px}.hero-temp{font-size:48px}}
</style>
""", unsafe_allow_html=True)


@st.cache_data(ttl=900, show_spinner=False)
def cached_forecast(latitude: float, longitude: float) -> dict:
    return get_forecast(latitude, longitude)


@st.cache_data(ttl=86400, show_spinner=False)
def cached_search(query: str) -> list[dict]:
    return search_locations(query)


@st.cache_data(show_spinner=False)
def load_weather(path: str) -> pd.DataFrame:
    frame = pd.read_csv(path)
    frame.columns = frame.columns.str.strip()
    required = {"Date", "Temperature", "Humidity", "WindSpeed", "Precipitation", "Weather", "Location"}
    missing = required.difference(frame.columns)
    if missing:
        raise ValueError("Dataset is missing required columns: " + ", ".join(sorted(missing)))
    frame["Date"] = pd.to_datetime(frame["Date"], errors="coerce")
    for col in ("Temperature", "Humidity", "WindSpeed", "Precipitation"):
        frame[col] = pd.to_numeric(frame[col], errors="coerce")
    return frame.dropna(subset=["Date", "Temperature", "Location", "Weather"]).sort_values("Date")


def style_chart(fig, height=290):
    fig.update_layout(height=height, paper_bgcolor="rgba(0,0,0,0)", plot_bgcolor="rgba(0,0,0,0)",
                      font=dict(family="DM Sans, sans-serif", color=MUTED, size=11),
                      margin=dict(l=8, r=13, t=18, b=8),
                      legend=dict(orientation="h", y=1.13, x=0, title=None),
                      hoverlabel=dict(bgcolor=INK, font_color="white", bordercolor=INK))
    fig.update_xaxes(showgrid=False, linecolor="#edf0e9", tickfont=dict(size=10))
    fig.update_yaxes(showgrid=True, gridcolor="#eef0ea", zeroline=False, tickfont=dict(size=10))
    return fig


def place_name(place: dict) -> str:
    return ", ".join(str(place[key]) for key in ("name", "admin1", "country") if place.get(key))


def show_live_weather() -> None:
    default_place = {"name": "Visakhapatnam", "admin1": "Andhra Pradesh", "country": "India",
                     "latitude": 17.68009, "longitude": 83.20161, "timezone": "Asia/Kolkata"}
    if "selected_place" not in st.session_state:
        st.session_state.selected_place = default_place
    if "place_results" not in st.session_state:
        st.session_state.place_results = []

    with st.sidebar:
        st.markdown("<div class='eyebrow'>YOUR FORECAST DESK</div>", unsafe_allow_html=True)
        st.markdown("## Find your weather")
        with st.form("location_search", clear_on_submit=False):
            query = st.text_input("Search a city or postcode", placeholder="e.g. London, Visakhapatnam")
            search_clicked = st.form_submit_button("⌕  Search locations", width="stretch")
        if search_clicked:
            try:
                results = cached_search(query)
                st.session_state.place_results = results
                if not results:
                    st.info("No matching places. Try a city and country, such as ‘Paris, France’.")
            except WeatherServiceError as exc:
                st.error(str(exc))
        results = st.session_state.place_results
        if results:
            options = {place_name(place): place for place in results}
            current_label = place_name(st.session_state.selected_place)
            default_index = next((i for i, label in enumerate(options) if label == current_label), 0)
            chosen_label = st.selectbox("Choose a matching place", list(options), index=default_index)
            st.session_state.selected_place = options[chosen_label]
        st.divider()
        unit = st.radio("Temperature", ["°C", "°F"], horizontal=True)
        wind_unit = st.radio("Wind speed", ["km/h", "mph"], horizontal=True)
        if st.button("↻  Refresh forecast", width="stretch"):
            cached_forecast.clear()
            st.rerun()
        st.divider()
        st.caption("Forecasts update with the weather provider. Weather is shown in the selected location’s local time.")

    place = st.session_state.selected_place
    label = place_name(place)
    safe_city = escape(str(place.get("name", "Your location")))
    safe_label = escape(label)
    try:
        with st.spinner(f"Getting the latest forecast for {place['name']}…"):
            data = cached_forecast(float(place["latitude"]), float(place["longitude"]))
    except WeatherServiceError as exc:
        st.error(str(exc))
        st.info("The historical data explorer remains available. Check your connection and try the live forecast again.")
        return

    current, daily, hourly = data["current"], data["daily"], data["hourly"]
    is_day = bool(current.get("is_day", 1))
    description, icon = describe_weather(current.get("weather_code"), is_day)
    temp_factor, temp_suffix = (9 / 5, "°F") if unit == "°F" else (1, "°C")
    temp_offset = 32 if unit == "°F" else 0
    wind_factor = 0.621371 if wind_unit == "mph" else 1
    current_temp = float(current["temperature_2m"]) * temp_factor + temp_offset
    feels_temp = float(current["apparent_temperature"]) * temp_factor + temp_offset
    current_time = pd.Timestamp(current["time"])
    local_time = current_time.strftime("%A, %B %d · %H:%M").replace(" 0", " ")
    is_day = bool(current.get("is_day", 1))

    col1, col2 = st.columns([1.5, 1], vertical_alignment="center")
    with col1:
        st.markdown(f"<div class='hero'><div class='eyebrow'>LIVE CONDITIONS &nbsp;·&nbsp; {current_time.strftime('%Z') or escape(str(data.get('timezone_abbreviation', '')))}</div><h1>{safe_city}</h1><p>{safe_label} &nbsp;·&nbsp; {local_time} local time</p></div>", unsafe_allow_html=True)
    with col2:
        night_art = "☾" if not is_day else "☀"
        st.markdown(f"<div class='hero'><div class='eyebrow' style='text-align:right'>RIGHT NOW &nbsp;{night_art}</div><div class='hero-temp'>{current_temp:.0f}<small>{temp_suffix}</small></div><div class='hero-condition'>{icon} &nbsp;{description}</div><div class='hero-feels'>Feels like {feels_temp:.0f}{temp_suffix}</div></div>", unsafe_allow_html=True)

    st.markdown("<div class='section-title'>A clearer picture of right now</div>", unsafe_allow_html=True)
    st.markdown("<div class='section-note'>Current modeled conditions for your selected location.</div>", unsafe_allow_html=True)
    uv_max = daily.get("uv_index_max", [None])[0]
    rain_now = float(current.get("precipitation", 0) or 0)
    bearing = int(round(float(current.get("wind_direction_10m", 0)))) % 360
    compass = ("N", "NE", "E", "SE", "S", "SW", "W", "NW")[(bearing + 22) // 45 % 8]
    m1, m2, m3, m4, m5 = st.columns(5)
    m1.metric("FEELS LIKE", f"{feels_temp:.1f} {temp_suffix}")
    m2.metric("HUMIDITY", f"{int(current['relative_humidity_2m'])}%")
    m3.metric("PRECIPITATION, PAST HOUR", f"{rain_now:.1f} mm")
    m4.metric("WIND", f"{float(current['wind_speed_10m']) * wind_factor:.1f} {wind_unit} {compass}")
    m5.metric("TODAY'S UV MAX", f"{float(uv_max):.1f}" if uv_max is not None else "—")

    hourly_times = pd.to_datetime(hourly["time"])
    first_future = next((i for i, time in enumerate(hourly_times) if time >= current_time.floor("h")), 0)
    hframe = pd.DataFrame({
        "time": hourly_times[first_future:first_future + 24],
        "temperature": hourly["temperature_2m"][first_future:first_future + 24],
        "rain_probability": hourly["precipitation_probability"][first_future:first_future + 24],
    })
    hframe["temperature"] = hframe["temperature"] * temp_factor + temp_offset
    hframe["time"] = hframe["time"].dt.strftime("%H:%M")
    st.markdown("<div class='section-title'>The next 24 hours</div>", unsafe_allow_html=True)
    st.markdown("<div class='section-note'>Hourly temperatures and the chance of precipitation, in local time.</div>", unsafe_allow_html=True)
    hourly_fig = go.Figure()
    hourly_fig.add_trace(go.Bar(x=hframe["time"], y=hframe["rain_probability"], name="Rain chance (%)",
                                marker_color="rgba(109,156,219,.27)", yaxis="y2", hovertemplate="%{x}<br>Rain chance: %{y}%<extra></extra>"))
    hourly_fig.add_trace(go.Scatter(x=hframe["time"], y=hframe["temperature"], name=f"Temperature ({temp_suffix})",
                                    mode="lines+markers", line=dict(color=GREEN, width=3), marker=dict(size=6),
                                    hovertemplate=f"%{{x}}<br>%{{y:.1f}}{temp_suffix}<extra></extra>"))
    hourly_fig.update_layout(yaxis=dict(title=f"Temperature ({temp_suffix})"),
                             yaxis2=dict(title="Rain chance (%)", overlaying="y", side="right", range=[0, 100],
                                         showgrid=False), bargap=.35)
    style_chart(hourly_fig, 325)
    with st.container(border=True):
        st.plotly_chart(hourly_fig, width="stretch", config={"displayModeBar": False})

    st.markdown("<div class='section-title'>The week ahead</div>", unsafe_allow_html=True)
    st.markdown("<div class='section-note'>Seven-day outlook, with daily highs, lows, rain chance and sunrise/sunset.</div>", unsafe_allow_html=True)
    day_frame = pd.DataFrame({
        "Date": pd.to_datetime(daily["time"]),
        "Code": daily["weather_code"],
        "High": daily["temperature_2m_max"],
        "Low": daily["temperature_2m_min"],
        "Rain chance (%)": daily["precipitation_probability_max"],
        "Rain (mm)": daily["precipitation_sum"],
    "Sunrise": pd.Series(pd.to_datetime(daily["sunrise"])).dt.strftime("%H:%M"),
    "Sunset": pd.Series(pd.to_datetime(daily["sunset"])).dt.strftime("%H:%M"),
    })
    day_frame["High"] = day_frame["High"] * temp_factor + temp_offset
    day_frame["Low"] = day_frame["Low"] * temp_factor + temp_offset
    day_frame["Day"] = day_frame["Date"].dt.strftime("%a, %b %d").str.replace(" 0", " ", regex=False)
    day_frame["Conditions"] = day_frame["Code"].map(lambda code: f"{describe_weather(code)[1]}  {describe_weather(code)[0]}")
    daily_fig = go.Figure()
    daily_fig.add_trace(go.Scatter(x=day_frame["Day"], y=day_frame["High"], name=f"High ({temp_suffix})",
                                   mode="lines+markers", line=dict(color="#ba8744", width=2.5), marker=dict(size=7)))
    daily_fig.add_trace(go.Scatter(x=day_frame["Day"], y=day_frame["Low"], name=f"Low ({temp_suffix})",
                                   mode="lines+markers", line=dict(color="#6d9cdb", width=2.5), marker=dict(size=7),
                                   fill="tonexty", fillcolor="rgba(109,156,219,.09)"))
    style_chart(daily_fig, 285)
    with st.container(border=True):
        st.plotly_chart(daily_fig, width="stretch", config={"displayModeBar": False})
        view_columns = ["Day", "Conditions", "High", "Low", "Rain chance (%)", "Rain (mm)", "Sunrise", "Sunset"]
        st.dataframe(day_frame[view_columns].rename(columns={"High": f"High ({temp_suffix})", "Low": f"Low ({temp_suffix})"}),
                     width="stretch", hide_index=True, height=300)

    timezone_name = data.get("timezone", "local time")
    st.caption(f"Forecast timezone: {timezone_name} · Updated by the weather provider for the current model run.")
    st.markdown("Weather forecast by [Open-Meteo](https://open-meteo.com/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)")


def show_history() -> None:
    dataset_path = next((path for path in DATA_CANDIDATES if path.is_file()), None)
    if dataset_path is None:
        st.error("Historical sample data was not found. Add a CSV to data/weather.csv.")
        return
    try:
        raw = load_weather(str(dataset_path))
    except (ValueError, pd.errors.ParserError) as exc:
        st.error(f"Could not read historical data: {exc}")
        return
    if raw.empty:
        st.info("No valid historical records were found in the dataset.")
        return
    # Do not label future-dated CSV rows as observed weather history.
    raw = raw[raw["Date"] <= pd.Timestamp.now().normalize()]
    if raw.empty:
        st.info("The dataset contains no records dated today or earlier.")
        return

    with st.sidebar:
        st.markdown("## Explore weather history")
        locations = sorted(raw["Location"].dropna().unique().tolist())
        selected_location = st.selectbox("Location", locations)
        location_data = raw[raw["Location"] == selected_location].copy()
        start_end = st.date_input("Historical date range", value=(location_data["Date"].min().date(), location_data["Date"].max().date()),
                                  min_value=location_data["Date"].min().date(), max_value=location_data["Date"].max().date())
        conditions = sorted(location_data["Weather"].dropna().unique().tolist())
        chosen_conditions = st.multiselect("Conditions", conditions, default=conditions)
        unit = st.radio("Temperature", ["°C", "°F"], horizontal=True)
    if isinstance(start_end, (tuple, list)) and len(start_end) == 2:
        location_data = location_data[location_data["Date"].between(pd.Timestamp(start_end[0]), pd.Timestamp(start_end[1]) + pd.Timedelta(days=1) - pd.Timedelta(microseconds=1))]
    if chosen_conditions:
        location_data = location_data[location_data["Weather"].isin(chosen_conditions)]
    if location_data.empty:
        st.info("There are no historical records for these filters. Try a wider date range or more conditions.")
        return

    factor, suffix = (9 / 5, "°F") if unit == "°F" else (1, "°C")
    offset = 32 if unit == "°F" else 0
    location_data["Temperature"] = location_data["Temperature"] * factor + offset
    safe_location = escape(str(selected_location))
    st.markdown(f"<div class='hero'><div class='eyebrow'>SAMPLE DATASET · HISTORICAL RECORDS</div><h1>{safe_location}</h1><p>Analysis of {len(location_data):,} records · {location_data['Date'].min():%b %d, %Y} to {location_data['Date'].max():%b %d, %Y}</p></div>", unsafe_allow_html=True)
    st.markdown("<div class='section-title'>Historical summary</div>", unsafe_allow_html=True)
    st.markdown("<div class='section-note'>These are the included sample records, separate from the live forecast.</div>", unsafe_allow_html=True)
    m1, m2, m3, m4 = st.columns(4)
    m1.metric("MEAN TEMPERATURE", f"{location_data['Temperature'].mean():.1f} {suffix}")
    m2.metric("MEAN HUMIDITY", f"{location_data['Humidity'].mean():.0f}%")
    m3.metric("TOTAL RECORDED RAIN", f"{location_data['Precipitation'].sum():.1f} mm")
    m4.metric("MEAN WIND", f"{location_data['WindSpeed'].mean():.1f} km/h")
    first, second = st.columns(2)
    temp_fig = px.line(location_data, x="Date", y="Temperature", color_discrete_sequence=[GREEN], labels={"Date": "", "Temperature": f"Temperature ({suffix})"})
    temp_fig.update_traces(line=dict(width=2.6))
    rain_fig = px.bar(location_data, x="Date", y="Precipitation", color_discrete_sequence=["#6d9cdb"], labels={"Date": "", "Precipitation": "Rainfall (mm)"})
    humidity_fig = px.line(location_data, x="Date", y="Humidity", color_discrete_sequence=["#ba8744"], labels={"Date": "", "Humidity": "Humidity (%)"})
    for fig in (temp_fig, rain_fig, humidity_fig):
        style_chart(fig, 285)
    for column, title, fig in ((first, "Historical temperature", temp_fig), (second, "Recorded rainfall", rain_fig)):
        with column:
            with st.container(border=True):
                st.markdown(f"#### {title}")
                st.plotly_chart(fig, width="stretch", config={"displayModeBar": False})
    with st.container(border=True):
        st.markdown("#### Historical humidity")
        st.plotly_chart(humidity_fig, width="stretch", config={"displayModeBar": False})
    with st.expander("Browse and download historical records"):
        st.dataframe(location_data, width="stretch", hide_index=True)
        st.download_button("↓  Download filtered history as CSV", data=location_data.to_csv(index=False).encode("utf-8"),
                           file_name=f"skycast-history-{selected_location.lower().replace(' ', '-')}.csv", mime="text/csv")
    st.caption("Sample project dataset. Values are not independently verified observations and are not a live forecast.")


st.markdown('<div class="brand">⛅ &nbsp;sky<em>cast</em><span style="color:#a2aaa2;font-weight:500"> &nbsp; / &nbsp; WEATHER, WHERE YOU ARE</span></div>', unsafe_allow_html=True)
with st.sidebar:
    view = st.radio("Your weather", ["Live forecast", "Historical analysis"], horizontal=False)

if view == "Live forecast":
    show_live_weather()
else:
    show_history()

st.divider()
st.markdown("<div class='footer'>SKYCAST &nbsp;·&nbsp; Forecasts: Open-Meteo · Geocoding: GeoNames via Open-Meteo &nbsp;·&nbsp; Historical records: included sample data</div>", unsafe_allow_html=True)
st.markdown("<div class='footer'>Weather data by <a href='https://open-meteo.com/' target='_blank' rel='noopener noreferrer'>Open-Meteo</a> · Data licensed under <a href='https://creativecommons.org/licenses/by/4.0/' target='_blank' rel='noopener noreferrer'>CC BY 4.0</a></div>", unsafe_allow_html=True)
