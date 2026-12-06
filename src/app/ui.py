"""PredictArena look and feel: one stylesheet and small building blocks used by every page.

Only presentation lives here. Predictions, accounts and data are untouched.
Colours: teal brand, navy text; outcome colours are told apart by label as well as colour.
"""

from __future__ import annotations

import html
import re

import pandas as pd
import streamlit as st

TEAL, TEAL_DARK, TEAL_LIGHT = "#0e8a9e", "#0b6f80", "#e3f2f5"
NAVY, MUTED = "#12233a", "#5b6b7f"
HOME_C, DRAW_C, AWAY_C = "#0e8a9e", "#e0a100", "#3d5a80"
WIN_C, DRAW_PILL, LOSS_C = "#1e9e5a", "#8a94a6", "#d64545"
SMALL_PUSH = 0.05

CSS = f"""
<style>
.block-container {{ padding-top: 4.4rem; max-width: 1080px; }}
h1, h2, h3 {{ color: {NAVY}; letter-spacing: -0.01em; }}
.pa-hero {{ background: linear-gradient(135deg, {TEAL} 0%, {NAVY} 100%); color: #fff; border-radius: 18px;
  padding: 2.4rem 2rem; margin-bottom: 1.2rem; }}
.pa-hero h1 {{ color: #fff; font-size: 2.3rem; line-height: 1.15; margin: 0 0 .6rem; padding: 0; }}
.pa-hero p {{ color: #e6f4f7; font-size: 1.1rem; line-height: 1.55; margin: 0; max-width: 40rem; }}
.pa-head {{ margin: .2rem 0 1rem; }}
.pa-head h1 {{ font-size: 2rem; margin: 0; padding: 0; }}
.pa-head p {{ color: {MUTED}; font-size: 1.05rem; margin: .3rem 0 0; }}
.pa-kicker {{ text-transform: uppercase; letter-spacing: .08em; font-size: .78rem; font-weight: 700;
  color: {TEAL}; margin-bottom: .2rem; }}
.pa-match {{ display: flex; align-items: center; justify-content: space-between; gap: .8rem; flex-wrap: wrap; }}
.pa-match .when {{ color: {MUTED}; font-size: .9rem; min-width: 7.5rem; }}
.pa-match .teams {{ font-weight: 700; font-size: 1.08rem; color: {NAVY}; flex: 1; min-width: 12rem; }}
.pa-match .teams span {{ color: {MUTED}; font-weight: 400; margin: 0 .35rem; }}
.pa-match .meta {{ color: {MUTED}; font-size: .85rem; }}
.pa-verdict {{ display: flex; align-items: center; gap: .7rem; flex-wrap: wrap; margin: .2rem 0 .6rem; }}
.pa-verdict .pick {{ font-size: 1.35rem; font-weight: 700; color: {NAVY}; }}
.pa-badge {{ display: inline-block; padding: .22rem .7rem; border-radius: 999px; font-size: .82rem;
  font-weight: 700; white-space: nowrap; }}
.pa-badge.strong {{ background: #dff3e8; color: #13693c; }}
.pa-badge.clear {{ background: {TEAL_LIGHT}; color: {TEAL_DARK}; }}
.pa-badge.slight {{ background: #fff3d6; color: #8a5a00; }}
.pa-badge.close {{ background: #eceff3; color: #4a5568; }}
.pa-bar {{ display: flex; height: 2.6rem; border-radius: 10px; overflow: hidden; margin: .4rem 0 .3rem; }}
.pa-bar div {{ display: flex; align-items: center; justify-content: center; color: #fff; font-weight: 700;
  font-size: .95rem; min-width: 2.2rem; }}
.pa-legend {{ display: flex; justify-content: space-between; gap: .5rem; color: {MUTED}; font-size: .88rem;
  flex-wrap: wrap; }}
.pa-legend b {{ color: {NAVY}; }}
.pa-reason {{ display: flex; gap: .8rem; align-items: flex-start; padding: .7rem 0;
  border-bottom: 1px solid #e6eaef; }}
.pa-reason:last-child {{ border-bottom: none; }}
.pa-reason .dot {{ flex: none; width: 1.9rem; height: 1.9rem; border-radius: 50%; display: flex;
  align-items: center; justify-content: center; font-size: .8rem; font-weight: 700; color: #fff; }}
.pa-reason .dot.up {{ background: {WIN_C}; }}
.pa-reason .dot.down {{ background: {LOSS_C}; }}
.pa-reason .dot.flat {{ background: {DRAW_PILL}; }}
.pa-reason .title {{ font-weight: 700; color: {NAVY}; }}
.pa-reason .verdict {{ color: {MUTED}; font-weight: 400; }}
.pa-reason .detail {{ color: #3c4a5c; font-size: .95rem; margin-top: .1rem; }}
.pa-form {{ display: inline-flex; gap: .25rem; vertical-align: middle; }}
.pa-form span {{ width: 1.6rem; height: 1.6rem; border-radius: 6px; display: inline-flex; align-items: center;
  justify-content: center; color: #fff; font-weight: 700; font-size: .8rem; }}
.pa-form .W {{ background: {WIN_C}; }} .pa-form .D {{ background: {DRAW_PILL}; }} .pa-form .L {{ background: {LOSS_C}; }}
.pa-compare {{ width: 100%; border-collapse: collapse; font-size: .97rem; }}
.pa-compare td {{ padding: .55rem .4rem; border-bottom: 1px solid #e6eaef; vertical-align: middle; }}
.pa-compare td.lbl {{ color: {MUTED}; text-align: center; font-size: .88rem; }}
.pa-compare td.l {{ text-align: left; font-weight: 600; color: {NAVY}; }}
.pa-compare td.r {{ text-align: right; font-weight: 600; color: {NAVY}; }}
.pa-compare tr.names td {{ font-size: 1.05rem; font-weight: 700; border-bottom: 2px solid {TEAL}; }}
.pa-stat {{ font-size: 2rem; font-weight: 800; color: {TEAL_DARK}; line-height: 1.1; }}
.pa-stat-label {{ color: {MUTED}; font-size: .92rem; }}
.pa-step {{ font-weight: 800; color: {TEAL}; font-size: 1.4rem; }}
.pa-muted {{ color: {MUTED}; }}
div[data-testid="stVerticalBlockBorderWrapper"] {{ border-radius: 14px; }}
@media (max-width: 640px) {{
  .pa-hero {{ padding: 1.6rem 1.2rem; }} .pa-hero h1 {{ font-size: 1.7rem; }}
  .pa-match .when {{ min-width: 0; width: 100%; }} .pa-match .teams {{ min-width: 0; }}
  .pa-head h1 {{ font-size: 1.6rem; }} .pa-bar div {{ font-size: .82rem; }}
}}
@media (prefers-reduced-motion: reduce) {{ * {{ transition: none !important; animation: none !important; }} }}
</style>
"""


