"""
Hogwarts Wizard's Chess — Movie-Accurate V3 Blender Sculpting Generator
======================================================================
Re-sculpted specifically to match the iconic life-sized stone chessmen from
*Harry Potter and the Philosopher's Stone* (Stuart Craig / Noble Collection):

  - PAWN   : Crouched medieval foot-soldier in kettle-sallet visor helm with
             overlapping plate tassets, back buckler & twin crossed broadswords
  - ROOK   : Towering battered Gothic Castle Keep with 4 corner bastion piers,
             recessed lancet arrow-slits, arched portcullis & broadsword
  - KNIGHT : Rearing armored Warhorse (chanfron, crinet neck plates, peytral
             chest armor, raised hooves) with Gothic Armet-visored Knight & sword
  - BISHOP : Severe Gothic Cleric in sharp split two-horned Mitre, chiseled
             face, deep-pleated vestments, spell tome & upright arming sword
  - QUEEN  : Enthroned White/Dark Queen on pointed Gothic Throne, 8-spire
             coronet, wimple veil, Lewis cheek-hand pose & massive Broadsword
  - KING   : Towering Bearded Monarch on High-Backed Imperial Throne, arched
             crown & colossal point-down Royal Greatsword (drops on Checkmate)

Optimized clean chiseled-stone topology (~80k tris for all 32 pieces combined)
with baked vertex-color stone cavity & weathering ('Col' / COLOR_0) for 60 FPS WebGL.
"""

import math
import os
import random
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler, noise


PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MODELS_DIR = os.path.join(PROJECT_ROOT, "public", "models")
BLEND_OUT = os.path.join(PROJECT_ROOT, "blender", "wizard_chess_master.blend")


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if bpy.context.scene.world is None:
        world = bpy.data.worlds.new("DungeonWorld")
        bpy.context.scene.world = world


def make_pbr_material(
    name,
    base_color,
    roughness=0.72,
    metallic=0.05,
    use_vertex_cavity=True,
    cavity_factor=0.95,
    emission=None,
    emission_strength=0.0,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    if bsdf is None:
        bsdf = nodes.new("ShaderNodeBsdfPrincipled")

    if use_vertex_cavity and "Base Color" in bsdf.inputs:
        attr = nodes.new("ShaderNodeAttribute")
        attr.attribute_name = "Col"
        attr.location = (-460, 240)

        mix = nodes.new("ShaderNodeMix")
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.location = (-220, 240)
        mix.inputs[0].default_value = cavity_factor
        mix.inputs[6].default_value = (*base_color, 1.0)
        links.new(attr.outputs["Color"], mix.inputs[7])
        links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    elif "Base Color" in bsdf.inputs:
        bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)

    if "Roughness" in bsdf.inputs:
        bsdf.inputs["Roughness"].default_value = roughness
    if "Metallic" in bsdf.inputs:
        bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.34
    elif "Specular" in bsdf.inputs:
        bsdf.inputs["Specular"].default_value = 0.34

    if emission is not None:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        elif "Emission" in bsdf.inputs:
            bsdf.inputs["Emission"].default_value = (*emission, 1.0)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emission_strength

    return mat


def create_material_library():
    return {
        "stone_body": make_pbr_material("StoneBody", (0.80, 0.77, 0.70), roughness=0.74, metallic=0.04, cavity_factor=0.96),
        "stone_trim": make_pbr_material("StoneTrim", (0.58, 0.54, 0.48), roughness=0.58, metallic=0.18, cavity_factor=0.90),
        "weapon_steel": make_pbr_material("WeaponSteel", (0.64, 0.62, 0.59), roughness=0.40, metallic=0.72, cavity_factor=0.78),
        "gold_crown": make_pbr_material("AncientBronze", (0.72, 0.58, 0.34), roughness=0.44, metallic=0.62, cavity_factor=0.78),
        # Movie-authentic aged limestone vs dark basalt/crimson-iron stone for the .blend showcase
        "white_stone": make_pbr_material("AlabasterWhiteStone", (0.85, 0.81, 0.73), roughness=0.70, metallic=0.04, cavity_factor=0.96),
        "white_trim": make_pbr_material("WarmBronzeTrim", (0.72, 0.58, 0.34), roughness=0.42, metallic=0.65, cavity_factor=0.80),
        "black_stone": make_pbr_material("ObsidianBasaltStone", (0.18, 0.19, 0.22), roughness=0.56, metallic=0.14, cavity_factor=0.96),
        "black_trim": make_pbr_material("ColdIronTrim", (0.44, 0.46, 0.51), roughness=0.38, metallic=0.76, cavity_factor=0.78),
        "board_light": make_pbr_material("DungeonTileLight", (0.58, 0.55, 0.49), roughness=0.78, metallic=0.02, use_vertex_cavity=False),
        "board_dark": make_pbr_material("DungeonTileDark", (0.11, 0.12, 0.15), roughness=0.64, metallic=0.08, use_vertex_cavity=False),
        "board_frame": make_pbr_material("DungeonStoneFrame", (0.18, 0.18, 0.20), roughness=0.84, metallic=0.05, use_vertex_cavity=False),
    }


# ---------------------------------------------------------------------------
# Chiseled Geometry Primitives (Lean, Crisp, Zero Blobby Subsurf)
# ---------------------------------------------------------------------------

def add_lathe_profile(bm, profile_rz, segments=20, offset=Vector((0, 0, 0)), scale_xy=(1.0, 1.0),
                      fold_count=0, fold_amp=0.0, fold_z_min=0.0, fold_z_max=2.0):
    rings = []
    for r, z in profile_rz:
        ring = []
        eff_r = max(r, 0.0008)
        fold_blend = 0.0
        if fold_count > 0 and fold_amp > 0.0 and fold_z_min <= z <= fold_z_max:
            span = max(0.01, fold_z_max - fold_z_min)
            t = (z - fold_z_min) / span
            fold_blend = min(1.0, (1.0 - t * 0.5) * math.sin(min(1.0, t * 2.0) * math.pi * 0.5 + 0.35))

        for i in range(segments):
            ang = (2.0 * math.pi * i) / segments
            pleat = 1.0 + fold_amp * fold_blend * math.cos(fold_count * ang)
            x = math.cos(ang) * eff_r * scale_xy[0] * pleat + offset.x
            y = math.sin(ang) * eff_r * scale_xy[1] * pleat + offset.y
            ring.append(bm.verts.new((x, y, z + offset.z)))
        rings.append(ring)

    if len(rings[0]) >= 3:
        bm.faces.new(list(reversed(rings[0])))

    for r_idx in range(len(rings) - 1):
        r0 = rings[r_idx]
        r1 = rings[r_idx + 1]
        for i in range(segments):
            ni = (i + 1) % segments
            bm.faces.new([r0[i], r0[ni], r1[ni], r1[i]])

    if len(rings[-1]) >= 3:
        bm.faces.new(rings[-1])


