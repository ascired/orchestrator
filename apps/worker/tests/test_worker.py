import io
import json
import socket

from fastapi.testclient import TestClient
from PIL import Image

from worker.app import GEOMETRY_SETTINGS_SCHEMA, app

client = TestClient(app)


def _png(image: Image.Image) -> bytes:
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue()


def _solid(width: int, height: int, color: tuple[int, ...], mode: str = "RGBA") -> Image.Image:
    return Image.new(mode, (width, height), color)


def _paint(image: Image.Image, box: tuple[int, int, int, int], color: tuple[int, ...]) -> None:
    overlay = Image.new(image.mode, (box[2] - box[0], box[3] - box[1]), color)
    image.paste(overlay, (box[0], box[1]))


def _post(image: Image.Image, ops: list[dict]) -> bytes:
    response = client.post(
        "/run",
        files={"source": ("source.png", _png(image), "image/png")},
        data={"ops": json.dumps(ops)},
    )
    assert response.status_code == 200, response.text
    assert response.headers["content-type"].startswith("image/png")
    return response.content


def _open(body: bytes) -> Image.Image:
    image = Image.open(io.BytesIO(body))
    image.load()
    return image


def test_schema_copy_matches_the_geometry_contract():
    assert GEOMETRY_SETTINGS_SCHEMA["$schema"] == "https://json-schema.org/draft/2020-12/schema"
    assert list(GEOMETRY_SETTINGS_SCHEMA["properties"]) == [
        "remove-background",
        "crop",
        "center",
        "resize",
        "pixel-fit",
        "palette",
        "pixel-grid",
        "atlas",
    ]
    palette = GEOMETRY_SETTINGS_SCHEMA["properties"]["palette"]
    assert palette["maxItems"] == 12
    assert palette["items"]["pattern"] == "^#[0-9a-fA-F]{6}$"


def test_the_same_source_and_ops_are_byte_identical_and_open_no_socket():
    image = _solid(4, 4, (255, 255, 255), "RGB")
    _paint(image, (1, 1, 3, 3), (200, 10, 10))
    ops = [
        {"op": "remove-background"},
        {"op": "crop", "x": 0, "y": 0, "width": 4, "height": 4},
        {"op": "center", "width": 6, "height": 6},
        {"op": "resize", "width": 4, "height": 4},
        {"op": "pixel-fit", "logicalSize": 6, "finalSize": 12},
        {"op": "palette", "colors": ["#000000", "#ff0000", "#ffffff"]},
        {"op": "pixel-grid", "cellSize": 2},
        {"op": "atlas", "columns": 2, "cellWidth": 2, "cellHeight": 2},
    ]

    original = socket.socket.connect

    def refuse(self, address, *args, **kwargs):
        host = address[0] if isinstance(address, tuple) else address
        if host in {"127.0.0.1", "::1", "localhost"}:
            return original(self, address, *args, **kwargs)
        raise AssertionError(f"outbound socket {host}")

    socket.socket.connect = refuse
    try:
        first = _post(image, ops)
        second = _post(image, ops)
    finally:
        socket.socket.connect = original
    assert first == second


