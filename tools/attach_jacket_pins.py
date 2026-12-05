"""Bake the orbit model's two enamel pins into the portrait GLB and HTML overlay.

Run after creating the relief, or by itself after changing jacket-pins.js.
Requires Node.js, NumPy and Pillow. Uses the existing portrait mesh for depth.
"""
import io
import json
import struct
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
SIZE = np.array([1180, 1291])
TABLES = ("nodes", "meshes", "materials", "accessors", "bufferViews", "images", "textures")


def project(xy, z):
    scale = 3.2 * (8-z) / 8
    return np.column_stack(((xy[:, 0]-590) / 1291 * scale,
                            1.6 + (645.5-xy[:, 1]) / 1291 * scale, z)).astype("<f4")


def raster(xy, z, colors, faces, piece_ends, origin, size):
    """Orthographic colour pass in the source camera's pixel space."""
    ss = 3
    points = (xy-origin) * ss
    rgba = np.zeros((size[1]*ss, size[0]*ss, 4), dtype=np.uint8)
    depth = np.full(rgba.shape[:2], -np.inf)
    pieces = np.zeros(rgba.shape[:2], dtype=np.uint8)
    piece_ids = np.repeat(np.arange(1,len(piece_ends)+1), np.diff([0,*piece_ends]))
    for face, piece_id in zip(faces,piece_ids):
        a, b, c = points[face]
        left, top = np.maximum(0, np.floor(np.minimum(np.minimum(a,b),c))).astype(int)
        right, bottom = np.minimum(size*ss, np.ceil(np.maximum(np.maximum(a,b),c))).astype(int)
        if left >= right or top >= bottom:
            continue
        ab, ac = b-a, c-a
        det = ab[0]*ac[1] - ac[0]*ab[1]
        if abs(det) < 1e-7:
            continue
        y, x = np.mgrid[top:bottom, left:right] + .5
        x -= a[0]
        y -= a[1]
        v, w = (x*ac[1]-y*ac[0])/det, (y*ab[0]-x*ab[1])/det
        u = 1-v-w
        zi = u*z[face[0]] + v*z[face[1]] + w*z[face[2]]
        area = depth[top:bottom, left:right]
        inside = (u >= 0) & (v >= 0) & (w >= 0) & (zi >= area)
        if not np.any(inside):
            continue
        area[inside] = zi[inside]
        pieces[top:bottom,left:right][inside] = piece_id
        weights = np.stack((u[inside], v[inside], w[inside]), axis=1)
        linear = np.clip(weights @ colors[face] / 255, 0, 1)
        srgb = np.where(linear <= .0031308, 12.92*linear, 1.055*linear**(1/2.4)-.055)
        pixels = rgba[top:bottom, left:right]
        pixels[inside, :3] = np.rint(255*srgb).astype(np.uint8)
        pixels[inside, 3] = 255
    # Ambient contact in the incised areas, and a lightly stippled finish.
    # This same light map is sampled on the GLB geometry at run time.
    depth[~np.isfinite(depth)] = -100
    occlusion = np.zeros_like(depth)
    for dx, dy, reach in [(-2,-3,.40), (-4,-6,.32), (3,-3,.14), (-3,1,.14)]:
        adjacent = np.roll(depth, (-ss*dy,-ss*dx), axis=(0,1))
        occlusion += reach * np.clip((adjacent-depth-1.1)/4,0,1)
    yy, xx = np.mgrid[:rgba.shape[0], :rgba.shape[1]]
    light = 1 - .092*(xx/rgba.shape[1]) - .088*(yy/rgba.shape[0]) - .28*occlusion
    for key in range(1,len(piece_ends)+1):
        mask = pieces == key
        if not np.any(mask):
            continue
        softened = np.asarray(Image.fromarray((255*mask).astype("uint8")).filter(
            ImageFilter.GaussianBlur(3.1*ss)),dtype=float)/255
        shoulder = np.roll(softened,(-ss*3,-ss*2),(0,1))-np.roll(softened,(ss*3,ss*2),(0,1))
        light[mask] += .41*shoulder[mask]
    rng = np.random.default_rng(int(origin.sum()))
    grain_size = tuple(np.maximum(4, (size*.67).astype(int)))
    clumps = np.clip(rng.normal(128,44, grain_size[::-1]),0,255).astype("uint8")
    mottling = np.asarray(Image.fromarray(clumps).resize(
        (rgba.shape[1],rgba.shape[0]), Image.Resampling.BICUBIC)).astype(float)/255-.5
    light = np.clip(light + .15*mottling + rng.normal(0,.021,light.shape), .46, 1)
    light_srgb = np.rint(255*(1.055*light**(1/2.4)-.055)).astype("uint8")
    rgba[:,:,:3] = np.rint(rgba[:,:,:3] * (light_srgb[:,:,None]/255)).astype("uint8")
    lightmap = Image.fromarray(light_srgb).resize(tuple(size), Image.Resampling.LANCZOS)
    return Image.fromarray(rgba).resize(tuple(size), Image.Resampling.LANCZOS), lightmap


