"""Interactive geospatial map component for HeatAfter."""

import pandas as pd
import streamlit as st


def render_map_view(df: pd.DataFrame | None = None) -> None:
    """Render the spatial heat and vulnerability map view."""
    st.subheader("Spatial Heat & Vulnerability Map")
    if df is None or df.empty:
        st.info("Load a sample or processed dataset to display spatial heat layers.")
        return

    if {"lat", "lon"}.issubset(df.columns):
        st.map(df[["lat", "lon"]])
    elif {"lat", "lng"}.issubset(df.columns):
        st.map(df[["lat", "lng"]].rename(columns={"lng": "lon"}))
    else:
        st.warning("Dataset is missing 'lat' and 'lon'/'lng' columns required for mapping.")
