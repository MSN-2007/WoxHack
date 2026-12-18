"""Analytical chart components for HeatAfter."""

import pandas as pd
import plotly.express as px
import streamlit as st


def render_charts(df: pd.DataFrame | None = None) -> None:
    """Render heat exposure and impact distribution charts."""
    st.subheader("Heat Exposure & Impact Trends")
    if df is None or df.empty:
        st.info("No data loaded yet. Add sample data in data/sample/ to render charts.")
        return

    numeric_cols = df.select_dtypes(include="number").columns.tolist()
    if not numeric_cols:
        st.warning("No numeric columns available for plotting.")
        return

    fig = px.histogram(df, x=numeric_cols[0], title=f"Distribution of {numeric_cols[0]}")
    st.plotly_chart(fig, width="stretch")