def add_sculpted_loft(bm, stations, segs=14, fold_count=0, fold_amp=0.0, cap_start=True, cap_end=True):
    if len(stations) < 2:
        return

    n_st = len(stations)
    tangents = []
    for idx in range(n_st):
        if idx == 0:
            t = stations[1][0] - stations[0][0]
        elif idx == n_st - 1:
            t = stations[-1][0] - stations[-2][0]
        else:
            t = stations[idx + 1][0] - stations[idx - 1][0]
        if t.length < 1e-6:
            t = Vector((0.0, 0.0, 1.0))
        tangents.append(t.normalized())

    t0 = tangents[0]
    ref = Vector((1.0, 0.0, 0.0)) if abs(t0.x) < 0.85 else Vector((0.0, 1.0, 0.0))
    u = ref - t0 * ref.dot(t0)
    u.normalize()
    v = t0.cross(u).normalized()

    rings = []
    for idx, (center, rx, ry) in enumerate(stations):
        if idx > 0:
            prev_t = tangents[idx - 1]
            cur_t = tangents[idx]
            rot_q = prev_t.rotation_difference(cur_t)
            u = (rot_q @ u).normalized()
            v = cur_t.cross(u).normalized()

        ring = []
        t_frac = idx / max(1, n_st - 1)
        fold_scale = math.sin(t_frac * math.pi) if fold_count > 0 else 0.0

        for s in range(segs):
            ang = (2.0 * math.pi * s) / segs
            pleat = 1.0 + fold_amp * fold_scale * math.cos(fold_count * ang)
            pt = center + u * (math.cos(ang) * rx * pleat) + v * (math.sin(ang) * ry * pleat)
            ring.append(bm.verts.new(pt))
        rings.append(ring)

    if cap_start and len(rings[0]) >= 3:
        bm.faces.new(list(reversed(rings[0])))

    for r_idx in range(len(rings) - 1):
        r0 = rings[r_idx]
        r1 = rings[r_idx + 1]
        for s in range(segs):
            ns = (s + 1) % segs
            bm.faces.new([r0[s], r0[ns], r1[ns], r1[s]])

    if cap_end and len(rings[-1]) >= 3:
        bm.faces.new(rings[-1])


def add_box(bm, size_xyz, center=Vector((0, 0, 0)), rot_euler=(0.0, 0.0, 0.0), taper_top=1.0, bevel_z=0.0):
    sx, sy, sz = size_xyz[0] * 0.5, size_xyz[1] * 0.5, size_xyz[2] * 0.5
    rot_m = Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
    mat = Matrix.Translation(center) @ rot_m

    coords = [
        (-sx, -sy, -sz), (sx, -sy, -sz), (sx, sy, -sz), (-sx, sy, -sz),
        (-sx * taper_top, -sy * taper_top, sz),
        (sx * taper_top, -sy * taper_top, sz),
        (sx * taper_top, sy * taper_top, sz),
        (-sx * taper_top, sy * taper_top, sz),
    ]
    verts = [bm.verts.new(mat @ Vector(c)) for c in coords]
    faces = [
        (0, 3, 2, 1),
        (4, 5, 6, 7),
        (0, 1, 5, 4),
        (1, 2, 6, 5),
        (2, 3, 7, 6),
        (3, 0, 4, 7),
    ]
    created_faces = [bm.faces.new([verts[idx] for idx in f]) for f in faces]
    if bevel_z > 0:
        edges = list({e for f in created_faces for e in f.edges})
        bmesh.ops.bevel(bm, geom=edges, offset=bevel_z, segments=1, affect='EDGES')
    return verts


def add_gothic_arch_throne(bm, width, depth, height, base_z=0.18, has_armrests=True):
    """
    Constructs an authentic movie-style carved Gothic Stone Throne with stepped
    pilasters, pointed lancet arch top, deep recessed seat shadow, and armrests.
    """
    # Back slab seated cleanly into pedestal
    back_y = depth * 0.5
    add_box(bm, (width, depth * 0.28, height * 0.78),
            center=Vector((0.0, back_y, base_z + height * 0.39)),
            taper_top=0.96, bevel_z=0.006)
    # Pointed Gothic arch gable at top of throne
    add_box(bm, (width * 0.88, depth * 0.26, height * 0.20),
            center=Vector((0.0, back_y, base_z + height * 0.86)),
            taper_top=0.12, bevel_z=0.005)
    # Recessed gothic molding border strips on side stiles
    for side in (-1.0, 1.0):
        sx = side * (width * 0.44)
        add_box(bm, (0.075, depth * 0.34, height * 0.88),
                center=Vector((sx, back_y - 0.01, base_z + height * 0.44)),
                taper_top=0.88, bevel_z=0.006)
        # Attached carved spire finials (overlapping into top of stiles)
        add_sculpted_loft(bm, [
            (Vector((sx, back_y - 0.01, base_z + height * 0.82)), 0.044, 0.044),
            (Vector((sx, back_y - 0.01, base_z + height * 0.96)), 0.026, 0.026),
            (Vector((sx, back_y - 0.01, base_z + height * 1.06)), 0.006, 0.006),
        ], segs=8)

        if has_armrests:
            # Side armrest & front vertical post seated down to plinth!
            add_box(bm, (0.075, depth * 0.78, 0.075),
                    center=Vector((sx, back_y - depth * 0.32, base_z + height * 0.42)),
                    bevel_z=0.006)
            add_box(bm, (0.075, 0.082, height * 0.44),
                    center=Vector((sx, back_y - depth * 0.66, base_z + height * 0.22)),
                    bevel_z=0.006)


def add_sculpted_head(bm, pos, radius=0.12, kind="king"):
    """
    Chiseled Lewis-style statue face (cuts=4 clean quad-sphere, ~380 tris):
    strong angular brow, deeply hollowed eye sockets with carved eyeballs,
    chiseled nose bridge, stern mouth cut, and carved beard or helmet visor.
    """
    temp_bm = bmesh.new()
    bmesh.ops.create_cube(temp_bm, size=1.0)
    bmesh.ops.subdivide_edges(temp_bm, edges=list(temp_bm.edges), cuts=4, use_grid_fill=True)

    for v in temp_bm.verts:
        p = v.co.normalized()
        nx, ny, nz = p.x, p.y, p.z

        x = nx * radius * 0.85
        y = ny * radius * 0.96
        z = nz * radius * 1.15

        if ny < -0.22:
            y = (-0.22 + (ny + 0.22) * 0.74) * radius * 0.96

        if ny < -0.10:
            # Angular Gothic Brow Ridge
            if 0.14 < nz < 0.38 and abs(nx) < 0.66:
                brow = math.cos((nz - 0.26) / 0.12 * math.pi * 0.5)
                y -= radius * 0.26 * brow * math.cos(nx * 1.5)

            # Deeply carved eye sockets (catches dark stone shadow!)
            for eye_sign in (-1.0, 1.0):
                dx = (nx - eye_sign * 0.28) / 0.21
                dz = (nz - 0.02) / 0.16
                d2 = dx * dx + dz * dz
                if d2 < 1.0:
                    y += radius * 0.32 * math.pow(1.0 - d2, 1.3)
                    if d2 < 0.22:
                        y -= radius * 0.12 * (1.0 - d2 / 0.22)

            # Chiseled straight nose bridge
            if abs(nx) < 0.17 and -0.26 < nz < 0.20:
                nw = 1.0 - abs(nx) / 0.17
                nh = max(0.0, 1.0 - abs(nz + 0.03) / 0.24)
                y -= radius * 0.32 * nw * (0.45 + 0.55 * nh)

            # Stern mouth cut
            if abs(nx) < 0.28 and -0.40 < nz < -0.28:
                y += radius * 0.14

            if kind in ("king", "bishop"):
                if -0.44 < nz < -0.22 and 0.06 < abs(nx) < 0.48:
                    y -= radius * 0.18
                if nz < -0.32 and abs(nx) < 0.58:
                    bl = (-0.32 - nz) / 0.68
                    taper = max(0.28, 1.0 - bl * 0.55)
                    x *= taper
                    y -= radius * 0.24 * (1.0 - bl * 0.35)
                    z -= radius * 0.44 * bl
                    y -= radius * 0.07 * math.cos(nx * 22.0)

            elif kind == "queen":
                if nz < -0.42 and abs(nx) < 0.42:
                    x *= 0.84
                if abs(nx) > 0.54 and nz < 0.24:
                    x += (1.0 if nx > 0 else -1.0) * radius * 0.10
                    y -= radius * 0.06

            elif kind == "sallet":
                if -0.05 < nz < 0.16 and abs(nx) < 0.74:
                    y += radius * 0.38
                elif nz <= -0.05:
                    y -= radius * 0.22 * (1.0 - abs(nx) * 0.45)

            elif kind == "armet":
                # Pointed medieval knight armet/houndskull visor
                snout = max(0.0, 1.0 - abs(nx) / 0.58) * max(0.0, 1.0 - abs(nz + 0.10) / 0.62)
                y -= radius * 0.48 * snout
                if 0.04 < nz < 0.16 and abs(nx) < 0.65:
                    y += radius * 0.38

        v.co = Vector((x, y, z)) + pos

    v_map = {v: bm.verts.new(v.co) for v in temp_bm.verts}
    for f in temp_bm.faces:
        bm.faces.new([v_map[v] for v in f.verts])
    temp_bm.free()


