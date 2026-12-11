---
name: generate-movement
description: Free, zero-API-key workflow to generate, retarget, or extract 3D movements/animations (.glb or .fbx) for rigged humans, animals, and articulated props using procedural Blender keyframes, open CC0 mocap, or video/YouTube pose extraction (MediaPipe + yt-dlp).
---

# 3D Movement & Animation Generation Skill

Workflow for creating or acquiring **standalone animations and movements** for any rigged asset (humans with `mixamorig:*`, animals, or articulated props) using **100% free, zero-API-key** methods.

> **Strict Separation Rule:** NEVER bake animations into character/animal `.glb` files (`assets/characters/*.glb` must always be exported with `export_animations=False` and a real bone `Armature`). Always save animations as **separate files** in `hyperframes/src/assets/animations/` (armature tracks only) and apply them externally via `AnimationMixer`.

---

## 1. Method Selection (Priority Order)

| Request Type | Best Method | Output |
|---|---|---|
| **Existing clip in project** (e.g., `capoeira.fbx`, `horse.glb`) | Reuse from `hyperframes/src/assets/animations/` or embedded `.glb` clip | `.fbx` / `.glb` |
| **Direct gestures & mechanical motion** (dab, wave, handshake, kick, nod, sit, idle, walk/run cycle, door swing, wheel spin, simple animal trot) | **Procedural `bpy` bone keyframes** in headless Blender | Animated `.glb` (`export_animations=True`) or Three.js bone pose |
| **Complex full-body choreography** (long dances, martial arts, realistic acrobatics) | **Open CC0 Mocap** (`BVH`/`FBX`/`GLB` from Quaternius, CMU/SFU Mocap, Three.js examples) retargeted in Blender | Animated `.glb` / `.fbx` |
| **Reference video or YouTube URL + timestamp** (e.g., `1:35`–`1:52`) | **Video-to-Pose pipeline** (`yt-dlp --download-sections` + `ffmpeg` + `MediaPipe Pose` → Blender keyframes) | Animated `.glb` |

---

## 2. Procedural Blender Keyframes (`bpy`)

For rigged humans (`mixamorig:*`), animals, or articulated props:
1. Load the rigged character `.glb` (`bpy.ops.import_scene.gltf`) or attach the armature.
2. Switch to `POSE` mode (`bpy.ops.object.mode_set(mode='POSE')`), set `bone.rotation_mode = 'XYZ'` (or `'QUATERNION'`), and insert keyframes across `scene.frame_start`..`scene.frame_end` (`bone.keyframe_insert(data_path="rotation_euler", frame=f)`).
3. Use `BEZIER` or `LINEAR` interpolation and ensure loop continuity (`frame_start` pose == `frame_end` pose) for cyclic animations.
4. Export with `export_animations=True`, `export_skins=True`, `export_yup=True` (following all `generate.md` material/mesh rules).

### Three.js Bone Conventions (Mixamo `.fbx` vs `.glb`)
- When loading external Mixamo `.fbx` animations in Three.js:
  - Strip `:` from track names (`cloned.name = cloned.name.replace(':', '')`).
  - Scale `.position` tracks by `* 0.01` (cm → meters).
  - Ground the lowest foot bone (`LeftToeBase`/`RightToeBase`/`LeftFoot`/`RightFoot`) to `y = 0` per frame if the FBX hip height differs from the character's height.

---

## 3. Video / YouTube Reference Pipeline (Zero-API-Key)

To extract movement from a local video or YouTube URL segment (e.g., `01:35` to `01:52`) into Mixamo keyframes:

1. **Fetch only the requested time slice (YouTube or local file):**
   ```bash
   # Download only 01:35–01:52 without fetching the full video
   yt-dlp --download-sections "*01:35-01:52" -f "mp4/bestvideo[height<=720]" -o "/tmp/ref_clip.%(ext)s" "<YOUTUBE_URL>"
   ```
   *(If multiple people are in frame, crop to the target person with `ffmpeg -vf crop=...` before pose extraction.)*
2. **Extract frames & 3D pose landmarks:**
   - Use `ffmpeg` (e.g., `fps=24`) or OpenCV to read `/tmp/ref_clip.mp4`.
   - Run **MediaPipe Pose Landmarker** (CPU-compatible, offline, free) to extract 33 3D world landmarks per frame (hips, shoulders, elbows, wrists, knees, ankles, head).
3. **Retarget to `mixamorig:*` in headless Blender:**
   - Map landmark limb vectors (e.g., `shoulder -> elbow`, `elbow -> wrist`, `hip -> knee`, `knee -> ankle`, spine vector) to bone world orientations, smooth jitter with a moving-average / Gaussian filter, and keyframe `rotation_quaternion` on the Mixamo armature.
4. **Export & Clean Up:**
   - Export the animated `.glb` to `hyperframes/src/assets/` and delete `/tmp/ref_clip.*` and temporary scripts.

---

## 4. Headless Docker Command

```bash
docker run --rm \
  -v /home/jeff/howto/hyperframes/src:/output \
  -v /tmp/gen_movement.py:/tmp/gen.py \
  lscr.io/linuxserver/blender:latest \
  blender -b -P /tmp/gen.py && rm -f /tmp/gen_movement.py
```
