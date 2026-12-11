---
name: generate
description: Entry point for generating or fetching 3D low-poly/PS1 assets (humans, animals, objects, scenery, and animations) into hyperframes/src/assets/ using Blender headless and specialist skills.
---

# 3D Low-Poly Asset Generation (Entry Point)

This is the **single entry point** for generating or acquiring any 3D asset for videos in `hyperframes/src/assets/` (humans, animals, objects, scenery, and animations).

Read this guide first to classify the request, route to the appropriate specialist skill, and enforce the **standard low-poly normalization and export contract**.

---

## 1. Triage & Routing

| Category | When to use | Skill / Workflow |
|---|---|---|
| **Humans** | People, characters with faces, clothes, hair, Mixamo rig | Read and follow **`hyperframes/skills/generate-human.md`** (MPFB2 / MakeHuman) |
| **Animals & Creatures** | Horses, dogs, birds, cattle, etc. | 1) Local cache (`src/assets/`); 2) Zero-key CC0 sources (Quaternius, Khronos, Three.js examples) or procedural `bpy`; 3) Normalize in Blender *(future: `generate-animal.md`)* |
| **Objects, Props & Scenery** | Beds, chairs, balls, trees, houses, streets, fields, rooms | Read and follow **`hyperframes/skills/generate-scene.md`** (procedural `bpy`/`bmesh` → `.glb`, Three.js stage geometry, or zero-key CC0 Kenney kits) |
| **Animations & Movement** | Character, animal, or prop motion (procedural, mocap, or video/YouTube reference) | Read and follow **`hyperframes/skills/generate-movement.md`** (procedural `bpy` keyframes, CC0 mocap, or MediaPipe video-to-pose) |

---

## 2. General Workflow (Zero API Keys & Commercial-Safe)

1. **Local cache first:** check if a reusable `.glb` / `.fbx` already exists in `hyperframes/src/assets/`.
2. **Route to specialist:**
   - Humans → `generate-human.md` (offline MPFB2).
   - Objects, furniture, props, or full scenery → `generate-scene.md` (procedural `bpy`/`bmesh` or Three.js).
   - Animals/creatures → zero-key CC0 sources (Three.js, Khronos, Quaternius) or procedural `bpy`.
3. **Mandatory Blender normalization:** every asset (fetched or generated) **must** pass Section 3 before being saved into `hyperframes/src/assets/`.

---

## 3. Standard Low-Poly / PS1 Contract (Blender + Three.js)

Every `.glb` exported to the project must satisfy:

1. **Scale & pivot:**
   - Units in **meters** (e.g., adult human `~1.60m`–`1.75m`, horse `~1.55m` at the head).
   - Origin at the **base / floor (`y = 0` in glTF / `z = 0` in Blender)**, consistent forward axis.
2. **Low-Poly Geometry & Flat Shading:**
   - Apply `DECIMATE` (`COLLAPSE`, `delimit={'UV', 'SEAM'}`) when the mesh has excessive triangles.
   - Run `bmesh.ops.recalc_face_normals(bm, faces=bm.faces)` (for open meshes like eyes/foliage, verify outward normal orientation per component).
   - Set `poly.use_smooth = False` on all polygons (PS1 flat shading).
3. **Lightweight Textures:**
   - Downscale all images to at most **`256x256`** (`img.scale(256, 256)`) or use vertex colors (`COLOR_0`).
   - In Three.js, set `minFilter = THREE.LinearFilter`, `magFilter = THREE.NearestFilter`, `generateMipmaps = false`.
4. **Materials without Z-buffer (`depthWrite`) bugs:**
   - **Never** leave `alphaMode: "BLEND"` on solid meshes (disables `depthWrite` in Three.js and causes back triangles to render in front).
   - Force `mat.blend_method = 'OPAQUE'`, `mat.use_backface_culling = True`, and unlink `Alpha` on `Principled BSDF`.
   - Exception: hair cards or foliage use `alphaMode: "MASK"` (`ShaderNodeMath` `GREATER_THAN` `0.45` wired into `Alpha`, giving native `alphaTest` with `depthWrite = true`).
5. **Rigging & Separation of Model vs. Animation (Mandatory for Movable Assets):**
   - Any asset that moves, bends, or animates (humans, animals, vehicles with spinning wheels, hinged doors, articulated props) **must** be exported with a real **bone `Armature` + skin weights** (`export_skins=True`). Morph-target-only meshes without bones are **not** acceptable for characters/animals.
   - **Strict separation:** export character/animal `.glb` files **without embedded animations** (`export_animations=False` in `assets/characters/*.glb`).
   - Export animations **separately** into `hyperframes/src/assets/animations/` (`.glb` or `.fbx` containing the rig/tracks) so any animation can be swapped and applied independently via `AnimationMixer`.
   - Humans: always use the Mixamo rig (`mixamorig:*`).
   - Static props/scenery (beds, rocks, buildings, trees): keep unrigged to minimize size and overhead.
6. **Workspace Hygiene:**
   - Never create temporary `.py` scripts inside `hyperframes/src/`; always write to `/tmp/` and mount into Docker.
   - Clean up temporary `/tmp/` scripts after export.

---

## 4. Headless Docker Execution (Blender 5.3)

```bash
docker run --rm \
  -v /home/jeff/howto/hyperframes/tools/blender-extensions:/root/.config/blender/5.3/extensions \
  -v /home/jeff/howto/hyperframes/src:/output \
  -v /tmp/gen_asset.py:/tmp/gen.py \
  lscr.io/linuxserver/blender:latest \
  blender -b -P /tmp/gen.py
```

---

## 5. Post-Export Validation Checklist

Before delivering any new `.glb`:
- [ ] Verify file size and vertex/face counts.
- [ ] Inspect the `.glb` JSON chunk to confirm no solid material uses `alphaMode: "BLEND"` and all expected materials have `baseColorTexture` (or `COLOR_0`).
- [ ] If rigged or animated, verify loading in Three.js (`GLTFLoader` + `AnimationMixer`) without console errors.