def add_sword_blade(bm, length, width, thickness, base_pos=Vector((0, 0, 0)), rot_euler=(0.0, 0.0, 0.0)):
    rot_m = Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
    mat = Matrix.Translation(base_pos) @ rot_m

    hw = width * 0.5
    ht = thickness * 0.5
    tip_start = length * 0.80

    sections = [
        (0.0, hw, ht),
        (tip_start * 0.5, hw * 0.88, ht * 0.88),
        (tip_start, hw * 0.72, ht * 0.74),
    ]
    rings = []
    for z, w, t in sections:
        pts = [
            (-w, 0.0, z),
            (0.0, -t, z),
            (w, 0.0, z),
            (0.0, t, z),
        ]
        rings.append([bm.verts.new(mat @ Vector(p)) for p in pts])

    bm.faces.new(list(reversed(rings[0])))
    for idx in range(len(rings) - 1):
        r0, r1 = rings[idx], rings[idx + 1]
        for i in range(4):
            ni = (i + 1) % 4
            bm.faces.new([r0[i], r0[ni], r1[ni], r1[i]])

    tip = bm.verts.new(mat @ Vector((0.0, 0.0, length)))
    last = rings[-1]
    for i in range(4):
        ni = (i + 1) % 4
        bm.faces.new([last[i], last[ni], tip])


def add_gothic_pedestal(bm, radius=0.34, height=0.20, sides=16, buttresses=4):
    profile = [
        (radius * 1.00, 0.00),
        (radius * 1.00, height * 0.16),
        (radius * 0.92, height * 0.25),
        (radius * 0.94, height * 0.38),
        (radius * 0.82, height * 0.52),
        (radius * 0.80, height * 0.68),
        (radius * 0.74, height * 0.82),
        (radius * 0.78, height * 0.94),
        (radius * 0.74, height * 1.05),
    ]
    add_lathe_profile(bm, profile, segments=sides)

    for i in range(buttresses):
        ang = i * (2.0 * math.pi / buttresses) + (math.pi / buttresses)
        bx = math.cos(ang) * radius * 0.85
        by = math.sin(ang) * radius * 0.85
        add_box(
            bm,
            (0.065, 0.088, height * 0.74),
            center=Vector((bx, by, height * 0.37)),
            rot_euler=(0.0, 0.0, ang),
            taper_top=0.45,
            bevel_z=0.005,
        )


def finalize_sculpted_object(
    name,
    bm,
    material,
    collection,
    subsurf_levels=0,
    noise_amp=0.0020,
    bevel_width=0.0,
    bake_cavity=True,
    edge_split_deg=36.0,
):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()

    for poly in mesh.polygons:
        poly.use_smooth = True

    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    if material is not None:
        obj.data.materials.append(material)

    bpy.context.view_layer.objects.active = obj

    if bevel_width > 0:
        bev = obj.modifiers.new(name="StoneBevel", type="BEVEL")
        bev.width = bevel_width
        bev.segments = 1
        bev.limit_method = "ANGLE"
        bev.angle_limit = math.radians(34.0)
        bpy.ops.object.modifier_apply(modifier=bev.name)

    if subsurf_levels > 0:
        sub = obj.modifiers.new(name="SculptSubsurf", type="SUBSURF")
        sub.levels = subsurf_levels
        sub.render_levels = subsurf_levels
        sub.uv_smooth = 'NONE'
        bpy.ops.object.modifier_apply(modifier=sub.name)

    bm_post = bmesh.new()
    bm_post.from_mesh(obj.data)
    bm_post.verts.ensure_lookup_table()
    bm_post.normal_update()

    rng = random.Random(hash(name) & 0xFFFFFFFF)
    scar_centers = [
        Vector((rng.uniform(-0.20, 0.20), rng.uniform(-0.20, 0.20), rng.uniform(0.24, 1.00)))
        for _ in range(3)
    ]

    if noise_amp > 0:
        for v in bm_post.verts:
            if v.co.z <= 0.012:
                v.co.z = max(0.0, v.co.z)
                continue
            n = v.normal if v.normal.length > 0 else Vector((0.0, 0.0, 1.0))
            turb = noise.turbulence_vector(v.co * 8.5 + Vector((1.7, 3.1, 5.3)), 3, False)
            disp = (turb.x - 0.5) * noise_amp
            for sc in scar_centers:
                d = (v.co - sc).length
                if d < 0.055:
                    disp -= 0.004 * (1.0 - d / 0.055)
            v.co += n * disp

    bmesh.ops.recalc_face_normals(bm_post, faces=bm_post.faces)
    bm_post.normal_update()

    vert_shades = {}
    if bake_cavity:
        for v in bm_post.verts:
            linked = [e.other_vert(v).co for e in v.link_edges]
            if linked:
                avg_nb = sum(linked, Vector((0.0, 0.0, 0.0))) / len(linked)
                concavity = (avg_nb - v.co).dot(v.normal)
            else:
                concavity = 0.0

            cavity_term = 0.85 - max(-0.18, min(0.52, concavity * 12.0))
            sky_term = 0.78 + 0.22 * max(0.0, v.normal.z)
            plinth_ao = 0.80 + 0.20 * min(1.0, max(0.0, v.co.z / 0.14))
            grain = noise.noise(v.co * 13.0) * 0.065
            shade = max(0.22, min(1.0, cavity_term * sky_term * plinth_ao + grain))
            vert_shades[v.index] = shade

    bm_post.to_mesh(obj.data)
    bm_post.free()

    for poly in obj.data.polygons:
        poly.use_smooth = True

    if bake_cavity:
        color_attr = obj.data.color_attributes.get("Col")
        if color_attr is None:
            color_attr = obj.data.color_attributes.new(name="Col", type='BYTE_COLOR', domain='CORNER')
        for poly in obj.data.polygons:
            for loop_idx in poly.loop_indices:
                v_idx = obj.data.loops[loop_idx].vertex_index
                s = vert_shades.get(v_idx, 0.84)
                color_attr.data[loop_idx].color = (s, s * 0.985, s * 0.955, 1.0)

    if edge_split_deg > 0:
        split = obj.modifiers.new(name="ChiselEdgeSplit", type="EDGE_SPLIT")
        split.split_angle = math.radians(edge_split_deg)
        bpy.ops.object.modifier_apply(modifier=split.name)

    return obj


def apply_and_join(objs, target_name, pivot_world=Vector((0, 0, 0))):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()

    merged = bpy.context.view_layer.objects.active
    merged.name = target_name

    inv = Matrix.Translation(-pivot_world)
    merged.data.transform(merged.matrix_world)
    merged.matrix_world = Matrix.Identity(4)
    merged.data.transform(inv)
    merged.location = pivot_world.copy()
    return merged


# ---------------------------------------------------------------------------
# 1. PAWN — Movie Kneeling Foot-Soldier (Kettle-Sallet, Tassets, Twin Swords)
# ---------------------------------------------------------------------------

