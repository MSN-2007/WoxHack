import os
import html
import streamlit as st
import pandas as pd
import plotly.express as px
import folium
import streamlit.components.v1 as components
import io
import speech_recognition as sr
from streamlit_folium import st_folium

import database
import intelligence


# =====================================================
# PAGE CONFIGURATION
# =====================================================

st.set_page_config(
    page_title="EcoPulse Sentinel",
    page_icon="🌱",
    layout="wide",
    initial_sidebar_state="expanded"
)


# =====================================================
# CUSTOM DESIGN
# =====================================================

st.markdown("""
<style>

@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&display=swap');

html, body, [class*="css"] {
    font-family: 'DM Sans', sans-serif;
}

.stApp {
    background: #F3F7F3;
    color: #18382D;
}

[data-testid="stHeader"] {
    background: #F3F7F3;
}

[data-testid="stSidebar"] {
    background: #102B25;
    border-right: 1px solid #24483C;
}

[data-testid="stSidebar"] * {
    color: #F2F7F2;
}

[data-testid="stSidebar"] [data-testid="stMarkdownContainer"] p {
    color: #C4D5CB;
}

h1, h2, h3 {
    color: #153A2D !important;
    font-weight: 800 !important;
}

p, label {
    color: #466456;
}

.block-container {
    padding-top: 2rem;
    padding-bottom: 3rem;
    max-width: 1500px;
}

div[data-testid="stMetric"] {
    background: #FFFFFF;
    border: 1px solid #DCE9DF;
    border-radius: 16px;
    padding: 20px;
    box-shadow: 0 3px 12px rgba(20, 65, 45, 0.04);
}

div[data-testid="stMetricLabel"] {
    color: #648071;
    font-weight: 600;
}

div[data-testid="stMetricValue"] {
    color: #153A2D;
    font-weight: 800;
}

div[data-testid="stMetricDelta"] {
    color: #23865E;
}

.stButton > button,
.stFormSubmitButton > button {
    background: #176B4A;
    color: white;
    border: none;
    border-radius: 10px;
    padding: 0.55rem 1rem;
    font-weight: 600;
}

.stButton > button:hover,
.stFormSubmitButton > button:hover {
    background: #23865E;
    color: white;
    border: none;
}

div[data-testid="stDataFrame"] {
    background: white;
    border-radius: 12px;
    border: 1px solid #DCE9DF;
}

div[data-testid="stForm"] {
    background: white;
    padding: 22px;
    border: 1px solid #DCE9DF;
    border-radius: 16px;
}

div[data-testid="stVerticalBlockBorderWrapper"] {
    border-radius: 15px;
}

.stSelectbox, .stTextInput, .stTextArea,
.stNumberInput, .stFileUploader {
    border-radius: 10px;
}

.eco-banner {
    background: linear-gradient(120deg, #102B25, #1B5940);
    padding: 30px;
    border-radius: 18px;
    margin-bottom: 25px;
    color: white;
}

.eco-banner h1 {
    color: white !important;
    font-size: 32px;
    margin-bottom: 8px;
}

.eco-banner p {
    color: #D0E5D7;
    margin-bottom: 0;
}

.section-label {
    color: #39835D;
    font-size: 12px;
    font-weight: 800;
    letter-spacing: 2px;
    text-transform: uppercase;
}

.incident-card {
    background: white;
    border: 1px solid #DCE9DF;
    border-radius: 15px;
    padding: 20px;
    margin-bottom: 15px;
}

.incident-card h3 {
    margin-top: 0;
}

.small-muted {
    color: #789084;
    font-size: 13px;
}

div[data-testid="stAlert"] {
    border-radius: 12px;
}

footer {
    visibility: hidden;
}

</style>
""", unsafe_allow_html=True)


# =====================================================
# DATABASE AND INTELLIGENCE
# =====================================================

database.init_db()

reports = database.get_reports()

df = pd.DataFrame(reports)

analysed = intelligence.analyse(reports)


# =====================================================
# HELPER FUNCTIONS
# =====================================================

