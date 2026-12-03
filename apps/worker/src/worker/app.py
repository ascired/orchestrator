import io
import json
import re
from typing import Any

import cv2
import numpy as np
import rembg.bg as rembg_bg
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from PIL import Image

GEOMETRY_SETTINGS_SCHEMA: dict[str, Any] = {
    "$schema": "https://json-schema.org/draft/2020-12/schema",
    "type": "object",
    "additionalProperties": False,
    "properties": {
        "remove-background": {"type": "boolean"},
        "crop": {
            "type": "object",
            "additionalProperties": False,
            "required": ["x", "y", "width", "height"],
            "properties": {
                "x": {"type": "integer"},
                "y": {"type": "integer"},
                "width": {"type": "integer"},
                "height": {"type": "integer"},
            },
        },
        "center": {
            "type": "object",
            "additionalProperties": False,
            "required": ["width", "height"],
            "properties": {
                "width": {"type": "integer"},
                "height": {"type": "integer"},
            },
        },
        "resize": {
            "type": "object",
            "additionalProperties": False,
            "required": ["width", "height"],
            "properties": {
                "width": {"type": "integer"},
                "height": {"type": "integer"},
            },
        },
        "palette": {
            "type": "array",
            "maxItems": 12,
            "items": {"type": "string", "pattern": "^#[0-9a-fA-F]{6}$"},
        },
        "pixel-grid": {
            "type": "object",
            "additionalProperties": False,
            "required": ["cellSize"],
            "properties": {"cellSize": {"type": "integer"}},
        },
        "atlas": {
            "type": "object",
            "additionalProperties": False,
            "required": ["columns", "cellWidth", "cellHeight"],
            "properties": {
                "columns": {"type": "integer"},
                "cellWidth": {"type": "integer"},
                "cellHeight": {"type": "integer"},
            },
        },
    },
}

PALETTE_LIMIT = 12
PALETTE_PATTERN = re.compile(r"^#[0-9a-fA-F]{6}$")
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
FIELD_KEYS = {
    "crop": ("x", "y", "width", "height"),
    "center": ("width", "height"),
    "resize": ("width", "height"),
    "pixel-grid": ("cellSize",),
    "atlas": ("columns", "cellWidth", "cellHeight"),
}

app = FastAPI()


class _LocalBackgroundSession:
    def predict(self, img: Image.Image, *_args: Any, **_kwargs: Any) -> list[Image.Image]:
        return [_background_mask(img)]


def _integer(value: Any) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError("integer required")
    return value


def _validate_ops(payload: Any) -> list[dict[str, Any]]:
    properties = GEOMETRY_SETTINGS_SCHEMA["properties"]
    if not isinstance(payload, list):
        raise ValueError("ops must be an array")
    ops: list[dict[str, Any]] = []
    for item in payload:
        if not isinstance(item, dict):
            raise ValueError("op must be an object")
        name = item.get("op")
        if not isinstance(name, str) or name not in properties:
            raise ValueError("unknown op")
        if name == "remove-background":
            if set(item) != {"op"}:
                raise ValueError("remove-background fields")
            ops.append({"op": name})
            continue
        if name == "palette":
            colors = item.get("colors")
            if set(item) != {"op", "colors"} or not isinstance(colors, list):
                raise ValueError("palette fields")
            if len(colors) > PALETTE_LIMIT:
                raise ValueError("palette length")
            checked: list[str] = []
            for color in colors:
                if not isinstance(color, str) or PALETTE_PATTERN.fullmatch(color) is None:
                    raise ValueError("palette color")
                checked.append(color)
            ops.append({"op": name, "colors": checked})
            continue
        keys = FIELD_KEYS[name]
        if set(item) != {"op", *keys}:
            raise ValueError("op fields")
        parsed: dict[str, Any] = {"op": name}
        for key in keys:
            parsed[key] = _integer(item[key])
        ops.append(parsed)
    return ops


def _png_bytes(image: Image.Image) -> bytes:
    buffer = io.BytesIO()
    image.save(buffer, format="PNG", compress_level=9)
    return buffer.getvalue()


