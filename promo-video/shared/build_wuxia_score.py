"""Synthesize an original 94-second Wuxia/Xianxia stealth-to-heroic orchestral score (48kHz stereo, deterministic).
Instruments:
- Karplus-Strong plucked Guzheng (D minor pentatonic: D, F, G, A, C) with delicate pitch bend
- Expressive bamboo Dizi flute with breath turbulence & vibrato
- Low Xiao / silk-string drone pad for midnight mist tension
- Taiko war drums & woodblock stealth ticks building across Run 1 -> Run 3 / Sky Palace
- Dramatic silence pocket synced to The Elder's whisper timestamp
- Convolution hall reverb for lush cinematic space
"""
import json
import os
import sys
import numpy as np
import soundfile as sf
from scipy.signal import fftconvolve, butter, sosfilt

SR = 48000
DURATION = 94.0

def make_reverb_ir(decay=2.1, seed=42):
    rng = np.random.default_rng(seed)
    n = int(decay * SR)
    t = np.arange(n) / SR
    ir_L = rng.standard_normal(n) * np.exp(-3.4 * t / decay)
    ir_R = rng.standard_normal(n) * np.exp(-3.4 * t / decay)
    # Pre-delay 18 ms + low-pass warm wood hall
    sos = butter(2, 4200, btype="low", fs=SR, output="sos")
    ir_L = sosfilt(sos, ir_L)
    ir_R = sosfilt(sos, ir_R)
    pd = int(0.018 * SR)
    ir_L[:pd] = 0
    ir_R[:pd] = 0
    ir_L /= np.max(np.abs(ir_L)) + 1e-6
    ir_R /= np.max(np.abs(ir_R)) + 1e-6
    return ir_L.astype(np.float32), ir_R.astype(np.float32)

def apply_reverb(st, ir_L, ir_R, wet=0.34):
    l = fftconvolve(st[:, 0], ir_L, mode="full")[: len(st)]
    r = fftconvolve(st[:, 1], ir_R, mode="full")[: len(st)]
    # Soft normalize wet
    wet_sig = np.stack([l, r], axis=1) * 0.045
    return st * (1.0 - wet * 0.35) + wet_sig * wet

def add_stereo(buf, mono, start_s, pan=0.0, gain=1.0):
    i0 = int(round(start_s * SR))
    if i0 >= len(buf) or i0 + len(mono) <= 0:
        return
    src_s = max(0, -i0)
    dst_s = max(0, i0)
    ln = min(len(mono) - src_s, len(buf) - dst_s)
    if ln <= 0:
        return
    a = (pan + 1.0) * np.pi / 4.0
    buf[dst_s : dst_s + ln, 0] += mono[src_s : src_s + ln] * np.cos(a) * gain
    buf[dst_s : dst_s + ln, 1] += mono[src_s : src_s + ln] * np.sin(a) * gain

def guzheng_note(freq, dur=2.6, amp=0.5, bright=0.55, seed=1):
    """Karplus-Strong plucked string with subtle silk overtone warmth."""
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    period = max(2, int(round(SR / freq)))
    # Smooth pluck excitation
    exc = rng.uniform(-1, 1, period).astype(np.float32)
    sos = butter(1, min(SR * 0.45, freq * (4.0 + 4.0 * bright)), btype="low", fs=SR, output="sos")
    exc = sosfilt(sos, exc).astype(np.float32)
    y = np.zeros(n, dtype=np.float32)
    y[:period] = exc
    decay = 0.9965 if freq < 260 else (0.9952 if freq < 520 else 0.9935)
    # Vectorized-fast KS block decay
    pos = period
    prev = y[:period].copy()
    while pos < n:
        nxt = np.empty_like(prev)
        nxt[0] = 0.5 * (prev[0] + prev[-1]) * decay
        nxt[1:] = 0.5 * (prev[1:] + prev[:-1]) * decay
        take = min(period, n - pos)
        y[pos : pos + take] = nxt[:take]
        prev = nxt
        pos += take
    # Attack polish + soft end fade
    atk = min(int(0.004 * SR), n)
    y[:atk] *= np.linspace(0, 1, atk)
    end_f = min(int(0.08 * SR), n)
    y[-end_f:] *= np.linspace(1, 0, end_f)
    return (y * amp).astype(np.float32)

