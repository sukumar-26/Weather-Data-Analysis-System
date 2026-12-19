"""SkyCast — an interactive weather analytics dashboard."""

from pathlib import Path

import pandas as pd
import plotly.express as px
import streamlit as st


st.set_page_config(page_title="SkyCast · Weather intelligence", page_icon="⛅", layout="wide")

ROOT = Path(__file__).resolve().parent
DATA_CANDIDATES = (ROOT / "data" / "weather.csv", ROOT / "project DAE" / "weather.csv")
INK = "#14201d"
MUTED = "#77847e"
GREEN = "#176b50"
GOLD = "#e2b65b"
PAPER = "#f6f7f2"

st.markdown("""
<style>
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@400;500;600;700;800&display=swap');
:root{--ink:#14201d;--muted:#77847e;--paper:#f6f7f2;--green:#176b50;--gold:#e2b65b}
.stApp{background:var(--paper);color:var(--ink);font-family:'DM Sans',sans-serif}
[data-testid="stHeader"]{background:transparent}
[data-testid="stMainBlockContainer"]{max-width:1420px;padding-top:2rem;padding-bottom:4rem}
h1,h2,h3{font-family:'Manrope',sans-serif!important;letter-spacing:-.045em;color:var(--ink)}
.brand{font:800 17px 'Manrope',sans-serif;letter-spacing:-.04em;color:var(--ink);padding:5px 0 27px}
.brand em{font-style:normal;color:var(--green)}
.eyebrow{font-size:11px;font-weight:700;letter-spacing:.15em;text-transform:uppercase;color:var(--muted)}
.hero{background:linear-gradient(125deg,#18382f,#1b5341 57%,#34705a);color:white;border-radius:24px;padding:33px 38px;margin:9px 0 23px;position:relative;overflow:hidden;min-height:213px}
.hero:after{content:'☀';position:absolute;right:50px;top:-42px;font-size:220px;line-height:1;color:#ffffff0c}
.hero .eyebrow{color:#c5d7c9}.hero h1{color:white!important;font-size:clamp(33px,4vw,52px)!important;margin:11px 0 5px!important}.hero p{color:#d9e7dc;margin:0;font-size:15px}
.hero-temp{font:500 62px 'Manrope',sans-serif;letter-spacing:-.08em;color:#fff;text-align:right;position:relative;z-index:1}.hero-temp small{font-size:22px;vertical-align:top;letter-spacing:0}.hero-condition{text-align:right;color:#d9e7dc;font-size:14px;position:relative;z-index:1}
.section-title{font:700 20px 'Manrope',sans-serif;letter-spacing:-.04em;margin:27px 0 4px;color:var(--ink)}.section-note{font-size:13px;color:var(--muted);margin-bottom:15px}
[data-testid="stMetric"]{background:#fff;border:1px solid #e9ece5;border-radius:17px;padding:17px 19px;box-shadow:0 2px 12px #1b33250a;min-height:110px}
[data-testid="stMetricLabel"]{color:var(--muted)!important;font-size:12px!important;font-weight:600!important}
[data-testid="stMetricValue"]{color:var(--ink)!important;font:700 27px 'Manrope',sans-serif!important;letter-spacing:-.05em}
[data-testid="stMetricDelta"]{font-size:11px!important}
.chart-card{background:#fff;border:1px solid #e9ece5;border-radius:18px;padding:17px 18px 5px;margin:4px 0 15px}
[data-testid="stSidebar"]{background:#eef1e9;border-right:1px solid #e5e9e0}
[data-testid="stSidebar"] [data-testid="stMarkdownContainer"] p{font-size:13px;color:#52625a}
.stButton>button,.stDownloadButton>button{border-radius:10px;border:1px solid #dfe5dc;font-weight:600}
div[data-baseweb="select"]>div{border-radius:10px}
hr{border-color:#e6e9e2}
.footer{color:var(--muted);font-size:11px;padding-top:13px}
@media(max-width:700px){[data-testid="stMainBlockContainer"]{padding:1rem}.hero{padding:24px}.hero-temp{font-size:45px}}
</style>
""", unsafe_allow_html=True)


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


def weather_icon(condition: str) -> str:
    text = condition.lower()
    if "thunder" in text or "storm" in text: return "⛈️"
    if "rain" in text or "drizzle" in text: return "🌧️"
    if "cloud" in text or "overcast" in text: return "☁️"
    if "snow" in text: return "❄️"
    if "fog" in text or "mist" in text: return "🌫️"
    return "☀️"


