---
name: character-generate
description: Automated workflow to procedurally generate detailed, rigged 3D humanoid characters (.glb) with clothes, shoes, and Mixamo/Game Engine rigs using MPFB2 (MakeHuman) and Blender inside Docker.
---

# Character Generate Skill (MPFB2 / MakeHuman Engine)

Workflow para gerar personagens humanoides 3D rigados (`.glb`) com roupas e sapatos reais do MakeHuman usando **MPFB2** no Blender headless via Docker, prontos para Three.js / HyperFrames.

---

## 1. Pré-requisitos e Caminhos

- **Extensão MPFB2:** `/home/jeff/howto/hyperframes/tools/blender-extensions` (montada em `/root/.config/blender/5.3/extensions`)
- **System Assets (roupas, sapatos, olhos, peles):** `/root/.config/blender/5.3/extensions/.user/user_default/mpfb/data`
  - Roupas: `clothes/male_elegantsuit01/male_elegantsuit01.mhclo`, `clothes/male_casualsuit01/...`, etc.
  - Sapatos: `clothes/shoes01/shoes01.mhclo` .. `shoes06`
- **Scripts temporários:** sempre criar em `/tmp/` e montar no container (`-v /tmp/gen.py:/tmp/gen.py`) para não sujar `src/`.

---

## 2. Armadilhas Críticas e Soluções (Obrigatório)

1. **`alphaMode: "BLEND"` e `doubleSided: true` nos materiais `MAKESKIN` (CAUSA #1 DE BUGS VISUAIS):**
   - Por padrão, `add_mhclo_asset(..., material_type="MAKESKIN")` conecta o canal `Alpha` no `Principled BSDF`.
   - O exportador glTF do Blender exporta isso como `"alphaMode": "BLEND"` e `"doubleSided": true`.
   - No Three.js e viewers GLB, `BLEND` desabilita `depthWrite` (Z-buffer), fazendo **braços de trás, costas, perna interna e meias aparecerem por cima da frente**.
   - **Solução obrigatória antes de exportar:** desconectar `Alpha` do `Principled BSDF` (`alpha_inp.default_value = 1.0`), definir `mat.blend_method = 'OPAQUE'` e `mat.use_backface_culling = True`.
   - **Reforço no Three.js:** ao carregar o `.glb`, aplicar `mat.transparent = false; mat.depthWrite = true; mat.depthTest = true; mat.side = THREE.FrontSide;`.

2. **Modificadores `MASK` (`Hide helpers` e `Delete.*`) vs. Shape Keys:**
   - O MakeHuman cria *helpers* na malha `base` (que parecem saias/abas soltas) ocultos pelo modificador `MASK` `Hide helpers`, e cria `Delete.<roupa>` para esconder a pele coberta (evitando *z-fighting*).
   - O exportador glTF **não** aplica `MASK` se houver *shape keys* ativas, e aplicar `MASK` com `ARMATURE` acima na pilha gera `Applied modifier was not first`.
   - **Solução obrigatória:** remover `ARMATURE` temporariamente → remover *shape keys* com bake (`bpy.ops.object.shape_key_remove(all=True, apply_mix=True)`) → aplicar todos os `MASK` → recalcular normais para fora (`bmesh.ops.recalc_face_normals`) → recolocar `ARMATURE`.

3. **Vestir direto na proporção final:**
   - Defina `age`, `gender`, `weight`, `muscle` + `TargetService.reapply_macro_details(human)` **antes** de chamar `HumanService.add_mhclo_asset(...)`. Mudar o peso depois e chamar `fit_clothes_to_human` pode esticar triângulos isolados.

4. **Low poly padrão com `DECIMATE` (`delimit = {'UV', 'SEAM'}`) + texturas `256x256`:**
   - Para gerar sempre no estilo **low poly PS1 leve** (~2.800 faces / ~700 KB) sem rasgar as costuras da roupa nem do sapato, aplique `DECIMATE` (`COLLAPSE`) **após** remover `ARMATURE` e aplicar *shape keys* + `MASK`:
     - Corpo (`human`): `ratio = 0.07`
     - Roupa (`suit` / camisa / calça): `ratio = 0.10`
     - Sapato (`shoes`): `ratio = 0.15`
     - **Obrigatório:** `dec.delimit = {'UV', 'SEAM'}` para preservar as costuras.
   - Redimensione todas as texturas (`bpy.data.images`) para `256x256` (`img.scale(256, 256)`), ative `poly.use_smooth = False` no Blender e `flatShading = true` + `NearestFilter` no Three.js.

5. **Limpeza de pesos esquerda/direita (Mixamo FBX):**
   - Use `HumanService.add_builtin_rig(human, "mixamo", import_weights=True)` para compatibilidade direta com animações Mixamo (`mixamorig:*`).
   - Após juntar corpo + roupa + sapato (`join()`), remova influências do lado oposto para `x > 0.005` / `x < -0.005` e execute `vertex_group_normalize_all`.

---

## 3. Script Modelo (`gen_character.py`)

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

# 1. Corpo na proporção final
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
human.data.materials[0] = mat_skin

# 2. Rig Mixamo ("mixamo") ou Game Engine ("game_engine")
armature = HumanService.add_builtin_rig(human, "mixamo", import_weights=True)

# 3. Roupas e sapatos com meias (sem cortar!)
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

# 4. Ordem limpa: remove Armature -> bake shape keys -> aplica MASK -> DECIMATE low poly -> recalcula normais -> Armature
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

# 5. Redimensiona texturas para 256x256 e força materiais OPAQUE (remove alphaMode=BLEND e doubleSided=true)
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

# 6. Junta malhas e limpa pesos esquerda/direita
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

## 4. Comando Docker Headless

```bash
docker run --rm \
  -v /home/jeff/howto/hyperframes/tools/blender-extensions:/root/.config/blender/5.3/extensions \
  -v /home/jeff/howto/hyperframes/src:/output \
  -v /tmp/gen_character.py:/tmp/gen.py \
  lscr.io/linuxserver/blender:latest \
  blender -b -P /tmp/gen.py && rm -f /tmp/gen_character.py
```