def build_pawn(mats, col):
    bm_body = bmesh.new()
    add_gothic_pedestal(bm_body, radius=0.29, height=0.17, sides=12, buttresses=4)

    # Compact kneeling armored foot-soldier (movie pawns are ~half height of major pieces!)
    torso_profile = [
        (0.225, 0.14),
        (0.225, 0.21),
        (0.215, 0.29),
        (0.178, 0.39),
        (0.215, 0.53),
        (0.158, 0.62),
        (0.120, 0.67),
    ]
    add_lathe_profile(
        bm_body, torso_profile, segments=20, scale_xy=(1.02, 0.90),
        fold_count=8, fold_amp=0.045, fold_z_min=0.16, fold_z_max=0.37,
    )

    # Kneeling armored knee-guard projecting subtly forward (-Y)
    add_box(bm_body, (0.24, 0.12, 0.16), center=Vector((0.0, -0.17, 0.24)),
            rot_euler=(-0.15, 0.0, 0.0), taper_top=0.82, bevel_z=0.01)

    add_sculpted_head(bm_body, Vector((0.0, -0.02, 0.72)), radius=0.118, kind="sallet")

    # Iconic Philosopher's Stone Kettle-Sallet Helmet (flared brim + swept rear neck guard)
    add_lathe_profile(
        bm_body,
        [
            (0.200, 0.73),
            (0.212, 0.75),
            (0.162, 0.78),
            (0.142, 0.84),
            (0.082, 0.89),
            (0.024, 0.915),
        ],
        segments=18,
        offset=Vector((0.0, 0.01, 0.0)),
        scale_xy=(0.95, 1.12),
    )
    add_box(bm_body, (0.20, 0.13, 0.075), center=Vector((0.0, 0.135, 0.71)),
            rot_euler=(0.45, 0.0, 0.0), taper_top=0.78, bevel_z=0.008)

    for side in (-1.0, 1.0):
        add_box(bm_body, (0.125, 0.15, 0.12), center=Vector((side * 0.195, -0.01, 0.54)),
                rot_euler=(0.0, side * 0.30, 0.0), taper_top=0.75, bevel_z=0.01)
        add_sculpted_loft(bm_body, [
            (Vector((side * 0.185, -0.01, 0.51)), 0.064, 0.068),
            (Vector((side * 0.175, -0.08, 0.41)), 0.052, 0.056),
        ], segs=10)

    # Heater shield strapped on back (+Y)
    add_box(bm_body, (0.24, 0.05, 0.30), center=Vector((0.0, 0.18, 0.45)),
            rot_euler=(0.12, 0.0, 0.0), taper_top=1.18, bevel_z=0.008)

    body_obj = finalize_sculpted_object("pawn_body_raw", bm_body, mats["stone_body"], col, subsurf_levels=0, bevel_width=0.003)

    bm_trim = bmesh.new()
    add_lathe_profile(bm_trim, [(0.182, 0.37), (0.190, 0.395), (0.182, 0.42)], segments=20, scale_xy=(1.03, 0.91))
    add_box(bm_trim, (0.024, 0.21, 0.042), center=Vector((0.0, 0.01, 0.87)), taper_top=0.5)
    trim_obj = finalize_sculpted_object("pawn_trim_raw", bm_trim, mats["stone_trim"], col, subsurf_levels=0, noise_amp=0.001)

    body = apply_and_join([body_obj, trim_obj], "pawn_body", Vector((0.0, 0.0, 0.0)))

    pivot = Vector((0.0, -0.19, 0.45))
    bm_wpn = bmesh.new()
    for side in (-1.0, 1.0):
        ang_y = side * 0.54
        add_sculpted_loft(bm_wpn, [
            (Vector((side * 0.17, -0.07, 0.41)), 0.048, 0.050),
            (Vector((side * 0.08, -0.17, 0.39)), 0.044, 0.046),
        ], segs=8)
        add_box(bm_wpn, (0.030, 0.030, 0.10), center=Vector((side * 0.072, -0.185, 0.35)), rot_euler=(0.08, ang_y, 0.0))
        add_box(bm_wpn, (0.145, 0.032, 0.025), center=Vector((side * 0.044, -0.19, 0.405)), rot_euler=(0.08, ang_y, 0.0))
        add_sword_blade(bm_wpn, length=0.42, width=0.055, thickness=0.020,
                        base_pos=Vector((side * 0.044, -0.19, 0.415)), rot_euler=(0.08, ang_y, 0.0))
    wpn_raw = finalize_sculpted_object("pawn_wpn_raw", bm_wpn, mats["weapon_steel"], col, subsurf_levels=0, noise_amp=0.0008, bevel_width=0.002)
    wpn = apply_and_join([wpn_raw], "pawn_weapon", pivot)
    return body, wpn


# ---------------------------------------------------------------------------
# 2. ROOK — Movie Battered Gothic Castle Keep (4 Bastions, Archway & Broadsword)
# ---------------------------------------------------------------------------

def build_rook(mats, col):
    bm_body = bmesh.new()
    add_gothic_pedestal(bm_body, radius=0.35, height=0.20, sides=12, buttresses=4)

    # Battered ashlar castle tower core (matching movie Rook silhouette!)
    tower_profile = [
        (0.280, 0.17),
        (0.270, 0.34), (0.252, 0.352), (0.268, 0.365),
        (0.260, 0.52), (0.242, 0.532), (0.258, 0.545),
        (0.250, 0.70), (0.232, 0.712), (0.248, 0.725),
        (0.242, 0.88),
        (0.308, 0.98),
        (0.314, 1.14),
        (0.220, 1.14),
        (0.220, 0.99),
    ]
    add_lathe_profile(bm_body, tower_profile, segments=20)

    # 4 Bold Corner Bastion Turret Piers + Arrow-Slit Frames (gives unmistakable Castle Keep look)
    for i in range(4):
        ang = i * (math.pi * 0.5) + math.pi * 0.25
        bx = math.cos(ang) * 0.258
        by = math.sin(ang) * 0.258
        add_box(bm_body, (0.12, 0.12, 0.95), center=Vector((bx, by, 0.65)),
                rot_euler=(0.0, 0.0, ang), taper_top=0.86, bevel_z=0.008)
        # Corner turret merlon cap
        tx = math.cos(ang) * 0.278
        ty = math.sin(ang) * 0.278
        add_box(bm_body, (0.135, 0.135, 0.15), center=Vector((tx, ty, 1.18)),
                rot_euler=(0.0, 0.0, ang), taper_top=0.88, bevel_z=0.007)

    # 4 Cardinal Parapet Merlons between corner turrets
    for i in range(4):
        ang = i * (math.pi * 0.5)
        mx = math.cos(ang) * 0.274
        my = math.sin(ang) * 0.274
        add_box(bm_body, (0.095, 0.072, 0.125), center=Vector((mx, my, 1.17)),
                rot_euler=(0.0, 0.0, ang), taper_top=0.86, bevel_z=0.006)

    # Front Gothic Portcullis Gatehouse Relief (-Y) + Carved Bastion Shield on Left
    add_box(bm_body, (0.18, 0.06, 0.34), center=Vector((0.0, -0.245, 0.42)),
            taper_top=0.88, bevel_z=0.006)
    add_box(bm_body, (0.12, 0.05, 0.14), center=Vector((0.0, -0.252, 0.61)),
            taper_top=0.18, bevel_z=0.005)
    # Recessed gothic lancet arrow-slit surrounds on 4 faces
    for ang in (0.0, math.pi * 0.5, math.pi, math.pi * 1.5):
        lx = math.cos(ang) * 0.248
        ly = math.sin(ang) * 0.248
        add_box(bm_body, (0.045, 0.045, 0.22), center=Vector((lx, ly, 0.78)),
                rot_euler=(0.0, 0.0, ang), bevel_z=0.004)

    body_obj = finalize_sculpted_object("rook_body_raw", bm_body, mats["stone_body"], col, subsurf_levels=0, bevel_width=0.003)

    # Corbel Trim Ring + Iron Portcullis Bars
    bm_trim = bmesh.new()
    add_lathe_profile(bm_trim, [(0.254, 0.90), (0.316, 0.98), (0.316, 1.01)], segments=20)
    for gx in (-0.048, 0.0, 0.048):
        add_box(bm_trim, (0.016, 0.025, 0.28), center=Vector((gx, -0.278, 0.42)))
    add_box(bm_trim, (0.135, 0.025, 0.018), center=Vector((0.0, -0.278, 0.48)))
    add_box(bm_trim, (0.135, 0.025, 0.018), center=Vector((0.0, -0.278, 0.36)))
    trim_obj = finalize_sculpted_object("rook_trim_raw", bm_trim, mats["stone_trim"], col, subsurf_levels=0, noise_amp=0.001)

    body = apply_and_join([body_obj, trim_obj], "rook_body", Vector((0.0, 0.0, 0.0)))

    # Weapon: Heavy Stone Castle Guard Broadsword gripped by carved stone bastion arm
    pivot = Vector((0.26, -0.10, 0.72))
    bm_wpn = bmesh.new()
    add_sculpted_loft(bm_wpn, [
        (Vector((0.21, -0.09, 0.70)), 0.048, 0.048),
        (Vector((0.285, -0.12, 0.69)), 0.044, 0.044),
    ], segs=10)
    add_box(bm_wpn, (0.036, 0.036, 0.14), center=Vector((0.29, -0.12, 0.68)), rot_euler=(0.20, 0.0, 0.0))
    add_box(bm_wpn, (0.18, 0.042, 0.034), center=Vector((0.29, -0.13, 0.75)), rot_euler=(0.20, 0.0, 0.0))
    add_sword_blade(bm_wpn, length=0.62, width=0.088, thickness=0.028,
                    base_pos=Vector((0.29, -0.13, 0.76)), rot_euler=(0.20, 0.0, 0.0))
    wpn_raw = finalize_sculpted_object("rook_wpn_raw", bm_wpn, mats["weapon_steel"], col, subsurf_levels=0, noise_amp=0.0008, bevel_width=0.002)
    wpn = apply_and_join([wpn_raw], "rook_weapon", pivot)
    return body, wpn