def priority_label(score):

    if score >= 75:
        return "Critical"

    elif score >= 50:
        return "High"

    elif score >= 30:
        return "Moderate"

    return "Low"


def severity_colour(severity):

    colours = {
        "Low": "#39A66B",
        "Medium": "#D9B34A",
        "High": "#E78B3D",
        "Critical": "#D84D4D"
    }

    return colours.get(severity, "#80958A")


def safe_text(value):

    if pd.isna(value):
        return "Not available"

    return html.escape(str(value))


# =====================================================
# SIDEBAR NAVIGATION
# =====================================================

with st.sidebar:

    st.markdown(
        """
        <div style="padding:20px 5px 15px;">
            <div style="font-size:38px;">🌱</div>
            <h1 style="color:white!important;font-size:28px;">
                EcoPulse
            </h1>
            <p style="color:#A9C5B5;">
                Environmental Intelligence
            </p>
        </div>
        """,
        unsafe_allow_html=True
    )

    st.divider()

    page = st.radio(
        "NAVIGATION",
        [
            "Command Centre",
            "Submit Report",
            "Intelligence Map",
            "Incident Intelligence",
            "Incident Tracker"
        ],
        label_visibility="visible"
    )

    st.divider()

    st.markdown(
        """
        <div style="padding:10px 5px;">
            <p style="color:#B7CCBF;font-size:13px;">
                ENVIRONMENTAL MONITORING
            </p>
            <p style="color:#8FA99A;font-size:12px;">
                EcoPulse Sentinel<br>
                Hackathon Prototype
            </p>
        </div>
        """,
        unsafe_allow_html=True
    )


# =====================================================
# MAIN HEADER
# =====================================================

st.markdown(
    """
    <div class="eco-banner">
        <div class="section-label" style="color:#9CD5B2;">
            COMMUNITY POWERED ENVIRONMENTAL INTELLIGENCE
        </div>
        <h1>EcoPulse Sentinel</h1>
        <p>
            Detect environmental patterns. Identify monitoring gaps.
            Prioritise action through community intelligence.
        </p>
    </div>
    """,
    unsafe_allow_html=True
)


# =====================================================
# COMMAND CENTRE
# =====================================================

