"""M-Screen R Streamlit portal.

This page is intentionally a zero-data portal. It does not define patient
widgets, receive component values, call a patient-data API, or persist records.
The React application runs in a separate browser origin inside an iframe.
"""
from __future__ import annotations

import os
from urllib.parse import urlparse

import streamlit as st

st.set_page_config(
    page_title="M-Screen R | Privacy Portal",
    page_icon="🧬",
    layout="wide",
    initial_sidebar_state="collapsed",
)


def configured_app_url() -> str:
    """Read the static React app URL; accept HTTPS URLs only."""
    value = os.getenv("MSCREENR_APP_URL", "").strip()
    if not value:
        try:
            value = str(st.secrets.get("MSCREENR_APP_URL", "")).strip()
        except Exception:
            value = ""
    if not value:
        return ""
    parsed = urlparse(value)
    if parsed.scheme != "https" or not parsed.netloc:
        return ""
    return value


APP_URL = configured_app_url()

st.markdown(
    """
    <style>
      .block-container {max-width: 1500px; padding-top: 1.5rem;}
      .mscreen-banner {padding: 1rem 1.2rem; border: 1px solid #b8d9cb;
        border-radius: 12px; background: #effaf4; color: #164b35;}
      .mscreen-note {padding: .9rem 1rem; border: 1px solid #d7e0e8;
        border-radius: 10px; background: #f7f9fb;}
    </style>
    """,
    unsafe_allow_html=True,
)

st.title("M-Screen R")
st.caption("Privacy-first prenatal screening laboratory workspace")

st.markdown(
    "<div class='mscreen-banner'><b>Privacy boundary:</b> This Streamlit page is a portal only. "
    "The patient-facing application runs in a separate browser frame. This page contains no "
    "patient-entry controls and has no code to receive patient records or laboratory results.</div>",
    unsafe_allow_html=True,
)

st.write("")
if APP_URL:
    st.components.v1.iframe(APP_URL, height=1050, scrolling=True)
    st.link_button("Open M-Screen R directly", APP_URL, type="secondary")
else:
    st.warning("The React application URL has not been configured yet.")
    st.markdown(
        "After enabling GitHub Pages for this repository, add the resulting HTTPS URL "
        "as the Streamlit app secret **MSCREENR_APP_URL**. For example: "
        "`https://YOUR-USERNAME.github.io/m-screen-r/`. Then reboot the Streamlit app."
    )

st.markdown("---")
st.subheader("Privacy and browser-storage notes")
st.markdown(
    """
    - Patient and laboratory data are entered into the React application, not into Streamlit widgets.
    - The iframe is not connected to Streamlit's Python runtime with a component-value callback.
    - The React application's IndexedDB and Web Crypto operations execute in the browser.
    - The React app is hosted separately on GitHub Pages; ordinary static-asset requests still expose
      network metadata to the hosting provider, but the app must not include patient values in URLs,
      query strings, asset requests, or referrer data.
    - Because the portal and app use different origins, some browsers may partition or block storage
      in embedded frames. If local records do not persist, use **Open M-Screen R directly**. Do not
      enter real patient data in an embedded session until persistence and privacy tests pass.
    - This deployment is not a substitute for institutional security review, clinical validation,
      access control, backup procedures, or regulatory approval.
    """
)

with st.expander("Technical privacy boundary"):
    st.code(
        "Streamlit portal -> iframe navigation to static React app\n"
        "React browser app -> IndexedDB / Web Crypto / local WASM\n"
        "No Streamlit component value callback\n"
        "No patient-data API, server database, cloud sync, analytics, or telemetry in this portal",
        language="text",
    )
    st.caption(
        "The portal's own hosting/runtime traffic is separate from patient data. "
        "Verify the complete deployed system in browser developer tools before operational use."
    )