# ---------------------------------------------------------------------------
# 3. KNIGHT — Movie Rearing Armored Warhorse + Gothic Armet-Visored Rider
# ---------------------------------------------------------------------------

def build_knight(mats, col):
    bm_horse = bmesh.new()
    add_gothic_pedestal(bm_horse, radius=0.35, height=0.20, sides=12, buttresses=4)

    # Dramatic Rearing Warhorse Pose (matching Ron's iconic chess piece in Philosopher's Stone!)
    horse_spine = [
        (Vector((0.0,  0.24, 0.36)), 0.125, 0.135),  # Hindquarters lowered for rearing stance
        (Vector((0.0,  0.14, 0.44)), 0.150, 0.160),  # Haunches
        (Vector((0.0,  0.02, 0.49)), 0.140, 0.155),  # Saddle barrel tilted up
        (Vector((0.0, -0.10, 0.58)), 0.148, 0.172),  # Deep armored chest reared up
        (Vector((0.0, -0.16, 0.69)), 0.125, 0.158),  # Withers
        (Vector((0.0, -0.20, 0.80)), 0.100, 0.138),  # Sweeping arched neck
        (Vector((0.0, -0.23, 0.92)), 0.084, 0.120),  # Upper crest
        (Vector((0.0, -0.26, 1.02)), 0.076, 0.100),  # Poll
        (Vector((0.0, -0.32, 1.04)), 0.074, 0.092),  # Equine cranium
        (Vector((0.0, -0.40, 0.96)), 0.058, 0.078),  # Foreface
        (Vector((0.0, -0.46, 0.86)), 0.044, 0.056),  # Muzzle
        (Vector((0.0, -0.49, 0.81)), 0.036, 0.042),  # Flared nostrils
    ]
    add_sculpted_loft(bm_horse, horse_spine, segs=14)

    for side in (-1.0, 1.0):
        add_sculpted_loft(bm_horse, [
            (Vector((side * 0.050, -0.28, 1.06)), 0.020, 0.024),
            (Vector((side * 0.062, -0.26, 1.15)), 0.012, 0.014),
            (Vector((side * 0.065, -0.25, 1.19)), 0.004, 0.005),
        ], segs=8)

    # Hind legs planted firmly on plinth (z=0.18) supporting rearing horse
    for side in (-1.0, 1.0):
        add_sculpted_loft(bm_horse, [
            (Vector((side * 0.115, 0.17, 0.40)), 0.060, 0.068),
            (Vector((side * 0.120, 0.21, 0.28)), 0.042, 0.048),
            (Vector((side * 0.120, 0.19, 0.17)), 0.040, 0.042),
        ], segs=10)
        # Both front legs REARED UP off the ground dynamically!
        add_sculpted_loft(bm_horse, [
            (Vector((side * 0.11, -0.14, 0.55)), 0.055, 0.060),
            (Vector((side * 0.125, -0.28, 0.51)), 0.038, 0.042),
            (Vector((side * 0.120, -0.34, 0.39)), 0.036, 0.040),
        ], segs=10)

    horse_obj = finalize_sculpted_object("knight_horse_raw", bm_horse, mats["stone_body"], col, subsurf_levels=1)

    # Mounted Armored Knight Rider with Gothic Armet Helmet & Heater Shield
    bm_rider = bmesh.new()
    add_lathe_profile(
        bm_rider,
        [(0.185, 0.17), (0.182, 0.30), (0.170, 0.42)],
        segments=20,
        offset=Vector((0.0, 0.05, 0.0)),
        scale_xy=(0.94, 1.44),
        fold_count=10, fold_amp=0.050, fold_z_min=0.17, fold_z_max=0.38,
    )
    add_sculpted_loft(bm_rider, [
        (Vector((0.0, 0.06, 0.54)), 0.120, 0.098),
        (Vector((0.0, 0.05, 0.70)), 0.132, 0.104),
        (Vector((0.0, 0.04, 0.85)), 0.140, 0.106),
        (Vector((0.0, 0.04, 0.92)), 0.078, 0.074),
    ], segs=14)
    add_sculpted_head(bm_rider, Vector((0.0, 0.03, 1.02)), radius=0.112, kind="armet")

    for side in (-1.0, 1.0):
        add_box(bm_rider, (0.10, 0.13, 0.12), center=Vector((side * 0.15, 0.04, 0.84)),
                rot_euler=(0.0, side * 0.25, 0.0), taper_top=0.78, bevel_z=0.008)
        add_sculpted_loft(bm_rider, [
            (Vector((side * 0.13, 0.05, 0.56)), 0.052, 0.058),
            (Vector((side * 0.165, 0.02, 0.42)), 0.042, 0.046),
            (Vector((side * 0.165, -0.01, 0.28)), 0.038, 0.042),
        ], segs=10)

    add_box(bm_rider, (0.045, 0.21, 0.30), center=Vector((-0.20, 0.00, 0.70)),
            rot_euler=(0.08, 0.0, 0.15), taper_top=1.15, bevel_z=0.008)
    rider_obj = finalize_sculpted_object("knight_rider_raw", bm_rider, mats["stone_body"], col, subsurf_levels=0, bevel_width=0.003)

    # Steel Horse Barding: Segmented Chanfron + Crinet Neck Plates + Peytral Chest Armor
    bm_trim = bmesh.new()
    add_box(bm_trim, (0.076, 0.044, 0.22), center=Vector((0.0, -0.39, 0.97)),
            rot_euler=(0.68, 0.0, 0.0), taper_top=0.72, bevel_z=0.005)
    add_box(bm_trim, (0.24, 0.08, 0.16), center=Vector((0.0, -0.22, 0.62)),
            rot_euler=(-0.38, 0.0, 0.0), taper_top=0.82, bevel_z=0.008)
    for i in range(5):
        t = i / 4.0
        add_box(bm_trim, (0.044, 0.095, 0.076), center=Vector((0.0, -0.14 - t * 0.09, 0.70 + t * 0.30)),
                rot_euler=(-0.36, 0.0, 0.0), taper_top=0.4)
    add_box(bm_trim, (0.020, 0.024, 0.12), center=Vector((0.0, -0.09, 1.02)))
    add_box(bm_trim, (0.095, 0.024, 0.020), center=Vector((0.0, -0.09, 1.03)))
    trim_obj = finalize_sculpted_object("knight_trim_raw", bm_trim, mats["stone_trim"], col, subsurf_levels=0, noise_amp=0.001)

    body = apply_and_join([horse_obj, rider_obj, trim_obj], "knight_body", Vector((0.0, 0.0, 0.0)))

    pivot = Vector((0.18, 0.03, 0.82))
    bm_wpn = bmesh.new()
    add_sculpted_loft(bm_wpn, [
        (Vector((0.16, 0.02, 0.81)), 0.046, 0.046),
        (Vector((0.20, -0.10, 0.79)), 0.042, 0.042),
    ], segs=10)
    add_box(bm_wpn, (0.16, 0.038, 0.030), center=Vector((0.21, -0.15, 0.83)), rot_euler=(0.40, 0.0, 0.0))
    add_sword_blade(bm_wpn, length=0.66, width=0.070, thickness=0.024,
                    base_pos=Vector((0.21, -0.15, 0.84)), rot_euler=(0.40, 0.0, 0.0))
    wpn_raw = finalize_sculpted_object("knight_wpn_raw", bm_wpn, mats["weapon_steel"], col, subsurf_levels=0, noise_amp=0.0008, bevel_width=0.002)
    wpn = apply_and_join([wpn_raw], "knight_weapon", pivot)
    return body, wpn