def test_each_op_has_its_geometry():
    source = _solid(4, 4, (0, 0, 255, 255))
    _paint(source, (1, 1, 3, 3), (255, 0, 0, 255))
    cropped = _open(_post(source, [{"op": "crop", "x": 1, "y": 1, "width": 2, "height": 2}]))
    assert cropped.size == (2, 2)
    assert list(cropped.getdata()) == [(255, 0, 0, 255)] * 4

    resized = _open(_post(cropped, [{"op": "resize", "width": 4, "height": 2}]))
    assert resized.size == (4, 2)
    assert resized.getpixel((0, 0))[:3] == (255, 0, 0)

    mixed_down = _solid(2, 2, (0, 0, 255, 255))
    mixed_down.putpixel((0, 0), (255, 0, 0, 255))
    averaged = _open(_post(mixed_down, [{"op": "resize", "width": 1, "height": 1}]))
    assert averaged.getpixel((0, 0)) == (64, 0, 192, 255)
    sparse = _solid(2, 2, (0, 0, 0, 0))
    sparse.putpixel((0, 0), (255, 0, 0, 255))
    assert _open(_post(sparse, [{"op": "resize", "width": 1, "height": 1}])).getpixel((0, 0))[3] == 0
    cleared = _solid(2, 2, (255, 255, 255, 0))
    _paint(cleared, (0, 0, 2, 2), (10, 20, 30, 255))
    cleared.putpixel((1, 1), (255, 255, 255, 0))
    kept = _open(_post(cleared, [{"op": "resize", "width": 1, "height": 1}]))
    assert kept.getpixel((0, 0)) == (10, 19, 30, 255)

    centered = _open(_post(source.crop((0, 0, 2, 2)), [{"op": "center", "width": 4, "height": 4}]))
    assert centered.size == (4, 4)
    assert centered.getpixel((0, 0))[3] == 0
    assert centered.getpixel((1, 1)) == source.getpixel((0, 0))
    assert centered.getpixel((2, 2)) == source.getpixel((1, 1))

    rgb = _solid(4, 4, (255, 255, 255), "RGB")
    _paint(rgb, (1, 1, 3, 3), (180, 0, 0))
    removed = _open(_post(rgb, [{"op": "remove-background"}]))
    assert removed.mode == "RGBA"
    assert removed.getpixel((0, 0))[3] == 0
    assert removed.getpixel((1, 1))[3] == 255

    mixed = _solid(2, 2, (255, 0, 0, 255))
    mixed.putpixel((1, 0), (0, 0, 255, 255))
    mixed.putpixel((0, 1), (0, 0, 0, 0))
    paletted = _open(_post(mixed, [{"op": "palette", "colors": ["#000000", "#FFFFFF"]}]))
    assert paletted.getpixel((0, 0))[:3] in {(0, 0, 0), (255, 255, 255)}
    assert paletted.getpixel((1, 0))[:3] in {(0, 0, 0), (255, 255, 255)}
    assert paletted.getpixel((0, 1))[3] == 0

    grid = _solid(3, 3, (10, 20, 30, 255))
    gridded = _open(_post(grid, [{"op": "pixel-grid", "cellSize": 2}]))
    assert gridded.size == (4, 4)
    assert gridded.size[0] % 2 == 0 and gridded.size[1] % 2 == 0
    cell = [gridded.getpixel((x, y)) for y in range(2) for x in range(2)]
    assert cell == [cell[0]] * 4

    strip = _solid(4, 2, (0, 255, 0, 255))
    _paint(strip, (2, 0, 4, 2), (0, 0, 255, 255))
    packed = _open(_post(strip, [{"op": "atlas", "columns": 1, "cellWidth": 2, "cellHeight": 2}]))
    assert packed.size == (2, 4)
    assert packed.size[1] % 2 == 0


def test_atlas_places_each_source_image_in_its_own_cell():
    left = _solid(4, 4, (0, 0, 255, 255))
    _paint(left, (0, 0, 2, 2), (255, 0, 0, 255))
    right = _solid(2, 2, (0, 255, 0, 255))
    third = _solid(2, 2, (255, 255, 0, 255))
    ops = [{"op": "atlas", "columns": 2, "cellWidth": 2, "cellHeight": 2}]
    response = client.post(
        "/run",
        files=[
            ("source", ("left.png", _png(left), "image/png")),
            ("source", ("right.png", _png(right), "image/png")),
        ],
        data={"ops": json.dumps(ops)},
    )
    assert response.status_code == 200, response.text
    packed = _open(response.content)
    assert packed.size == (4, 2)
    assert packed.getpixel((0, 0)) == (255, 0, 0, 255)
    assert packed.getpixel((2, 0)) == (0, 255, 0, 255)

    wrapped = client.post(
        "/run",
        files=[
            ("source", ("left.png", _png(left), "image/png")),
            ("source", ("right.png", _png(right), "image/png")),
            ("source", ("third.png", _png(third), "image/png")),
        ],
        data={"ops": json.dumps(ops)},
    )
    sheet = _open(wrapped.content)
    assert sheet.size == (4, 4)
    assert sheet.getpixel((0, 2)) == (255, 255, 0, 255)
    assert sheet.getpixel((2, 2))[3] == 0