if page == "Command Centre":

    st.markdown(
        '<p class="section-label">LIVE OVERVIEW</p>',
        unsafe_allow_html=True
    )

    st.subheader("Environmental Command Centre")

    total = len(df)

    hotspot_count = (
        int(analysed.loc[
            analysed["hotspot"], "cluster"
        ].nunique())
        if total else 0
    )

    silent_count = len(
        intelligence.detect_silent_zones(reports)
    )

    open_count = (
        int((df["status"] != "Resolved").sum())
        if total else 0
    )

    critical_count = (
        int((df["severity"] == "Critical").sum())
        if total else 0
    )

    # KPI CARDS

    c1, c2, c3, c4 = st.columns(4)

    c1.metric("Total Reports", total)
    c2.metric("Hotspots", hotspot_count)
    c3.metric("Potential Monitoring Gaps", silent_count)
    c4.metric("Open Incidents", open_count)

    st.write("")

    # CHARTS

    left, right = st.columns([1.15, 0.85])

    with left:

        st.subheader("Reports by Category")

        if total:

            category_counts = (
                df["category"]
                .value_counts()
                .rename_axis("Category")
                .reset_index(name="Reports")
            )

            chart = px.bar(
                category_counts,
                x="Category",
                y="Reports",
                color="Reports",
                color_continuous_scale=[
                    "#C6E4D1",
                    "#55A978",
                    "#176B4A"
                ],
                text="Reports"
            )

            chart.update_layout(
                template="plotly_white",
                paper_bgcolor="rgba(0,0,0,0)",
                plot_bgcolor="rgba(0,0,0,0)",
                font_color="#18382D",
                coloraxis_showscale=False,
                margin=dict(l=10, r=10, t=20, b=10),
                xaxis_title="Environmental Category",
                yaxis_title="Number of Reports"
            )

            chart.update_traces(
                textposition="outside",
                marker_line_width=0
            )

            st.plotly_chart(
                chart,
                use_container_width=True
            )

        else:

            st.info("No environmental reports available yet.")

    with right:

        st.subheader("Severity Mix")

        if total:

            severity_counts = (
                df["severity"]
                .value_counts()
                .rename_axis("Severity")
                .reset_index(name="Reports")
            )

            pie = px.pie(
                severity_counts,
                names="Severity",
                values="Reports",
                hole=0.65,
                color="Severity",
                color_discrete_map={
                    "Low": "#39A66B",
                    "Medium": "#D9B34A",
                    "High": "#E78B3D",
                    "Critical": "#D84D4D"
                }
            )

            pie.update_layout(
                template="plotly_white",
                paper_bgcolor="rgba(0,0,0,0)",
                plot_bgcolor="rgba(0,0,0,0)",
                font_color="#18382D",
                margin=dict(l=5, r=5, t=15, b=5),
                legend_title_text=""
            )

            st.plotly_chart(
                pie,
                use_container_width=True
            )

        else:

            st.info("No severity data available.")

    st.divider()

    # RECENT REPORTS

    st.subheader("Recent Environmental Reports")

    if total:

        recent = df[
            [
                "id",
                "created_at",
                "category",
                "severity",
                "status"
            ]
        ].head(8).copy()

        recent.columns = [
            "Report ID",
            "Submitted",
            "Category",
            "Severity",
            "Status"
        ]

        st.dataframe(
            recent,
            use_container_width=True,
            hide_index=True
        )

    else:

        st.info("No reports submitted yet.")

    st.divider()

    # TOP PRIORITY INCIDENTS

    st.subheader("Priority Intelligence")

    if total:

        top_reports = analysed.sort_values(
            "priority",
            ascending=False
        ).head(3)

        for _, report in top_reports.iterrows():

            with st.container(border=True):

                st.markdown(
                    f"### Incident #{int(report['id'])} "
                    f"· {safe_text(report['category'])}"
                )

                a, b, c = st.columns(3)

                a.metric(
                    "Priority",
                    f"{report['priority']:.1f}/100"
                )

                b.metric(
                    "Related Reports",
                    int(report["related_count"])
                )

                c.metric(
                    "Confidence Indicator",
                    f"{report['confidence']}/100"
                )

                st.write(
                    f"**Severity:** {report['severity']}"
                )

                st.write(
                    f"**Evidence:** {report['verification_status']}"
                )

                st.write(
                    f"**Current Status:** {report['status']}"
                )

    else:

        st.info(
            "Priority intelligence will appear when reports are submitted."
        )

    st.caption(
        "Priority and confidence values are prototype indicators, "
        "not verified environmental measurements."
    )
    # =====================================================

# =====================================================
# SUBMIT ENVIRONMENTAL REPORT
# =====================================================

