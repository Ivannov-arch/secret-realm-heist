"""Mix voiceover + ducked Wuxia score + bespoke Wuxia foley SFX -> two-pass loudnorm -14 LUFS master_a.wav."""
import json
import os
import subprocess
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt
from scipy.ndimage import uniform_filter1d

SR = 48000
DURATION = 90.0
BASE = r"C:\Coding\Hackathons\2026\secret-realm-heist\promo-video"
TIMING_PATH = os.path.join(BASE, r"version-a\audio\voice_timing.json")
VOICE_PATH = os.path.join(BASE, r"version-a\audio\voice_track.wav")
SCORE_PATH = os.path.join(BASE, r"shared\wuxia_score.wav")
RAW_MIX_PATH = os.path.join(BASE, r"version-a\audio\raw_mix_a.wav")
MASTER_PATH = os.path.join(BASE, r"version-a\assets\audio\master_a.wav")

def add_st(buf, sig, start_s, gain=1.0, pan=0.0):
    i0 = int(round(start_s * SR))
    if sig.ndim == 1:
        a = (pan + 1.0) * np.pi / 4.0
        st = np.stack([sig * np.cos(a), sig * np.sin(a)], axis=1)
    else:
        st = sig
    if i0 >= len(buf) or i0 + len(st) <= 0:
        return
    ss = max(0, -i0)
    ds = max(0, i0)
    ln = min(len(st) - ss, len(buf) - ds)
    if ln > 0:
        buf[ds : ds + ln] += st[ss : ss + ln] * gain

def ink_whoosh(dur=0.52, f0=220.0, f1=1450.0, pan_from=-0.6, pan_to=0.6, seed=1):
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    t = np.linspace(0, 1, n)
    noise = rng.standard_normal(n).astype(np.float32)
    # Time-varying sweep via two blended bands
    lo_sig = sosfilt(butter(2, [f0 * 0.7, f0 * 1.9], btype="band", fs=SR, output="sos"), noise)
    hi_sig = sosfilt(butter(2, [f1 * 0.65, f1 * 1.4], btype="band", fs=SR, output="sos"), noise)
    sig = lo_sig * (1.0 - t) + hi_sig * t
    env = np.sin(np.pi * t) ** 1.7
    sig = sig * env
    sig /= np.max(np.abs(sig)) + 1e-6
    pan = pan_from + (pan_to - pan_from) * t
    a = (pan + 1.0) * np.pi / 4.0
    return np.stack([sig * np.cos(a), sig * np.sin(a)], axis=1).astype(np.float32) * 0.36

