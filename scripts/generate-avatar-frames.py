#!/usr/bin/env python3
"""Generate six pixel avatar frames used by the reward catalog."""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "server" / "assets" / "frames"
CANVAS = 96

FRAMES = {
    "frame_pixel_cyan": {
        "ring": (45, 199, 217),
        "light": (184, 244, 248),
        "dark": (16, 111, 130),
        "kind": "cyan",
    },
    "frame_pixel_sakura": {
        "ring": (233, 106, 155),
        "light": (255, 209, 225),
        "dark": (151, 52, 91),
        "kind": "sakura",
    },
    "frame_pixel_circuit": {
        "ring": (30, 143, 138),
        "light": (124, 242, 214),
        "dark": (11, 79, 75),
        "kind": "circuit",
    },
    "frame_pixel_dawn": {
        "ring": (242, 163, 58),
        "light": (255, 210, 122),
        "dark": (140, 75, 18),
        "kind": "dawn",
    },
    "frame_pixel_starnest": {
        "ring": (139, 108, 242),
        "light": (215, 199, 255),
        "dark": (46, 26, 107),
        "kind": "star",
    },
    "frame_pixel_cat": {
        "ring": (240, 138, 60),
        "light": (255, 224, 184),
        "dark": (90, 42, 18),
        "kind": "cat",
    },
}


def px(draw: ImageDraw.ImageDraw, color, box) -> None:
    draw.rectangle(box, fill=color)


def draw_ring(draw: ImageDraw.ImageDraw, color, width=7) -> None:
    draw.ellipse((7, 7, 88, 88), outline=color, width=width)
    # stepped corners keep the frame deliberately pixel-art
    for x, y in ((7, 27), (7, 68), (88, 27), (88, 68)):
        px(draw, color, (x - 2, y, x + 2, y + 10))


def draw_cyan(draw, colors) -> None:
    draw_ring(draw, colors["ring"])
    for x, y in ((46, 0), (46, 89), (0, 46), (89, 46)):
        px(draw, colors["light"], (x, y, x + 4, y + 7))
    for x, y in ((14, 26), (78, 26), (14, 64), (78, 64)):
        px(draw, colors["light"], (x, y, x + 4, y + 4))
    px(draw, colors["dark"], (42, 4, 50, 7))
    px(draw, colors["dark"], (42, 89, 50, 92))


def draw_sakura(draw, colors) -> None:
    draw_ring(draw, colors["ring"], 6)
    petals = [
        (44, 1), (39, 8), (49, 8),
        (44, 87), (39, 80), (49, 80),
        (1, 44), (8, 39), (8, 49),
        (87, 44), (80, 39), (80, 49),
    ]
    for x, y in petals:
        px(draw, colors["light"], (x, y, x + 5, y + 5))
    for x, y in ((26, 12), (67, 12), (26, 79), (67, 79)):
        px(draw, colors["dark"], (x, y, x + 4, y + 4))


def draw_circuit(draw, colors) -> None:
    draw_ring(draw, colors["ring"], 5)
    for start, end in (
        ((8, 25), (25, 8)),
        ((88, 25), (71, 8)),
        ((8, 70), (25, 88)),
        ((88, 70), (71, 88)),
    ):
        draw.line([start, end], fill=colors["light"], width=2)
    for x, y in ((24, 5), (68, 5), (24, 85), (68, 85)):
        px(draw, colors["light"], (x, y, x + 5, y + 5))
        px(draw, colors["dark"], (x + 1, y + 1, x + 3, y + 3))


def draw_dawn(draw, colors) -> None:
    draw_ring(draw, colors["ring"], 8)
    for x in (34, 44, 54):
        px(draw, colors["light"], (x, 0, x + 4, 8))
    for x in (34, 44, 54):
        px(draw, colors["dark"], (x, 88, x + 4, 95))
    for y in (38, 48, 58):
        px(draw, colors["light"], (0, y, 7, y + 4))
        px(draw, colors["light"], (88, y, 95, y + 4))


def draw_star(draw, colors) -> None:
    draw_ring(draw, colors["ring"], 7)
    for x, y in ((43, 0), (43, 85), (0, 43), (85, 43)):
        px(draw, colors["light"], (x + 2, y, x + 7, y + 10))
        px(draw, colors["light"], (x, y + 3, x + 10, y + 7))
    for x, y in ((18, 18), (67, 18), (18, 67), (67, 67)):
        px(draw, colors["dark"], (x, y, x + 4, y + 4))


def draw_cat(draw, colors) -> None:
    draw_ring(draw, colors["ring"], 7)
    # ears
    draw.polygon([(17, 18), (29, 4), (35, 22)], fill=colors["ring"])
    draw.polygon([(79, 18), (67, 4), (61, 22)], fill=colors["ring"])
    draw.polygon([(22, 17), (29, 9), (32, 20)], fill=colors["light"])
    draw.polygon([(74, 17), (67, 9), (64, 20)], fill=colors["light"])
    # paws at the bottom
    for x in (38, 52):
        px(draw, colors["light"], (x, 86, x + 7, 92))
        px(draw, colors["dark"], (x + 2, 87, x + 4, 89))
    # whiskers
    for y in (43, 52):
        draw.line([(8, y), (18, y + 2)], fill=colors["light"], width=2)
        draw.line([(88, y), (78, y + 2)], fill=colors["light"], width=2)


def build_frame(spec: dict) -> Image.Image:
    image = Image.new("RGBA", (CANVAS, CANVAS), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    kind = spec["kind"]
    if kind == "cyan":
        draw_cyan(draw, spec)
    elif kind == "sakura":
        draw_sakura(draw, spec)
    elif kind == "circuit":
        draw_circuit(draw, spec)
    elif kind == "dawn":
        draw_dawn(draw, spec)
    elif kind == "star":
        draw_star(draw, spec)
    elif kind == "cat":
        draw_cat(draw, spec)
    return image


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for name, spec in FRAMES.items():
        frame = build_frame(spec)
        for scale in (1, 2, 3):
            size = CANVAS * scale
            variant = frame.resize((size, size), Image.Resampling.NEAREST)
            variant.save(OUT / f"{name}-{scale}x.png")
    print("generated frames", len(FRAMES))


if __name__ == "__main__":
    main()