def inject_css() -> None:
    st.html(CSS)


def esc(text) -> str:
    return html.escape(str(text))


def page_header(title: str, subtitle: str = "", kicker: str = "") -> None:
    k = f'<div class="pa-kicker">{esc(kicker)}</div>' if kicker else ""
    s = f"<p>{esc(subtitle)}</p>" if subtitle else ""
    st.html(f'<div class="pa-head">{k}<h1>{esc(title)}</h1>{s}</div>')


def hero(title: str, text: str) -> None:
    st.html(f'<div class="pa-hero"><h1>{esc(title)}</h1><p>{esc(text)}</p></div>')


# ---------------------------------------------------------------- predictions
def confidence(p: float, outcomes: int) -> tuple[str, str]:
    """Plain-language confidence for the most likely outcome: (label, css class)."""
    cuts = (0.60, 0.48, 0.40) if outcomes == 3 else (0.75, 0.62, 0.54)
    if p >= cuts[0]:
        return "Strong favourite", "strong"
    if p >= cuts[1]:
        return "Clear favourite", "clear"
    if p >= cuts[2]:
        return "Slight favourite", "slight"
    return "Too close to call", "close"


def verdict(pick: str, p: float, outcomes: int) -> None:
    label, cls = confidence(p, outcomes)
    st.html(f'<div class="pa-verdict"><span class="pick">Prediction: {esc(pick)}</span>'
            f'<span class="pa-badge {cls}">{label} · {p:.0%}</span></div>')


