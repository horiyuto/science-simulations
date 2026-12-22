"""Shared still renderer. Coordinates are screen pixels, +z toward the viewer."""

from functools import lru_cache
from pathlib import Path
import re

import moderngl as gl
import numpy as np
from PIL import Image, ImageDraw, ImageFont


SIZE = (1080, 1920)
STROKE = (6, 11, 23, 245)


def linear(hex_color):
    """sRGB hex to the linear values the lighting pass expects."""
    rgb = np.array([int(hex_color[i:i+2], 16) for i in (1, 3, 5)]) / 255
    return np.where(rgb <= .04045, rgb/12.92, ((rgb+.055)/1.055)**2.4)


# Shared by every chapter: key -> (name in the script table, sRGB before lighting, chapters).
# Leads are the most saturated and brightest; supporting structures are muted.
PALETTE = {
    "template": ("DNAの鋳型鎖", "#1FC2FF", "1・2・3・5"),
    "coding": ("DNAの非鋳型鎖", "#FF6A4D", "1・2・3・5"),
    "mrna": ("RNA（mRNA）", "#3DEB8F", "2・3・4・5"),
    "trna": ("tRNA", "#FFA0F0", "4・5"),
    "peptide": ("アミノ酸（ペプチド鎖）", "#F3EEDF", "4・5"),
    "release": ("終結因子", "#FF2E52", "5"),
    "histone": ("ヒストン", "#F5B83D", "1"),
    "polymerase": ("RNAポリメラーゼII", "#8A6FD6", "1・2"),
    "small": ("リボソームの小サブユニット", "#8E99B3", "3・4・5"),
    "large": ("リボソームの大サブユニット", "#4E4A6B", "4・5"),
    "envelope": ("核膜", "#4A6585", "1・2・3"),
    "pore": ("核膜孔", "#A07E52", "2・3"),
}
# Base parts of nucleotides and their letters, stepped in lightness (U > A > G > T > C).
BASES = {"A": "#FFA94D", "T": "#FF3D3D", "U": "#FFEA3D", "G": "#A27BFF", "C": "#2E5FE8"}
# PDB 5C4X chains A–L are Rpb1–Rpb12; muted so the nucleic acids stay the leads.
SUBUNITS = ["#8A6FD6", "#B06A9C", "#B39A86", "#6E83B5", "#A07A62", "#9682C9",
            "#B98273", "#9C9870", "#7471AD", "#AD78B8", "#AE8C66", "#848BA3"]
COLOR = {key: linear(hex_color) for key, (_, hex_color, _) in PALETTE.items()}
BASE_COLOR = {key: linear(hex_color) for key, hex_color in BASES.items()}


def hex_of(key):
    return BASES[key] if key in BASES else PALETTE[key][1]


@lru_cache
def font(size):
    return ImageFont.truetype("BIZ-UDGothicB.ttc", size)


def captions(chapter):
    lines = Path(__file__).with_name("script.md").read_text(encoding="utf-8").splitlines()
    cuts = {}
    for line in lines:
        if re.match(rf"^\| {chapter}-\d+ \| \d+–\d+（", line):
            cut, _, _, _, text, _, _ = (s.strip() for s in line.strip("|").split("|"))
            cuts[cut] = text.split("<br>")
    return cuts


@lru_cache(maxsize=96)
def lettering(text, size, color, stroke):
    f = font(size)
    l, t, r, b = f.getbbox(text)
    tile = Image.new("RGBA", (r-l+2*stroke, b-t+2*stroke))
    ImageDraw.Draw(tile).text((stroke-l, stroke-t), text, font=f, fill=color,
                              stroke_width=stroke, stroke_fill=STROKE)
    return tile


def colored_runs(line, colors):
    """Split a caption so standalone base letters (A, AUG; not RNA) take their colors."""
    runs = []
    for token in re.split(r"([A-Za-z]+)", line):
        if colors and token and set(token) <= colors.keys():
            runs.extend((letter, colors[letter]) for letter in token)
        elif token:
            runs.append((token, "white"))
    return runs