# ---------------------------------------------------------------------------
# 4. BISHOP — Movie Gothic Cleric in Sharp Split Mitre & Upright Sword
# ---------------------------------------------------------------------------

def build_bishop(mats, col):
    bm_body = bmesh.new()
    add_gothic_pedestal(bm_body, radius=0.33, height=0.20, sides=12, buttresses=4)

    robe_profile = [
        (0.252, 0.17),
        (0.250, 0.24),
        (0.222, 0.48),
        (0.188, 0.72),
        (0.222, 0.86),
        (0.145, 0.97),
        (0.112, 1.04),
    ]
    add_lathe_profile(
        bm_body, robe_profile, segments=24, scale_xy=(1.0, 0.88),
        fold_count=12, fold_amp=0.055, fold_z_min=0.19, fold_z_max=0.78,
    )

    add_box(bm_body, (0.10, 0.044, 0.56), center=Vector((0.0, -0.180, 0.54)), taper_top=0.74, bevel_z=0.005)
    add_sculpted_loft(bm_body, [
        (Vector((-0.18, -0.02, 0.83)), 0.048, 0.048),
        (Vector((-0.15, -0.15, 0.78)), 0.042, 0.042),
    ], segs=10)
    add_box(bm_body, (0.13, 0.085, 0.175), center=Vector((-0.12, -0.175, 0.80)),
            rot_euler=(0.24, -0.22, 0.28), bevel_z=0.006)

    add_sculpted_head(bm_body, Vector((0.0, -0.01, 1.11)), radius=0.118, kind="bishop")

    # Sharp Gothic Cloven Mitre (chiseled angular triangular peaks, NOT rounded ovals!)
    add_lathe_profile(bm_body, [(0.124, 1.14), (0.135, 1.21)], segments=20, scale_xy=(0.94, 0.98),
                      offset=Vector((0.0, -0.01, 0.0)))
    add_box(bm_body, (0.21, 0.095, 0.26), center=Vector((0.0, -0.068, 1.33)),
            rot_euler=(-0.06, 0.0, 0.0), taper_top=0.10, bevel_z=0.006)
    add_box(bm_body, (0.21, 0.095, 0.25), center=Vector((0.0, 0.048, 1.325)),
            rot_euler=(0.06, 0.0, 0.0), taper_top=0.10, bevel_z=0.006)

    body_obj = finalize_sculpted_object("bishop_body_raw", bm_body, mats["stone_body"], col, subsurf_levels=0, bevel_width=0.003)

    bm_trim = bmesh.new()
    add_lathe_profile(bm_trim, [(0.132, 1.16), (0.140, 1.19), (0.134, 1.22)], segments=20,
                      scale_xy=(0.96, 1.00), offset=Vector((0.0, -0.01, 0.0)))
    add_box(bm_trim, (0.024, 0.024, 0.16), center=Vector((0.0, -0.108, 1.31)), rot_euler=(-0.18, 0.0, 0.0))
    add_box(bm_trim, (0.088, 0.024, 0.024), center=Vector((0.0, -0.112, 1.34)), rot_euler=(-0.18, 0.0, 0.0))
    trim_obj = finalize_sculpted_object("bishop_trim_raw", bm_trim, mats["gold_crown"], col, subsurf_levels=0, noise_amp=0.0008)

    body = apply_and_join([body_obj, trim_obj], "bishop_body", Vector((0.0, 0.0, 0.0)))

    # Weapon: Slender Crusader Arming Sword & Pastoral Staff held upright on right
    pivot = Vector((0.20, -0.10, 0.80))
    bm_wpn = bmesh.new()
    add_sculpted_loft(bm_wpn, [
        (Vector((0.18, -0.02, 0.82)), 0.046, 0.046),
        (Vector((0.20, -0.12, 0.80)), 0.042, 0.042),
    ], segs=10)
    add_box(bm_wpn, (0.032, 0.032, 0.14), center=Vector((0.21, -0.14, 0.76)))
    add_box(bm_wpn, (0.16, 0.034, 0.026), center=Vector((0.21, -0.14, 0.83)))
    add_sword_blade(bm_wpn, length=0.72, width=0.062, thickness=0.022,
                    base_pos=Vector((0.21, -0.14, 0.84)), rot_euler=(0.06, 0.0, 0.0))
    wpn_raw = finalize_sculpted_object("bishop_wpn_raw", bm_wpn, mats["weapon_steel"], col, subsurf_levels=0, noise_amp=0.0008, bevel_width=0.002)
    wpn = apply_and_join([wpn_raw], "bishop_weapon", pivot)
    return body, wpn


# ---------------------------------------------------------------------------
# 5. QUEEN — Movie Enthroned Sovereign (Gothic Throne, Lewis Pose, Broadsword)
# ---------------------------------------------------------------------------