def test_resize_then_center_scales_a_large_image_instead_of_cropping_it():
    image = _solid(1024, 1024, (10, 20, 30, 255))
    _paint(image, (0, 0, 16, 16), (255, 0, 0, 255))
    scaled = _open(
        _post(
            image,
            [
                {"op": "resize", "width": 64, "height": 64},
                {"op": "center", "width": 64, "height": 64},
            ],
        )
    )
    cropped = _open(
        _post(
            image,
            [
                {"op": "center", "width": 64, "height": 64},
                {"op": "resize", "width": 64, "height": 64},
            ],
        )
    )
    assert scaled.size == (64, 64)
    assert scaled.getpixel((0, 0)) == (255, 0, 0, 255)
    assert cropped.getpixel((0, 0)) != (255, 0, 0, 255)


def test_white_background_does_not_eat_a_dark_sprite():
    image = _solid(8, 8, (255, 255, 255), "RGB")
    _paint(image, (2, 2, 6, 6), (8, 10, 14))
    image.putpixel((1, 1), (227, 255, 255))
    image.putpixel((1, 2), (230, 232, 236))
    image.putpixel((2, 1), (80, 90, 100))
    image.putpixel((3, 3), (230, 232, 236))
    removed = _open(_post(image, [{"op": "remove-background"}]))
    assert removed.getpixel((0, 0))[3] == 0
    assert removed.getpixel((1, 1))[3] == 0
    assert removed.getpixel((1, 2))[3] == 0
    assert removed.getpixel((2, 1)) == (80, 90, 100, 255)
    assert removed.getpixel((3, 3)) == (230, 232, 236, 255)
    assert removed.getpixel((4, 4)) == (8, 10, 14, 255)


def test_closed_outline_keeps_interior_pixels_through_background_removal_and_downscale():
    background = (0x1C, 0x20, 0x26, 255)
    outline = (0x09, 0x0E, 0x14, 255)
    interior = (0x22, 0x26, 0x2C, 255)
    yellow = (0xF0, 0xD0, 0x30, 255)
    image = _solid(1024, 1024, background)
    left, top, right, bottom = 256, 256, 767, 767
    _paint(image, (left, top, right + 1, top + 1), outline)
    _paint(image, (left, bottom, right + 1, bottom + 1), outline)
    _paint(image, (left, top, left + 1, bottom + 1), outline)
    _paint(image, (right, top, right + 1, bottom + 1), outline)
    _paint(image, (left + 1, top + 1, right, bottom), interior)
    _paint(image, (320, 320, 480, 480), yellow)
    image.putpixel((400, 400), interior)
    image.putpixel((420, 420), yellow)

    result = _open(
        _post(
            image,
            [
                {"op": "remove-background"},
                {"op": "resize", "width": 64, "height": 64},
            ],
        )
    )
    assert result.size == (64, 64)
    scale = 1024 // 64
    for y in range(64):
        for x in range(64):
            src_x0 = x * scale
            src_y0 = y * scale
            src_x1 = src_x0 + scale - 1
            src_y1 = src_y0 + scale - 1
            inside = src_x1 >= left and src_x0 <= right and src_y1 >= top and src_y0 <= bottom
            assert result.getpixel((x, y))[3] == (255 if inside else 0)


def test_ops_run_in_received_order():
    image = _solid(4, 2, (255, 0, 0, 255))
    body = _post(
        image,
        [
            {"op": "resize", "width": 8, "height": 4},
            {"op": "crop", "x": 0, "y": 0, "width": 2, "height": 2},
        ],
    )
    assert _open(body).size == (2, 2)