def prob_bar(parts: list[tuple[str, float, str]]) -> None:
    """Stacked bar of chances, e.g. [("Arsenal win", .5, HOME_C), ("Draw", .3, DRAW_C), ...]."""
    segs = "".join(f'<div style="width:{max(p, 0.001) * 100:.1f}%;background:{c}" title="{esc(n)}: {p:.0%}">'
                   f'{p:.0%}</div>' for n, p, c in parts)
    legend = "".join(f'<span><b style="color:{c}">■</b> {esc(n)} <b>{p:.0%}</b></span>' for n, p, c in parts)
    st.html(f'<div class="pa-bar">{segs}</div><div class="pa-legend">{legend}</div>')


PLAIN = [  # technical wording -> everyday wording (display only)
    (r"Team strength \(Elo\)", "Overall team strength"), (r"Overall strength \(Elo\)", "Overall strength"),
    (r"Elo rating", "Strength rating"), (r"(\w+)-court Elo", r"\1-court rating"), (r"Elo gap", "Strength gap"),
    (r"Home / away form", "Home and away record"), (r"Head-to-head$", "Head-to-head record"),
    (r"Rest days", "Rest between games"), (r"Mismatch between teams", "Gap between the teams"),
    (r"Strokes gained per round", "Shots better than an average pro, per round,"),
]


def plain(text: str) -> str:
    for pattern, repl in PLAIN:
        text = re.sub(pattern, repl, text)
    return text


def reasons(factors: pd.DataFrame, towards: str, limit: int | None = None) -> None:
    """Why the prediction came out this way, as plain sentences.
    `push` > 0 supports the favourite (`towards`, e.g. "an Arsenal win")."""
    rows = factors.head(limit) if limit else factors
    items = []
    for _, f in rows.iterrows():
        push = float(f["push"])
        if abs(push) < SMALL_PUSH:
            cls, sym, what = "flat", "•", "makes little difference"
        elif push > 0:
            cls, sym, what = "up", "▲", f"points to {towards}"
        else:
            cls, sym, what = "down", "▼", f"points away from {towards}"
        items.append(f'<div class="pa-reason"><div class="dot {cls}">{sym}</div><div>'
                     f'<div class="title">{esc(plain(f["factor"]))} <span class="verdict">{esc(what)}</span></div>'
                     f'<div class="detail">{esc(plain(str(f["detail"])))}.</div></div></div>')
    st.html("".join(items))


def form_pills(results: list[str] | str) -> str:
    """HTML for W/D/L pills (letters too, so it doesn't rely on colour)."""
    if isinstance(results, str):
        results = results.split()
    if not results:
        return '<span class="pa-muted">no games yet</span>'
    return '<span class="pa-form">' + "".join(f'<span class="{r}">{r}</span>' for r in results) + "</span>"


def compare(left: str, right: str, rows: list[tuple[str, str, str]]) -> None:
    """Side-by-side comparison: rows of (left value HTML, label, right value HTML)."""
    body = "".join(f'<tr><td class="l">{l}</td><td class="lbl">{esc(lbl)}</td><td class="r">{r}</td></tr>'
                   for l, lbl, r in rows)
    st.html(f'<table class="pa-compare"><tr class="names"><td class="l">{esc(left)}</td><td></td>'
            f'<td class="r">{esc(right)}</td></tr>{body}</table>')


def match_row(when: str, home: str, away: str, meta: str = "", sep: str = "vs") -> None:
    st.html(f'<div class="pa-match"><div class="when">{esc(when)}</div><div class="teams">{esc(home)}'
            f'<span>{esc(sep)}</span>{esc(away)}</div><div class="meta">{esc(meta)}</div></div>')


def stat(value: str, label: str) -> None:
    st.html(f'<div class="pa-stat">{esc(value)}</div><div class="pa-stat-label">{esc(label)}</div>')