elif page == "Submit Report":

    st.markdown(
        '<p class="section-label">COMMUNITY CONTRIBUTION</p>',
        unsafe_allow_html=True
    )

    st.subheader("Submit an Environmental Report")

    st.write(
        "Help identify environmental issues by submitting "
        "an observation with its location and supporting evidence."
    )

    # ------------------------------------------
    # LOCATION PICKER
    # ------------------------------------------

    st.markdown("### Select Report Location")

    # Initialise location values

    if "latitude_input" not in st.session_state:
        st.session_state["latitude_input"] = 17.3850

    if "longitude_input" not in st.session_state:
        st.session_state["longitude_input"] = 78.4867

    # Create map

    location_map = folium.Map(
        location=[
            st.session_state["latitude_input"],
            st.session_state["longitude_input"]
        ],
        zoom_start=12,
        tiles="OpenStreetMap"
    )

    # Show selected location marker

    folium.Marker(
        location=[
            st.session_state["latitude_input"],
            st.session_state["longitude_input"]
        ],
        tooltip="Selected report location",
        icon=folium.Icon(color="green")
    ).add_to(location_map)

    st.info(
        "Click on the map to select the exact location "
        "where the environmental issue occurred."
    )

    # Display interactive map

    map_result = st_folium(
        location_map,
        width=None,
        height=450,
        key="report_location_picker"
    )

    # Update coordinates when user clicks the map

    if map_result and map_result.get("last_clicked"):

        clicked_lat = map_result["last_clicked"]["lat"]
        clicked_lon = map_result["last_clicked"]["lng"]

        st.session_state["latitude_input"] = clicked_lat
        st.session_state["longitude_input"] = clicked_lon

    # Display selected coordinates

    st.success(
        f"Selected Location: "
        f"{st.session_state['latitude_input']:.6f}, "
        f"{st.session_state['longitude_input']:.6f}"
    )

   
    # ------------------------------------------
    # VOICE-TO-ECO REPORT
    # ------------------------------------------

    st.markdown("### 🎙️ Voice-to-Eco Report")

    st.caption(
        "Record your environmental complaint in English, Tamil or Telugu."
    )

    voice_language = st.selectbox(
        "Choose your language",
        ["English", "Tamil", "Telugu"],
        key="voice_language"
    )

    language_codes = {
        "English": "en-IN",
        "Tamil": "ta-IN",
        "Telugu": "te-IN"
    }

    audio_value = st.audio_input(
        "Record your environmental complaint",
        key="eco_voice_recorder"
    )

    if st.button("Convert Speech to Text"):

        if audio_value is None:
            st.warning("Please record your complaint first.")

        else:
            try:
                recognizer = sr.Recognizer()

                audio_bytes = audio_value.getvalue()

                with sr.AudioFile(io.BytesIO(audio_bytes)) as source:
                    audio_data = recognizer.record(source)

                with st.spinner("Converting speech into text..."):

                    transcript = recognizer.recognize_google(
                        audio_data,
                        language=language_codes[voice_language]
                    )

                st.session_state["voice_transcription"] = transcript

                st.success("Speech converted successfully!")

                st.text_area(
                    "Recognised Speech",
                    value=transcript,
                    height=120,
                    disabled=True
                )

                st.info(
                    "Your transcript will be inserted into the "
                    "existing report description."
                )

            except sr.UnknownValueError:
                st.error(
                    "Speech could not be understood. "
                    "Please record again."
                )

            except sr.RequestError as error:
                st.error(
                    f"Speech recognition service unavailable: {error}"
                )

            except Exception as error:
                st.error(f"Recording error: {error}")

    st.divider()


    # ------------------------------------------
    # REPORT SUBMISSION FORM
    # ------------------------------------------

    with st.form(
        "report_form",
        clear_on_submit=True
    ):

        col1, col2 = st.columns(2)

        with col1:

            category = st.selectbox(
                "Environmental Issue",
                [
                    "Water pollution",
                    "Illegal dumping",
                    "Deforestation",
                    "Air pollution",
                    "Wildlife concern",
                    "Other"
                ]
            )

            severity = st.selectbox(
                "Severity",
                [
                    "Low",
                    "Medium",
                    "High",
                    "Critical"
                ]
            )

            latitude = st.number_input(
                "Latitude",
                format="%.6f",
                key="latitude_input"
            )

        with col2:

            longitude = st.number_input(
                "Longitude",
                format="%.6f",
                key="longitude_input"
            )

            photo = st.file_uploader(
                "Upload Evidence Photograph",
                type=["jpg", "jpeg", "png"]
            )

       
        description = st.text_area(
            "Describe the environmental issue",
            value=st.session_state.get("voice_transcription", ""),
            placeholder=(
                "Describe what you observed, the location "
                "and any relevant details..."
            )
        )


        st.caption(
            "Select a location on the map above. "
            "You can also adjust the coordinates manually."
        )

        submit = st.form_submit_button(
            "Submit Environmental Report",
            type="primary",
            use_container_width=True
        )

        if submit:

            if not description.strip():

                st.error("Please enter a report description.")

            elif not (
                -90 <= latitude <= 90
                and -180 <= longitude <= 180
            ):

                st.error("Please enter valid geographic coordinates.")

            else:

                result = database.add_report(
                    category,
                    severity,
                    description,
                    latitude,
                    longitude,
                    photo.getvalue() if photo else None,
                    photo.name if photo else None
                )

                st.success(
                    f"Environmental Report "
                    f"#{result['report_id']} submitted successfully!"
                )

                if result["duplicate_of"]:

                    st.warning(
                        "Duplicate image detected. "
                        f"It matches report #{result['duplicate_of']}."
                    )

                st.info(
                    "Your report has been stored and is awaiting evidence review."
                )
                st.session_state["voice_transcription"] = ""