def build_queen(mats, col):
    bm_body = bmesh.new()
    add_gothic_pedestal(bm_body, radius=0.37, height=0.21, sides=16, buttresses=4)

    # Carved Pointed-Arch Gothic Throne behind Queen
    add_gothic_arch_throne(bm_body, width=0.46, depth=0.36, height=1.18, base_z=0.18, has_armrests=True)

    # Seated Sovereign Gown (14 crisp pleats seated firmly onto plinth)
    queen_profile = [
        (0.280, 0.18),
        (0.275, 0.26),
        (0.245, 0.52),
        (0.178, 0.82),
        (0.212, 1.00),
        (0.140, 1.12),
    ]
    add_lathe_profile(
        bm_body, queen_profile, segments=28, scale_xy=(1.0, 0.90),
        fold_count=14, fold_amp=0.056, fold_z_min=0.20, fold_z_max=0.86,
    )

    add_sculpted_head(bm_body, Vector((0.0, -0.02, 1.24)), radius=0.120, kind="queen")

    # Medieval Wimple Veil & High Collar
    add_sculpted_loft(bm_body, [
        (Vector((0.0, 0.02, 1.00)), 0.165, 0.124),
        (Vector((0.0, 0.03, 1.19)), 0.142, 0.118),
        (Vector((0.0, 0.03, 1.31)), 0.116, 0.104),
    ], segs=16)

    # Iconic Isle-of-Lewis Queen Cheek-Hand Pose with sculpted folded Gothic sleeve cuff
    add_box(bm_body, (0.11, 0.14, 0.12), center=Vector((-0.19, -0.02, 0.98)),
            rot_euler=(0.0, -0.22, 0.0), taper_top=0.78, bevel_z=0.008)
    add_sculpted_loft(bm_body, [
        (Vector((-0.20, -0.02, 0.94)), 0.054, 0.056),
        (Vector((-0.22, -0.10, 0.82)), 0.050, 0.052),
        (Vector((-0.17, -0.12, 1.03)), 0.040, 0.042),
        (Vector((-0.10, -0.09, 1.20)), 0.036, 0.040),
    ], segs=10)

    body_obj = finalize_sculpted_object("queen_body_raw", bm_body, mats["stone_body"], col, subsurf_levels=0, bevel_width=0.003)

    # 8-Spire Gothic Coronet fitted snugly on wimple crown
    bm_crown = bmesh.new()
    add_lathe_profile(bm_crown, [(0.112, 1.30), (0.124, 1.36), (0.116, 1.39)], segments=20,
                      scale_xy=(0.94, 1.02), offset=Vector((0.0, -0.01, 0.0)))
    for i in range(8):
        ang = (2.0 * math.pi * i) / 8.0
        cx = math.cos(ang) * 0.112
        cy = math.sin(ang) * 0.115 - 0.01
        spire_h = 0.135 if i % 2 == 0 else 0.082
        add_box(bm_crown, (0.024, 0.020, spire_h), center=Vector((cx, cy, 1.37 + spire_h * 0.45)),
                rot_euler=(0.0, 0.0, ang), taper_top=0.16)
    crown_obj = finalize_sculpted_object("queen_crown_raw", bm_crown, mats["gold_crown"], col, subsurf_levels=0, noise_amp=0.0005)

    body = apply_and_join([body_obj, crown_obj], "queen_body", Vector((0.0, 0.0, 0.0)))

    # Movie-Accurate Weapon: Heavy Stone Broadsword wielded by the White Queen (smashes Ron's Knight!)
    pivot = Vector((0.23, -0.10, 0.94))
    bm_wpn = bmesh.new()
    add_sculpted_loft(bm_wpn, [
        (Vector((0.19, -0.01, 0.96)), 0.052, 0.052),
        (Vector((0.24, -0.12, 0.93)), 0.045, 0.045),
    ], segs=10)
    add_box(bm_wpn, (0.036, 0.036, 0.16), center=Vector((0.245, -0.15, 0.88)), rot_euler=(0.14, 0.0, 0.0))
    add_box(bm_wpn, (0.20, 0.040, 0.032), center=Vector((0.245, -0.16, 0.96)), rot_euler=(0.14, 0.0, 0.0))
    add_sword_blade(bm_wpn, length=0.72, width=0.082, thickness=0.028,
                    base_pos=Vector((0.245, -0.16, 0.97)), rot_euler=(0.14, 0.0, 0.0))
    wpn_raw = finalize_sculpted_object("queen_wpn_raw", bm_wpn, mats["weapon_steel"], col, subsurf_levels=0, noise_amp=0.0008, bevel_width=0.002)
    wpn = apply_and_join([wpn_raw], "queen_weapon", pivot)
    return body, wpn


# ---------------------------------------------------------------------------
# 6. KING — Movie Enthroned Monarch (High Throne, Beard, Point-Down Greatsword)
# ---------------------------------------------------------------------------

def build_king(mats, col):
    bm_body = bmesh.new()
    add_gothic_pedestal(bm_body, radius=0.39, height=0.22, sides=16, buttresses=4)

    # Tallest Pointed-Arch Royal Gothic Throne behind Monarch
    add_gothic_arch_throne(bm_body, width=0.52, depth=0.40, height=1.36, base_z=0.19, has_armrests=True)

    king_profile = [
        (0.300, 0.19),
        (0.295, 0.27),
        (0.272, 0.56),
        (0.240, 0.86),
        (0.270, 1.08),
        (0.165, 1.21),
    ]
    add_lathe_profile(
        bm_body, king_profile, segments=28, scale_xy=(1.04, 0.92),
        fold_count=12, fold_amp=0.052, fold_z_min=0.21, fold_z_max=0.92,
    )

    for side in (-1.0, 1.0):
        add_box(bm_body, (0.14, 0.18, 0.15), center=Vector((side * 0.245, -0.01, 1.07)),
                rot_euler=(0.0, side * 0.24, 0.0), taper_top=0.78, bevel_z=0.010)
        add_sculpted_loft(bm_body, [
            (Vector((side * 0.235, 0.00, 1.05)), 0.072, 0.078),
            (Vector((side * 0.215, -0.12, 0.97)), 0.060, 0.064),
            (Vector((side * 0.078, -0.23, 0.98)), 0.050, 0.054),
        ], segs=10)

    add_sculpted_head(bm_body, Vector((0.0, -0.02, 1.34)), radius=0.144, kind="king")

    body_obj = finalize_sculpted_object("king_body_raw", bm_body, mats["stone_body"], col, subsurf_levels=0, bevel_width=0.003)

    bm_crown = bmesh.new()
    add_lathe_profile(bm_crown, [(0.130, 1.42), (0.148, 1.49), (0.138, 1.53)], segments=20,
                      scale_xy=(0.94, 1.02), offset=Vector((0.0, -0.02, 0.0)))
    add_box(bm_crown, (0.28, 0.040, 0.085), center=Vector((0.0, -0.02, 1.56)), taper_top=0.74, bevel_z=0.005)
    add_box(bm_crown, (0.040, 0.28, 0.085), center=Vector((0.0, -0.02, 1.56)), taper_top=0.74, bevel_z=0.005)
    add_box(bm_crown, (0.042, 0.042, 0.18), center=Vector((0.0, -0.02, 1.66)))
    add_box(bm_crown, (0.142, 0.042, 0.042), center=Vector((0.0, -0.02, 1.69)))
    crown_obj = finalize_sculpted_object("king_crown_raw", bm_crown, mats["gold_crown"], col, subsurf_levels=0, noise_amp=0.0005)

    body = apply_and_join([body_obj, crown_obj], "king_body", Vector((0.0, 0.0, 0.0)))

    pivot = Vector((0.0, -0.26, 0.99))
    bm_wpn = bmesh.new()
    add_lathe_profile(bm_wpn, [(0.01, 1.17), (0.052, 1.21), (0.01, 1.25)], segments=10,
                      offset=Vector((0.0, -0.26, 0.0)))
    add_box(bm_wpn, (0.042, 0.042, 0.19), center=Vector((0.0, -0.26, 1.09)))
    add_box(bm_wpn, (0.31, 0.052, 0.044), center=Vector((0.0, -0.26, 0.99)), taper_top=0.84, bevel_z=0.004)
    add_sword_blade(bm_wpn, length=0.75, width=0.098, thickness=0.032,
                    base_pos=Vector((0.0, -0.26, 0.98)), rot_euler=(math.pi, 0.0, 0.0))
    wpn_raw = finalize_sculpted_object("king_wpn_raw", bm_wpn, mats["weapon_steel"], col, subsurf_levels=0, noise_amp=0.0008, bevel_width=0.002)
    wpn = apply_and_join([wpn_raw], "king_weapon", pivot)
    return body, wpn