def _background_mask(image: Image.Image) -> Image.Image:
    rgb = image.convert("RGB")
    width, height = rgb.size
    if width < 1 or height < 1:
        raise ValueError("bad dimensions")
    pixels = rgb.load()
    corners = [
        pixels[0, 0],
        pixels[width - 1, 0],
        pixels[0, height - 1],
        pixels[width - 1, height - 1],
    ]
    background = tuple(sum(pixel[channel] for pixel in corners) // 4 for channel in range(3))
    mask = Image.new("L", rgb.size, 0)
    output = mask.load()
    for y in range(height):
        for x in range(width):
            pixel = pixels[x, y]
            distance = sum((int(pixel[channel]) - int(background[channel])) ** 2 for channel in range(3))
            output[x, y] = 0 if distance <= 30 * 30 else 255
    return mask


def _remove_background(image: Image.Image) -> Image.Image:
    result = rembg_bg.remove(_png_bytes(image.convert("RGB")), session=_LocalBackgroundSession())
    if not isinstance(result, bytes):
        raise ValueError("background removal failed")
    return Image.open(io.BytesIO(result)).convert("RGBA")


def _crop(image: Image.Image, x: int, y: int, width: int, height: int) -> Image.Image:
    if width < 1 or height < 1 or x < 0 or y < 0:
        raise ValueError("bad dimensions")
    if x + width > image.width or y + height > image.height:
        raise ValueError("bad dimensions")
    return image.crop((x, y, x + width, y + height))


def _center(image: Image.Image, width: int, height: int) -> Image.Image:
    if width < 1 or height < 1:
        raise ValueError("bad dimensions")
    source = image.convert("RGBA")
    canvas = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    left = (width - source.width) // 2
    top = (height - source.height) // 2
    src_left = max(0, -left)
    src_top = max(0, -top)
    src_right = min(source.width, width - left)
    src_bottom = min(source.height, height - top)
    if src_right <= src_left or src_bottom <= src_top:
        return canvas
    cropped = source.crop((src_left, src_top, src_right, src_bottom))
    canvas.paste(cropped, (max(0, left), max(0, top)))
    return canvas


def _resize(image: Image.Image, width: int, height: int) -> Image.Image:
    if width < 1 or height < 1 or image.width < 1 or image.height < 1:
        raise ValueError("bad dimensions")
    array = np.asarray(image.convert("RGBA"))
    resized = cv2.resize(array, (width, height), interpolation=cv2.INTER_NEAREST)
    return Image.fromarray(resized, "RGBA")


def _palette(image: Image.Image, colors: list[str]) -> Image.Image:
    parsed = [tuple(int(color[index : index + 2], 16) for index in (1, 3, 5)) for color in colors]
    rgba = image.convert("RGBA")
    pixels = list(rgba.getdata())
    if parsed == [] and any(pixel[3] > 0 for pixel in pixels):
        raise ValueError("empty palette")
    rewritten: list[tuple[int, int, int, int]] = []
    for red, green, blue, alpha in pixels:
        if alpha == 0 or parsed == []:
            rewritten.append((red, green, blue, alpha))
            continue
        best = parsed[0]
        best_distance = None
        for color in parsed:
            distance = (red - color[0]) ** 2 + (green - color[1]) ** 2 + (blue - color[2]) ** 2
            if best_distance is None or distance < best_distance:
                best = color
                best_distance = distance
        rewritten.append((best[0], best[1], best[2], alpha))
    output = Image.new("RGBA", rgba.size)
    output.putdata(rewritten)
    return output


def _average(image: Image.Image) -> tuple[int, int, int, int]:
    pixels = list(image.convert("RGBA").getdata())
    count = len(pixels)
    if count == 0:
        return (0, 0, 0, 0)
    totals = [0, 0, 0, 0]
    for pixel in pixels:
        for index, channel in enumerate(pixel):
            totals[index] += channel
    return (
        totals[0] // count,
        totals[1] // count,
        totals[2] // count,
        totals[3] // count,
    )


def _pixel_grid(image: Image.Image, cell_size: int) -> Image.Image:
    if cell_size < 1:
        raise ValueError("bad dimensions")
    source = image.convert("RGBA")
    width = max(cell_size, ((source.width + cell_size - 1) // cell_size) * cell_size)
    height = max(cell_size, ((source.height + cell_size - 1) // cell_size) * cell_size)
    padded = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    padded.paste(source, (0, 0))
    output = Image.new("RGBA", (width, height))
    for top in range(0, height, cell_size):
        for left in range(0, width, cell_size):
            color = _average(padded.crop((left, top, left + cell_size, top + cell_size)))
            output.paste(Image.new("RGBA", (cell_size, cell_size), color), (left, top))
    return output


def _place_in_cell(image: Image.Image, cell_width: int, cell_height: int) -> Image.Image:
    source = image.convert("RGBA")
    if source.width > cell_width or source.height > cell_height:
        scale = min(cell_width / source.width, cell_height / source.height)
        width = max(1, int(source.width * scale))
        height = max(1, int(source.height * scale))
        if width != source.width or height != source.height:
            source = _resize(source, width, height)
    if source.width == cell_width and source.height == cell_height:
        return source
    return _center(source, cell_width, cell_height)


def _atlas_frames(
    frames: list[Image.Image], columns: int, cell_width: int, cell_height: int
) -> Image.Image:
    if columns < 1 or cell_width < 1 or cell_height < 1 or frames == []:
        raise ValueError("bad dimensions")
    tiles = [_place_in_cell(frame, cell_width, cell_height) for frame in frames]
    rows = (len(tiles) + columns - 1) // columns
    output = Image.new("RGBA", (columns * cell_width, rows * cell_height), (0, 0, 0, 0))
    for index, tile in enumerate(tiles):
        output.paste(tile, ((index % columns) * cell_width, (index // columns) * cell_height))
    return output


def _atlas(image: Image.Image, columns: int, cell_width: int, cell_height: int) -> Image.Image:
    if columns < 1 or cell_width < 1 or cell_height < 1:
        raise ValueError("bad dimensions")
    source = image.convert("RGBA")
    tiles_x = max(1, (source.width + cell_width - 1) // cell_width)
    tiles_y = max(1, (source.height + cell_height - 1) // cell_height)
    padded = Image.new("RGBA", (tiles_x * cell_width, tiles_y * cell_height), (0, 0, 0, 0))
    padded.paste(source, (0, 0))
    tiles: list[Image.Image] = []
    for row in range(tiles_y):
        for column in range(tiles_x):
            tiles.append(
                padded.crop(
                    (
                        column * cell_width,
                        row * cell_height,
                        (column + 1) * cell_width,
                        (row + 1) * cell_height,
                    )
                )
            )
    rows = (len(tiles) + columns - 1) // columns
    output = Image.new("RGBA", (columns * cell_width, rows * cell_height), (0, 0, 0, 0))
    for index, tile in enumerate(tiles):
        output.paste(tile, ((index % columns) * cell_width, (index // columns) * cell_height))
    return output


def _apply(image: Image.Image, op: dict[str, Any]) -> Image.Image:
    name = op["op"]
    if name == "remove-background":
        return _remove_background(image)
    if name == "crop":
        return _crop(image, op["x"], op["y"], op["width"], op["height"])
    if name == "center":
        return _center(image, op["width"], op["height"])
    if name == "resize":
        return _resize(image, op["width"], op["height"])
    if name == "palette":
        return _palette(image, op["colors"])
    if name == "pixel-grid":
        return _pixel_grid(image, op["cellSize"])
    if name == "atlas":
        return _atlas(image, op["columns"], op["cellWidth"], op["cellHeight"])
    raise ValueError("unknown op")


def _load_png(source: bytes) -> Image.Image:
    if not source.startswith(PNG_SIGNATURE):
        raise ValueError("source is not a png")
    try:
        image = Image.open(io.BytesIO(source))
        image.load()
    except Exception as error:
        raise ValueError("source is not a png") from error
    return image


def _run(sources: list[bytes], ops: list[dict[str, Any]]) -> bytes:
    if sources == []:
        raise ValueError("source is not a png")
    if ops == []:
        if len(sources) != 1:
            raise ValueError("bad dimensions")
        if not sources[0].startswith(PNG_SIGNATURE):
            raise ValueError("source is not a png")
        return sources[0]
    images = [_load_png(source) for source in sources]
    for op in ops:
        if op["op"] == "atlas" and len(images) > 1:
            images = [_atlas_frames(images, op["columns"], op["cellWidth"], op["cellHeight"])]
        else:
            images = [_apply(image, op) for image in images]
    if len(images) != 1:
        raise ValueError("bad dimensions")
    return _png_bytes(images[0])


@app.post("/run")
async def run(source: list[UploadFile] = File(...), ops: str = Form(...)) -> Response:
    raws = [await item.read() for item in source]
    try:
        parsed = _validate_ops(json.loads(ops))
        body = _run(raws, parsed)
    except (ValueError, json.JSONDecodeError, MemoryError, IndexError, cv2.error) as error:
        raise HTTPException(status_code=400, detail="invalid geometry") from error
    return Response(content=body, media_type="image/png")
