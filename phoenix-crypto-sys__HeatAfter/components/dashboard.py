"""Main dashboard layout and component orchestration."""

import streamlit as st

from components.charts import render_charts
from components.map_view import render_map_view


def render_dashboard() -> None:
    """Render the HeatAfter dashboard layout."""
    st.title("HeatAfter")
    st.caption("Post-heatwave impact assessment, vulnerability scoring, and cooling recommendations.")

    col_map, col_charts = st.columns(2)
    with col_map:
        render_map_view()
    with col_charts:
        render_charts()
