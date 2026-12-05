"""Rebuild the camera-projected portrait locally.

Requires Python 3, Pillow, NumPy, SciPy, ONNX Runtime and Node.js. Supply the public
onnx/model.onnx from onnx-community/depth-anything-v2-small, revision
4472b7362082ad9968fee890ca0f1e5aca36b93d (Depth Anything V2 Small, Apache 2.0).
No network requests are made. Run from the site root:

    python tools/build_portrait_relief.py path/to/model.onnx

The GLB shares scene/portrait.webp with the HTML fallback. The front camera is
at (0, 1.6, 8), looking straight along -Z, with vertical FOV 22.61986495°.
At the texture aspect ratio its image exactly matches the original portrait.
"""

import argparse
import json
import struct
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image
from scipy import ndimage
from attach_jacket_pins import attach as attach_jacket_pins


HEIGHT = 3.2
CAMERA_Z = 8.0
STEP = 6
# Pixel locations in the 1180 by 1291 transparent portrait. Iris names
# refer to screen left and right in the authored front pose.
LANDMARKS = {
    "PortraitFocus": (543, 279),
    "DecoderFocus": (334, 675),
    "VicGovFocus": (814, 633),
    "MokuFocus": (773, 799),
    "IrisLeftFocus": (476, 262),
    "IrisRightFocus": (601, 237),
    "GazeFocus": (539, 250),
}


def estimate_relief(portrait, model):
    """Combine two local inference scales and remove part of the framing tilt."""
    options = ort.SessionOptions()
    options.intra_op_num_threads = 6
    options.inter_op_num_threads = 1
    session = ort.InferenceSession(str(model), options, providers=["CPUExecutionProvider"])
    alpha = np.asarray(portrait.getchannel("A"))
    foreground = alpha >= 108
    composite = Image.new("RGB", portrait.size, (232, 228, 216))
    composite.paste(portrait, mask=portrait.getchannel("A"))
    mean = np.array([.485, .456, .406], dtype=np.float32)
    std = np.array([.229, .224, .225], dtype=np.float32)
    estimates = []
    for width in (518, 700):
        height = round(portrait.height * width / portrait.width / 14) * 14
        rgb = np.asarray(composite.resize((width, height), Image.Resampling.BICUBIC))
        pixels = (rgb.astype(np.float32) / 255 - mean) / std
        tensor = np.ascontiguousarray(pixels.transpose(2, 0, 1)[None])
        output = session.run(None, {"pixel_values": tensor})[0][0]
        full = np.array(Image.fromarray(output).resize(portrait.size, Image.Resampling.BICUBIC))
        low, high = np.percentile(full[foreground], [1, 99])
        estimates.append((full - low) / (high - low))
    depth = .28 * estimates[0] + .72 * estimates[1]

    # Relative depth estimates include the overall camera-to-ground gradient.
    # Retain its smaller natural tilt while keeping face and torso in one volume.
    row_depth = [np.median(row[mask]) if mask.sum() > 30 else np.nan
                 for row, mask in zip(depth, foreground)]
    y = np.linspace(0, 1, portrait.height)
    valid = np.isfinite(row_depth)
    slope = np.polyfit(y[valid], np.asarray(row_depth)[valid], 1)[0]
    depth -= .65 * slope * (y[:, None] - .5)

    # Extend the closest interior estimates to the translucent edge. This
    # prevents the backdrop depth from pulling hair tips into long spikes.
    interior = ndimage.binary_erosion(foreground, iterations=3)
    nearest = ndimage.distance_transform_edt(~interior, return_distances=False, return_indices=True)
    depth = ndimage.gaussian_filter(depth[tuple(nearest)], 1.8)
    low, high = np.percentile(depth[interior], [.35, 99.65])
    depth = .07 + .71 * np.clip((depth - low) / (high - low), -.045, 1.045)
    inner = ndimage.distance_transform_edt(foreground)
    depth -= .040 * np.exp(-inner / 13)

    silhouette = alpha >= 22
    distance = ndimage.distance_transform_edt(silhouette) - ndimage.distance_transform_edt(~silhouette)
    # A narrow transparent margin preserves wisps between samples. The
    # material's per-pixel alpha then trims to the original fine silhouette.
    return depth, distance + STEP * .68


def sample(field, xy):
    return ndimage.map_coordinates(
        field, [xy[:, 1] - .5, xy[:, 0] - .5], order=1, mode="nearest"
    )


