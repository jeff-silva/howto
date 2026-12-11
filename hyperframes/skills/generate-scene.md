---
name: generate-scene
description: Procedural workflow to generate low-poly/PS1 3D environments, scenery, furniture, and everyday objects/props (.glb via headless Blender or direct Three.js geometry) with zero API keys.
---

# Scene, Environment & Object Generation Skill (Low-Poly / PS1)

Workflow for generating **both full 3D scenes/environments** (fields, streets, rooms, plazas) **and standalone objects/props** (beds, tables, chairs, balls, trees, fences, buildings) in the PS1 low-poly style — 100% offline/zero-API-key and commercially safe (`CC0` / procedural).

---

## 1. Decision Guide: Three.js vs. Blender `.glb`

| Request Type | Best Approach | Why |
|---|---|---|
| **Full ground/stage** (grass field, road, sidewalks, room floor/walls, sky, PS1 fog, bleachers) | **Direct Three.js** (`PlaneGeometry`, `BoxGeometry`, procedural canvas textures `<= 256x256`) | Instant load, exact `y = 0` ground plane for character feet, easy camera & lighting control |
| **Standalone object / prop** (bed, chair, table, ball, crate, lamp, bench, house, tree, rock, fence post) | **Headless Blender (`bpy` / `bmesh`) → `.glb`** in `hyperframes/src/assets/props/` (or `objects/`) | Clean reusable `.glb` (`10 KB`–`150 KB`), easy to clone/scatter (`scene.clone()`), keeps HTML/JS clean |
| **Optional modular kits** (city blocks, furniture sets, nature packs) | **CC0 modular packs (Kenney)** | Zero API key, `CC0` license, pre-sized low-poly meshes (still normalize via `generate.md` if needed) |

> **Never** use Image-to-3D or random internet full-scene downloads for scenery/furniture: they produce uneven floors, wrong scales, and heavy topology.

---

## 2. Procedural Generation Rules (`bpy` / `bmesh`)

1. **Realistic Scale in Meters:**
   - Ball (soccer/volleyball): diameter `0.22m`
   - Chair: seat height `0.45m`, total `~0.90m`
   - Table / Desk: height `0.75m`
   - Bed (single/double): `0.90m` / `1.40m` wide × `1.95m` long × `0.50m`–`0.90m` high
   - Door / Wall height: `2.10m` / `2.80m`
   - Tree: `3.0m`–`6.0m` tall
2. **Origin / Pivot:**
   - Place the object's origin at the **bottom center (`z = 0` in Blender → `y = 0` in glTF)** so placing it at `position.y = 0` in Three.js rests it flush on the floor.
3. **Low-Poly Geometry & Shading:**
   - Keep segment counts low (`8`–`16` radial segments for cylinders/spheres, `1`–`2` bevels at most).
   - Run `bmesh.ops.recalc_face_normals(bm, faces=bm.faces)`.
   - Set `poly.use_smooth = False` on all faces (PS1 flat shading).
4. **Procedural Textures (`<= 256x256`) or Vertex Colors:**
   - Generate lightweight procedural textures (`128x128` or `256x256`) with `numpy` + `bpy.data.images.new(...)` (wood grain, fabric weave, grass/dirt noise, bricks) and pack them (`img.pack()`), or use per-face/vertex colors (`COLOR_0`).
5. **Material Safety (`OPAQUE` / `MASK` only):**
   - Force `mat.blend_method = 'OPAQUE'`, `mat.use_backface_culling = True`, and unlink `Alpha` on `Principled BSDF`.
   - For foliage/fences with alpha cutouts, wire `ShaderNodeMath` (`GREATER_THAN`, `0.45`) into `Alpha` (`alphaMode: "MASK"`, `doubleSided = False` or `True` as needed).
   - Never export solid meshes with `alphaMode: "BLEND"`.
6. **Rigging for Articulated / Moving Props:**
   - Static props (bed, table, ball, rock, house) stay unrigged.
   - Any prop or scenery element that **moves or articulates** (hinged door, spinning wheel/fan, lever, drawbridge, vehicle) **must** be exported with a **rig / armature** (with `export_skins=True` and clean vertex-group weights) or cleanly separated named pivot sub-meshes so Three.js / GSAP can animate it directly.

---

## 3. Reference Script: Standalone Prop/Furniture (`/tmp/gen_prop.py`)

Example generating a low-poly wooden bed (`bed.glb`, `0.95m × 1.95m`, origin at floor `z = 0`):

```python
import bpy, bmesh
import numpy as np

bpy.ops.wm.read_factory_settings(use_empty=True)

def make_mat(name, rgb, roughness=0.85, tex_seed=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    if hasattr(mat, "blend_method"):
        mat.blend_method = 'OPAQUE'
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if tex_seed is not None:
        img = bpy.data.images.new(f"{name}_tex", width=128, height=128, alpha=False)
        rng = np.random.default_rng(tex_seed)
        noise = rng.uniform(0.88, 1.06, size=(128, 128)).astype(np.float32)
        px = np.ones((128, 128, 4), dtype=np.float32)
        for c in range(3):
            px[:, :, c] = np.clip(rgb[c] * noise, 0.0, 1.0)
        img.pixels[:] = px.ravel().tolist()
        img.pack()
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        tex.interpolation = 'Closest'
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    return mat

def add_box(name, size, center, mat):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=center)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    return obj

mat_wood = make_mat("Wood", (0.42, 0.25, 0.13), roughness=0.82, tex_seed=1)
mat_sheet = make_mat("Sheet", (0.85, 0.85, 0.82), roughness=0.90, tex_seed=2)
mat_blanket = make_mat("Blanket", (0.18, 0.36, 0.58), roughness=0.92, tex_seed=3)

parts = [
    add_box("Frame", (0.95, 1.95, 0.14), (0, 0, 0.24), mat_wood),
    add_box("Headboard", (0.95, 0.06, 0.72), (0, -0.945, 0.36), mat_wood),
    add_box("Footboard", (0.95, 0.06, 0.44), (0, 0.945, 0.22), mat_wood),
    add_box("Mattress", (0.88, 1.84, 0.16), (0, 0, 0.39), mat_sheet),
    add_box("Pillow", (0.56, 0.32, 0.10), (0, -0.70, 0.52), mat_sheet),
    add_box("Blanket", (0.90, 1.25, 0.17), (0, 0.30, 0.395), mat_blanket),
]

bpy.ops.object.select_all(action='DESELECT')
for p in parts:
    p.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()

obj = bpy.context.active_object
bm = bmesh.new()
bm.from_mesh(obj.data)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.to_mesh(obj.data)
bm.free()
for poly in obj.data.polygons:
    poly.use_smooth = False

bpy.ops.export_scene.gltf(
    filepath="/output/assets/props/bed.glb",
    export_format='GLB',
    export_animations=False,
    export_materials='EXPORT',
    export_yup=True,
)
```

---

## 4. Headless Docker Command

```bash
docker run --rm \
  -v /home/jeff/howto/hyperframes/src:/output \
  -v /tmp/gen_prop.py:/tmp/gen.py \
  lscr.io/linuxserver/blender:latest \
  blender -b -P /tmp/gen.py && rm -f /tmp/gen_prop.py
```