# =====================================================
# INTELLIGENCE MAP
# =====================================================

elif page == "Intelligence Map":

    st.markdown(
        '<p class="section-label">GEOSPATIAL INTELLIGENCE</p>',
        unsafe_allow_html=True
    )

    st.subheader("Environmental Intelligence Map")

    st.caption(
        "Explore environmental observations, geographic clusters "
        "and areas with limited reporting activity."
    )

    layers = st.multiselect(
        "Map Layers",
        [
            "Environmental Reports",
            "Potential Hotspots",
            "Silent Zones"
        ],
        default=[
            "Environmental Reports",
            "Potential Hotspots",
            "Silent Zones"
        ]
    )

    if df.empty:

        st.info("Submit environmental reports to populate the map.")

    else:

        valid_df = df.dropna(
            subset=["latitude", "longitude"]
        )

        if valid_df.empty:

            st.warning("No valid geographic coordinates are available.")

        else:

            m = folium.Map(
                location=[
                    float(valid_df["latitude"].mean()),
                    float(valid_df["longitude"].mean())
                ],
                zoom_start=12,
                tiles="OpenStreetMap"
            )

            # ENVIRONMENTAL REPORTS

            if "Environmental Reports" in layers:

                for _, report in analysed.sort_values("id", ascending=True).iterrows():

                    if pd.isna(report["latitude"]) or pd.isna(report["longitude"]):
                        continue

                    colour = severity_colour(report["severity"])

                    popup = folium.Popup(
                        f"""
                        <b>Incident #{int(report['id'])}</b><br>
                        Category: {html.escape(str(report['category']))}<br>
                        Severity: {html.escape(str(report['severity']))}<br>
                        Priority: {report['priority']:.1f}/100<br>
                        Status: {html.escape(str(report['status']))}
                        """,
                        max_width=280
                    )

                    folium.CircleMarker(
                        location=[
                            float(report["latitude"]),
                            float(report["longitude"])
                        ],
                        radius=10,
                        color=colour,
                        fill=True,
                        fill_color=colour,
                        fill_opacity=0.85,
                        popup=popup,
                        tooltip=f"Incident #{int(report['id'])}"
                    ).add_to(m)

            # HOTSPOTS

            if "Potential Hotspots" in layers:

                clustered = analysed[
                    analysed["cluster"] >= 0
                ]

                if not clustered.empty:

                    for cluster_id, group in clustered.groupby("cluster"):

                        center_lat = float(group["latitude"].mean())
                        center_lon = float(group["longitude"].mean())

                        folium.Circle(
                            location=[
                                center_lat,
                                center_lon
                            ],
                            radius=450,
                            color="#E78B3D",
                            fill=True,
                            fill_color="#E78B3D",
                            fill_opacity=0.15,
                            tooltip=(
                                f"Potential Hotspot | "
                                f"{len(group)} related reports"
                            )
                        ).add_to(m)

            # SILENT ZONE DETECTION

            if "Silent Zones" in layers:

                st.markdown("### Silent Zone Detection")

                # Define map boundaries with a small margin

                min_lat = float(valid_df["latitude"].min() - 0.04)
                max_lat = float(valid_df["latitude"].max() + 0.04)
                min_lon = float(valid_df["longitude"].min() - 0.04)
                max_lon = float(valid_df["longitude"].max() + 0.04)

                # Detect areas with zero or one report

                gaps = intelligence.detect_silent_zones(
                    reports,
                    bounds=(
                        min_lat,
                        max_lat,
                        min_lon,
                        max_lon
                    ),
                    grid_size=0.02
                )

                # Display summary

                if gaps.empty:

                    st.success(
                        "No potential monitoring gaps were identified."
                    )

                else:

                    gap_count = len(gaps)

                    zero_report_cells = int(
                        (gaps["report_count"] == 0).sum()
                    )

                    low_report_cells = int(
                        (gaps["report_count"] == 1).sum()
                    )

                    st.info(
                        f"Potential monitoring gaps identified: {gap_count}"
                    )

                    col1, col2, col3 = st.columns(3)

                    col1.metric(
                        "Total Gap Cells",
                        gap_count
                    )

                    col2.metric(
                        "Zero Report Areas",
                        zero_report_cells
                    )

                    col3.metric(
                        "Low Report Areas",
                        low_report_cells
                    )

                    # Draw monitoring gap rectangles

                    for _, cell in gaps.iterrows():

                        report_count = int(cell["report_count"])

                        if report_count == 0:

                            zone_color = "#D9B34A"
                            zone_label = "No reports"

                        else:

                            zone_color = "#E89B42"
                            zone_label = "Low reporting activity"

                        folium.Rectangle(
                            bounds=[
                                [cell["south"], cell["west"]],
                                [cell["north"], cell["east"]]
                            ],
                            color=zone_color,
                            weight=1,
                            fill=True,
                            fill_color=zone_color,
                            fill_opacity=0.20,
                            tooltip=(
                                f"{zone_label} | "
                                f"Reports: {report_count}"
                            )
                        ).add_to(m)

                st.caption(
                    "Yellow/orange grid cells represent areas with "
                    "zero or one environmental report."
                )

            # DISPLAY MAP

            st_folium(
                m,
                width=None,
                height=580
            )

            # MAP LEGEND

            st.markdown("### Map Legend")

            l1, l2, l3, l4 = st.columns(4)

            l1.markdown("🟢 Low severity")
            l2.markdown("🟡 Medium severity")
            l3.markdown("🟠 High severity")
            l4.markdown("🔴 Critical severity")

            st.markdown(
                "🟨 **Silent Zones:** Areas with zero or one report"
            )

            st.warning(
                "Important: Areas with zero or limited reports "
                "indicate potential environmental monitoring gaps. "
                "They are not proof of environmental cleanliness "
                "or pollution."
            )