def style_chart(fig, height=300):
    fig.update_layout(height=height, paper_bgcolor="rgba(0,0,0,0)", plot_bgcolor="rgba(0,0,0,0)",
                      font=dict(family="DM Sans, sans-serif", color=MUTED, size=11),
                      margin=dict(l=8, r=12, t=18, b=6),
                      legend=dict(orientation="h", y=1.13, x=0, title=None),
                      hoverlabel=dict(bgcolor=INK, font_color="white", bordercolor=INK))
    fig.update_xaxes(showgrid=False, linecolor="#edf0e9", tickfont=dict(size=10))
    fig.update_yaxes(showgrid=True, gridcolor="#eef0ea", zeroline=False, tickfont=dict(size=10))
    return fig


st.markdown('<div class="brand">⛅ &nbsp;sky<em>cast</em><span style="color:#a2aaa2;font-weight:500"> &nbsp; / &nbsp; WEATHER INTELLIGENCE</span></div>', unsafe_allow_html=True)

dataset_path = next((path for path in DATA_CANDIDATES if path.is_file()), None)
if dataset_path is None:
    st.error("Weather data not found. Add a weather.csv file to the data folder.")
    st.stop()
try:
    raw = load_weather(str(dataset_path))
except (ValueError, pd.errors.ParserError) as exc:
    st.error(f"Could not read the weather data: {exc}")
    st.stop()
if raw.empty:
    st.error("The weather dataset does not contain any usable records.")
    st.stop()

with st.sidebar:
    st.markdown("<div class='eyebrow'>YOUR FORECAST DESK</div>", unsafe_allow_html=True)
    st.markdown("## Explore the skies")
    st.caption("Choose a place, then narrow the time period and weather conditions.")
    locations = sorted(raw["Location"].dropna().unique().tolist())
    location = st.selectbox("📍  Location", locations, index=0)
    city = raw[raw["Location"] == location].copy()
    dates = st.date_input("📅  Date range", value=(city["Date"].min().date(), city["Date"].max().date()),
                          min_value=city["Date"].min().date(), max_value=city["Date"].max().date())
    conditions = sorted(city["Weather"].dropna().unique().tolist())
    chosen_weather = st.multiselect("☁️  Conditions", conditions, default=conditions)
    unit = st.radio("🌡️  Temperature units", ["°C", "°F"], horizontal=True)
    st.divider()
    st.markdown("<div class='eyebrow'>ABOUT THIS PROJECT</div>", unsafe_allow_html=True)
    st.caption("An interactive exploration of historical weather patterns, built with Streamlit, Python and Plotly.")
    st.caption(f"{len(raw):,} observations · {len(locations)} locations")

if isinstance(dates, (tuple, list)) and len(dates) == 2:
    start, end = pd.Timestamp(dates[0]), pd.Timestamp(dates[1]) + pd.Timedelta(days=1) - pd.Timedelta(microseconds=1)
    city = city[city["Date"].between(start, end)]
if chosen_weather:
    city = city[city["Weather"].isin(chosen_weather)]
if city.empty:
    st.info("No weather observations match these filters. Try a wider date range or another condition.")
    st.stop()

fahrenheit = unit == "°F"
temp_col = "Temperature (°F)" if fahrenheit else "Temperature (°C)"
city[temp_col] = city["Temperature"] * 9 / 5 + 32 if fahrenheit else city["Temperature"]
average = city[temp_col].mean()
latest = city.iloc[-1]
condition = str(latest["Weather"])
icon = weather_icon(condition)
date_label = latest["Date"].strftime("%A, %B %d").replace(" 0", " ")

left, right = st.columns([1.5, 1], vertical_alignment="center")
with left:
    st.markdown(f"<div class='hero'><div class='eyebrow'>A CLOSER LOOK AT YOUR LOCAL WEATHER</div><h1>{location}</h1><p>{date_label} &nbsp;·&nbsp; Historical weather overview</p></div>", unsafe_allow_html=True)
with right:
    st.markdown(f"<div class='hero'><div class='eyebrow' style='text-align:right'>LATEST OBSERVATION</div><div class='hero-temp'>{latest[temp_col]:.0f}<small>{unit}</small></div><div class='hero-condition'>{icon} &nbsp;{condition}</div></div>", unsafe_allow_html=True)