class Frame:
    def __init__(self, caption, seed, bases=None):
        self.rng = np.random.default_rng(seed)
        self.parts = []
        self.reveal = None
        self.overlay = Image.new("RGBA", SIZE)
        self.draw = ImageDraw.Draw(self.overlay)
        for i, line in enumerate(caption):
            self.caption((540, 1438 + 86 * i), colored_runs(line, bases), 60, 4)

    def caption(self, xy, runs, size, stroke):
        if all(color == "white" for _, color in runs):
            return self.text(xy, "".join(s for s, _ in runs), size, stroke=stroke)
        f = font(size)
        line = "".join(s for s, _ in runs)
        l, t, r, b = f.getbbox(line)
        x, y = xy[0] - (l + r) / 2, xy[1] - (t + b) / 2
        if x + l < 16 or x + r > SIZE[0] - 16:
            raise ValueError(f"Text outside safe area: {line}")
        # Outline every run first so a later outline never covers an earlier glyph.
        for fill, width in [(STROKE, stroke), (None, 0)]:
            done = ""
            for text, color in runs:
                self.draw.text((round(x + f.getlength(done)), round(y)), text, font=f,
                               fill=fill or color, stroke_width=width, stroke_fill=STROKE)
                done += text

    def text(self, xy, text, size, color="white", stroke=3):
        tile = lettering(text, size, color, stroke)
        x, y = xy
        if x - tile.width/2 < 16 or x + tile.width/2 > SIZE[0] - 16:
            raise ValueError(f"Text outside safe area: {text}")
        self.overlay.alpha_composite(tile, (round(x-tile.width/2), round(y-tile.height/2)))

    def label(self, name, center, anchor, accent=None):
        x, y = center
        a, b = anchor
        half = font(40).getlength(name) / 2 + 17
        start = (x, y + (30 if b > y else -30))
        for width, color in [(6, "#0b1020a0"), (3, "#fffffff0")]:
            self.draw.line([start, (a, b)], color, width)
        if accent is None:
            dot, border = "#10152599", "#ffffff80"
        else:
            dot, border = hex_of(accent), hex_of(accent) + "e6"
        self.draw.ellipse((a-7, b-7, a+7, b+7), fill=dot, outline="white", width=3)
        self.draw.rounded_rectangle((x-half, y-31, x+half, y+31), 14, "#080c17ce", border, 2)
        self.text(center, name, 40, stroke=0)

    def spheres(self, xyz, radii, color, *, vary=True):
        n = len(xyz)
        shade = self.rng.uniform(0.9, 1.07, (n, 1)) if vary else np.ones((n, 1))
        self.parts.append(np.column_stack((xyz, np.broadcast_to(radii, n), shade * color)))

    def strand(self, path, radius, color):
        """Pack overlapping beads along a sampled backbone at even arc lengths."""
        path = np.asarray(path)
        length = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
        s = np.linspace(0, length[-1], int(length[-1] / radius * 1.3) + 2)
        line = np.column_stack([np.interp(s, length, axis) for axis in path.T])
        angle = np.arange(len(s)) * 2.4
        tangent = np.gradient(line, axis=0)
        tangent /= np.linalg.norm(tangent, axis=1, keepdims=True)
        side = np.cross(tangent, [0, 0, 1])
        side /= np.linalg.norm(side, axis=1, keepdims=True)
        offset = side * np.cos(angle[:, None]) + np.cross(tangent, side) * np.sin(angle[:, None])
        self.spheres(line + radius * offset * 0.78, radius * self.rng.uniform(.91, 1.14, len(s)), color)

    def lobe(self, center, axes, radius, color):
        """An irregular shell of particles, not measured atomic positions."""
        n = int(4 * np.pi * np.mean(axes) ** 2 / (1.3 * radius) ** 2)
        k = np.arange(n)
        z = (k + .5) * 2 / n - 1
        radial = np.sqrt(1 - z*z)
        unit = np.column_stack((radial*np.cos(2.4*k), radial*np.sin(2.4*k), z))
        waves = self.rng.normal(0, 5, (3, 5))
        shape = 1 + .034 * np.sin(unit @ waves).sum(axis=1, keepdims=True)
        xyz = center + unit * axes * shape + self.rng.normal(0, radius * .19, (n, 3))
        self.spheres(xyz, radius * self.rng.uniform(.93, 1.18, n), color)


