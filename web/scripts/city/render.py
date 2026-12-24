"""Renders the city model at set times of 25 August, with the sun where it stood over Bangkok.

    pip install bpy numpy          (Blender as a Python package, needs Python 3.13)
    python render.py city.npz renders wide 370,430,460
    python render.py city.npz renders tall 370,430,460
    python ../pack_city.py renders

Times are minutes after midnight. A picture that already exists is skipped, so a stopped run can go on.
On 4 CPU cores one wide picture takes about two minutes.
"""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

KM = 0.001
STRETCH = 1.7  # buildings are drawn taller than they are, so that they read from this far away
CLAY, GROUND, RIVER = "#b5573a", "#7d3a28", "#8a7468"
SHOTS = {
    "wide": dict(size=(2000, 1250), eye=(-3500, -15500, 4200), aim=(300, 1730, 0), lens=46, haze=(11.5, 26.5)),
    "tall": dict(size=(860, 1800), eye=(-2000, -24000, 12000), aim=(500, 2200, 0), lens=42, haze=(21, 41)),
}
# minute, colour of the air, strength
AIR = [
    (360, "#9a8288", 0.62), (400, "#c89a86", 0.85), (460, "#e3bf9c", 1.0), (600, "#e0ccb0", 1.02),
    (760, "#ddcfba", 1.0), (960, "#e2c49a", 1.05), (1050, "#e2a468", 1.05), (1080, "#d4814f", 1.0),
    (1105, "#a8523f", 0.85), (1140, "#6d3038", 0.7), (1240, "#451f2c", 0.6),
]


def linear(colour):
    return [(int(colour[i : i + 2], 16) / 255) ** 2.2 for i in (1, 3, 5)]


def air_at(minute):
    minute = min(max(minute, AIR[0][0]), AIR[-1][0])
    for (a, one, p), (b, two, q) in zip(AIR, AIR[1:]):
        if a <= minute <= b:
            f = (minute - a) / (b - a)
            power = p + (q - p) * f
            return [(x + (y - x) * f) * power for x, y in zip(linear(one), linear(two))] + [1]


def sun_at(minute):
    """Height and compass direction of the sun, in radians."""
    turn = math.radians((minute / 60 - 12.33) * 15)
    here, tilt = math.radians(13.75), math.radians(10.9)
    height = math.asin(math.sin(here) * math.sin(tilt) + math.cos(here) * math.cos(tilt) * math.cos(turn))
    east = -math.cos(tilt) * math.sin(turn)
    north = math.sin(tilt) * math.cos(here) - math.cos(tilt) * math.cos(turn) * math.sin(here)
    return height, math.atan2(east, north)