def test_invalid_ops_and_bad_dimensions_are_rejected():
    image = _png(_solid(2, 2, (1, 2, 3, 255)))
    cases = [
        "{",
        json.dumps({"resize": {"width": 1, "height": 1}}),
        json.dumps([{"op": "resize", "width": 1.5, "height": 2}]),
        json.dumps([{"op": "palette", "colors": ["#00ffaa"] * 13}]),
        json.dumps([{"op": "crop", "x": 0, "y": 0, "width": 0, "height": 1}]),
        json.dumps([{"op": "nope"}]),
        json.dumps([{"op": "resize", "width": 1, "height": 1, "extra": 1}]),
        json.dumps([{"op": "pixel-fit", "logicalSize": 2, "finalSize": 2}]),
        json.dumps([{"op": "pixel-fit", "logicalSize": 4, "finalSize": 6}]),
        json.dumps([{"op": "pixel-fit", "logicalSize": 8, "finalSize": 4}]),
    ]
    for ops in cases:
        response = client.post(
            "/run",
            files={"source": ("source.png", image, "image/png")},
            data={"ops": ops},
        )
        assert response.status_code == 400, ops
    response = client.post(
        "/run",
        files={"source": ("source.png", b"not-a-png", "image/png")},
        data={"ops": json.dumps([{"op": "resize", "width": 1, "height": 1}])},
    )
    assert response.status_code == 400


def test_remove_background_clears_a_wide_near_white_halo_and_keeps_interior_white():
    image = _solid(16, 16, (230, 230, 230), "RGB")
    _paint(image, (0, 0, 16, 1), (255, 255, 255))
    _paint(image, (0, 15, 16, 16), (255, 255, 255))
    _paint(image, (0, 0, 1, 16), (255, 255, 255))
    _paint(image, (15, 0, 16, 16), (255, 255, 255))
    _paint(image, (6, 6, 11, 7), (8, 10, 14))
    _paint(image, (6, 10, 11, 11), (8, 10, 14))
    _paint(image, (6, 6, 7, 11), (8, 10, 14))
    _paint(image, (10, 6, 11, 11), (8, 10, 14))
    image.putpixel((8, 8), (255, 255, 255))

    removed = _open(_post(image, [{"op": "remove-background"}]))
    assert removed.getpixel((0, 0))[3] == 0
    assert removed.getpixel((5, 5))[3] == 0
    assert removed.getpixel((6, 6)) == (8, 10, 14, 255)
    assert removed.getpixel((8, 8)) == (255, 255, 255, 255)


def test_trapped_white_between_dark_limbs_is_cleared_and_a_light_rimmed_helmet_stays():
    gap = _solid(40, 40, (255, 255, 255), "RGB")
    _paint(gap, (4, 4, 36, 36), (20, 24, 32))
    _paint(gap, (14, 14, 26, 26), (255, 255, 255))
    removed = _open(_post(gap, [{"op": "remove-background"}]))
    assert removed.getpixel((0, 0))[3] == 0
    assert removed.getpixel((8, 8)) == (20, 24, 32, 255)
    assert removed.getpixel((18, 18))[3] == 0

    helmet = _solid(48, 48, (255, 255, 255), "RGB")
    _paint(helmet, (8, 8, 40, 40), (20, 24, 32))
    _paint(helmet, (14, 14, 34, 34), (200, 214, 220))
    _paint(helmet, (18, 18, 30, 30), (255, 255, 255))
    kept = _open(_post(helmet, [{"op": "remove-background"}]))
    assert kept.getpixel((0, 0))[3] == 0
    assert kept.getpixel((22, 22)) == (255, 255, 255, 255)
    assert kept.getpixel((16, 16)) == (200, 214, 220, 255)