SPHERES = """
#version 330
in vec4 sphere;
in vec3 pigment;
uniform vec2 size;
out vec2 local;
out vec3 color;
out vec2 zr;
void main() {
    local = 2.0 * vec2(gl_VertexID & 1, gl_VertexID >> 1) - 1.0;
    vec2 pixel = sphere.xy + local * sphere.w;
    gl_Position = vec4(pixel / size * 2.0 - 1.0, 0.0, 1.0);
    color = pigment;
    zr = sphere.zw;
}
"""

SURFACE = """
#version 330
in vec2 local;
in vec3 color;
in vec2 zr;
layout(location=0) out vec4 material;
layout(location=1) out vec4 surface;
void main() {
    float h = 1.0 - dot(local, local);
    if (h < 0.0) discard;
    vec3 normal = vec3(local, sqrt(h));
    float z = zr.x + zr.y * normal.z;
    gl_FragDepth = 0.5 - z / 8192.0;
    material = vec4(color, zr.y);
    surface = vec4(normal, z);
}
"""

FULL_SCREEN = """
#version 330
out vec2 uv;
void main() {
    uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    gl_Position = vec4(2.0 * uv - 1.0, 0.0, 1.0);
}
"""

LIGHT = """
#version 330
in vec2 uv;
uniform sampler2D material, surface;
uniform vec2 size;
out vec4 lit;
void main() {
    vec4 m = texture(material, uv);
    vec4 s = texture(surface, uv);
    vec3 bg = vec3(.065, .089, .14) * (1.0 - smoothstep(.08, .68, length(uv - vec2(.5,.44))));
    if (m.w == 0.0) { lit = vec4(bg, 0); return; }
    vec3 n = normalize(s.xyz);
    // Screen-space ambient occlusion, sampling both crevices and adjacent lobes.
    float occ = 0.0;
    float angle = fract(dot(floor(gl_FragCoord.xy), vec2(.75488,.56984))) * 6.28318;
    for (int i = 0; i < 32; i++) {
        float f = (float(i) + .5) / 32.0;
        vec2 v = vec2(cos(angle), sin(angle)) * m.w * (.22 + 6.0*f*f);
        vec4 q = texture(surface, uv + v / size);
        vec3 delta = vec3(v, q.w - s.w);
        if (dot(q.xyz,q.xyz) > .1)
            occ += max(0.0, dot(n, normalize(delta)) - .06)
                   * (1.0 - smoothstep(2.0, 9.0, length(delta)/m.w));
        angle += 2.39996;
    }
    float ao = exp(-.19 * occ);
    vec3 key = normalize(vec3(-.55,-.83,.68));
    float diffuse = max(0.0, .18 + .82*dot(n,key));
    float spec = pow(max(0.0, dot(n,normalize(key + vec3(0,0,1)))), 35.0);
    float rim = pow(1.0-n.z, 2.0) * max(0.0, dot(n,vec3(.7,-.6,0)));
    vec3 c = m.rgb * (vec3(.25,.33,.49)*ao + vec3(1.95,1.84,1.69)*diffuse);
    c += vec3(.8,.84,1.0)*rim + .65*spec;
    c *= ao * exp(min(0.0, (s.w+150.0)*.0035));
    lit = vec4(pow(c / (.56+c), vec3(.54)),1);
}
"""

