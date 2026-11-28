"""
Hogwarts Wizard's Chess — Photo-Matched V4 Blender Sculpting Generator
====================================================================
Directly modeled after the iconic Philosopher's Stone / Noble Collection
Wizard's Chess pieces shown in the user's reference photographs:

  - PAWN   : Hunched kneeling armored foot-soldier in wide Kettle-Hat helm
             with a large curved ribbed shield slung across its back & sword
  - ROOK   : Tall tapered masonry stone tower with an armored warrior
             emerging waist-up from the turret, gripping a huge curved Kite Shield
  - KNIGHT : Dynamic 45-deg rearing warhorse (muscular hind legs, flying front
             hooves, fierce equine head, flowing tail) with armored Knight rider
  - BISHOP : Tall slender cleric in 14-fold vertical vestments, pointed Mitre,
             bearded face, tall arched Shepherd's Crook & upright arming sword
  - QUEEN  : Slender standing female Sovereign with dramatic flared Gothic
             collar, vertical pleated gown, cape, spiked coronet & longsword
  - KING   : Broad-shouldered armored Monarch in ribbed plate cuirass, royal
             cape, gothic crown & two-handed Broadsword held point-down

Uses edge-creased Catmull-Clark Subsurf ('crease_edge' = 0.88 on >36 deg edges)
for silky-smooth anatomy + razor-sharp armor ridges, plus baked 'Col' cavity!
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
    roughness=0.46,
    metallic=0.22,
    use_vertex_cavity=True,
    cavity_factor=0.96,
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
        bsdf.inputs["Specular IOR Level"].default_value = 0.48
    elif "Specular" in bsdf.inputs:
        bsdf.inputs["Specular"].default_value = 0.48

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
        "stone_body": make_pbr_material("StoneBody", (0.76, 0.72, 0.65), roughness=0.48, metallic=0.16, cavity_factor=0.96),
        "stone_trim": make_pbr_material("StoneTrim", (0.54, 0.50, 0.44), roughness=0.40, metallic=0.32, cavity_factor=0.92),
        "weapon_steel": make_pbr_material("WeaponSteel", (0.62, 0.61, 0.58), roughness=0.34, metallic=0.76, cavity_factor=0.82),
        "gold_crown": make_pbr_material("AncientBronze", (0.72, 0.58, 0.34), roughness=0.38, metallic=0.68, cavity_factor=0.80),
        # Satin gunmetal/pewter vs carved alabaster bone for the .blend showcase (matches reference photos!)
        "white_stone": make_pbr_material("AlabasterWhiteStone", (0.82, 0.78, 0.70), roughness=0.46, metallic=0.14, cavity_factor=0.96),
        "white_trim": make_pbr_material("WarmBronzeTrim", (0.72, 0.58, 0.34), roughness=0.36, metallic=0.70, cavity_factor=0.82),
        "black_stone": make_pbr_material("ObsidianBasaltStone", (0.16, 0.17, 0.20), roughness=0.40, metallic=0.28, cavity_factor=0.98),
        "black_trim": make_pbr_material("ColdIronTrim", (0.38, 0.40, 0.46), roughness=0.32, metallic=0.80, cavity_factor=0.82),
        "board_light": make_pbr_material("DungeonTileLight", (0.62, 0.59, 0.53), roughness=0.68, metallic=0.04, use_vertex_cavity=False),
        "board_dark": make_pbr_material("DungeonTileDark", (0.10, 0.11, 0.13), roughness=0.52, metallic=0.10, use_vertex_cavity=False),
        "board_frame": make_pbr_material("DungeonStoneFrame", (0.17, 0.17, 0.19), roughness=0.76, metallic=0.08, use_vertex_cavity=False),
    }


# ---------------------------------------------------------------------------
# Sculptural BMesh Primitives (Creased Subsurf + Curved Shields + Anatomy)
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
            fold_blend = min(1.0, (1.0 - t * 0.45) * math.sin(min(1.0, t * 2.0) * math.pi * 0.5 + 0.35))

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


def add_sculpted_loft(bm, stations, segs=12, fold_count=0, fold_amp=0.0, cap_start=True, cap_end=True):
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


def add_curved_shield(bm, width=0.28, height=0.44, thickness=0.036, curve_depth=0.065,
                      center=Vector((0, 0, 0)), rot_euler=(0.0, 0.0, 0.0), ribs=4):
    """
    Sculpts an authentic curved bowed Gothic Kite/Tower Shield with tapered bottom
    point, raised outer border rim, and embossed horizontal/vertical relief ribs.
    """
    rot_m = Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
    mat = Matrix.Translation(center) @ rot_m

    nx = 6
    nz = 7

    def shield_width_at(tz):
        # tz in [0..1] from bottom tip to top rim
        if tz < 0.55:
            return width * (0.18 + 0.82 * (tz / 0.55) ** 0.72)
        return width * (1.0 - 0.06 * ((tz - 0.55) / 0.45))

    front_grid = []
    back_grid = []
    for j in range(nz):
        tz = j / (nz - 1)
        z = (tz - 0.5) * height
        row_w = shield_width_at(tz)
        f_row = []
        b_row = []
        for i in range(nx):
            tx = (i / (nx - 1)) * 2.0 - 1.0  # -1..+1
            x = tx * (row_w * 0.5)
            # Bow outward toward -Y in local space
            bow = -curve_depth * (1.0 - tx * tx)
            # Embossed rim & rib relief
            is_rim = (i == 0 or i == nx - 1 or j == 0 or j == nz - 1)
            rib_bump = 0.0
            if ribs > 0 and 0 < j < nz - 1 and (j % 2 == 0):
                rib_bump = 0.009
            if is_rim:
                rib_bump = 0.011
            yf = bow - thickness * 0.5 - rib_bump
            yb = bow + thickness * 0.5
            f_row.append(bm.verts.new(mat @ Vector((x, yf, z))))
            b_row.append(bm.verts.new(mat @ Vector((x, yb, z))))
        front_grid.append(f_row)
        back_grid.append(b_row)

    for j in range(nz - 1):
        for i in range(nx - 1):
            bm.faces.new([front_grid[j][i], front_grid[j][i + 1], front_grid[j + 1][i + 1], front_grid[j + 1][i]])
            bm.faces.new([back_grid[j][i], back_grid[j + 1][i], back_grid[j + 1][i + 1], back_grid[j][i + 1]])

    # Stitch perimeter edges
    for i in range(nx - 1):
        bm.faces.new([back_grid[0][i], back_grid[0][i + 1], front_grid[0][i + 1], front_grid[0][i]])
        bm.faces.new([front_grid[-1][i], front_grid[-1][i + 1], back_grid[-1][i + 1], back_grid[-1][i]])
    for j in range(nz - 1):
        bm.faces.new([front_grid[j][0], front_grid[j + 1][0], back_grid[j + 1][0], back_grid[j][0]])
        bm.faces.new([back_grid[j][-1], back_grid[j + 1][-1], front_grid[j + 1][-1], front_grid[j][-1]])


def add_sculpted_head(bm, pos, radius=0.115, kind="king"):
    temp_bm = bmesh.new()
    bmesh.ops.create_cube(temp_bm, size=1.0)
    bmesh.ops.subdivide_edges(temp_bm, edges=list(temp_bm.edges), cuts=3, use_grid_fill=True)

    for v in temp_bm.verts:
        p = v.co.normalized()
        nx, ny, nz = p.x, p.y, p.z

        x = nx * radius * 0.84
        y = ny * radius * 0.94
        z = nz * radius * 1.15

        if ny < -0.20:
            y = (-0.20 + (ny + 0.20) * 0.74) * radius * 0.94

        if ny < -0.10:
            if 0.14 < nz < 0.38 and abs(nx) < 0.66:
                brow = math.cos((nz - 0.26) / 0.12 * math.pi * 0.5)
                y -= radius * 0.26 * brow * math.cos(nx * 1.5)

            for eye_sign in (-1.0, 1.0):
                dx = (nx - eye_sign * 0.28) / 0.22
                dz = (nz - 0.02) / 0.17
                d2 = dx * dx + dz * dz
                if d2 < 1.0:
                    y += radius * 0.34 * math.pow(1.0 - d2, 1.3)
                    if d2 < 0.22:
                        y -= radius * 0.12 * (1.0 - d2 / 0.22)

            if abs(nx) < 0.18 and -0.26 < nz < 0.20:
                nw = 1.0 - abs(nx) / 0.18
                nh = max(0.0, 1.0 - abs(nz + 0.03) / 0.24)
                y -= radius * 0.34 * nw * (0.45 + 0.55 * nh)

            if abs(nx) < 0.28 and -0.40 < nz < -0.28:
                y += radius * 0.14

            if kind in ("king", "bishop", "warder"):
                if -0.44 < nz < -0.22 and 0.06 < abs(nx) < 0.48:
                    y -= radius * 0.18
                if nz < -0.32 and abs(nx) < 0.58:
                    bl = (-0.32 - nz) / 0.68
                    taper = max(0.28, 1.0 - bl * 0.55)
                    x *= taper
                    y -= radius * 0.24 * (1.0 - bl * 0.35)
                    z -= radius * 0.44 * bl
                    y -= radius * 0.07 * math.cos(nx * 20.0)

            elif kind == "queen":
                if nz < -0.42 and abs(nx) < 0.42:
                    x *= 0.82
                if abs(nx) > 0.54 and nz < 0.24:
                    x += (1.0 if nx > 0 else -1.0) * radius * 0.08

            elif kind == "sallet":
                if -0.05 < nz < 0.18 and abs(nx) < 0.76:
                    y += radius * 0.38
                elif nz <= -0.05:
                    y -= radius * 0.22 * (1.0 - abs(nx) * 0.45)

            elif kind == "armet":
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
        pts = [(-w, 0.0, z), (0.0, -t, z), (w, 0.0, z), (0.0, t, z)]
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


def add_gothic_pedestal(bm, radius=0.32, height=0.16, sides=16, buttresses=4):
    """Photo-matched multi-tiered octagonal-round collectible base kept flat at z=0."""
    profile = [
        (radius * 1.00, 0.00),
        (radius * 1.00, height * 0.22),
        (radius * 0.92, height * 0.34),
        (radius * 0.94, height * 0.48),
        (radius * 0.82, height * 0.64),
        (radius * 0.84, height * 0.80),
        (radius * 0.74, height * 0.94),
        (radius * 0.75, height * 1.08),
    ]
    add_lathe_profile(bm, profile, segments=sides)

    if buttresses > 0:
        for i in range(buttresses):
            ang = i * (2.0 * math.pi / buttresses) + (math.pi / buttresses)
            bx = math.cos(ang) * radius * 0.84
            by = math.sin(ang) * radius * 0.84
            add_box(
                bm,
                (0.055, 0.075, height * 0.70),
                center=Vector((bx, by, height * 0.35)),
                rot_euler=(0.0, 0.0, ang),
                taper_top=0.5,
            )


def finalize_sculpted_object(
    name,
    bm,
    material,
    collection,
    subsurf_levels=1,
    crease_angle_deg=36.0,
    noise_amp=0.0018,
    bake_cavity=True,
    edge_split_deg=38.0,
):
    """
    Applies smart edge-creasing on sharp armor/architectural angles before Subsurf
    so muscles/drapery subdivide organically while armor rims stay crisp.
    """
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()

    if subsurf_levels > 0:
        crease_layer = bm.edges.layers.float.get("crease_edge")
        if crease_layer is None:
            crease_layer = bm.edges.layers.float.new("crease_edge")
        thresh = math.radians(crease_angle_deg)
        for e in bm.edges:
            if len(e.link_faces) == 2:
                ang = e.calc_face_angle(0.0)
                if ang > thresh:
                    e[crease_layer] = 0.88
            else:
                e[crease_layer] = 1.0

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

    if subsurf_levels > 0:
        sub = obj.modifiers.new(name="CreasedSculptSubsurf", type="SUBSURF")
        sub.levels = subsurf_levels
        sub.render_levels = subsurf_levels
        sub.uv_smooth = 'NONE'
        bpy.ops.object.modifier_apply(modifier=sub.name)

    bm_post = bmesh.new()
    bm_post.from_mesh(obj.data)
    bm_post.verts.ensure_lookup_table()
    bm_post.normal_update()

    if noise_amp > 0:
        for v in bm_post.verts:
            if v.co.z <= 0.012:
                v.co.z = max(0.0, v.co.z)
                continue
            n = v.normal if v.normal.length > 0 else Vector((0.0, 0.0, 1.0))
            turb = noise.turbulence_vector(v.co * 9.0 + Vector((1.7, 3.1, 5.3)), 3, False)
            v.co += n * ((turb.x - 0.5) * noise_amp)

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

            cavity_term = 0.86 - max(-0.20, min(0.56, concavity * 13.5))
            sky_term = 0.78 + 0.22 * max(0.0, v.normal.z)
            plinth_ao = 0.80 + 0.20 * min(1.0, max(0.0, v.co.z / 0.12))
            grain = noise.noise(v.co * 14.0) * 0.055
            shade = max(0.20, min(1.0, cavity_term * sky_term * plinth_ao + grain))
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
                s = vert_shades.get(v_idx, 0.85)
                color_attr.data[loop_idx].color = (s, s * 0.985, s * 0.96, 1.0)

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
# 1. PAWN — Hunched Kneeling Soldier with Curved Ribbed Back-Shield (Photo 1/2!)
# ---------------------------------------------------------------------------

def build_pawn(mats, col):
    bm_body = bmesh.new()
    add_gothic_pedestal(bm_body, radius=0.28, height=0.14, sides=12, buttresses=4)

    # Kneeling lower legs & armored greaves bent back on plinth
    for side in (-1.0, 1.0):
        add_sculpted_loft(bm_body, [
            (Vector((side * 0.11, -0.08, 0.13)), 0.068, 0.072),
            (Vector((side * 0.12,  0.04, 0.17)), 0.062, 0.065),
            (Vector((side * 0.10,  0.14, 0.25)), 0.068, 0.070),
        ], segs=10)

    # Hunched forward-leaning armored torso (characteristic crouched pose!)
    add_sculpted_loft(bm_body, [
        (Vector((0.0,  0.04, 0.20)), 0.175, 0.145),
        (Vector((0.0, -0.02, 0.34)), 0.185, 0.155),
        (Vector((0.0, -0.08, 0.46)), 0.165, 0.145),
        (Vector((0.0, -0.11, 0.54)), 0.095, 0.090),
    ], segs=14)

    # Armored shoulder pauldrons
    for side in (-1.0, 1.0):
        add_sculpted_loft(bm_body, [
            (Vector((side * 0.15, -0.07, 0.45)), 0.065, 0.070),
            (Vector((side * 0.18, -0.09, 0.38)), 0.055, 0.058),
        ], segs=10)

    # Visored face & wide-brimmed Kettle-Hat / Morion helmet tilted forward
    add_sculpted_head(bm_body, Vector((0.0, -0.14, 0.56)), radius=0.102, kind="sallet")
    add_lathe_profile(
        bm_body,
        [(0.185, 0.58), (0.195, 0.60), (0.135, 0.63), (0.105, 0.69), (0.025, 0.72)],
        segments=16,
        offset=Vector((0.0, -0.13, 0.0)),
        scale_xy=(0.94, 1.12),
    )

    # HUGE Curved Ribbed Shield slung diagonally across its hunched BACK (+Y)!
    add_curved_shield(
        bm_body,
        width=0.34,
        height=0.44,
        thickness=0.040,
        curve_depth=0.075,
        center=Vector((0.0, 0.09, 0.43)),
        rot_euler=(-0.82, 0.0, math.pi),
        ribs=5,
    )

    body_obj = finalize_sculpted_object("pawn_body_raw", bm_body, mats["stone_body"], col, subsurf_levels=1)

    bm_trim = bmesh.new()
    add_lathe_profile(bm_trim, [(0.17, 0.31), (0.18, 0.34)], segments=14, offset=Vector((0.0, -0.02, 0.0)))
    trim_obj = finalize_sculpted_object("pawn_trim_raw", bm_trim, mats["stone_trim"], col, subsurf_levels=0, noise_amp=0.001)

    body = apply_and_join([body_obj, trim_obj], "pawn_body", Vector((0.0, 0.0, 0.0)))

    # Weapon: Gauntleted arms forward gripping twin crossed/forward broadswords
    pivot = Vector((0.0, -0.20, 0.36))
    bm_wpn = bmesh.new()
    for side in (-1.0, 1.0):
        add_sculpted_loft(bm_wpn, [
            (Vector((side * 0.16, -0.09, 0.37)), 0.044, 0.046),
            (Vector((side * 0.08, -0.20, 0.34)), 0.040, 0.042),
        ], segs=8)
        ang_y = side * 0.48
        add_box(bm_wpn, (0.028, 0.028, 0.09), center=Vector((side * 0.065, -0.21, 0.29)), rot_euler=(0.15, ang_y, 0.0))
        add_box(bm_wpn, (0.125, 0.030, 0.024), center=Vector((side * 0.042, -0.22, 0.335)), rot_euler=(0.15, ang_y, 0.0))
        add_sword_blade(bm_wpn, length=0.38, width=0.050, thickness=0.018,
                        base_pos=Vector((side * 0.042, -0.22, 0.345)), rot_euler=(0.15, ang_y, 0.0))
    wpn_raw = finalize_sculpted_object("pawn_wpn_raw", bm_wpn, mats["weapon_steel"], col, subsurf_levels=0, noise_amp=0.0008)
    wpn = apply_and_join([wpn_raw], "pawn_weapon", pivot)
    return body, wpn


# ---------------------------------------------------------------------------
# 2. ROOK — Slender Masonry Tower with Emerging Armored Warrior & Giant Kite Shield (Photo 1 & 2!)
# ---------------------------------------------------------------------------

def build_rook(mats, col):
    bm_body = bmesh.new()
    add_gothic_pedestal(bm_body, radius=0.31, height=0.16, sides=12, buttresses=4)

    # Tall slender tapered cylindrical masonry tower (bottom 65%)
    tower_profile = [
        (0.225, 0.14),
        (0.218, 0.28), (0.204, 0.292), (0.214, 0.304),
        (0.206, 0.42), (0.192, 0.432), (0.202, 0.444),
        (0.194, 0.56), (0.180, 0.572), (0.190, 0.584),
        (0.184, 0.70), (0.170, 0.712), (0.180, 0.724),
        (0.176, 0.84),
        (0.222, 0.89),  # Corbelled turret rim
        (0.226, 0.96),
        (0.170, 0.96),
    ]
    add_lathe_profile(bm_body, tower_profile, segments=18)

    # Vertical fluted stonework ribs along tower shaft
    for i in range(8):
        ang = (2.0 * math.pi * i) / 8.0
        rx = math.cos(ang) * 0.195
        ry = math.sin(ang) * 0.195
        add_box(bm_body, (0.028, 0.032, 0.70), center=Vector((rx, ry, 0.50)),
                rot_euler=(0.0, 0.0, ang), taper_top=0.80)

    # Emerging Armored Warrior rising waist-up from inside the turret rim!
    add_sculpted_loft(bm_body, [
        (Vector((0.0, 0.0, 0.90)), 0.145, 0.125),
        (Vector((0.0, 0.0, 1.06)), 0.155, 0.130),
        (Vector((0.0, 0.0, 1.18)), 0.162, 0.132),
        (Vector((0.0, 0.0, 1.24)), 0.088, 0.085),
    ], segs=12)

    # Warrior pauldrons
    for side in (-1.0, 1.0):
        add_sculpted_loft(bm_body, [
            (Vector((side * 0.15, 0.0, 1.17)), 0.068, 0.072),
            (Vector((side * 0.19, -0.01, 1.08)), 0.056, 0.060),
        ], segs=10)

    # Warrior visored Sallet/Armet Helmet
    add_sculpted_head(bm_body, Vector((0.0, -0.02, 1.34)), radius=0.105, kind="sallet")
    add_lathe_profile(
        bm_body,
        [(0.115, 1.36), (0.105, 1.42), (0.055, 1.47), (0.015, 1.49)],
        segments=14,
        offset=Vector((0.0, -0.01, 0.0)),
        scale_xy=(0.92, 1.12),
    )

    # HUGE Curved Embossed Gothic Kite Shield carried on Left Flank (-X, -Y) overlapping tower rim!
    add_curved_shield(
        bm_body,
        width=0.34,
        height=0.52,
        thickness=0.040,
        curve_depth=0.075,
        center=Vector((-0.21, -0.10, 0.96)),
        rot_euler=(0.06, 0.0, 0.95),
        ribs=4,
    )

    body_obj = finalize_sculpted_object("rook_body_raw", bm_body, mats["stone_body"], col, subsurf_levels=1)

    bm_trim = bmesh.new()
    add_lathe_profile(bm_trim, [(0.228, 0.90), (0.232, 0.94)], segments=18)
    # Cross emblem embossed onto Kite Shield
    add_box(bm_trim, (0.024, 0.036, 0.34), center=Vector((-0.26, -0.14, 0.98)), rot_euler=(0.06, 0.0, 0.95))
    add_box(bm_trim, (0.18, 0.036, 0.030), center=Vector((-0.26, -0.14, 1.06)), rot_euler=(0.06, 0.0, 0.95))
    trim_obj = finalize_sculpted_object("rook_trim_raw", bm_trim, mats["stone_trim"], col, subsurf_levels=0, noise_amp=0.001)

    body = apply_and_join([body_obj, trim_obj], "rook_body", Vector((0.0, 0.0, 0.0)))

    # Weapon: Extended Right Armored Arm wielding Heavy Battle-Mace / Sword!
    pivot = Vector((0.18, -0.02, 1.12))
    bm_wpn = bmesh.new()
    add_sculpted_loft(bm_wpn, [
        (Vector((0.17, -0.01, 1.12)), 0.050, 0.050),
        (Vector((0.28, -0.08, 1.10)), 0.042, 0.042),
    ], segs=10)
    add_box(bm_wpn, (0.034, 0.034, 0.14), center=Vector((0.29, -0.10, 1.08)), rot_euler=(0.25, 0.0, 0.0))
    add_box(bm_wpn, (0.16, 0.036, 0.028), center=Vector((0.29, -0.12, 1.15)), rot_euler=(0.25, 0.0, 0.0))
    add_sword_blade(bm_wpn, length=0.52, width=0.072, thickness=0.024,
                    base_pos=Vector((0.29, -0.12, 1.16)), rot_euler=(0.25, 0.0, 0.0))
    wpn_raw = finalize_sculpted_object("rook_wpn_raw", bm_wpn, mats["weapon_steel"], col, subsurf_levels=0, noise_amp=0.0008)
    wpn = apply_and_join([wpn_raw], "rook_weapon", pivot)
    return body, wpn


# ---------------------------------------------------------------------------
# 3. KNIGHT — Dynamic 45° Rearing Warhorse + Mounted Knight (Photo 2!)
# ---------------------------------------------------------------------------

def build_knight(mats, col):
    bm_horse = bmesh.new()
    add_gothic_pedestal(bm_horse, radius=0.33, height=0.16, sides=12, buttresses=4)

    # Dramatic 45-degree Rearing Warhorse Spine!
    horse_spine = [
        (Vector((0.0,  0.24, 0.34)), 0.115, 0.125),  # Hindquarters rump
        (Vector((0.0,  0.14, 0.44)), 0.142, 0.155),  # Muscular haunches
        (Vector((0.0,  0.02, 0.54)), 0.132, 0.148),  # Saddle barrel pitched up 45 deg
        (Vector((0.0, -0.09, 0.68)), 0.142, 0.168),  # Deep chest reared skyward
        (Vector((0.0, -0.14, 0.80)), 0.118, 0.150),  # Withers
        (Vector((0.0, -0.18, 0.93)), 0.094, 0.132),  # Arched muscular neck
        (Vector((0.0, -0.21, 1.05)), 0.078, 0.112),  # Upper crest
        (Vector((0.0, -0.24, 1.15)), 0.070, 0.092),  # Poll
        (Vector((0.0, -0.31, 1.16)), 0.068, 0.088),  # Cranium / cheek
        (Vector((0.0, -0.40, 1.06)), 0.052, 0.074),  # Nasal ridge
        (Vector((0.0, -0.47, 0.96)), 0.040, 0.054),  # Muzzle
        (Vector((0.0, -0.50, 0.91)), 0.032, 0.040),  # Flared nostrils
    ]
    add_sculpted_loft(bm_horse, horse_spine, segs=14)

    # Swept horse ears
    for side in (-1.0, 1.0):
        add_sculpted_loft(bm_horse, [
            (Vector((side * 0.048, -0.26, 1.18)), 0.018, 0.022),
            (Vector((side * 0.060, -0.24, 1.27)), 0.010, 0.014),
            (Vector((side * 0.062, -0.23, 1.31)), 0.004, 0.004),
        ], segs=8)

    # Flowing carved horse tail sweeping down to plinth
    add_sculpted_loft(bm_horse, [
        (Vector((0.0, 0.29, 0.38)), 0.035, 0.042),
        (Vector((0.0, 0.34, 0.27)), 0.048, 0.055),
        (Vector((0.0, 0.31, 0.16)), 0.022, 0.025),
    ], segs=8)

    # Planted muscular hind legs bracing on plinth (z=0.14)
    for side in (-1.0, 1.0):
        add_sculpted_loft(bm_horse, [
            (Vector((side * 0.11, 0.16, 0.42)), 0.060, 0.070),
            (Vector((side * 0.115, 0.22, 0.27)), 0.040, 0.046),
            (Vector((side * 0.115, 0.19, 0.14)), 0.038, 0.042),
        ], segs=10)
        # Reared front legs tucked dynamically high in mid-air!
        add_sculpted_loft(bm_horse, [
            (Vector((side * 0.10, -0.10, 0.68)), 0.054, 0.058),
            (Vector((side * 0.11, -0.28, 0.65)), 0.036, 0.040),
            (Vector((side * 0.11, -0.34, 0.50)), 0.034, 0.038),
        ], segs=10)

    # Ribbed saddle cloth & mounted Armored Knight Rider leaning dynamically
    add_sculpted_loft(bm_horse, [
        (Vector((0.0, 0.08, 0.60)), 0.115, 0.095),
        (Vector((0.0, 0.07, 0.76)), 0.125, 0.100),
        (Vector((0.0, 0.05, 0.90)), 0.132, 0.102),
        (Vector((0.0, 0.05, 0.97)), 0.075, 0.072),
    ], segs=12)
    add_sculpted_head(bm_horse, Vector((0.0, 0.03, 1.07)), radius=0.104, kind="armet")

    for side in (-1.0, 1.0):
        add_sculpted_loft(bm_horse, [
            (Vector((side * 0.13, 0.05, 0.89)), 0.058, 0.062),
            (Vector((side * 0.16, 0.04, 0.81)), 0.048, 0.052),
        ], segs=8)
        add_sculpted_loft(bm_horse, [
            (Vector((side * 0.12, 0.06, 0.62)), 0.050, 0.055),
            (Vector((side * 0.15, 0.02, 0.48)), 0.040, 0.044),
            (Vector((side * 0.15, -0.02, 0.35)), 0.034, 0.038),
        ], segs=8)

    # Left arm gripping sculpted stone reins toward horse neck + heater shield
    add_sculpted_loft(bm_horse, [
        (Vector((-0.15, 0.03, 0.86)), 0.042, 0.044),
        (Vector((-0.14, -0.12, 0.84)), 0.036, 0.038),
    ], segs=8)
    add_curved_shield(
        bm_horse,
        width=0.22,
        height=0.32,
        thickness=0.032,
        curve_depth=0.045,
        center=Vector((-0.19, 0.01, 0.75)),
        rot_euler=(0.12, 0.0, 1.35),
        ribs=3,
    )

    horse_obj = finalize_sculpted_object("knight_body_raw", bm_horse, mats["stone_body"], col, subsurf_levels=1)

    bm_trim = bmesh.new()
    # Steel chanfron & peytral armor plates
    add_box(bm_trim, (0.072, 0.040, 0.22), center=Vector((0.0, -0.39, 1.08)),
            rot_euler=(0.68, 0.0, 0.0), taper_top=0.72)
    add_box(bm_trim, (0.21, 0.07, 0.14), center=Vector((0.0, -0.18, 0.72)),
            rot_euler=(-0.42, 0.0, 0.0), taper_top=0.82)
    for i in range(5):
        t = i / 4.0
        add_box(bm_trim, (0.040, 0.088, 0.072), center=Vector((0.0, -0.12 - t * 0.09, 0.82 + t * 0.30)),
                rot_euler=(-0.36, 0.0, 0.0), taper_top=0.4)
    trim_obj = finalize_sculpted_object("knight_trim_raw", bm_trim, mats["stone_trim"], col, subsurf_levels=0, noise_amp=0.001)

    body = apply_and_join([horse_obj, trim_obj], "knight_body", Vector((0.0, 0.0, 0.0)))

    pivot = Vector((0.17, 0.03, 0.88))
    bm_wpn = bmesh.new()
    add_sculpted_loft(bm_wpn, [
        (Vector((0.16, 0.02, 0.87)), 0.044, 0.044),
        (Vector((0.20, -0.09, 0.85)), 0.040, 0.040),
    ], segs=8)
    add_box(bm_wpn, (0.15, 0.034, 0.028), center=Vector((0.21, -0.13, 0.89)), rot_euler=(0.38, 0.0, 0.0))
    add_sword_blade(bm_wpn, length=0.62, width=0.066, thickness=0.022,
                    base_pos=Vector((0.21, -0.13, 0.90)), rot_euler=(0.38, 0.0, 0.0))
    wpn_raw = finalize_sculpted_object("knight_wpn_raw", bm_wpn, mats["weapon_steel"], col, subsurf_levels=0, noise_amp=0.0008)
    wpn = apply_and_join([wpn_raw], "knight_weapon", pivot)
    return body, wpn


# ---------------------------------------------------------------------------
# 4. BISHOP — Tall Slender Cleric with Arched Crook Crosier & Mitre (Photo 2!)
# ---------------------------------------------------------------------------

def build_bishop(mats, col):
    bm_body = bmesh.new()
    add_gothic_pedestal(bm_body, radius=0.31, height=0.16, sides=16, buttresses=4)

    # Slender vertical 14-fold clerical vestments (not squat/fat!)
    robe_profile = [
        (0.228, 0.14),
        (0.224, 0.22),
        (0.202, 0.50),
        (0.175, 0.78),
        (0.198, 0.94),
        (0.142, 1.05),
        (0.105, 1.12),
    ]
    add_lathe_profile(
        bm_body, robe_profile, segments=24, scale_xy=(1.0, 0.86),
        fold_count=14, fold_amp=0.060, fold_z_min=0.16, fold_z_max=0.88,
    )

    # Central sculpted stole & gothic shoulder collar
    add_box(bm_body, (0.095, 0.042, 0.68), center=Vector((0.0, -0.165, 0.56)), taper_top=0.76)
    add_sculpted_head(bm_body, Vector((0.0, -0.01, 1.21)), radius=0.108, kind="bishop")

    # Tall pointed Cloven Mitre
    add_lathe_profile(bm_body, [(0.112, 1.24), (0.122, 1.31)], segments=16, scale_xy=(0.94, 0.98),
                      offset=Vector((0.0, -0.01, 0.0)))
    add_box(bm_body, (0.185, 0.088, 0.25), center=Vector((0.0, -0.062, 1.43)),
            rot_euler=(-0.05, 0.0, 0.0), taper_top=0.10)
    add_box(bm_body, (0.185, 0.088, 0.24), center=Vector((0.0, 0.044, 1.425)),
            rot_euler=(0.05, 0.0, 0.0), taper_top=0.10)

    # Left arm holding tall arched Shepherd's Crook Crosier (-X)
    add_sculpted_loft(bm_body, [
        (Vector((-0.17, -0.01, 0.92)), 0.046, 0.048),
        (Vector((-0.22, -0.08, 0.84)), 0.040, 0.042),
        (Vector((-0.20, -0.12, 0.94)), 0.038, 0.040),
    ], segs=10)
    # Crosier shaft + sweeping crook arch above head!
    add_box(bm_body, (0.028, 0.028, 1.24), center=Vector((-0.21, -0.12, 0.78)))
    crook_pts = []
    for k in range(13):
        ang = -0.2 + k * 0.42
        r_sp = 0.095 - k * 0.0055
        cx = -0.21 + (1.0 - math.cos(ang)) * r_sp * 0.95
        cz = 1.40 + math.sin(ang) * r_sp * 1.15
        crook_pts.append((Vector((cx, -0.12, cz)), 0.018 - k * 0.0007, 0.018 - k * 0.0007))
    add_sculpted_loft(bm_body, crook_pts, segs=8)

    body_obj = finalize_sculpted_object("bishop_body_raw", bm_body, mats["stone_body"], col, subsurf_levels=1)

    bm_trim = bmesh.new()
    add_lathe_profile(bm_trim, [(0.120, 1.26), (0.128, 1.29), (0.122, 1.32)], segments=16,
                      scale_xy=(0.96, 1.00), offset=Vector((0.0, -0.01, 0.0)))
    add_box(bm_trim, (0.022, 0.022, 0.15), center=Vector((0.0, -0.10, 1.41)), rot_euler=(-0.18, 0.0, 0.0))
    add_box(bm_trim, (0.080, 0.022, 0.022), center=Vector((0.0, -0.104, 1.44)), rot_euler=(-0.18, 0.0, 0.0))
    trim_obj = finalize_sculpted_object("bishop_trim_raw", bm_trim, mats["gold_crown"], col, subsurf_levels=0, noise_amp=0.0008)

    body = apply_and_join([body_obj, trim_obj], "bishop_body", Vector((0.0, 0.0, 0.0)))

    # Weapon: Right arm wielding upright Slender Crusader Sword
    pivot = Vector((0.18, -0.08, 0.90))
    bm_wpn = bmesh.new()
    add_sculpted_loft(bm_wpn, [
        (Vector((0.17, -0.01, 0.92)), 0.046, 0.046),
        (Vector((0.20, -0.10, 0.90)), 0.040, 0.040),
    ], segs=8)
    add_box(bm_wpn, (0.030, 0.030, 0.13), center=Vector((0.21, -0.12, 0.86)))
    add_box(bm_wpn, (0.15, 0.032, 0.026), center=Vector((0.21, -0.12, 0.92)))
    add_sword_blade(bm_wpn, length=0.68, width=0.058, thickness=0.020,
                    base_pos=Vector((0.21, -0.12, 0.93)), rot_euler=(0.06, 0.0, 0.0))
    wpn_raw = finalize_sculpted_object("bishop_wpn_raw", bm_wpn, mats["weapon_steel"], col, subsurf_levels=0, noise_amp=0.0008)
    wpn = apply_and_join([wpn_raw], "bishop_weapon", pivot)
    return body, wpn


# ---------------------------------------------------------------------------
# 5. QUEEN — Slender Standing Sovereign with Flared Gothic Collar (Photo 2!)
# ---------------------------------------------------------------------------

def build_queen(mats, col):
    bm_body = bmesh.new()
    add_gothic_pedestal(bm_body, radius=0.33, height=0.17, sides=16, buttresses=4)

    # Tall slender hourglass royal gown with crisp 16 vertical folds
    queen_profile = [
        (0.238, 0.15),
        (0.234, 0.24),
        (0.205, 0.56),
        (0.145, 0.88),  # Slender corseted waist
        (0.178, 1.06),  # Regal shoulders
        (0.118, 1.17),
    ]
    add_lathe_profile(
        bm_body, queen_profile, segments=24, scale_xy=(1.0, 0.88),
        fold_count=16, fold_amp=0.062, fold_z_min=0.17, fold_z_max=0.92,
    )

    # Dramatic Flared High Gothic Collar behind neck (+Y) & cascading cape (exact Photo 2 #2!)
    add_box(bm_body, (0.34, 0.055, 0.28), center=Vector((0.0, 0.13, 1.22)),
            rot_euler=(-0.22, 0.0, 0.0), taper_top=1.35)
    add_box(bm_body, (0.32, 0.075, 0.98), center=Vector((0.0, 0.18, 0.66)), taper_top=0.82)

    add_sculpted_head(bm_body, Vector((0.0, -0.02, 1.29)), radius=0.106, kind="queen")
    # Veiled hair framing sides of face
    add_sculpted_loft(bm_body, [
        (Vector((0.0, 0.01, 1.15)), 0.135, 0.105),
        (Vector((0.0, 0.02, 1.28)), 0.122, 0.102),
        (Vector((0.0, 0.02, 1.38)), 0.102, 0.092),
    ], segs=14)

    # Left arm folded gracefully across waist/cloak
    add_sculpted_loft(bm_body, [
        (Vector((-0.17, -0.01, 1.04)), 0.044, 0.046),
        (Vector((-0.19, -0.09, 0.88)), 0.040, 0.042),
        (Vector((-0.04, -0.15, 0.90)), 0.036, 0.038),
    ], segs=10)

    body_obj = finalize_sculpted_object("queen_body_raw", bm_body, mats["stone_body"], col, subsurf_levels=1)

    bm_crown = bmesh.new()
    add_lathe_profile(bm_crown, [(0.102, 1.35), (0.114, 1.41), (0.106, 1.44)], segments=18,
                      scale_xy=(0.94, 1.02), offset=Vector((0.0, -0.01, 0.0)))
    for i in range(8):
        ang = (2.0 * math.pi * i) / 8.0
        cx = math.cos(ang) * 0.104
        cy = math.sin(ang) * 0.106 - 0.01
        sh = 0.125 if i % 2 == 0 else 0.075
        add_box(bm_crown, (0.022, 0.018, sh), center=Vector((cx, cy, 1.42 + sh * 0.45)),
                rot_euler=(0.0, 0.0, ang), taper_top=0.15)
    crown_obj = finalize_sculpted_object("queen_crown_raw", bm_crown, mats["gold_crown"], col, subsurf_levels=0, noise_amp=0.0005)

    body = apply_and_join([body_obj, crown_obj], "queen_body", Vector((0.0, 0.0, 0.0)))

    # Weapon: Right arm wielding tall Royal Broadsword
    pivot = Vector((0.18, -0.05, 1.02))
    bm_wpn = bmesh.new()
    add_sculpted_loft(bm_wpn, [
        (Vector((0.17, -0.01, 1.04)), 0.046, 0.046),
        (Vector((0.20, -0.12, 0.96)), 0.040, 0.040),
    ], segs=8)
    add_box(bm_wpn, (0.032, 0.032, 0.15), center=Vector((0.21, -0.14, 0.92)), rot_euler=(0.12, 0.0, 0.0))
    add_box(bm_wpn, (0.18, 0.036, 0.030), center=Vector((0.21, -0.15, 0.99)), rot_euler=(0.12, 0.0, 0.0))
    add_sword_blade(bm_wpn, length=0.72, width=0.076, thickness=0.025,
                    base_pos=Vector((0.21, -0.15, 1.00)), rot_euler=(0.12, 0.0, 0.0))
    wpn_raw = finalize_sculpted_object("queen_wpn_raw", bm_wpn, mats["weapon_steel"], col, subsurf_levels=0, noise_amp=0.0008)
    wpn = apply_and_join([wpn_raw], "queen_weapon", pivot)
    return body, wpn


# ---------------------------------------------------------------------------
# 6. KING — Broad-Shouldered Armored Monarch + Cape + Point-Down Sword (Photo 2!)
# ---------------------------------------------------------------------------

def build_king(mats, col):
    bm_body = bmesh.new()
    add_gothic_pedestal(bm_body, radius=0.35, height=0.18, sides=16, buttresses=4)

    # Tall standing armored monarch body with vertical tunic folds & ribbed cuirass
    king_profile = [
        (0.255, 0.16),
        (0.250, 0.26),
        (0.228, 0.62),
        (0.200, 0.92),
        (0.242, 1.14),
        (0.145, 1.26),
    ]
    add_lathe_profile(
        bm_body, king_profile, segments=24, scale_xy=(1.04, 0.88),
        fold_count=12, fold_amp=0.052, fold_z_min=0.18, fold_z_max=0.90,
    )

    # Heavy Royal Mantle Cape cascading down back (+Y) & wide shoulder mantle
    add_box(bm_body, (0.42, 0.09, 1.12), center=Vector((0.0, 0.19, 0.72)), taper_top=0.84)
    for side in (-1.0, 1.0):
        add_sculpted_loft(bm_body, [
            (Vector((side * 0.21, 0.00, 1.14)), 0.078, 0.088),
            (Vector((side * 0.24, -0.02, 1.05)), 0.068, 0.074),
        ], segs=10)

    # Ribbed chest plate & clasped gauntleted arms gripping greatsword hilt in front!
    for side in (-1.0, 1.0):
        add_sculpted_loft(bm_body, [
            (Vector((side * 0.22, 0.00, 1.08)), 0.062, 0.068),
            (Vector((side * 0.20, -0.12, 0.96)), 0.052, 0.056),
            (Vector((side * 0.065, -0.22, 0.98)), 0.044, 0.048),
        ], segs=10)

    # Curved Royal Shield carried at left flank (-X) like Photo 2 #3
    add_curved_shield(
        bm_body,
        width=0.28,
        height=0.58,
        thickness=0.036,
        curve_depth=0.055,
        center=Vector((-0.24, 0.02, 0.74)),
        rot_euler=(0.04, 0.0, 1.45),
        ribs=4,
    )

    add_sculpted_head(bm_body, Vector((0.0, -0.02, 1.38)), radius=0.128, kind="king")

    body_obj = finalize_sculpted_object("king_body_raw", bm_body, mats["stone_body"], col, subsurf_levels=1)

    bm_crown = bmesh.new()
    add_lathe_profile(bm_crown, [(0.118, 1.46), (0.135, 1.53), (0.125, 1.56)], segments=18,
                      scale_xy=(0.94, 1.02), offset=Vector((0.0, -0.02, 0.0)))
    add_box(bm_crown, (0.25, 0.036, 0.080), center=Vector((0.0, -0.02, 1.59)), taper_top=0.74)
    add_box(bm_crown, (0.036, 0.25, 0.080), center=Vector((0.0, -0.02, 1.59)), taper_top=0.74)
    add_box(bm_crown, (0.038, 0.038, 0.16), center=Vector((0.0, -0.02, 1.68)))
    add_box(bm_crown, (0.128, 0.038, 0.038), center=Vector((0.0, -0.02, 1.71)))
    crown_obj = finalize_sculpted_object("king_crown_raw", bm_crown, mats["gold_crown"], col, subsurf_levels=0, noise_amp=0.0005)

    body = apply_and_join([body_obj, crown_obj], "king_body", Vector((0.0, 0.0, 0.0)))

    # Weapon: Colossal Point-Down Royal Greatsword in front of chest (drops on Checkmate!)
    pivot = Vector((0.0, -0.25, 0.99))
    bm_wpn = bmesh.new()
    add_lathe_profile(bm_wpn, [(0.01, 1.17), (0.048, 1.21), (0.01, 1.25)], segments=10,
                      offset=Vector((0.0, -0.25, 0.0)))
    add_box(bm_wpn, (0.038, 0.038, 0.19), center=Vector((0.0, -0.25, 1.09)))
    add_box(bm_wpn, (0.29, 0.048, 0.040), center=Vector((0.0, -0.25, 0.99)), taper_top=0.84)
    add_sword_blade(bm_wpn, length=0.78, width=0.090, thickness=0.030,
                    base_pos=Vector((0.0, -0.25, 0.98)), rot_euler=(math.pi, 0.0, 0.0))
    wpn_raw = finalize_sculpted_object("king_wpn_raw", bm_wpn, mats["weapon_steel"], col, subsurf_levels=0, noise_amp=0.0008)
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
        print(f"[Blender V4] Exported {ind_path}")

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
    print(f"[Blender V4] Exported combined set {combined_glb}")

    archetype_col.hide_viewport = True
    archetype_col.hide_render = True
    build_dungeon_showcase_scene(archetypes, mats)

    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print(f"[Blender V4] Saved master Blender scene {BLEND_OUT}")


if __name__ == "__main__":
    main()
