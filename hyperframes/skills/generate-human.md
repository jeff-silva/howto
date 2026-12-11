---
name: generate-human
description: Automated workflow to procedurally generate low-poly, rigged 3D humanoid characters (.glb) with clothes, shoes, eyes, hair, and Mixamo/Game Engine rigs using MPFB2 (MakeHuman) and headless Blender inside Docker.
---

# Human Character Generation Skill (MPFB2 / MakeHuman Engine)

Workflow for generating rigged 3D humanoid characters (`.glb`) with MakeHuman clothes, shoes, eyes, and hair using **MPFB2** in headless Blender via Docker, ready for Three.js / HyperFrames.

---

## 1. Prerequisites & Paths

- **MPFB2 Extension:** `/home/jeff/howto/hyperframes/tools/blender-extensions` (mounted at `/root/.config/blender/5.3/extensions`)
- **Assets Data Root (clothes, shoes, eyes, skins, hair):** `/root/.config/blender/5.3/extensions/.user/user_default/mpfb/data`
  - Clothes: `clothes/male_elegantsuit01/male_elegantsuit01.mhclo`, `clothes/male_casualsuit01/...`, etc.
  - Shoes/Boots: `clothes/shoes01/shoes01.mhclo` .. `shoes06`, `clothes/culturalibre_male_boots/...`
  - Eyes: `eyes/low-poly/low-poly.mhclo`
- **Temporary Scripts:** always write scripts to `/tmp/` and mount into the container (`-v /tmp/gen.py:/tmp/gen.py`) — never leave `.py` files in `src/`.

---

## 2. Critical Pitfalls & Mandatory Fixes

