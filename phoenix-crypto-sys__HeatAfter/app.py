"""HeatAfter application entry point."""

import streamlit as st

from components.dashboard import render_dashboard


def main() -> None:
    """Configure the page and render the HeatAfter dashboard."""
    st.set_page_config(
        page_title="HeatAfter",
        page_icon="🌡️",
        layout="wide",
    )
    render_dashboard()


if __name__ == "__main__":
    main()