class City:
    def __init__(self, model, shot, samples=11):
        self.shot = shot
        self.air = []  # every node that shows the colour of the air
        bpy.ops.wm.read_factory_settings(use_empty=True)
        self.scene = scene = bpy.context.scene
        scene.render.engine = "CYCLES"
        scene.render.use_persistent_data = True
        scene.render.resolution_x, scene.render.resolution_y = shot["size"]
        scene.cycles.samples = samples
        scene.cycles.use_denoising = True
        scene.cycles.max_bounces = 5
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "AgX - Medium High Contrast"

        data = np.load(model)
        self.mesh("city", data["city"] * [1, 1, STRETCH], data["city_faces"], self.material(CLAY, 0.75))
        self.mesh("water", data["water"], data["water_faces"], self.material(RIVER, 0.1, metal=1, specular=0.9))
        far = 60000
        corners = np.array([[-far, -far, 0], [far, -far, 0], [far, 2 * far, 0], [-far, 2 * far, 0]])
        self.mesh("ground", corners, np.array([[0, 1, 2], [0, 2, 3]]), self.material(GROUND, 0.85))
        self.sky = self.world()
        self.sun = self.light("sun", 1.2)
        self.fill = self.light("fill", 60)
        self.fill.data.color = (1, 0.42, 0.38)
        self.fill.rotation_euler = (math.radians(50), 0, math.radians(-140))
        self.camera = self.eye()

    def add(self, name, data):
        thing = bpy.data.objects.new(name, data)
        self.scene.collection.objects.link(thing)
        return thing

    def mesh(self, name, points, faces, material):
        mesh = bpy.data.meshes.new(name)
        mesh.vertices.add(len(points))
        mesh.vertices.foreach_set("co", (np.asarray(points, np.float32) * KM).ravel())
        mesh.loops.add(faces.size)
        mesh.loops.foreach_set("vertex_index", faces.astype(np.int32).ravel())
        mesh.polygons.add(len(faces))
        mesh.polygons.foreach_set("loop_start", np.arange(0, faces.size, 3, dtype=np.int32))
        mesh.update(calc_edges=False)
        mesh.shade_flat()
        mesh.materials.append(material)
        self.add(name, mesh)

    def material(self, colour, rough, metal=0.0, specular=0.5):
        """A plain surface that sinks into the colour of the air with distance."""
        material = bpy.data.materials.new(colour)
        material.use_nodes = True
        nodes, link = material.node_tree.nodes, material.node_tree.links.new
        surface = nodes["Principled BSDF"]
        surface.inputs["Base Color"].default_value = linear(colour) + [1]
        surface.inputs["Roughness"].default_value = rough
        surface.inputs["Metallic"].default_value = metal
        surface.inputs["Specular IOR Level"].default_value = specular
        distance = nodes.new("ShaderNodeCameraData")
        ramp = nodes.new("ShaderNodeMapRange")
        ramp.interpolation_type = "SMOOTHSTEP"
        ramp.inputs["From Min"].default_value, ramp.inputs["From Max"].default_value = self.shot["haze"]
        ray = nodes.new("ShaderNodeLightPath")
        seen = nodes.new("ShaderNodeMath")
        seen.operation = "MULTIPLY"
        air = nodes.new("ShaderNodeEmission")
        blend = nodes.new("ShaderNodeMixShader")
        link(distance.outputs["View Distance"], ramp.inputs[0])
        link(ramp.outputs[0], seen.inputs[0])
        link(ray.outputs["Is Camera Ray"], seen.inputs[1])
        link(seen.outputs[0], blend.inputs[0])
        link(surface.outputs[0], blend.inputs[1])
        link(air.outputs[0], blend.inputs[2])
        link(blend.outputs[0], nodes["Material Output"].inputs[0])
        self.air.append(air)
        return material

    def world(self):
        """Lit by a real sky, but seen by the camera as plain air."""
        world = bpy.data.worlds.new("sky")
        self.scene.world = world
        world.use_nodes = True
        nodes, link = world.node_tree.nodes, world.node_tree.links.new
        sky = nodes.new("ShaderNodeTexSky")
        sky.sun_disc = False
        for name, value in (("altitude", 200), ("air_density", 1.3), ("aerosol_density", 2.5), ("ozone_density", 1.5)):
            if hasattr(sky, name):
                setattr(sky, name, value)
        light = nodes["Background"]
        light.inputs[1].default_value = 0.12
        air = nodes.new("ShaderNodeBackground")
        ray = nodes.new("ShaderNodeLightPath")
        blend = nodes.new("ShaderNodeMixShader")
        link(sky.outputs[0], light.inputs[0])
        link(ray.outputs["Is Camera Ray"], blend.inputs[0])
        link(light.outputs[0], blend.inputs[1])
        link(air.outputs[0], blend.inputs[2])
        link(blend.outputs[0], nodes["World Output"].inputs[0])
        self.air.append(air)
        return sky

    def light(self, name, angle):
        light = bpy.data.lights.new(name, "SUN")
        light.angle = math.radians(angle)
        return self.add(name, light)

    def eye(self):
        lens = bpy.data.cameras.new("eye")
        lens.lens = self.shot["lens"]
        lens.clip_end = 500
        width, height = self.shot["size"]
        if height > width:
            lens.sensor_fit = "VERTICAL"
            lens.sensor_height = 36
        eye = self.add("eye", lens)
        eye.location = Vector(self.shot["eye"]) * KM
        eye.rotation_euler = (Vector(self.shot["aim"]) * KM - eye.location).to_track_quat("-Z", "Y").to_euler()
        self.scene.camera = eye
        return eye

    def set_time(self, minute):
        height, compass = sun_at(minute)
        degrees = math.degrees(height)
        high = min(1, max(0, degrees) / 35)
        risen = min(1, max(0, (degrees + 1) / 7))
        self.sun.data.energy = 5.2 * risen * (1 - 0.42 * math.sin(max(height, 0)))
        self.sun.data.color = (1, 0.5 + 0.44 * high, 0.24 + 0.64 * high)
        self.sun.hide_render = risen == 0
        towards = Vector((
            math.sin(compass) * math.cos(height),
            math.cos(compass) * math.cos(height),
            math.sin(max(height, 0.02)),
        ))
        self.sun.rotation_euler = towards.to_track_quat("Z", "Y").to_euler()
        self.fill.data.energy = 0.12 + 1.7 * (1 - risen)
        self.sky.sun_elevation = max(height, math.radians(-3))
        self.sky.sun_rotation = compass
        for node in self.air:
            node.inputs[0].default_value = air_at(minute)

    def projection(self):
        """Kilometres to picture, for the columns that the page draws itself."""
        bpy.context.view_layer.update()
        width, height = self.shot["size"]
        lens = self.camera.calc_matrix_camera(bpy.context.evaluated_depsgraph_get(), x=width, y=height)
        return [list(row) for row in lens @ self.camera.matrix_world.inverted()]


if __name__ == "__main__":
    model, folder, name, times = sys.argv[1:5]
    out = Path(folder).resolve() / name
    out.mkdir(parents=True, exist_ok=True)
    city = City(model, SHOTS[name])
    (out / "camera.json").write_text(json.dumps(city.projection()))
    for minute in map(int, times.split(",")):
        picture = out / f"{minute:04d}.png"
        if picture.exists():
            continue
        city.set_time(minute)
        city.scene.render.filepath = str(picture)
        bpy.ops.render.render(write_still=True)