# =====================================================
# INCIDENT INTELLIGENCE
# =====================================================

elif page == "Incident Intelligence":

    st.markdown(
        '<p class="section-label">INCIDENT ANALYSIS</p>',
        unsafe_allow_html=True
    )

    st.subheader("Environmental Incident Intelligence")

    st.caption(
        "Prioritised environmental observations with geographic "
        "corroboration and evidence review indicators."
    )

    if df.empty:

        st.info("No incidents available.")

    else:

        sort_option = st.selectbox(
            "Sort incidents by",
            [
                "Highest Priority",
                "Most Recent",
                "Highest Severity"
            ]
        )

        cards_df = analysed.copy()

        if sort_option == "Highest Priority":

            cards_df = cards_df.sort_values(
                "priority",
                ascending=False
            )

        elif sort_option == "Most Recent":

            cards_df = cards_df.sort_values(
                "created_at",
                ascending=False
            )

        else:

            severity_order = {
                "Low": 1,
                "Medium": 2,
                "High": 3,
                "Critical": 4
            }

            cards_df["_severity_order"] = (
                cards_df["severity"].map(severity_order)
            )

            cards_df = cards_df.sort_values(
                "_severity_order",
                ascending=False
            )

        for _, report in cards_df.iterrows():

            with st.container(border=True):

                col1, col2 = st.columns([3, 1])

                with col1:

                    st.markdown(
                        f"### Incident #{int(report['id'])} "
                        f"· {safe_text(report['category'])}"
                    )

                    st.write(
                        safe_text(report["description"])
                    )

                    st.caption(
                        f"Submitted: {report['created_at']}"
                    )

                    st.write(
                        f"**Severity:** {report['severity']}"
                    )

                    st.write(
                        f"**Status:** {report['status']}"
                    )

                    st.write(
                        f"**Evidence Review:** {report['verification_status']}"
                    )

                    if report["hotspot"]:

                        st.success(
                            f"Potential hotspot · "
                            f"{report['related_count']} related reports"
                        )

                    else:

                        st.info("No geographic cluster detected.")

                with col2:

                    st.metric(
                        "Priority",
                        f"{report['priority']:.1f}/100"
                    )

                    st.metric(
                        "Confidence",
                        f"{report['confidence']}/100"
                    )

                    st.caption(
                        priority_label(report["priority"])
                    )

                image_path = report.get("image_path")

                if (
                    isinstance(image_path, str)
                    and image_path
                    and os.path.exists(image_path)
                ):

                    st.image(
                        image_path,
                        caption="Submitted evidence",
                        width=280
                    )

    st.caption(
        "Priority is a heuristic prototype score. Confidence is a "
        "corroboration indicator based on geographically related reports. "
        "Neither represents verified environmental measurements."
    )