st.markdown("<div class='section-title'>The numbers behind the forecast</div>", unsafe_allow_html=True)
st.markdown(f"<div class='section-note'>A snapshot of {len(city):,} observations for {location}.</div>", unsafe_allow_html=True)
m1, m2, m3, m4 = st.columns(4)
m1.metric("MEAN TEMPERATURE", f"{average:.1f} {unit}", help="Average for the selected dates and conditions")
m2.metric("HUMIDITY", f"{city['Humidity'].mean():.0f}%", help="Average relative humidity")
m3.metric("RAINFALL", f"{city['Precipitation'].sum():.1f} mm", help="Accumulated precipitation")
m4.metric("WIND SPEED", f"{city['WindSpeed'].mean():.1f} km/h", help="Average wind speed")

st.markdown("<div class='section-title'>Weather, over time</div>", unsafe_allow_html=True)
st.markdown("<div class='section-note'>Follow daily temperature and precipitation across your selected period.</div>", unsafe_allow_html=True)
temperature_fig = px.area(city, x="Date", y=temp_col, color_discrete_sequence=[GREEN], markers=True,
                           labels={"Date": "", temp_col: temp_col})
temperature_fig.update_traces(line=dict(width=2.5), fillcolor="rgba(23,107,80,.10)", marker=dict(size=5))
style_chart(temperature_fig, 310)
precip_fig = px.bar(city, x="Date", y="Precipitation", color_discrete_sequence=["#6d9cdb"],
                    labels={"Date": "", "Precipitation": "Rain (mm)"})
precip_fig.update_traces(marker_line_width=0, opacity=.88)
style_chart(precip_fig, 310)
chart1, chart2 = st.columns(2)
with chart1:
    st.markdown("<div class='chart-card'>", unsafe_allow_html=True)
    st.markdown("#### Temperature trend")
    st.plotly_chart(temperature_fig, use_container_width=True, config={"displayModeBar": False})
    st.markdown("</div>", unsafe_allow_html=True)
with chart2:
    st.markdown("<div class='chart-card'>", unsafe_allow_html=True)
    st.markdown("#### Daily rainfall")
    st.plotly_chart(precip_fig, use_container_width=True, config={"displayModeBar": False})
    st.markdown("</div>", unsafe_allow_html=True)

st.markdown("<div class='section-title'>A little more atmosphere</div>", unsafe_allow_html=True)
st.markdown("<div class='section-note'>Humidity patterns and the mix of conditions during this period.</div>", unsafe_allow_html=True)
hum_fig = px.line(city, x="Date", y="Humidity", color_discrete_sequence=["#ba8744"], markers=True,
                  labels={"Date": "", "Humidity": "Humidity (%)"})
hum_fig.update_traces(line=dict(width=2), marker=dict(size=4))
wind_fig = px.scatter(city, x="WindSpeed", y=temp_col, color="Weather", size="Precipitation",
                      size_max=16, color_discrete_sequence=[GREEN, GOLD, "#7592c7", "#bf735e", "#718985"],
                      labels={"WindSpeed": "Wind (km/h)", temp_col: temp_col, "Weather": "Condition", "Precipitation": "Rain (mm)"})
style_chart(hum_fig, 275)
style_chart(wind_fig, 275)
chart3, chart4 = st.columns(2)
with chart3:
    st.markdown("<div class='chart-card'>", unsafe_allow_html=True)
    st.markdown("#### Relative humidity")
    st.plotly_chart(hum_fig, use_container_width=True, config={"displayModeBar": False})
    st.markdown("</div>", unsafe_allow_html=True)
with chart4:
    st.markdown("<div class='chart-card'>", unsafe_allow_html=True)
    st.markdown("#### Wind & temperature")
    st.plotly_chart(wind_fig, use_container_width=True, config={"displayModeBar": False})
    st.markdown("</div>", unsafe_allow_html=True)

with st.expander("Browse and download weather records"):
    display = city.drop(columns=[temp_col]).copy()
    st.dataframe(display, use_container_width=True, hide_index=True)
    st.download_button("↓  Download filtered data as CSV", data=display.to_csv(index=False).encode("utf-8"),
                       file_name=f"skycast-{location.lower().replace(' ', '-')}.csv", mime="text/csv")

st.divider()
st.markdown("<div class='footer'>SKYCAST &nbsp;·&nbsp; Historical dataset explorer &nbsp;·&nbsp; Python + Streamlit + Plotly</div>", unsafe_allow_html=True)