# ---------------------------------------------------------------------------
# Export Pipeline & Full 32-Piece Hogwarts Dungeon Chamber Assembly
# ---------------------------------------------------------------------------

PIECE_BUILDERS = {
    "pawn": build_pawn,
    "rook": build_rook,
    "knight": build_knight,
    "bishop": build_bishop,
    "queen": build_queen,
    "king": build_king,
}


def parent_piece_group(piece_name, body_obj, wpn_obj, col):
    root = bpy.data.objects.new(f"piece_{piece_name}", None)
    root.empty_display_type = 'PLAIN_AXES'
    root.empty_display_size = 0.25
    col.objects.link(root)

    body_obj.parent = root
    wpn_obj.parent = root
    wpn_obj.matrix_parent_inverse = Matrix.Identity(4)
    body_obj.matrix_parent_inverse = Matrix.Identity(4)
    return root


def select_hierarchy(root_obj):
    bpy.ops.object.select_all(action='DESELECT')
    root_obj.select_set(True)
    for ch in root_obj.children_recursive:
        ch.select_set(True)
    bpy.context.view_layer.objects.active = root_obj


def build_dungeon_showcase_scene(archetypes, mats):
    showcase_col = bpy.data.collections.new("Hogwarts_Chess_Chamber")
    bpy.context.scene.collection.children.link(showcase_col)

    bm_light = bmesh.new()
    bm_dark = bmesh.new()
    for r in range(8):
        for c in range(8):
            cx = (c - 3.5) * 1.0
            cy = (r - 3.5) * 1.0
            target_bm = bm_light if (r + c) % 2 == 1 else bm_dark
            add_box(target_bm, (0.985, 0.985, 0.14), center=Vector((cx, cy, -0.07)), bevel_z=0.006)

    finalize_sculpted_object("DungeonTiles_Light", bm_light, mats["board_light"], showcase_col, subsurf_levels=0, noise_amp=0.001, bake_cavity=False)
    finalize_sculpted_object("DungeonTiles_Dark", bm_dark, mats["board_dark"], showcase_col, subsurf_levels=0, noise_amp=0.001, bake_cavity=False)

    bm_frame = bmesh.new()
    add_box(bm_frame, (9.2, 9.2, 0.22), center=Vector((0.0, 0.0, -0.15)), taper_top=0.96, bevel_z=0.01)
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            px, py = sx * 4.9, sy * 4.9
            add_lathe_profile(
                bm_frame,
                [(0.45, -0.26), (0.38, 0.2), (0.30, 1.6), (0.44, 1.85), (0.28, 1.92)],
                segments=12,
                offset=Vector((px, py, 0.0)),
            )
    finalize_sculpted_object("DungeonBoard_FrameAndPillars", bm_frame, mats["board_frame"], showcase_col, subsurf_levels=0, noise_amp=0.002, bake_cavity=False)

    back_rank = ["rook", "knight", "bishop", "queen", "king", "bishop", "knight", "rook"]

    def spawn_faction_piece(p_type, col_idx, row_idx, is_white):
        src_root = archetypes[p_type]
        inst_root = bpy.data.objects.new(
            f"{'White' if is_white else 'Black'}_{p_type.capitalize()}_{col_idx}_{row_idx}",
            None,
        )
        showcase_col.objects.link(inst_root)
        inst_root.location = Vector(((col_idx - 3.5) * 1.0, (row_idx - 3.5) * 1.0, 0.0))
        inst_root.rotation_euler = (0.0, 0.0, math.pi if is_white else 0.0)

        stone_mat = mats["white_stone"] if is_white else mats["black_stone"]
        trim_mat = mats["white_trim"] if is_white else mats["black_trim"]

        for ch in src_root.children:
            dup = ch.copy()
            dup.data = ch.data.copy()
            for idx in range(len(dup.data.materials)):
                m_name = dup.data.materials[idx].name if dup.data.materials[idx] else ""
                if "StoneBody" in m_name:
                    dup.data.materials[idx] = stone_mat
                elif "StoneTrim" in m_name or "Bronze" in m_name:
                    dup.data.materials[idx] = trim_mat
            showcase_col.objects.link(dup)
            dup.parent = inst_root
            dup.matrix_parent_inverse = Matrix.Identity(4)

    for c_idx, p_type in enumerate(back_rank):
        spawn_faction_piece(p_type, c_idx, 0, is_white=True)
        spawn_faction_piece("pawn", c_idx, 1, is_white=True)
        spawn_faction_piece("pawn", c_idx, 6, is_white=False)
        spawn_faction_piece(p_type, c_idx, 7, is_white=False)

    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            light_data = bpy.data.lights.new(name=f"BrazierTorch_{sx}_{sy}", type='POINT')
            light_data.energy = 680.0
            light_data.color = (1.0, 0.62, 0.28)
            light_obj = bpy.data.objects.new(name=light_data.name, object_data=light_data)
            light_obj.location = (sx * 4.9, sy * 4.9, 2.35)
            showcase_col.objects.link(light_obj)

    moon_data = bpy.data.lights.new(name="GreatHallMoonlight", type='SUN')
    moon_data.energy = 2.0
    moon_data.color = (0.64, 0.76, 1.0)
    moon_obj = bpy.data.objects.new(name="GreatHallMoonlight", object_data=moon_data)
    moon_obj.rotation_euler = (math.radians(42.0), math.radians(-24.0), math.radians(30.0))
    showcase_col.objects.link(moon_obj)

    cam_data = bpy.data.cameras.new("WizardChessCamera")
    cam_data.lens = 38.0
    cam_obj = bpy.data.objects.new("WizardChessCamera", cam_data)
    cam_obj.location = (5.6, -7.2, 4.8)
    cam_obj.rotation_euler = (math.radians(56.0), 0.0, math.radians(38.0))
    showcase_col.objects.link(cam_obj)
    bpy.context.scene.camera = cam_obj


def main():
    os.makedirs(MODELS_DIR, exist_ok=True)
    os.makedirs(os.path.dirname(BLEND_OUT), exist_ok=True)

    reset_scene()
    mats = create_material_library()

    archetype_col = bpy.data.collections.new("Piece_Archetypes")
    bpy.context.scene.collection.children.link(archetype_col)

    archetypes = {}
    for p_name, builder_fn in PIECE_BUILDERS.items():
        body_obj, wpn_obj = builder_fn(mats, archetype_col)
        root = parent_piece_group(p_name, body_obj, wpn_obj, archetype_col)
        archetypes[p_name] = root

        select_hierarchy(root)
        ind_path = os.path.join(MODELS_DIR, f"{p_name}.glb")
        bpy.ops.export_scene.gltf(
            filepath=ind_path,
            use_selection=True,
            export_format='GLB',
            export_apply=True,
            export_normals=True,
            export_vertex_color='ACTIVE',
        )
        print(f"[Blender V3] Exported {ind_path}")

    bpy.ops.object.select_all(action='DESELECT')
    for root in archetypes.values():
        root.select_set(True)
        for ch in root.children_recursive:
            ch.select_set(True)
    bpy.context.view_layer.objects.active = archetypes["king"]

    combined_glb = os.path.join(MODELS_DIR, "wizard_chess_set.glb")
    bpy.ops.export_scene.gltf(
        filepath=combined_glb,
        use_selection=True,
        export_format='GLB',
        export_apply=True,
        export_normals=True,
        export_vertex_color='ACTIVE',
    )
    print(f"[Blender V3] Exported combined set {combined_glb}")

    archetype_col.hide_viewport = True
    archetype_col.hide_render = True
    build_dungeon_showcase_scene(archetypes, mats)

    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print(f"[Blender V3] Saved master Blender scene {BLEND_OUT}")


if __name__ == "__main__":
    main()
