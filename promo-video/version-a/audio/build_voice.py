"""Build 90-second Kokoro ONNX voiceover track + exact voice_timing.json + YouTube .srt for Version A."""
import json
import os
import re
import numpy as np
import soundfile as sf
from scipy.signal import resample_poly
from kokoro_onnx import Kokoro

KOKORO_MODEL = r"C:\Users\Ivannov Kennedy\.roblox-shorts\kokoro\kokoro-v1.0.onnx"
KOKORO_VOICES = r"C:\Users\Ivannov Kennedy\.roblox-shorts\kokoro\voices-v1.0.bin"

OUT_DIR = r"C:\Coding\Hackathons\2026\secret-realm-heist\promo-video\version-a\audio"
SRT_PATH = r"C:\Coding\Hackathons\2026\secret-realm-heist\promo-video\secret-realm-heist-pitch-A.srt"
TARGET_SR = 48000
TARGET_DURATION = 90.0

# (beat_id, speaker, voice, speed, text, pause_after_sec)
# Note: keep acronyms continuous without periods for smooth TTS.
SCRIPT = [
    # Beat 1: Wuxia Midnight Hook
    ("s01_hook", "narrator", "bm_george", 1.11,
     "Growing up on Wuxia and Xianxia tales, our favorite scenes were never loud battlefield clashes.", 0.30),
    ("s01_hook", "narrator", "bm_george", 1.10,
     "They were midnight infiltrations—two clever cultivators racing for one forbidden relic in the dark.", 0.45),

    # Beat 2: Static Stealth Pain
    ("s02_pain", "narrator", "bm_george", 1.11,
     "Yet in most stealth games, once you memorize a patrol, the tension dies.", 0.25),
    ("s02_pain", "narrator", "bm_george", 1.10,
     "The sanctum becomes a static puzzle on autopilot.", 0.50),

    # Beat 3: Reveal
    ("s03_reveal", "narrator", "bm_george", 1.07,
     "What if the realm itself remembered your footsteps?", 0.38),
    ("s03_reveal", "narrator", "bm_george", 1.09,
     "This is Secret Realm Heist—a sixteen-bit Wuxia mind game in your browser.", 0.50),

    # Beat 4: Run 1 & Rival Race
    ("s04_run1_rival", "narrator", "bm_george", 1.11,
     "Enter the Abyssal Sanctum as the Jade Swordsman.", 0.22),
    ("s04_run1_rival", "narrator", "bm_george", 1.12,
     "Slip past crimson sight cones, strike with Qi, and race a live Rival Cultivator for the Jade Crystal.", 0.30),
    ("s04_run1_rival", "narrator", "bm_george", 1.08,
     "Outrun them once, and you feel unstoppable.", 0.48),

    # Beat 5: The Elder Reads You (S.T.A.R. Moment)
    ("s05_elder_read", "narrator", "bm_george", 1.09,
     "Until Run Two. The Elder watches from the shadows—logging every ledge, bridge, and railing you favor, then shifting sentinels and setting traps right where you feel safest.", 1.15),
    ("s05_elder_read", "elder", "bm_lewis", 0.94,
     "You cling to the stone railings like a shadow. Watch for blood-silk wire.", 1.00),

    # Beat 6: Payoff — Shadow Veil, Jade Thunder & Sky Palace
    ("s06_bluff_payoff", "narrator", "bm_george", 1.10,
     "Now brute force fails—only a bluff survives.", 0.28),
    ("s06_bluff_payoff", "narrator", "bm_george", 1.12,
     "Vanish into Shadow Veil, shatter the ambush with Jade Thunder, and climb into the Sky Palace for the Celestial Sword.", 0.48),

    # Beat 7: Fair-Play Guarantee
    ("s07_fair_play", "narrator", "bm_george", 1.10,
     "Every trap layout is verified to keep an escape path open—fair, readable, and built for one more run.", 0.48),

    # Beat 8: End Card CTA
    ("s08_endcard", "narrator", "bm_george", 1.07,
     "Think you can fool a master twice?", 0.30),
    ("s08_endcard", "narrator", "bm_george", 1.05,
     "Play Secret Realm Heist live now.", 0.0),
]

