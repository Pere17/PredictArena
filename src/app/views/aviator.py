import altair as alt
import numpy as np
import pandas as pd
import streamlit as st

from src.app.common import footer
from src.app.ui import page_header
from src.sim import aviator as av

NOBODY = "Nobody can predict when the plane flies away. Each round is random."
EDUCATIONAL = "Educational tool. Not betting advice."

page_header("Aviator simulator", "Pretend money only. See what really happens to your balance in a crash game.",
            kicker="Learn")
st.warning(f"**{NOBODY}**", icon=":material/flight_takeoff:")
st.info(EDUCATIONAL, icon=":material/school:")

with st.expander("How the game works"):
    st.markdown(f"""
Each round a multiplier starts at 1x and climbs until the plane "flies away" at a random point.
If you cash out before that, you win your bet times your target; if not, you lose your bet.

Where the plane flies away is completely random. The simple rule: your chance of reaching a
target is **0.96 ÷ target**.
At 2x you win 48% of rounds, at 10x 9.6%. Either way, for every ₦100 bet you get back
96 on average: a **4% house edge** on *every* target. Rounds don't depend on earlier rounds,
so no pattern, timing or "signal" can change that.
""")

# ---------------- Settings ----------------
TEAL, TEAL_LIGHT = "#0e8a9e", "#c4e6ec"
st.html(f"""<style>
.st-key-aviator_form {{ background: #ffffff; border-radius: 14px; }}
.st-key-aviator_form [data-testid="stHorizontalBlock"] {{ flex-wrap: nowrap; gap: 1rem; }}
.st-key-aviator_form [data-testid="stColumn"] {{ min-width: 0; }}
.st-key-aviator_form button[kind="primary"] {{ background: {TEAL}; border-color: {TEAL}; border-radius: 10px;
    font-weight: 700; font-size: 1.15rem; padding: 0.7rem 0; }}
.st-key-aviator_form button[kind="primary"]:hover {{ background: #0b7383; border-color: #0b7383; }}
.st-key-aviator_form [data-baseweb="slider"] [role="slider"] {{ background: {TEAL}; box-shadow: none; }}
.pa-odds h3 {{ font-family: Georgia, "Times New Roman", serif; font-weight: 700; font-size: 1.7rem;
    margin: 0.5rem 0 1rem; color: #12233a; }}
.pa-row {{ display: flex; align-items: center; gap: 0.9rem; margin: 0.65rem 0; font-size: 1.1rem; }}
.pa-row .lbl {{ width: 3rem; color: #31333f; }}
.pa-row .track {{ flex: 1; height: 1.5rem; background: {TEAL_LIGHT}; border-radius: 4px; overflow: hidden; }}
.pa-row .fill {{ height: 100%; background: {TEAL}; }}
.pa-row .pct {{ width: 3rem; text-align: right; color: #31333f; }}
.pa-odds p {{ color: #5f6b7a; font-size: 1.05rem; line-height: 1.6; margin-top: 1rem; }}
</style>""")

with st.container(border=True, key="aviator_form"):
    c1, c2 = st.columns(2)
    start = c1.number_input("Starting balance (₦)", min_value=100, max_value=10_000_000, value=10_000, step=500)
    bet = c2.number_input("Bet per round (₦)", min_value=10, max_value=int(start), value=min(500, int(start)),
                          step=50)
    target = st.slider("Cash-out target", min_value=1.1, max_value=10.0, value=2.0, step=0.1, format="%.1fx")
    rounds = st.selectbox("Rounds per run", [100, 1_000, 10_000], index=1)
    run = st.button("Run simulation", type="primary", width="stretch")
    st.caption(f"Pretend naira only. Plays {av.RUNS} separate sessions. At {target:.1f}x you win "
               f"{av.win_chance(target):.0%} of rounds: a win pays ₦{bet * (target - 1):,.0f}, a loss costs ₦{bet:,}.")

if run:
    st.session_state["aviator_seed"] = int(np.random.default_rng().integers(1 << 31))
seed = st.session_state.get("aviator_seed")

# Higher target, lower chance (exact chances: 0.96 / target)
rows = "".join(
    f'<div class="pa-row"><span class="lbl">{t:g}x</span><div class="track"><div class="fill" '
    f'style="width:{av.win_chance(t) * 100:.1f}%"></div></div><span class="pct">{av.win_chance(t):.0%}</span></div>'
    for t in (1.5, 2, 5, 10))