def create_surface(depth, distance):
    """Clip regular-grid triangles against a signed-distance silhouette."""
    h, w = depth.shape
    xs = np.r_[np.arange(0, w, STEP), w]
    ys = np.r_[np.arange(0, h, STEP), h]
    x, y = np.meshgrid(xs, ys)
    grid = np.column_stack((x.ravel(), y.ravel())).astype(float)
    signed = sample(distance, grid)
    pixels, indices = [], []
    corners, crossings = {}, {}

    def vertex(i):
        if i not in corners:
            corners[i] = len(pixels)
            pixels.append(grid[i])
        return corners[i]

    def crossing(i, j):
        key = (min(i, j), max(i, j))
        if key not in crossings:
            t = signed[i] / (signed[i] - signed[j])
            crossings[key] = len(pixels)
            pixels.append(grid[i] + t * (grid[j] - grid[i]))
        return crossings[key]

    def clip(triangle):
        polygon = []
        for i, j in zip(triangle, triangle[1:] + triangle[:1]):
            if signed[i] > 0:
                polygon.append(vertex(i))
            if (signed[i] > 0) != (signed[j] > 0):
                polygon.append(crossing(i, j))
        for i in range(1, len(polygon) - 1):
            indices.extend([polygon[0], polygon[i], polygon[i + 1]])

    stride = len(xs)
    for row in range(len(ys) - 1):
        for col in range(stride - 1):
            a = row * stride + col
            b, c, d = a + 1, a + stride + 1, a + stride
            # Y in the input increases downward. This winding faces +Z.
            if (row + col) % 2:
                clip((a, d, b))
                clip((b, d, c))
            else:
                clip((a, d, c))
                clip((a, c, b))
    pixels = np.asarray(pixels)
    uv = pixels / [w, h]
    xyz = project(uv, sample(depth, pixels), w / h)
    index_type = "<u2" if len(pixels) < 65536 else "<u4"
    return xyz, np.rint(uv * 65535).astype("<u2"), np.asarray(indices, dtype=index_type)


def project(uv, depth, aspect):
    """Unproject each source pixel onto the depth along its original camera ray."""
    scale = HEIGHT * (CAMERA_Z - depth) / CAMERA_Z
    x = (uv[:, 0] - .5) * aspect * scale
    y = HEIGHT / 2 + (.5 - uv[:, 1]) * scale
    return np.column_stack((x, y, depth)).astype("<f4")


def write_glb(output, texture, depth, surface):
    xyz, uv, indices = surface
    binary = bytearray()
    views, accessors = [], []

    def accessor(data, kind, component, target, **attrs):
        while len(binary) % 4:
            binary.append(0)
        start = len(binary)
        binary.extend(data.tobytes())
        views.append({"buffer": 0, "byteOffset": start, "byteLength": len(binary) - start, "target": target})
        accessors.append({"bufferView": len(views)-1, "componentType": component,
                          "count": len(data), "type": kind, **attrs})
        return len(accessors) - 1

    positions = accessor(xyz, "VEC3", 5126, 34962, min=xyz.min(0).tolist(), max=xyz.max(0).tolist())
    coords = accessor(uv, "VEC2", 5123, 34962, normalized=True)
    elements = accessor(indices, "SCALAR", 5123 if indices.itemsize == 2 else 5125, 34963)
    h, w = depth.shape
    nodes = [{"name": "PortraitRelief", "mesh": 0}]
    for name, (px, py) in LANDMARKS.items():
        relative = np.array([[px / 1180, py / 1291]])
        anchor = project(relative, sample(depth, relative * [w, h]), w / h)[0]
        nodes.append({"name": name, "translation": anchor.tolist()})

    doc = {
        "asset": {"version": "2.0", "generator": "Mohit Garg portfolio / local projected depth relief"},
        "scene": 0, "scenes": [{"nodes": list(range(len(nodes)))}], "nodes": nodes,
        "meshes": [{"primitives": [{"indices": elements, "material": 0,
                                    "attributes": {"POSITION": positions, "TEXCOORD_0": coords}}]}],
        "materials": [{"name": "Painted clay", "extensions": {"KHR_materials_unlit": {}},
                       "pbrMetallicRoughness": {"baseColorTexture": {"index": 0}, "metallicFactor": 0},
                       "alphaMode": "MASK", "alphaCutoff": .5, "doubleSided": True}],
        "textures": [{"sampler": 0, "extensions": {"EXT_texture_webp": {"source": 0}}}],
        "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}],
        "images": [{"uri": texture.name, "mimeType": "image/webp"}],
        "extensionsUsed": ["KHR_materials_unlit", "EXT_texture_webp"],
        "extensionsRequired": ["EXT_texture_webp"],
        "buffers": [{"byteLength": len(binary)}], "bufferViews": views, "accessors": accessors,
    }
    meta = json.dumps(doc, separators=(",", ":")).encode("utf-8")
    meta += b" " * (-len(meta) % 4)
    binary.extend(b"\0" * (-len(binary) % 4))
    with output.open("wb") as stream:
        stream.write(struct.pack("<4sII", b"glTF", 2, 28 + len(meta) + len(binary)))
        stream.write(struct.pack("<I4s", len(meta), b"JSON") + meta)
        stream.write(struct.pack("<I4s", len(binary), b"BIN\0") + binary)
    print(f"{len(xyz):,} vertices, {len(indices)//3:,} triangles, {output.stat().st_size:,} bytes")
    for node in nodes[1:]:
        print(node["name"], " ".join(f"{c:.5f}" for c in node["translation"]))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path, help="Local Depth Anything V2 Small ONNX weights")
    parser.add_argument("--portrait", type=Path, default=Path("scene/portrait.webp"))
    args = parser.parse_args()
    image = Image.open(args.portrait).convert("RGBA")
    depth, distance = estimate_relief(image, args.model)
    surface = create_surface(depth, distance)
    output = args.portrait.with_name("portrait-relief.glb")
    write_glb(output, args.portrait, depth, surface)
    attach_jacket_pins(output)


if __name__ == "__main__":
    main()