def to_48k_stereo(mono: np.ndarray, sr: int) -> np.ndarray:
    if sr != TARGET_SR:
        # 24000 -> 48000 exact 2x upsample
        if TARGET_SR % sr == 0:
            mono = resample_poly(mono, TARGET_SR // sr, 1)
        else:
            from math import gcd
            g = gcd(TARGET_SR, sr)
            mono = resample_poly(mono, TARGET_SR // g, sr // g)
    mono = mono.astype(np.float32)
    # Trim leading/trailing silence softly
    peak = float(np.max(np.abs(mono))) if len(mono) else 0.0
    if peak > 1e-4:
        mask = np.abs(mono) > peak * 0.012
        idx = np.where(mask)[0]
        if len(idx):
            s = max(0, idx[0] - int(0.03 * TARGET_SR))
            e = min(len(mono), idx[-1] + int(0.08 * TARGET_SR))
            mono = mono[s:e]
        # Peak normalize line gently to 0.85
        mono = mono * (0.85 / float(np.max(np.abs(mono))))
    return mono

def fmt_srt_time(t: float) -> str:
    ms = int(round(max(0.0, t) * 1000))
    hh = ms // 3600000
    ms %= 3600000
    mm = ms // 60000
    ms %= 60000
    ss = ms // 1000
    ms %= 1000
    return f"{hh:02d}:{mm:02d}:{ss:02d},{ms:03d}"

def split_caption_lines(text: str, max_chars: int = 44) -> str:
    words = text.split()
    lines, cur = [], ""
    for w in words:
        if cur and len(cur) + 1 + len(w) > max_chars:
            lines.append(cur)
            cur = w
        else:
            cur = f"{cur} {w}".strip()
    if cur:
        lines.append(cur)
    if len(lines) <= 2:
        return "\n".join(lines)
    # Rebalance into 2 lines if close
    return "\n".join(lines[:2]) + "\n" + " ".join(lines[2:])

def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    print("Loading Kokoro ONNX...")
    kokoro = Kokoro(KOKORO_MODEL, KOKORO_VOICES)

    rendered = []
    total_speech = 0.0
    total_pauses = 0.0
    for i, (beat, speaker, voice, speed, text, pause) in enumerate(SCRIPT):
        samples, sr = kokoro.create(text, voice=voice, speed=speed, lang="en-gb")
        wav = to_48k_stereo(samples, sr)
        dur = len(wav) / TARGET_SR
        total_speech += dur
        total_pauses += pause
        rendered.append({
            "idx": i,
            "beat": beat,
            "speaker": speaker,
            "voice": voice,
            "text": text,
            "pause_after": pause,
            "dur": dur,
            "wav": wav,
        })
        print(f"  [{i:02d}] {beat:16s} {speaker:8s} {dur:5.2f}s | {text[:52]}...")

    raw_total = total_speech + total_pauses
    lead_in = 1.0
    # Leave >= 3.0s clean end-card tail after final spoken word
    tail_pad = TARGET_DURATION - (lead_in + raw_total)
    print(f"Raw speech={total_speech:.2f}s pauses={total_pauses:.2f}s raw_total={raw_total:.2f}s -> tail_pad={tail_pad:.2f}s")

    # If speech runs a bit long or short, softly scale inter-sentence pauses to fit ~86.8s end of speech (3.2s hold at end!)
    desired_speech_end = 86.8
    if lead_in + raw_total > desired_speech_end or lead_in + raw_total < 82.0:
        avail_pause = max(3.5, desired_speech_end - lead_in - total_speech)
        scale = avail_pause / max(0.1, total_pauses)
        scale = max(0.55, min(1.85, scale))
        print(f"Scaling pauses by {scale:.2f}x to hit natural ~{desired_speech_end}s speech end")
        for r in rendered:
            # Preserve dramatic Elder silence beat slightly longer
            if r["idx"] == 9:
                r["pause_after"] = max(1.05, r["pause_after"] * scale)
            elif r["pause_after"] > 0:
                r["pause_after"] = round(r["pause_after"] * scale, 3)

    # Assemble 48kHz stereo track
    track = np.zeros((int(TARGET_DURATION * TARGET_SR), 2), dtype=np.float32)
    cursor = lead_in
    segments = []
    beats = {}
    elder_bell_time = None

    for r in rendered:
        s_t = cursor
        e_t = s_t + r["dur"]
        s_i = int(round(s_t * TARGET_SR))
        e_i = min(len(track), s_i + len(r["wav"]))
        wav = r["wav"][: e_i - s_i]
        # Give Elder slightly deeper presence & subtle stereo body
        if r["speaker"] == "elder":
            # Mild pitch-neutral bass warmth + tiny stereo chorus delay (18 ms)
            L = wav.copy()
            d = int(0.014 * TARGET_SR)
            R = np.concatenate([np.zeros(d, dtype=np.float32), wav[:-d]]) * 0.96
            track[s_i:e_i, 0] += L * 0.98
            track[s_i:e_i, 1] += R * 0.98
        else:
            track[s_i:e_i, 0] += wav * 0.95
            track[s_i:e_i, 1] += wav * 0.95

        seg = {
            "idx": r["idx"],
            "beat": r["beat"],
            "speaker": r["speaker"],
            "text": r["text"],
            "start": round(s_t, 3),
            "end": round(e_t, 3),
            "dur": round(r["dur"], 3),
        }
        segments.append(seg)
        if r["beat"] not in beats:
            beats[r["beat"]] = {"start": round(s_t, 3), "end": round(e_t, 3)}
        else:
            beats[r["beat"]]["end"] = round(e_t, 3)

        if r["speaker"] == "elder" and elder_bell_time is None:
            elder_bell_time = round(s_t - 0.55, 3)

        cursor = e_t + r["pause_after"]

    # Convert beat windows into contiguous scene boundaries spanning [0.0, 90.0]
    beat_order = [
        "s01_hook", "s02_pain", "s03_reveal", "s04_run1_rival",
        "s05_elder_read", "s06_bluff_payoff", "s07_fair_play", "s08_endcard",
    ]
    scenes = []
    prev_end = 0.0
    for bi, bname in enumerate(beat_order):
        if bi < len(beat_order) - 1:
            next_name = beat_order[bi + 1]
            # Cut cleanly midway through the gap before the next beat starts
            cut = round((beats[bname]["end"] + beats[next_name]["start"]) / 2.0, 3)
            # Snap to exact 30 fps frame boundary
            cut = round(round(cut * 30.0) / 30.0, 3)
        else:
            cut = TARGET_DURATION
        scenes.append({
            "id": bname,
            "start": round(prev_end, 3),
            "end": round(cut, 3),
            "duration": round(cut - prev_end, 3),
        })
        prev_end = cut

    # Save voice track
    voice_out = os.path.join(OUT_DIR, "voice_track.wav")
    sf.write(voice_out, track, TARGET_SR, subtype="PCM_16")

    # Save timing JSON
    timing = {
        "duration": TARGET_DURATION,
        "speech_end": round(segments[-1]["end"], 3),
        "elder_bell_time": elder_bell_time,
        "elder_quote_start": next(s["start"] for s in segments if s["speaker"] == "elder"),
        "elder_quote_end": next(s["end"] for s in segments if s["speaker"] == "elder"),
        "scenes": scenes,
        "segments": segments,
    }
    timing_out = os.path.join(OUT_DIR, "voice_timing.json")
    with open(timing_out, "w", encoding="utf-8") as f:
        json.dump(timing, f, indent=2)

    # Save frame-accurate YouTube SRT captions
    srt_lines = []
    for idx, s in enumerate(segments, 1):
        prefix = "[The Elder] " if s["speaker"] == "elder" else ""
        cap = split_caption_lines(prefix + s["text"], max_chars=46)
        srt_lines.append(f"{idx}\n{fmt_srt_time(s['start'])} --> {fmt_srt_time(s['end'])}\n{cap}\n")
    with open(SRT_PATH, "w", encoding="utf-8") as f:
        f.write("\n".join(srt_lines))

    print("\n=== SCENE TIMING ===")
    for sc in scenes:
        print(f"  {sc['id']:18s}: {sc['start']:6.3f}s -> {sc['end']:6.3f}s ({sc['duration']:5.3f}s)")
    print(f"Elder Bell at: {elder_bell_time}s | Quote: {timing['elder_quote_start']}s -> {timing['elder_quote_end']}s")
    print(f"Saved: {voice_out}")
    print(f"Saved: {timing_out}")
    print(f"Saved: {SRT_PATH}")

if __name__ == "__main__":
    main()
