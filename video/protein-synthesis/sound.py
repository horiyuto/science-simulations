"""Original, deterministic effects. Times are in seconds; no sampled audio."""

import numpy as np


RATE = 48000


class Sound:
    def __init__(self, duration):
        self.samples = np.zeros(round(RATE*duration))

    def tone(self, at, hz, level, decay, attack=.002, drop=0):
        start = round(at*RATE)
        part = self.samples[start:start+round(8*decay*RATE)]
        t = np.arange(len(part))/RATE
        phase = hz*t + drop*decay*(1-np.exp(-t/decay))
        part += level * np.sin(2*np.pi*phase) * (1-np.exp(-t/attack))*np.exp(-t/decay)

    def pad(self):
        t = np.arange(len(self.samples))/RATE
        envelope = np.minimum(1, t/.68)*np.minimum(1, (t[-1]-t)/2.8)
        for hz, level in [(73.42, .068), (110, .047), (146.9, .032), (220.2, .015)]:
            self.samples += level*envelope*np.sin(2*np.pi*hz*t + .36*np.sin(1.4*t))

    def bell(self, at):
        self.tone(at, 880, .058, .26, .008)
        self.tone(at, 1762, .019, .14, .005)

    def click(self, at, level):
        self.tone(at, 1250, level, .014, .0007, 2000)
        self.tone(at, 530, level*.65, .033, .001, 180)

    def bead(self, at, pitch):
        self.tone(at, pitch, .17, .072, .002, 270)
        self.tone(at, pitch*2.01, .043, .035)

    def air(self, at, duration, level, texture=750):
        """Soft, band-limited rustle with a gradual onset and release."""
        start = round(at*RATE)
        part = self.samples[start:start+round(duration*RATE)]
        rng = np.random.default_rng(start)
        noise = rng.normal(size=round(duration*texture)+2)
        u = np.arange(len(part))/(duration*RATE)
        part += level*np.sin(np.pi*u)**2*np.interp(u*(len(noise)-1), np.arange(len(noise)), noise)

    def bond(self, at):
        self.tone(at, 293.66, .19, .27, .009, 82)
        self.tone(at, 587.33, .065, .17, .006, 105)

    def glide(self, at, duration):
        self.air(at, duration, .024)
        self.tone(at, 165, .09, duration*.42, duration*.15, -70)

    def release(self, at):
        self.air(at, 1.3, .019, 1650)
        self.tone(at, 659.25, .09, .52, .02, -135)
        self.tone(at+.17, 987.77, .04, .76, .04)

    def pcm(self):
        if not np.isfinite(self.samples).all() or np.max(np.abs(self.samples)) >= 1:
            raise ValueError("Invalid or clipped audio")
        return np.rint(self.samples*32767).astype("<i2").tobytes()