1. **`alphaMode: "BLEND"` and `doubleSided: true` on `MAKESKIN` materials (#1 CAUSE OF VISUAL BUGS):**
   - By default, `add_mhclo_asset(..., material_type="MAKESKIN")` connects the `Alpha` socket on `Principled BSDF`.
   - Blender's glTF exporter writes that as `"alphaMode": "BLEND"` and `"doubleSided": true`.
   - In Three.js and GLB viewers, `BLEND` disables `depthWrite` (Z-buffer), causing **back arms, back faces, inner legs, and socks to render on top of the front**.
   - **Mandatory fix before export:** unlink `Alpha` from `Principled BSDF` (`alpha_inp.default_value = 1.0`), set `mat.blend_method = 'OPAQUE'`, and set `mat.use_backface_culling = True`.
   - *(Exception: hair cards use `ShaderNodeMath` `GREATER_THAN` `0.45` into `Alpha` so they export as `alphaMode: "MASK"` with `depthWrite = true`.)*
   - **Three.js safeguard:** when loading `.glb`, apply `mat.transparent = false; mat.depthWrite = true; mat.depthTest = true;` and `mat.side = THREE.FrontSide` (for non-`DoubleSide` materials).

2. **`MASK` Modifiers (`Hide helpers` and `Delete.*`) vs. Shape Keys:**
   - MakeHuman creates helper geometry on `base` hidden by `Hide helpers`, and creates `Delete.<asset>` modifiers to hide covered skin (preventing z-fighting).
   - The glTF exporter **skips** `MASK` modifiers if shape keys exist, and applying `MASK` while `ARMATURE` is above it in the stack fails with `Applied modifier was not first`.
   - **Mandatory order:** remove `ARMATURE` temporarily → bake & remove shape keys (`bpy.ops.object.shape_key_remove(all=True, apply_mix=True)`) → apply all `MASK` modifiers → *(do any vertex sculpting only AFTER shape keys are baked!)* → recalculate outward normals (`bmesh.ops.recalc_face_normals`) → re-add `ARMATURE`.

3. **Dress at Final Proportions:**
   - Set `age`, `gender`, `weight`, `muscle`, `height`, `cupsize`, ethnicity + `TargetService.reapply_macro_details(human)` **before** calling `HumanService.add_mhclo_asset(...)`.

4. **Standard Low-Poly `DECIMATE` (`delimit = {'UV', 'SEAM'}`) + `256x256` Textures:**
   - To keep the lightweight **PS1 low-poly look** (~2,800–3,300 faces / ~800 KB) without tearing clothing seams, apply `DECIMATE` (`COLLAPSE`) **after** removing `ARMATURE` and baking shape keys + `MASK`:
     - Body (`human`): `ratio = 0.07` (or `0.10` for exposed-skin/swimwear characters)
     - Clothes (`suit` / shirt / pants): `ratio = 0.10`
     - Shoes / Boots: `ratio = 0.15`
     - Eyes (`low-poly`): `ratio = 1.0` (keep un-decimated; orient each eyeball's normals outward from its own center)
     - **Mandatory:** `dec.delimit = {'UV', 'SEAM'}` to preserve UV seams.
   - Downscale all textures (`bpy.data.images`) to `<= 256x256` (`img.scale(256, 256)`), set `poly.use_smooth = False` in Blender, and use `flatShading = true` + `NearestFilter` in Three.js.

5. **Left/Right Weight Cleanup (Mixamo FBX):**
   - Use `HumanService.add_builtin_rig(human, "mixamo", import_weights=True)` for direct Mixamo animation compatibility (`mixamorig:*`).
   - After `join()`, strip opposite-side limb weights for `x > 0.005` / `x < -0.005` and run `vertex_group_normalize_all`.

---

## 3. Reference Script (`gen_character.py`)

```python
import bpy, bmesh, sys, importlib, os

bpy.ops.preferences.addon_enable(module="bl_ext.user_default.mpfb")

def dynamic_import(absolute_package_str, key):
    for amod in sys.modules:
        if amod.endswith(absolute_package_str):
            mpfb_mod = importlib.import_module(amod)
            if hasattr(mpfb_mod, key):
                return getattr(mpfb_mod, key)
    raise ValueError(f"No module found ending in {absolute_package_str}")

HumanService = dynamic_import("mpfb.services.humanservice", "HumanService")
HumanObjectProperties = dynamic_import("mpfb.entities.objectproperties", "HumanObjectProperties")
TargetService = dynamic_import("mpfb.services.targetservice", "TargetService")

DATA_ROOT = "/root/.config/blender/5.3/extensions/.user/user_default/mpfb/data"
bpy.ops.wm.read_factory_settings(use_empty=True)

# 1. Body at final proportions
human = HumanService.create_human()
HumanObjectProperties.set_value("age", 0.55, entity_reference=human)
HumanObjectProperties.set_value("gender", 1.0, entity_reference=human)
HumanObjectProperties.set_value("weight", 0.88, entity_reference=human)
HumanObjectProperties.set_value("muscle", 0.0, entity_reference=human)
TargetService.reapply_macro_details(human)

mat_skin = bpy.data.materials.new("CharacterSkin")
mat_skin.use_nodes = True
bsdf = mat_skin.node_tree.nodes.get("Principled BSDF")
if bsdf:
    bsdf.inputs["Base Color"].default_value = (0.58, 0.39, 0.27, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.78
human.data.materials.append(mat_skin)

# 2. Mixamo ("mixamo") or Game Engine ("game_engine") rig
armature = HumanService.add_builtin_rig(human, "mixamo", import_weights=True)

# 3. Clothes and shoes
dressed = []
for rel in ["clothes/male_elegantsuit01/male_elegantsuit01.mhclo", "clothes/shoes01/shoes01.mhclo"]:
    obj = HumanService.add_mhclo_asset(
        os.path.join(DATA_ROOT, rel),
        human,
        asset_type="Clothes",
        subdiv_levels=0,
        material_type="MAKESKIN",
        set_up_rigging=True,
        interpolate_weights=True,
        import_subrig=False,
        import_weights=True,
    )
    if obj:
        dressed.append(obj)

# 4. Clean order: remove Armature -> bake shape keys -> apply MASK -> DECIMATE low poly -> recalc normals -> Armature
ratios = {human: 0.07}
for obj in dressed:
    ratios[obj] = 0.15 if "shoe" in obj.name.lower() else 0.10

for obj in [human] + dressed:
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj

    for mname in [m.name for m in obj.modifiers if m.type == 'ARMATURE']:
        bpy.ops.object.modifier_remove(modifier=mname)
    if obj.data.shape_keys:
        bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
    for mname in [m.name for m in obj.modifiers if m.type == 'MASK']:
        bpy.ops.object.modifier_apply(modifier=mname)

    dec = obj.modifiers.new(name="LowPolyDecimate", type='DECIMATE')
    dec.decimate_type = 'COLLAPSE'
    dec.ratio = ratios[obj]
    dec.delimit = {'UV', 'SEAM'}
    bpy.ops.object.modifier_apply(modifier=dec.name)

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()

    for poly in obj.data.polygons:
        poly.use_smooth = False

    arm_mod = obj.modifiers.new(name="Armature", type='ARMATURE')
    arm_mod.object = armature

# 5. Downscale textures to 256x256 and force OPAQUE materials
for img in bpy.data.images:
    if img.size[0] > 256 or img.size[1] > 256:
        img.scale(256, 256)

for mat in bpy.data.materials:
    mat.use_backface_culling = True
    if hasattr(mat, "blend_method"):
        mat.blend_method = 'OPAQUE'
    if mat.use_nodes and mat.node_tree:
        for node in mat.node_tree.nodes:
            if node.type == 'BSDF_PRINCIPLED':
                alpha_inp = node.inputs.get("Alpha")
                if alpha_inp:
                    for link in list(alpha_inp.links):
                        mat.node_tree.links.remove(link)
                    alpha_inp.default_value = 1.0

# 6. Join meshes and clean left/right limb weights
bpy.ops.object.select_all(action='DESELECT')
for obj in [human] + dressed:
    obj.select_set(True)
bpy.context.view_layer.objects.active = human
bpy.ops.object.join()

vgs = human.vertex_groups
l_groups = {g.index for g in vgs if any(k in g.name for k in ("LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToe", "LeftArm", "LeftForeArm", "LeftHand"))}
r_groups = {g.index for g in vgs if any(k in g.name for k in ("RightUpLeg", "RightLeg", "RightFoot", "RightToe", "RightArm", "RightForeArm", "RightHand"))}
for v in human.data.vertices:
    if v.co.x > 0.005:
        for g in list(v.groups):
            if g.group in r_groups:
                vgs[g.group].remove([v.index])
    elif v.co.x < -0.005:
        for g in list(v.groups):
            if g.group in l_groups:
                vgs[g.group].remove([v.index])

bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)

bpy.ops.export_scene.gltf(
    filepath="/output/assets/characters/<filename>.glb",
    export_format='GLB',
    export_animations=False,
    export_skins=True,
    export_materials='EXPORT',
    export_yup=True,
)
```

---

## 4. Headless Docker Command

```bash
docker run --rm \
  -v /home/jeff/howto/hyperframes/tools/blender-extensions:/root/.config/blender/5.3/extensions \
  -v /home/jeff/howto/hyperframes/src:/output \
  -v /tmp/gen_character.py:/tmp/gen.py \
  lscr.io/linuxserver/blender:latest \
  blender -b -P /tmp/gen.py && rm -f /tmp/gen_character.py
```