def results_list(df: pd.DataFrame) -> None:
    """Compact table for a player's / team's recent results (already human-readable columns)."""
    st.dataframe(df, hide_index=True, width="stretch")


# ---------------------------------------------------------------- full match analysis
def _factor_items(factors) -> str:
    items = []
    for k in factors:
        cls, sym = {"for": ("up", "▲"), "against": ("down", "▼")}.get(k.direction, ("flat", "•"))
        items.append(f'<div class="pa-reason"><div class="dot {cls}">{sym}</div>'
                     f'<div class="detail">{_md_bold(esc(k.text))}</div></div>')
    return "".join(items)


def _md_bold(text: str) -> str:
    return re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", text)


def show_analysis(a, title: str, when: str | None = None, metric_labels: list[str] | None = None) -> None:
    """Show any sport's Analysis (src/analysis) in one consistent layout."""
    from src.app.common import DISCLAIMER

    colors = [HOME_C, DRAW_C, AWAY_C] if a.outcomes == 3 else [HOME_C, AWAY_C]
    with st.container(border=True):
        st.subheader(title)
        if when:
            st.caption(when)
        label, cls = confidence(a.chance, a.outcomes)
        ev_label, ev_cls = a.evidence
        st.html(f'<div class="pa-verdict"><span class="pick">Prediction: {esc(a.pick)}</span>'
                f'<span class="pa-badge {cls}">{label} · {a.chance:.0%}</span>'
                f'<span class="pa-badge {ev_cls}">{ev_label}</span></div>')
        cols = st.columns(len(a.probs))
        for col, (name, p), lbl in zip(cols, a.probs.items(), metric_labels or list(a.probs)):
            col.metric(lbl, f"{p:.0%}")
        prob_bar([(n, p, c) for (n, p), c in zip(a.probs.items(), colors)])
        st.info(DISCLAIMER, icon=":material/info:")

        st.markdown("#### In short")
        st.markdown(a.summary)

        st.markdown("#### Why we think so")
        model = [k for k in a.factors if k.kind == "model"]
        context = [k for k in a.factors if k.kind == "context"]
        st.html(_factor_items(model))
        st.caption("▲ supports the prediction · ▼ works against it · • makes little difference. "
                   "Most important first.")
        if context:
            st.markdown("**Also worth knowing**")
            st.html(_factor_items(context))

        for heading, content in a.extra:
            st.markdown(f"#### {heading}")
            if isinstance(content, str):
                st.markdown(content)
            elif isinstance(content, dict):
                cols = st.columns(len(content))
                for col, (name, df) in zip(cols, content.items()):
                    col.markdown(f"**{name}**")
                    if len(df):
                        col.dataframe(df, hide_index=True, width="stretch")
                    else:
                        col.caption("Not played here in our data.")

        st.markdown("#### Last 5")
        cols = st.columns(2)
        for col, name in zip(cols, (a.left, a.right)):
            with col:
                pills = form_pills(a.form.get(name, [])) if a.form.get(name) else ""
                st.html(f'<div style="font-weight:700;margin-bottom:.3rem">{esc(name)} {pills}</div>')
                st.dataframe(a.last5.get(name, pd.DataFrame()), hide_index=True, width="stretch")

        st.markdown("#### Head-to-head")
        st.markdown(a.h2h_note)
        if a.h2h is not None and len(a.h2h):
            st.dataframe(a.h2h, hide_index=True, width="stretch")

        if a.stats:
            st.markdown("#### Comparison")
            compare(a.left, a.right, a.stats)
            if a.stats_note:
                st.caption(a.stats_note)

        st.markdown("#### How complete is this analysis?")
        lines = [f"**{ev_label}.**"]
        lines += [f"- {g}" for g in a.gaps] or ["- We have recent results, statistics and meetings for both sides."]
        if a.missing:
            lines.append("\n**Not included** (no reliable source), so check the news before the game:")
            lines += [f"- {m}" for m in a.missing]
        st.markdown("\n".join(lines))