# =====================================================
# INCIDENT TRACKER
# =====================================================

elif page == "Incident Tracker":

    st.markdown(
        '<p class="section-label">INCIDENT MANAGEMENT</p>',
        unsafe_allow_html=True
    )

    st.subheader("Environmental Incident Lifecycle")

    st.caption(
        "Monitor report progress and manage evidence verification."
    )

    if df.empty:

        st.info("No incidents available.")

    else:

        display_df = df[
            [
                "id",
                "created_at",
                "category",
                "severity",
                "verification_status",
                "status"
            ]
        ].copy()

        display_df.columns = [
            "Report ID",
            "Submitted",
            "Category",
            "Severity",
            "Evidence Review",
            "Current Status"
        ]

        st.dataframe(
            display_df,
            use_container_width="stretch",
            hide_index=True
        )

        st.divider()

        report_id = st.selectbox(
            "Select Incident",
            df["id"].astype(int).tolist()
        )

        selected = df[
            df["id"] == report_id
        ].iloc[0]

        st.markdown(
            f"### Incident #{report_id} · {selected['category']}"
        )

        col1, col2 = st.columns(2)

        with col1:

            st.markdown("#### Update Incident Status")

            current_status = selected["status"]

            status_index = (
                database.STATUSES.index(current_status)
                if current_status in database.STATUSES
                else 0
            )

            new_status = st.selectbox(
                "Lifecycle Stage",
                database.STATUSES,
                index=status_index,
                key="status_select"
            )

            if st.button(
                "Save Incident Status",
                use_container_width=True
            ):

                database.update_status(
                    report_id,
                    new_status
                )

                st.success("Incident status updated.")

                st.rerun()

        with col2:

            st.markdown("#### Update Evidence Review")

            current_verification = selected["verification_status"]

            verification_index = (
                database.VERIFICATION_STATUSES.index(
                    current_verification
                )
                if current_verification in database.VERIFICATION_STATUSES
                else 0
            )

            new_verification = st.selectbox(
                "Evidence Review Stage",
                database.VERIFICATION_STATUSES,
                index=verification_index,
                key="verification_select"
            )

            if st.button(
                "Save Evidence Review",
                use_container_width=True
            ):

                database.update_verification(
                    report_id,
                    new_verification
                )

                st.success("Evidence review updated.")

                st.rerun()

        st.divider()

        st.markdown("#### Incident Lifecycle")

        for status in database.STATUSES:

            if status == selected["status"]:

                st.success(
                    f"● {status} — Current Stage"
                )

            else:

                st.write(f"○ {status}")

        st.warning(
            "Updating a lifecycle stage does not independently "
            "confirm that an environmental issue has been resolved."
        )


# =====================================================
# FOOTER
# =====================================================

st.divider()

st.markdown(
    """
    <div style="text-align:center;padding:15px;">
        <p style="color:#47735B;font-weight:700;">
            🌱 EcoPulse Sentinel
        </p>
        <p style="color:#82998B;font-size:12px;">
            Community-powered Environmental Intelligence Platform
            · Hackathon Prototype
        </p>
        <p style="color:#82998B;font-size:11px;">
            Demonstration indicators are not verified environmental findings.
        </p>
    </div>
    """,
    unsafe_allow_html=True
)