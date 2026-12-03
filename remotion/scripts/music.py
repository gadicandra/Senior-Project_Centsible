"""Musik latar orisinal untuk CentsibleDemo (70 dtk, 120 BPM, 1 bar = 2 dtk). Hanya stdlib.

Struktur mengikuti scene:  0–8 dtk intro (pad + arpeggio), 8–48 groove penuh (demo fitur),
48–62 groove ringan tanpa snare (arsitektur & perjalanan data), 62–70 penutup (akor panjang, fade).

    python3 scripts/music.py && ffmpeg -y -i /tmp/centsible-music.wav -b:a 160k public/music.mp3

ponytail: synth sederhana (sinus + noise). Ganti dengan lagu berlisensi bila perlu: cukup timpa public/music.mp3.
"""
import math
import random
import struct
import wave

SR = 32000
BPM = 120
BEAT = 60 / BPM
BAR = 4 * BEAT
TOTAL = 70.0
N = int(SR * TOTAL)
buf = [0.0] * N
random.seed(7)

# C – G – Am – F (MIDI)
CHORDS = [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]]
BASS = [36, 43, 45, 41]


def hz(m: int) -> float:
    return 440 * 2 ** ((m - 69) / 12)


def add(start: float, dur: float, fn, gain: float) -> None:
    a, b = int(start * SR), min(N, int((start + dur) * SR))
    for i in range(a, b):
        buf[i] += gain * fn((i - a) / SR, dur)


def pad(m):  # akor lembut: dua sinus sedikit didetune, attack/release pelan
    f = hz(m)
    def fn(t, d):
        env = min(1, t / 0.4) * min(1, (d - t) / 0.5)
        return env * (math.sin(2 * math.pi * f * t) + 0.5 * math.sin(2 * math.pi * f * 1.004 * t))
    return fn


def pluck(m):  # arpeggio: sinus + harmonik, decay cepat
    f = hz(m)
    def fn(t, d):
        return math.exp(-t * 7) * (math.sin(2 * math.pi * f * t) + 0.3 * math.sin(4 * math.pi * f * t))
    return fn


def bass(m):
    f = hz(m)
    def fn(t, d):
        return min(1, t / 0.01) * math.exp(-t * 2.5) * math.sin(2 * math.pi * f * t)
    return fn


def kick(t, d):
    return math.exp(-t * 18) * math.sin(2 * math.pi * (50 + 90 * math.exp(-t * 30)) * t)


def snare(t, d):
    return math.exp(-t * 22) * (random.uniform(-1, 1) * 0.8 + 0.3 * math.sin(2 * math.pi * 190 * t))


def hat(t, d):
    return math.exp(-t * 60) * random.uniform(-1, 1)


for bar in range(int(TOTAL / BAR)):
    t0 = bar * BAR
    k = bar % 4
    sec = t0
    outro = sec >= 62
    for m in CHORDS[k]:
        add(t0, BAR if not outro else TOTAL - t0, pad(m), 0.05)
    if outro:  # akor C ditahan sampai habis
        if sec == 62:
            add(t0, TOTAL - t0, pad(72), 0.035)
        break
    for step in range(8):  # arpeggio 1/8
        m = CHORDS[k][[0, 1, 2, 1, 0, 2, 1, 2][step]] + 12
        add(t0 + step * BEAT / 2, 0.45, pluck(m), 0.07 if sec >= 8 else 0.05)
    if sec >= 8:
        for b in range(4):
            add(t0 + b * BEAT, 0.6, bass(BASS[k]), 0.16)
            add(t0 + b * BEAT, 0.25, kick, 0.32 if b in (0, 2) or sec < 48 else 0.2)
            add(t0 + b * BEAT + BEAT / 2, 0.06, hat, 0.05)
            if b in (1, 3) and sec < 48:
                add(t0 + b * BEAT, 0.2, snare, 0.14)

peak = max(abs(x) for x in buf) or 1
fade_in, fade_out = int(1.0 * SR), int(3.0 * SR)
with wave.open("/tmp/centsible-music.wav", "wb") as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(SR)
    frames = bytearray()
    for i, x in enumerate(buf):
        g = min(1, i / fade_in, (N - i) / fade_out)
        frames += struct.pack("<h", int(32000 * 0.9 * g * x / peak))
    w.writeframes(bytes(frames))
print("ok", N / SR, "s")