RESOLVE = """
#version 330
in vec2 uv;
uniform sampler2D lit, surface, title, inner;
uniform float reveal;
uniform float dim;
out vec4 result;
void main() {
    // Level 1 averages the 2x2 supersamples. Defocus only distant surfaces.
    float z = texture(surface,uv).w;
    float blur = smoothstep(130.0, 690.0, -z);
    vec3 c = textureLod(lit,uv,1.0 + blur*4.0).rgb;
    c += .115*textureLod(lit,uv,6.0).rgb;
    if (reveal > 0.0) {
        vec4 layer = texture(inner,uv);
        c = mix(c*dim,layer.rgb,reveal*layer.a);
    }
    c *= 1.0 - .38*smoothstep(.35,.72,length(uv-vec2(.5,.43)));
    c *= 1.0 - .4*smoothstep(.67,.76,uv.y);
    vec4 t = texture(title,uv);
    result = vec4(mix(c,t.rgb,t.a),1);
}
"""


class Renderer:
    def __init__(self, size=SIZE):
        self.size = size
        ctx = self.ctx = gl.create_standalone_context(require=330)
        self.geometry = ctx.program(vertex_shader=SPHERES, fragment_shader=SURFACE)
        self.geometry["size"].value = SIZE
        large = tuple(2*x for x in size)
        material, surface, lit = [ctx.texture(large, 4, dtype="f2") for _ in range(3)]
        self.title = ctx.texture(SIZE, 4)
        self.inputs = [material, surface, lit, self.title]
        for tex in self.inputs:
            tex.repeat_x = tex.repeat_y = False
            tex.filter = (gl.NEAREST, gl.NEAREST)
        self.geometry_fb = ctx.framebuffer([material, surface], ctx.depth_renderbuffer(large))
        self.light_fb = ctx.framebuffer([lit])
        self.title.filter = (gl.LINEAR, gl.LINEAR)
        self.output = ctx.framebuffer([ctx.texture(size, 4)])
        light = ctx.program(vertex_shader=FULL_SCREEN, fragment_shader=LIGHT)
        light["size"].value = SIZE
        light["material"].value, light["surface"].value = 0, 1
        self.light = ctx.vertex_array(light, [])
        resolve = ctx.program(vertex_shader=FULL_SCREEN, fragment_shader=RESOLVE)
        resolve["surface"].value, resolve["lit"].value, resolve["title"].value = 1, 2, 3
        resolve["inner"].value = 4
        self.inner = ctx.texture(large, 4)
        self.inner_fb = ctx.framebuffer([self.inner])
        self.resolve = ctx.vertex_array(resolve, [])

    def _light(self, data):
        ctx = self.ctx
        buf = ctx.buffer(data)
        mesh = ctx.vertex_array(self.geometry, [(buf, "4f 3f/i", "sphere", "pigment")])
        self.geometry_fb.use()
        self.geometry_fb.clear()
        ctx.enable(gl.DEPTH_TEST)
        mesh.render(gl.TRIANGLE_STRIP, vertices=4, instances=len(data))
        ctx.disable(gl.DEPTH_TEST)
        mesh.release()
        buf.release()
        for slot, tex in enumerate(self.inputs):
            tex.use(slot)
        self.light_fb.use()
        self.light.render(vertices=3)

    def render(self, frame):
        data = np.concatenate(frame.parts).astype("f4")
        if not np.isfinite(data).all() or (data[:, 3] <= 0).any():
            raise ValueError("Invalid sphere coordinates or radius")
        self.title.write(frame.overlay.tobytes())
        strength, dim = 0, 1
        if frame.reveal is not None:
            mask, strength, dim = frame.reveal
            self._light(data[mask])
            self.ctx.copy_framebuffer(self.inner_fb, self.light_fb)
        self._light(data)
        self.inner.use(4)
        self.resolve.program["reveal"].value = strength
        self.resolve.program["dim"].value = dim
        self.inputs[2].build_mipmaps()
        self.output.use()
        self.resolve.render(vertices=3)
        return Image.frombytes("RGB", self.size, self.output.read(components=3))
