"""Synthesises NOOR's alert sounds: soft bell partials with exponential decay, 16-bit mono 44.1 kHz WAV."""
import math, struct, sys, wave

RATE = 44100

def bell(freq, start, dur, amp, out):
    # Inharmonic bell partials.
    partials = [(1.0, 1.0, 1.6), (2.0, 0.45, 2.2), (2.76, 0.28, 3.0), (5.4, 0.12, 4.5), (0.5, 0.25, 1.2)]
    s0 = int(start * RATE)
    n = int(dur * RATE)
    for i in range(n):
        t = i / RATE
        attack = min(1.0, t / 0.004)
        v = 0.0
        for ratio, a, decay in partials:
            v += a * math.exp(-decay * t) * math.sin(2 * math.pi * freq * ratio * t)
        idx = s0 + i
        if idx < len(out):
            out[idx] += amp * attack * v

def render(path, notes, length):
    out = [0.0] * int(length * RATE)
    for freq, start, amp in notes:
        bell(freq, start, length - start, amp, out)
    peak = max(abs(x) for x in out) or 1
    fade = int(0.4 * RATE)
    with wave.open(path, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE)
        frames = bytearray()
        for i, x in enumerate(out):
            g = 0.8 / peak
            if i > len(out) - fade:
                g *= (len(out) - i) / fade
            frames += struct.pack('<h', int(max(-1, min(1, x * g)) * 32767))
        w.writeframes(bytes(frames))

d = sys.argv[1]
# A calm two-note chime, repeated once.
render(f'{d}/noor_chime.wav', [(659.25, 0.0, 1.0), (523.25, 0.7, 0.9), (659.25, 3.2, 0.8), (523.25, 3.9, 0.7)], 7.5)
# Three rising bells for Fajr, gentle and low.
render(f'{d}/noor_bells.wav', [(392.0, 0.0, 0.8), (493.88, 0.9, 0.8), (587.33, 1.8, 0.9), (392.0, 4.2, 0.6), (493.88, 5.1, 0.6), (587.33, 6.0, 0.7)], 9.5)