def test_remove_background_still_clears_a_dark_field():
    image = _solid(8, 8, (0x1C, 0x20, 0x26, 255))
    _paint(image, (2, 2, 6, 6), (0xF0, 0xD0, 0x30, 255))
    removed = _open(_post(image, [{"op": "remove-background"}]))
    assert removed.getpixel((0, 0))[3] == 0
    assert removed.getpixel((3, 3)) == (0xF0, 0xD0, 0x30, 255)


def _jpeg(image: Image.Image, exif: Image.Exif | None = None) -> bytes:
    buffer = io.BytesIO()
    if exif is None:
        image.save(buffer, format="JPEG", quality=100, subsampling=0)
    else:
        image.save(buffer, format="JPEG", quality=100, subsampling=0, exif=exif)
    return buffer.getvalue()


def test_jpeg_is_saved_as_png_and_exif_orientation_is_applied():
    plain = Image.new("RGB", (4, 4), (200, 10, 10))
    response = client.post("/png", files={"source": ("shot.jpg", _jpeg(plain), "image/jpeg")})
    assert response.status_code == 200, response.text
    assert response.headers["content-type"].startswith("image/png")
    opened = _open(response.content)
    assert opened.size == (4, 4)
    assert opened.mode == "RGB"
    assert opened.getpixel((1, 1)) == (200, 10, 10)

    wide = Image.new("RGB", (32, 16), (0, 0, 255))
    _paint(wide, (0, 0, 16, 16), (255, 0, 0))
    exif = wide.getexif()
    exif[274] = 6
    turned = client.post("/png", files={"source": ("turned.jpg", _jpeg(wide, exif), "image/jpeg")})
    assert turned.status_code == 200, turned.text
    portrait = _open(turned.content)
    assert portrait.size == (16, 32)
    red = portrait.getpixel((8, 4))
    blue = portrait.getpixel((8, 28))
    assert red[0] >= 250 and red[1] <= 5 and red[2] <= 5
    assert blue[2] >= 250 and blue[0] <= 5 and blue[1] <= 5

    png = _png(_solid(2, 2, (1, 2, 3), "RGB"))
    same = client.post("/png", files={"source": ("source.png", png, "image/png")})
    assert same.status_code == 200
    assert same.content == png

    refused = client.post("/png", files={"source": ("shot.jpg", b"\xff\xd8\xffnot-a-jpeg", "image/jpeg")})
    assert refused.status_code == 400
    other = client.post("/png", files={"source": ("notes.txt", b"not an image", "application/octet-stream")})
    assert other.status_code == 400


def test_pixel_fit_builds_crisp_blocks_on_a_bottom_margin():
    image = _solid(8, 8, (0, 0, 0, 0))
    _paint(image, (0, 0, 4, 8), (255, 0, 0, 255))
    _paint(image, (4, 0, 8, 8), (0, 0, 255, 255))
    fitted = _open(_post(image, [{"op": "pixel-fit", "logicalSize": 4, "finalSize": 8}]))
    assert fitted.size == (8, 8)
    assert fitted.getpixel((2, 2)) == (255, 0, 0, 255)
    assert fitted.getpixel((3, 3)) == (255, 0, 0, 255)
    assert fitted.getpixel((4, 2)) == (0, 0, 255, 255)
    assert fitted.getpixel((5, 3)) == (0, 0, 255, 255)
    assert fitted.getpixel((0, 0))[3] == 0
    assert fitted.getpixel((2, 6))[3] == 0
    assert fitted.getpixel((2, 7))[3] == 0

    faint = _solid(2, 2, (255, 0, 0, 10))
    faint.putpixel((0, 0), (255, 0, 0, 200))
    snapped = _open(_post(faint, [{"op": "pixel-fit", "logicalSize": 4, "finalSize": 4}]))
    assert snapped.getpixel((1, 1)) == (255, 0, 0, 255)
    assert snapped.getpixel((2, 1))[3] == 0

    blank = _open(_post(_solid(4, 4, (0, 0, 0, 0)), [{"op": "pixel-fit", "logicalSize": 4, "finalSize": 8}]))
    assert blank.size == (8, 8)
    assert blank.getbbox() is None