def attach(path=ROOT / "scene/portrait-relief.glb"):
    raw = path.read_bytes()
    json_length = struct.unpack_from("<I", raw, 12)[0]
    doc = json.loads(raw[20:20+json_length])
    binary = bytearray(raw[28+json_length:])
    # Allow a pin-only rebuild without rerunning monocular depth estimation.
    base = doc.get("extras", {}).get("jacketPinBase")
    roots = doc["scenes"][0]["nodes"]
    if base:
        for key in TABLES:
            del doc[key][base[key]:]
        del binary[base["bytes"]:]
        del roots[base["roots"]:]
    else:
        base = {key: len(doc[key]) for key in TABLES}
        base.update(bytes=doc["buffers"][0]["byteLength"], roots=len(roots))
        doc.setdefault("extras", {})["jacketPinBase"] = base

    def add_view(data, target=None):
        binary.extend(b"\0" * (-len(binary) % 4))
        view = {"buffer": 0, "byteOffset": len(binary), "byteLength": len(data)}
        if target:
            view["target"] = target
        doc["bufferViews"].append(view)
        binary.extend(data)
        return len(doc["bufferViews"])-1

    def attribute(values, kind, component, target=34962, **extra):
        a = {"bufferView": add_view(values.tobytes(), target), "componentType": component,
             "count": len(values), "type": kind, **extra}
        doc["accessors"].append(a)
        return len(doc["accessors"])-1

    def mesh(name, positions, faces, material, extra):
        coords = attribute(positions, "VEC3", 5126, min=positions.min(0).tolist(),
                           max=positions.max(0).tolist())
        faces = np.asarray(faces, dtype="<u2").ravel()
        elements = attribute(faces, "SCALAR", 5123, 34963)
        doc["meshes"].append({"name": name, "primitives": [{"attributes": {"POSITION": coords, **extra},
                             "indices": elements, "material": material}]})
        roots.append(len(doc["nodes"]))
        doc["nodes"].append({"name": name, "mesh": len(doc["meshes"])-1})

    def original_attribute(index, dtype, width):
        acc = doc["accessors"][index]
        start = doc["bufferViews"][acc["bufferView"]].get("byteOffset", 0)
        return np.frombuffer(raw, dtype, acc["count"]*width, 28+json_length+start).reshape(-1,width)

    # The front mesh samples a regular six-pixel grid inside the jacket.
    attrs = doc["meshes"][0]["primitives"][0]["attributes"]
    uv = original_attribute(attrs["TEXCOORD_0"], "<u2", 2) / 65535 * SIZE
    original_z = original_attribute(attrs["POSITION"], "<f4", 3)[:, 2]
    grid = np.zeros((218,199))
    ix, iy = np.rint(uv/6).astype(int).T
    grid[iy, ix] = original_z

    def surface(xy):
        g = xy/6
        x, y = np.floor(g).astype(int).T
        u, v = (g-np.floor(g)).T
        return ((1-u)*(1-v)*grid[y,x] + u*(1-v)*grid[y,x+1]
                + (1-u)*v*grid[y+1,x] + u*v*grid[y+1,x+1])

    result = subprocess.run(["node", str(ROOT/"tools/sample_jacket_pins.mjs")],
                            cwd=ROOT, check=True, stdout=subprocess.PIPE)
    pins = json.loads(result.stdout)
    overlay = Image.new("RGBA", tuple(SIZE))
    unlit = {"KHR_materials_unlit": {}}
    def texture(image):
        stream = io.BytesIO()
        image.save(stream, format="PNG", optimize=True)
        doc["images"].append({"bufferView":add_view(stream.getvalue()),"mimeType":"image/png"})
        doc["textures"].append({"sampler":0,"source":len(doc["images"])-1})
        return {"index":len(doc["textures"])-1}

    for pin in pins:
        center = np.array(pin["center"])
        design = np.asarray(pin["positions"], dtype=float).reshape(-1,3)
        colors = np.array(pin["colors"], dtype=np.uint8).reshape(-1,3)
        faces = np.array(pin["indices"]).reshape(-1,3)
        xy = center + design[:, :2]*[1,-1]
        origin = np.floor(xy.min(0)-13).astype(int)
        size = np.ceil(xy.max(0)+14).astype(int)-origin
        mask = (np.abs(uv-center) <= size*.42).all(1)
        samples = np.column_stack((uv[mask]-center, np.ones(mask.sum())))
        slope = np.linalg.lstsq(samples, original_z[mask], rcond=None)[0]
        lift = np.max(original_z[mask]-samples@slope) + .003
        flat_z = (xy-center)@slope[:2] + slope[2] + lift
        z = flat_z + design[:,2] * 3.2*(8-slope[2])/(8*1291)
        anchor = project(center[None,:], np.array([slope[2]+lift+.011]))[0]
        roots.append(len(doc["nodes"]))
        doc["nodes"].append({"name":pin["name"],"translation":anchor.tolist()})
        badge, lightmap = raster(xy, design[:,2], colors, faces, pin["pieceEnds"], origin, size)
        doc["materials"].append({"name":"Studio-lit enamel", "extensions":unlit,
            "pbrMetallicRoughness":{"metallicFactor":0,"baseColorTexture":texture(lightmap)},
            "doubleSided":True})
        pin_uv = np.ascontiguousarray((xy-origin)/size,dtype="<f4")
        mesh(pin["name"]+"Enamel",project(xy,z),faces,len(doc["materials"])-1,
             {"COLOR_0":attribute(colors,"VEC3",5121,normalized=True),
              "TEXCOORD_0":attribute(pin_uv,"VEC2",5126)})
        shadow = Image.new("RGBA", tuple(size), (38,14,22,0))
        alpha = Image.new("L", tuple(size))
        alpha.paste(badge.getchannel("A"), (2, 4))
        shadow.putalpha(alpha.filter(ImageFilter.GaussianBlur(2.6)).point(lambda value: value*.51))
        overlay.alpha_composite(Image.alpha_composite(shadow,badge), tuple(origin))
        doc["materials"].append({"name":"Pin contact shadow","extensions":unlit,"alphaMode":"BLEND",
            "doubleSided":True,"pbrMetallicRoughness":{"metallicFactor":0,
            "baseColorTexture":texture(shadow)}})
        xs = np.linspace(0,1,20)
        u,v = np.meshgrid(xs,xs)
        st = np.column_stack((u.ravel(),v.ravel()))
        sheet = origin + st*size
        a = np.arange(19)[:,None]*20 + np.arange(19)
        tris = np.stack((a,a+20,a+1,a+1,a+20,a+21),axis=-1)
        mesh(pin["name"]+"Shadow",project(sheet,surface(sheet)+.003),tris,len(doc["materials"])-1,
             {"TEXCOORD_0":attribute(np.ascontiguousarray(st,dtype="<f4"),"VEC2",5126)})
    overlay.save(path.with_name("jacket-pins.webp"), lossless=True, method=6)
    binary.extend(b"\0" * (-len(binary)%4))
    doc["buffers"][0]["byteLength"] = len(binary)
    header = json.dumps(doc,separators=(",",":")).encode()
    header += b" " * (-len(header)%4)
    path.write_bytes(struct.pack("<4sIII4s", b"glTF",2,28+len(header)+len(binary),len(header),b"JSON")
                     +header+struct.pack("<I4s",len(binary),b"BIN\0")+binary)


if __name__ == "__main__":
    attach()