st.html(f'<div class="pa-odds"><h3>Higher target, lower chance</h3>{rows}<p>Winning at a higher cash-out '
        'target is rarer, and the game keeps about 4% of every bet over time.</p></div>')

if seed is None:
    footer()
    st.stop()

r = av.simulate(start, bet, target, rounds, seed=seed)

# ---------------- Results ----------------
st.subheader("Results of 20 runs")
m1, m2, m3, m4 = st.columns(4)
m1.metric("Win rate", f"{r.win_rate:.1%}", help=f"Exact chance at {target:.1f}x: {av.win_chance(target):.1%}")
m2.metric("Average final balance", f"₦{r.average_final:,.0f}", f"{r.average_final - start:+,.0f} vs start")
m3.metric("Longest losing streak", f"{r.losing_streaks.max()}",
          help=f"Average over the 20 runs: {r.losing_streaks.mean():.1f}")
m4.metric("Runs that went broke", f"{r.runs_broke} of {av.RUNS}")
st.markdown(f"**{r.runs_ahead} of {av.RUNS} runs** ended with more than they started. "
            f"Expected loss: about ₦{0.04 * bet:,.0f} per round played.")

# Balance over time: faint line per run, bold average (at most ~500 points per line).
steps = np.unique(np.linspace(0, rounds, min(rounds + 1, 500)).astype(int))
runs_df = pd.DataFrame(r.balances[:, steps].T, columns=[f"Run {i + 1}" for i in range(av.RUNS)])
runs_df["round"] = steps
long = runs_df.melt("round", var_name="run", value_name="balance")
avg = pd.DataFrame({"round": steps, "balance": r.balances[:, steps].mean(axis=0)})
x = alt.X("round:Q", title="Round", scale=alt.Scale(domain=[0, rounds]))
y = alt.Y("balance:Q", title="Balance (pretend ₦)")
faint = alt.Chart(long).mark_line(strokeWidth=1, opacity=0.25, color="#2a78d6").encode(
    x=x, y=y, detail="run:N", tooltip=[alt.Tooltip("run:N", title="Run"), alt.Tooltip("round:Q", title="Round"),
                                      alt.Tooltip("balance:Q", title="Balance", format=",.0f")])
bold = alt.Chart(avg).mark_line(strokeWidth=3, color="#0b3d91").encode(
    x=x, y=y, tooltip=[alt.Tooltip("round:Q", title="Round"),
                       alt.Tooltip("balance:Q", title="Average balance", format=",.0f")])
start_line = alt.Chart(pd.DataFrame({"y": [start]})).mark_rule(strokeDash=[4, 4], color="#898781").encode(y="y:Q")
st.markdown("**Balance over time**")
st.altair_chart((faint + bold + start_line).properties(height=340), width="stretch")
st.caption("Faint lines: each of the 20 runs. Bold line: their average. Dashed line: starting balance. "
           "Some runs go up for a while: that is luck, and the average keeps sliding down.")

sim = av.target_win_rates(rounds=max(rounds, 1000), seed=seed)
st.caption("Simulated win rates this time: " + ", ".join(f"{w['target']} {w['simulated']:.1%}" for w in sim)
           + ". They match the exact chances above, give or take luck.")
st.warning(f"**{NOBODY}**", icon=":material/flight_takeoff:")

# ---------------- Reality check ----------------
st.subheader("Reality check: can a computer predict the next round?")
st.caption("Some apps claim to predict Aviator rounds. We let two pattern-finding computer programs study "
           "15,000 past rounds, then asked them to guess 5,000 new ones: will the next round reach 2x?")


@st.cache_data(show_spinner="Letting the computer study past rounds...")
def check(seed: int) -> dict:
    return av.reality_check(seed=seed)


if st.button("Run the reality check"):
    st.session_state["aviator_check"] = seed
if st.session_state.get("aviator_check") is not None:
    rc = check(st.session_state["aviator_check"])
    labels = ["Computer program A", "Computer program B"]
    rows = [{"Who guessed": "Just always saying the more common answer", "Right guesses": rc["always_guess"]}]
    rows += [{"Who guessed": lbl, "Right guesses": v["accuracy"]} for lbl, v in zip(labels, rc["models"].values())]
    st.dataframe(pd.DataFrame(rows), hide_index=True, width="stretch", column_config={
        "Right guesses": st.column_config.NumberColumn(format="percent")})
    st.markdown("**The computer did no better than simple guessing.** Past rounds tell you nothing about the "
                "next one, so any app that claims to predict Aviator is not telling the truth.")

st.info(EDUCATIONAL, icon=":material/school:")
footer()