def bronze_bell(dur=5.8, base=146.83, amp=0.58):
    """Deep ancient temple bronze bell for The Elder's S.T.A.R. moment."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    partials = [
        (0.5, 0.55, 0.42),
        (1.0, 1.00, 0.58),
        (1.19, 0.45, 0.75),
        (1.56, 0.36, 0.90),
        (2.00, 0.48, 1.15),
        (2.74, 0.25, 1.65),
        (3.81, 0.14, 2.30),
    ]
    sig = np.zeros(n, dtype=np.float32)
    for ratio, g, d in partials:
        sig += np.sin(2 * np.pi * base * ratio * t) * g * np.exp(-t * d)
    # Slow metallic shimmer beating
    sig *= (1.0 + 0.08 * np.sin(2 * np.pi * 1.7 * t))
    atk = min(int(0.008 * SR), n)
    sig[:atk] *= np.linspace(0, 1, atk)
    sig /= np.max(np.abs(sig)) + 1e-6
    return (sig * amp).astype(np.float32)

def qi_slash(dur=0.28, seed=11):
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    t = np.linspace(0, 1, n)
    noise = rng.standard_normal(n).astype(np.float32)
    sw = sosfilt(butter(2, [950, 5200], btype="band", fs=SR, output="sos"), noise) * np.exp(-t * 10.0)
    z = np.sin(2 * np.pi * (1600 - 1100 * t) * (t * dur)) * np.exp(-t * 14.0) * 0.4
    sig = sw * 0.8 + z
    sig /= np.max(np.abs(sig)) + 1e-6
    return (sig * 0.40).astype(np.float32)

def alarm_chime(dur=1.1, freq=1046.5):
    n = int(dur * SR)
    t = np.arange(n) / SR
    sig = (
        np.sin(2 * np.pi * freq * t) * np.exp(-t * 3.4)
        + 0.45 * np.sin(2 * np.pi * freq * 1.498 * t) * np.exp(-t * 4.5)
        + 0.25 * np.sin(2 * np.pi * freq * 2.75 * t) * np.exp(-t * 6.5)
    )
    atk = min(int(0.005 * SR), n)
    sig[:atk] *= np.linspace(0, 1, atk)
    sig /= np.max(np.abs(sig)) + 1e-6
    return (sig * 0.28).astype(np.float32)

def shadow_veil(dur=0.85, seed=23):
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    t = np.linspace(0, 1, n)
    noise = rng.standard_normal(n).astype(np.float32)
    w = sosfilt(butter(2, [320, 2200], btype="band", fs=SR, output="sos"), noise)
    sub = np.sin(2 * np.pi * (140 - 70 * t) * (t * dur)) * 0.4
    env = (np.sin(np.pi * t) ** 1.4)
    sig = (w * 0.8 + sub * 0.5) * env
    sig /= np.max(np.abs(sig)) + 1e-6
    return (sig * 0.34).astype(np.float32)

def jade_thunder(dur=1.6, seed=37):
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    t = np.arange(n) / SR
    # Sub boom + crisp electric crack
    sub = np.sin(2 * np.pi * np.cumsum(42 + 125 * np.exp(-t * 16.0)) / SR) * np.exp(-t * 3.2)
    crack = sosfilt(butter(2, [1200, 6800], btype="band", fs=SR, output="sos"), rng.standard_normal(n)) * np.exp(-t * 18.0)
    rumble = sosfilt(butter(2, [60, 240], btype="band", fs=SR, output="sos"), rng.standard_normal(n)) * np.exp(-t * 2.1)
    sig = 0.65 * sub + 0.55 * crack + 0.45 * rumble
    sig /= np.max(np.abs(sig)) + 1e-6
    return (sig * 0.58).astype(np.float32)

def main():
    tj = json.load(open(TIMING_PATH, encoding="utf-8"))
    scenes = {s["id"]: s for s in tj["scenes"]}
    voice, sr_v = sf.read(VOICE_PATH, dtype="float32")
    score, sr_s = sf.read(SCORE_PATH, dtype="float32")
    assert sr_v == SR and sr_s == SR

    n_total = int(DURATION * SR)
    voice = voice[:n_total] if len(voice) >= n_total else np.pad(voice, ((0, n_total - len(voice)), (0, 0)))
    score = score[:n_total] if len(score) >= n_total else np.pad(score, ((0, n_total - len(score)), (0, 0)))

    # Build smooth voice-ducking envelope (0.17 under speech, 0.40 in gaps, 0.03 around Elder's whisper!)
    v_mono = np.max(np.abs(voice), axis=1)
    env_raw = uniform_filter1d(v_mono, size=int(0.18 * SR))
    talking = (env_raw > 0.015).astype(np.float32)
    talk_smooth = uniform_filter1d(talking, size=int(0.35 * SR))
    music_gain = 0.42 - 0.25 * np.clip(talk_smooth, 0.0, 1.0)  # 0.42 idle -> 0.17 under voice

    # Dramatic hush around The Elder's bronze bell + quote
    bell_t = float(tj["elder_bell_time"])
    q_end = float(tj["elder_quote_end"])
    t_ax = np.arange(n_total) / SR
    hush = np.ones(n_total, dtype=np.float32)
    mask_h = (t_ax >= bell_t - 0.6) & (t_ax <= q_end + 0.5)
    hush[mask_h] = 0.08
    hush = uniform_filter1d(hush, size=int(0.45 * SR))
    music_gain *= hush

    # Lift score slightly in final 3.2s end card hold after voice ends
    sp_end = float(tj["speech_end"])
    tail_lift = np.where(t_ax > sp_end + 0.25, 0.55, 0.0).astype(np.float32)
    music_gain = np.clip(music_gain + tail_lift * 0.22, 0.02, 0.55)

    # Fade music smoothly out in last 2.2s
    fo = int(2.2 * SR)
    music_gain[-fo:] *= np.linspace(1.0, 0.0, fo)

    sfx = np.zeros((n_total, 2), dtype=np.float32)
    # Sync hits 1 frame (+0.033s) after visual transition
    d1 = 0.033
    add_st(sfx, ink_whoosh(0.55, 190, 1300, -0.7, 0.6, seed=1), scenes["s02_pain"]["start"] + d1, 0.72)
    add_st(sfx, ink_whoosh(0.62, 240, 1650, 0.7, -0.7, seed=2), scenes["s03_reveal"]["start"] + d1, 0.85)
    add_st(sfx, ink_whoosh(0.48, 210, 1200, -0.5, 0.7, seed=3), scenes["s04_run1_rival"]["start"] + d1, 0.65)
    add_st(sfx, qi_slash(0.28, seed=11), scenes["s04_run1_rival"]["start"] + 4.8, 0.68, pan=-0.2)
    add_st(sfx, qi_slash(0.26, seed=12), scenes["s04_run1_rival"]["start"] + 8.6, 0.60, pan=0.25)

    # Elder Run 2 ambush + trap bell + S.T.A.R. moment deep bronze bell!
    add_st(sfx, alarm_chime(1.0, 987.77), scenes["s05_elder_read"]["start"] + 3.4, 0.72, pan=0.18)
    add_st(sfx, bronze_bell(6.2, 146.83, 0.62), bell_t + d1, 0.90, pan=0.0)

    # Payoff: Shadow Veil + Jade Thunder + Sky Palace transition
    add_st(sfx, shadow_veil(0.85, seed=23), scenes["s06_bluff_payoff"]["start"] + 2.4, 0.78, pan=-0.15)
    add_st(sfx, jade_thunder(1.6, seed=37), scenes["s06_bluff_payoff"]["start"] + 4.8, 0.88, pan=0.0)
    add_st(sfx, ink_whoosh(0.58, 300, 1900, -0.8, 0.8, seed=4), scenes["s06_bluff_payoff"]["start"] + 6.9, 0.72)

    add_st(sfx, ink_whoosh(0.45, 220, 1100, 0.6, -0.6, seed=5), scenes["s07_fair_play"]["start"] + d1, 0.55)
    add_st(sfx, bronze_bell(5.2, 110.0, 0.48), scenes["s08_endcard"]["start"] + 0.15, 0.72, pan=0.0)

    # Combine stems
    mix = voice * 1.0 + score * music_gain[:, None] + sfx * 0.85
    peak = float(np.max(np.abs(mix)))
    if peak > 0.96:
        mix *= 0.94 / peak
    sf.write(RAW_MIX_PATH, mix.astype(np.float32), SR, subtype="PCM_16")
    print(f"Raw mix written: {RAW_MIX_PATH} (peak={peak:.3f})")

    # Two-pass FFmpeg loudnorm to -14 LUFS / -1.5 dBTP
    p1 = subprocess.run([
        "ffmpeg", "-y", "-i", RAW_MIX_PATH,
        "-af", "loudnorm=I=-14:TP=-1.5:LRA=9:print_format=json",
        "-f", "null", "-",
    ], capture_output=True, text=True)
    # Extract JSON block from stderr
    err = p1.stderr
    j_start = err.rfind("{")
    j_end = err.rfind("}") + 1
    stats = json.loads(err[j_start:j_end])
    print("Pass 1 loudnorm:", stats)

    af2 = (
        f"loudnorm=I=-14:TP=-1.5:LRA=9:"
        f"measured_I={stats['input_i']}:measured_LRA={stats['input_lra']}:"
        f"measured_TP={stats['input_tp']}:measured_thresh={stats['input_thresh']}:"
        f"offset={stats['target_offset']}:linear=true"
    )
    os.makedirs(os.path.dirname(MASTER_PATH), exist_ok=True)
    subprocess.run([
        "ffmpeg", "-y", "-i", RAW_MIX_PATH,
        "-af", af2,
        "-ar", str(SR), "-ac", "2",
        "-c:a", "pcm_s16le",
        MASTER_PATH,
    ], check=True, capture_output=True)
    print(f"Master audio saved: {MASTER_PATH}")

if __name__ == "__main__":
    main()