def dizi_note(freq, dur=2.0, amp=0.35, vib_rate=5.2, vib_depth=0.011, seed=7):
    """Expressive bamboo dizi flute with warm vibrato and subtle chiff breath."""
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    t = np.arange(n) / SR
    vib_env = np.clip((t - 0.16) / 0.35, 0.0, 1.0)
    inst_freq = freq * (1.0 + vib_depth * vib_env * np.sin(2 * np.pi * vib_rate * t))
    # Subtle upward grace scoop at attack
    inst_freq *= (1.0 - 0.025 * np.exp(-t * 24.0))
    phase = 2 * np.pi * np.cumsum(inst_freq) / SR
    tone = 0.72 * np.sin(phase) + 0.20 * np.sin(2 * phase) + 0.06 * np.sin(3 * phase)
    # Bamboo membrane breath noise bandpass around 2.2x freq
    noise = rng.standard_normal(n).astype(np.float32)
    lo = max(120, min(SR * 0.35, freq * 1.1))
    hi = max(lo + 200, min(SR * 0.45, freq * 3.8))
    sos = butter(2, [lo, hi], btype="band", fs=SR, output="sos")
    breath = sosfilt(sos, noise) * (0.14 + 0.22 * np.exp(-t * 14.0))
    # Natural breath envelope
    env = np.ones(n, dtype=np.float32)
    a = min(int(0.09 * SR), n // 3)
    r = min(int(0.22 * SR), n // 2)
    env[:a] = np.sin(np.linspace(0, np.pi / 2, a)) ** 1.4
    env[-r:] = np.cos(np.linspace(0, np.pi / 2, r)) ** 1.6
    # Subtle swell
    env *= (0.85 + 0.15 * np.sin(np.pi * np.clip(t / dur, 0, 1)))
    return ((tone + breath) * env * amp).astype(np.float32)

def taiko_hit(dur=0.85, f_hi=132.0, f_lo=50.0, amp=0.65, seed=19):
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = f_lo + (f_hi - f_lo) * np.exp(-t * 14.0)
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * np.exp(-t * 4.8)
    slap = sosfilt(butter(2, [160, 1400], btype="band", fs=SR, output="sos"), rng.standard_normal(n)) * np.exp(-t * 45.0) * 0.35
    return ((body + slap) * amp).astype(np.float32)

def woodblock_tick(dur=0.09, freq=880.0, amp=0.16):
    n = int(dur * SR)
    t = np.arange(n) / SR
    sig = (np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(2 * np.pi * freq * 1.52 * t)) * np.exp(-t * 52.0)
    return (sig * amp).astype(np.float32)

def gong_hit(dur=7.5, base=82.4, amp=0.45, seed=31):
    rng = np.random.default_rng(seed)
    n = int(dur * SR)
    t = np.arange(n) / SR
    partials = [(1.0, 1.0, 0.55), (1.41, 0.52, 0.72), (1.98, 0.36, 0.9), (2.71, 0.25, 1.15), (3.62, 0.16, 1.6), (4.85, 0.08, 2.2)]
    sig = np.zeros(n, dtype=np.float32)
    for ratio, g, d in partials:
        detune = 1.0 + rng.uniform(-0.004, 0.004)
        sig += np.sin(2 * np.pi * base * ratio * detune * t) * g * np.exp(-t * d)
    shimmer = sosfilt(butter(2, [900, 3200], btype="band", fs=SR, output="sos"), rng.standard_normal(n)) * np.exp(-t * 1.4) * 0.07
    env = np.clip(t / 0.04, 0, 1) * np.exp(-t * 0.22)
    return ((sig + shimmer) * env * amp).astype(np.float32)

def erhu_drone(dur, base=73.42, amp=0.16):
    """Deep warm silk/cello drone holding the nocturnal Wuxia tension."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    mod = 1.0 + 0.003 * np.sin(2 * np.pi * 0.23 * t)
    sig = (
        0.55 * np.sin(2 * np.pi * base * mod * t)
        + 0.30 * np.sin(2 * np.pi * base * 1.5 * mod * t)
        + 0.15 * np.sin(2 * np.pi * base * 2.0 * mod * t)
    )
    fade = np.ones(n, dtype=np.float32)
    f_in = min(int(2.2 * SR), n // 3)
    f_out = min(int(3.0 * SR), n // 3)
    fade[:f_in] = np.linspace(0, 1, f_in)
    fade[-f_out:] = np.linspace(1, 0, f_out)
    return (sig * fade * amp).astype(np.float32)

def main():
    timing_path = sys.argv[1] if len(sys.argv) > 1 else None
    out_path = sys.argv[2] if len(sys.argv) > 2 else r"C:\Coding\Hackathons\2026\secret-realm-heist\promo-video\shared\wuxia_score.wav"

    elder_bell_t = 53.0
    if timing_path and os.path.exists(timing_path):
        tj = json.load(open(timing_path, encoding="utf-8"))
        elder_bell_t = float(tj.get("elder_bell_time", 53.0))

    n_total = int(DURATION * SR)
    buf = np.zeros((n_total, 2), dtype=np.float32)

    # D minor pentatonic frequencies
    D2, F2, G2, A2, C3 = 73.42, 87.31, 98.00, 110.00, 130.81
    D3, F3, G3, A3, C4 = 146.83, 174.61, 196.00, 220.00, 261.63
    D4, F4, G4, A4, C5, D5, F5 = 293.66, 349.23, 392.00, 440.00, 523.25, 587.33, 698.46

    bpm = 96.0
    beat = 60.0 / bpm  # 0.625s per beat

    # 1. Midnight low drone across Act 1 & Act 2 (cuts out cleanly for Elder silence pocket)
    drop_start = max(12.0, elder_bell_t - 0.8)
    drop_end = elder_bell_t + 5.8
    add_stereo(buf, erhu_drone(drop_start, D2, 0.14), 0.0, 0.0, 1.0)
    add_stereo(buf, erhu_drone(DURATION - drop_end, D2, 0.16), drop_end, 0.0, 1.0)

    # 2. Opening midnight gong
    add_stereo(buf, gong_hit(7.0, 73.42, 0.34, seed=10), 0.0, 0.0, 1.0)

    # 3. Guzheng arpeggiated ostinato (builds intensity by section!)
    patterns = [
        [D3, A3, D4, F4, D4, A3, G3, A3],
        [D3, F3, A3, C4, D4, C4, A3, F3],
        [G2, D3, G3, A3, C4, A3, G3, D3],
        [A2, D3, E := 164.81, A3, C4, A3, F3, D3],
    ]
    step = beat / 2.0  # 8th notes = 0.3125s
    t = 0.4
    idx = 0
    while t < DURATION - 3.5:
        if drop_start <= t <= drop_end:
            t += step
            idx += 1
            continue
        pat = patterns[(idx // 16) % len(patterns)]
        note = pat[idx % len(pat)]
        pan = -0.35 + 0.7 * ((idx % 8) / 7.0)
        # Dynamic arc
        if t < 18.0:
            amp = 0.17 if idx % 2 == 0 else 0.0  # sparse contemplative intro
        elif t < 28.0:
            amp = 0.22
        elif t < drop_start:
            amp = 0.28 + 0.05 * (idx % 4 == 0)
        elif t < 78.0:
            amp = 0.36 + 0.08 * (idx % 4 == 0)  # driving finale!
        else:
            amp = 0.22 * max(0.25, 1.0 - (t - 78.0) / 14.0)
        if amp > 0:
            add_stereo(buf, guzheng_note(note, dur=2.1, amp=amp, bright=0.55 if t < drop_start else 0.72, seed=100 + idx), t, pan, 1.0)
        t += step
        idx += 1

    # 4. Expressive Bamboo Dizi melody phrases
    dizi_phrases = [
        # Act 1: Nostalgic midnight Wuxia melody
        (2.0, [(A4, 1.6), (G4, 0.7), (F4, 1.1), (D4, 2.2), (F4, 1.0), (G4, 0.9), (A4, 2.0)]),
        (13.5, [(C5, 1.3), (A4, 0.9), (G4, 1.4), (F4, 0.8), (D4, 2.4)]),
        # Act 2: Building infiltration theme
        (23.5, [(D4, 0.8), (F4, 0.6), (G4, 0.8), (A4, 1.4), (C5, 1.0), (D5, 1.9), (C5, 0.8), (A4, 1.5)]),
        (36.0, [(A4, 0.7), (C5, 0.7), (D5, 1.2), (C5, 0.7), (A4, 0.7), (G4, 1.2), (A4, 2.0)]),
        # Act 3: Heroic Sky Palace payoff after Elder silence!
        (drop_end + 1.2, [(D5, 1.1), (C5, 0.6), (A4, 0.8), (D5, 1.6), (F5, 1.2), (D5, 0.9), (C5, 0.8), (A4, 2.2)]),
        (drop_end + 11.8, [(G4, 0.9), (A4, 0.9), (C5, 1.2), (D5, 2.4), (A4, 2.6)]),
    ]
    for p_idx, (start_t, notes) in enumerate(dizi_phrases):
        ct = start_t
        for n_idx, (f, d) in enumerate(notes):
            if drop_start - 0.5 <= ct <= drop_end:
                ct += d
                continue
            gain = 0.25 if ct < drop_start else 0.30
            add_stereo(buf, dizi_note(f, dur=d * 1.08, amp=gain, seed=500 + p_idx * 20 + n_idx), ct, -0.18 if p_idx % 2 == 0 else 0.18, 1.0)
            ct += d * 0.98

    # 5. Stealth woodblock ticks & Taiko war drums
    t = 19.5
    b_idx = 0
    while t < DURATION - 4.0:
        if drop_start <= t <= drop_end:
            t += beat
            b_idx += 1
            continue
        if t < drop_start:
            # Tense stealth pulse
            if b_idx % 4 == 0:
                add_stereo(buf, taiko_hit(0.95, 118, 46, 0.44, seed=900 + b_idx), t, 0.0, 1.0)
            if b_idx % 2 == 1 and t > 26.0:
                add_stereo(buf, woodblock_tick(0.08, 860 if b_idx % 4 == 1 else 740, 0.11), t, 0.28, 1.0)
        elif t < 79.0:
            # Driving Sky Palace taiko climax!
            if b_idx % 4 in (0, 2):
                add_stereo(buf, taiko_hit(0.90, 136, 48, 0.62 if b_idx % 4 == 0 else 0.46, seed=1200 + b_idx), t, -0.1 if b_idx % 4 == 0 else 0.1, 1.0)
            if b_idx % 4 == 3:
                add_stereo(buf, taiko_hit(0.60, 152, 62, 0.35, seed=1400 + b_idx), t + beat * 0.5, 0.2, 1.0)
            add_stereo(buf, woodblock_tick(0.07, 940 if b_idx % 2 == 0 else 780, 0.12), t, -0.25 if b_idx % 2 == 0 else 0.25, 1.0)
        t += beat
        b_idx += 1

    # 6. Climax swell gong when Sky Palace erupts & calm closing gong
    add_stereo(buf, gong_hit(6.5, 82.4, 0.38, seed=77), drop_end + 0.15, 0.0, 1.0)
    add_stereo(buf, gong_hit(8.0, 73.42, 0.40, seed=88), 85.2, 0.0, 1.0)

    # Hall reverb
    ir_L, ir_R = make_reverb_ir(decay=2.2, seed=42)
    wet = apply_reverb(buf, ir_L, ir_R, wet=0.38)

    # Gentle fade in/out & normalize peak to 0.85
    f_in = int(0.8 * SR)
    f_out = int(3.2 * SR)
    wet[:f_in] *= np.linspace(0, 1, f_in)[:, None]
    wet[-f_out:] *= np.linspace(1, 0, f_out)[:, None]
    peak = float(np.max(np.abs(wet)))
    if peak > 1e-6:
        wet = wet * (0.85 / peak)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    sf.write(out_path, wet.astype(np.float32), SR, subtype="PCM_16")
    rms = float(np.sqrt(np.mean(wet ** 2)))
    print(f"Saved Wuxia score: {out_path} ({DURATION}s, peak={peak:.3f}, rms={rms:.3f}, elder_drop={drop_start:.2f}-{drop_end:.2f}s)")

if __name__ == "__main__":
    main()
