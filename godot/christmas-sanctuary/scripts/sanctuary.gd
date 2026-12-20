extends Node3D
## Mobile-first procedural sanctuary. The parent web app owns all persistent state.
## Geometry is batched into a small number of MultiMesh draw calls.

const TANK_NAMES := ["СТАЛЬНОЙ ВОЛК", "ЛЕДЯНОЙ КЛЫК", "ПУСТЫННЫЙ ГРОМ"]
const TANK_COLORS := [Color("#53645d"), Color("#78939a"), Color("#9a7951")]
const ORNAMENT_COLORS := [Color("#d9ad57"), Color("#a92d43"), Color("#8fcbd8"), Color("#f0e5c7")]
const TREE_PALETTES := {
	"emerald": [Color("#123c35"), Color("#174b39"), Color("#1e5a42"), Color("#24634b")],
	"gold": [Color("#51421e"), Color("#77602a"), Color("#9b7b32"), Color("#665020")],
	"frost": [Color("#174052"), Color("#1e6177"), Color("#2d8198"), Color("#367f91")],
	"crimson": [Color("#451522"), Color("#6e1d30"), Color("#92263c"), Color("#59172b")],
	"neon": [Color("#123b39"), Color("#14615c"), Color("#16877c"), Color("#214d79")]
}

var camera: Camera3D
var pivot: Node3D
var selected_tank := -1
var tank_turrets: Array[Node3D] = []
var tank_flashes: Array[MeshInstance3D] = []
var tree_batch: MultiMeshInstance3D
var ornament_multimesh: MultiMesh
var snow_particles: GPUParticles3D
var auto_rotate := false
var paused := false
var js_window: JavaScriptObject
var message_callback: JavaScriptObject
var drag_active := false
var yaw := 0.0
var pitch := -0.16
var distance := 21.0
var status_label: Label
var unit_label: Label

func _ready() -> void:
	_build_world()
	_build_tree()
	_build_tanks()
	_build_snow()
	_build_hud()
	_update_camera()
	_setup_web_bridge()
	# No idle script loop: enable it only when the user requests auto-rotation.
	set_process(false)
	# Let the first complete frame render before starting the optional snow effect.
	call_deferred("_enable_snow_after_ready")

func _build_world() -> void:
	var world := WorldEnvironment.new()
	var environment := Environment.new()
	environment.background_mode = Environment.BG_SKY
	var sky := Sky.new()
	var sky_material := ProceduralSkyMaterial.new()
	sky_material.sky_top_color = Color("#071426")
	sky_material.sky_horizon_color = Color("#293d57")
	sky_material.ground_bottom_color = Color("#101a2b")
	sky_material.ground_horizon_color = Color("#34445a")
	sky.sky_material = sky_material
	environment.sky = sky
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_color = Color("#9aabc8")
	environment.ambient_light_energy = 0.72
	environment.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	environment.glow_enabled = false
	environment.ssao_enabled = false
	environment.ssil_enabled = false
	environment.volumetric_fog_enabled = false
	world.environment = environment
	add_child(world)

	# One shadow-free directional light replaces the old directional + two OmniLight3D setup.
	var key := DirectionalLight3D.new()
	key.rotation_degrees = Vector3(-48.0, -28.0, 0.0)
	key.light_color = Color("#ffe1b0")
	key.light_energy = 1.05
	key.shadow_enabled = false
	add_child(key)

	var ground := MeshInstance3D.new()
	var plane := PlaneMesh.new()
	plane.size = Vector2(70, 70)
	ground.mesh = plane
	ground.position.y = -0.12
	ground.material_override = _material(Color("#d7e1ed"), 0.92)
	ground.visibility_range_end = 70.0
	add_child(ground)

	pivot = Node3D.new()
	pivot.position = Vector3(0, 2.8, 0)
	add_child(pivot)
	camera = Camera3D.new()
	camera.current = true
	camera.position = Vector3(0, 0, distance)
	camera.fov = 55.0
	pivot.add_child(camera)

func _build_tree() -> void:
	var trunk := _cylinder(0.42, 3.2, Color("#49352c"), Vector3(0, 1.5, 0))
	add_child(trunk)

	# Seven cone layers are one mesh/one draw call; color is per MultiMesh instance.
	var cone_mesh := CylinderMesh.new()
	cone_mesh.top_radius = 0.05
	cone_mesh.bottom_radius = 1.0
	cone_mesh.height = 1.0
	cone_mesh.radial_segments = 10
	var cone_material := _vertex_material(0.86)
	var cone_batch := MultiMesh.new()
	cone_batch.transform_format = MultiMesh.TRANSFORM_3D
	cone_batch.use_colors = true
	cone_batch.mesh = cone_mesh
	cone_batch.instance_count = 7
	for layer in range(7):
		var radius := 3.5 * (1.0 - float(layer) * 0.115)
		var height := 3.0
		var y := 2.2 + float(layer) * 1.12
		cone_batch.set_instance_transform(layer, Transform3D(Basis().scaled(Vector3(radius, height, radius)), Vector3(0, y, 0)))
		cone_batch.set_instance_color(layer, TREE_PALETTES["emerald"][layer % 4])
	tree_batch = MultiMeshInstance3D.new()
	tree_batch.multimesh = cone_batch
	tree_batch.material_override = cone_material
	tree_batch.visibility_range_end = 55.0
	add_child(tree_batch)

	# All 224 garland beads share one mesh and one material batch.
	var bead_mesh := SphereMesh.new()
	bead_mesh.radius = 0.055
	bead_mesh.height = 0.11
	bead_mesh.radial_segments = 5
	bead_mesh.rings = 3
	var garland := MultiMesh.new()
	garland.transform_format = MultiMesh.TRANSFORM_3D
	garland.use_colors = true
	garland.mesh = bead_mesh
	garland.instance_count = 7 * 32
	for layer in range(7):
		var radius := 3.5 * (1.0 - float(layer) * 0.115) * 0.76
		var y := 2.2 + float(layer) * 1.12 - 0.42
		for i in range(32):
			var index := layer * 32 + i
			var angle := TAU * float(i) / 32.0
			garland.set_instance_transform(index, Transform3D(Basis(), Vector3(cos(angle) * radius, y + sin(angle * 2.0) * 0.12, sin(angle) * radius)))
			garland.set_instance_color(index, Color("#ffd36e") if (i + layer) % 3 == 0 else Color("#b83d4b"))
	var garland_batch := MultiMeshInstance3D.new()
	garland_batch.multimesh = garland
	garland_batch.material_override = _vertex_material(0.5)
	garland_batch.visibility_range_end = 55.0
	add_child(garland_batch)

	# Ornaments retain their existing saved/equipped mapping.
	var ornament_mesh := SphereMesh.new()
	ornament_mesh.radius = 0.11
	ornament_mesh.height = 0.22
	ornament_mesh.radial_segments = 7
	ornament_mesh.rings = 5
	var ornaments := MultiMesh.new()
	ornaments.transform_format = MultiMesh.TRANSFORM_3D
	ornaments.use_colors = true
	ornaments.mesh = ornament_mesh
	ornaments.instance_count = 95
	for i in range(95):
		var t := float(i) / 95.0
		var y := 2.0 + t * 7.0
		var local_radius := 3.45 * (1.0 - t) + 0.18
		var angle := t * TAU * 8.0
		var scale := 1.25 if i % 5 == 0 else 1.0
		ornaments.set_instance_transform(i, Transform3D(Basis().scaled(Vector3.ONE * scale), Vector3(cos(angle) * local_radius, y, sin(angle) * local_radius)))
		ornaments.set_instance_color(i, ORNAMENT_COLORS[i % ORNAMENT_COLORS.size()])
	ornament_multimesh = ornaments
	var ornament_batch := MultiMeshInstance3D.new()
	ornament_batch.multimesh = ornaments
	ornament_batch.material_override = _vertex_material(0.42)
	ornament_batch.visibility_range_end = 55.0
	add_child(ornament_batch)

	# Emissive star replaces its dedicated OmniLight3D.
	var star := MeshInstance3D.new()
	var star_mesh := SphereMesh.new()
	star_mesh.radius = 0.34
	star_mesh.height = 0.68
	star_mesh.radial_segments = 8
	star_mesh.rings = 5
	var star_material := StandardMaterial3D.new()
	star_material.albedo_color = Color("#ffd978")
	star_material.emission_enabled = true
	star_material.emission = Color("#ffd978")
	star_material.emission_energy_multiplier = 1.1
	star_material.roughness = 0.4
	star.mesh = star_mesh
	star.material_override = star_material
	star.position = Vector3(0, 9.6, 0)
	add_child(star)

func _build_tanks() -> void:
	# Static hulls, tracks and wheels are batched across all three tanks.
	var hull_mesh := BoxMesh.new()
	hull_mesh.size = Vector3(2.5, 0.72, 3.5)
	var track_mesh := BoxMesh.new()
	track_mesh.size = Vector3(0.48, 0.78, 3.7)
	var wheel_mesh := CylinderMesh.new()
	wheel_mesh.top_radius = 0.34
	wheel_mesh.bottom_radius = 0.34
	wheel_mesh.height = 0.16
	wheel_mesh.radial_segments = 8
	var hull_transforms: Array[Transform3D] = []
	var hull_colors: Array[Color] = []
	var track_transforms: Array[Transform3D] = []
	var track_colors: Array[Color] = []
	var wheel_transforms: Array[Transform3D] = []
	var wheel_colors: Array[Color] = []

	for i in range(3):
		var angle := TAU * float(i) / 3.0 + PI / 2.0
		var root := Node3D.new()
		root.position = Vector3(cos(angle) * 6.3, 0.0, sin(angle) * 6.3)
		root.rotation.y = -angle + PI / 2.0
		root.set_meta("tank_index", i)
		add_child(root)

		var body := StaticBody3D.new()
		body.position.y = 0.9
		var hit_shape := CollisionShape3D.new()
		var hit_box := BoxShape3D.new()
		hit_box.size = Vector3(3.2, 1.8, 4.2)
		hit_shape.shape = hit_box
		body.add_child(hit_shape)
		root.add_child(body)

		var tank_transform := Transform3D(Basis(Vector3.UP, root.rotation.y), root.position)
		hull_transforms.append(tank_transform * Transform3D(Basis(), Vector3(0, 0.8, 0)))
		hull_colors.append(TANK_COLORS[i])
		for side in [-1.0, 1.0]:
			track_transforms.append(tank_transform * Transform3D(Basis(), Vector3(side * 1.35, 0.55, 0)))
			track_colors.append(Color("#252a30"))
			for wheel_index in range(5):
				var wheel_position := Vector3(side * 1.59, 0.55, -1.35 + float(wheel_index) * 0.67)
				var wheel_basis := Basis(Vector3(0, 0, 1), PI / 2.0)
				wheel_transforms.append(tank_transform * Transform3D(wheel_basis, wheel_position))
				wheel_colors.append(Color("#65717a"))

		# Turret assemblies remain separate so the cosmetic recoil animation is isolated.
		var turret := Node3D.new()
		turret.position = Vector3(0, 1.28, 0)
		root.add_child(turret)
		tank_turrets.append(turret)
		var turret_mesh := _box(Vector3(1.65, 0.62, 1.7), TANK_COLORS[i].lightened(0.12), Vector3.ZERO)
		turret.add_child(turret_mesh)
		var barrel := _cylinder(0.12, 2.0, TANK_COLORS[i].darkened(0.25), Vector3(0, 0, -1.35))
		barrel.rotation.x = PI / 2.0
		turret.add_child(barrel)

		var flash := MeshInstance3D.new()
		var flash_mesh := SphereMesh.new()
		flash_mesh.radius = 0.2
		flash_mesh.height = 0.4
		flash_mesh.radial_segments = 6
		flash_mesh.rings = 4
		var flash_material := StandardMaterial3D.new()
		flash_material.albedo_color = Color("#ffe39a")
		flash_material.emission_enabled = true
		flash_material.emission = Color("#ffb64c")
		flash_material.emission_energy_multiplier = 2.0
		flash.mesh = flash_mesh
		flash.material_override = flash_material
		flash.position = Vector3(0, 0, -2.48)
		flash.visible = false
		turret.add_child(flash)
		tank_flashes.append(flash)

	_add_multimesh(hull_mesh, hull_transforms, hull_colors)
	_add_multimesh(track_mesh, track_transforms, track_colors)
	_add_multimesh(wheel_mesh, wheel_transforms, wheel_colors)

func _build_snow() -> void:
	snow_particles = GPUParticles3D.new()
	snow_particles.amount = 48
	snow_particles.lifetime = 10.0
	snow_particles.position = Vector3(0, 8, 0)
	snow_particles.visibility_aabb = AABB(Vector3(-16, -3, -16), Vector3(32, 18, 32))
	snow_particles.emitting = false
	var process_material := ParticleProcessMaterial.new()
	process_material.direction = Vector3(0.08, -1.0, 0.02)
	process_material.spread = 18.0
	process_material.initial_velocity_min = 0.35
	process_material.initial_velocity_max = 0.9
	process_material.gravity = Vector3(0, -0.08, 0)
	process_material.scale_min = 0.025
	process_material.scale_max = 0.06
	snow_particles.process_material = process_material
	var draw := SphereMesh.new()
	draw.radius = 0.045
	draw.height = 0.09
	draw.radial_segments = 5
	draw.rings = 3
	draw.material = _material(Color("#f4f8ff"), 0.35)
	snow_particles.draw_pass_1 = draw
	add_child(snow_particles)

func _enable_snow_after_ready() -> void:
	if is_instance_valid(snow_particles) and not paused:
		snow_particles.emitting = true

func _build_hud() -> void:
	var layer := CanvasLayer.new()
	add_child(layer)
	var panel := PanelContainer.new()
	panel.position = Vector2(22, 20)
	panel.custom_minimum_size = Vector2(320, 86)
	layer.add_child(panel)
	var column := VBoxContainer.new()
	panel.add_child(column)
	var title := Label.new()
	title.text = "BLOOD EMPIRE  ·  CHRISTMAS SANCTUARY"
	title.add_theme_font_size_override("font_size", 17)
	title.add_theme_color_override("font_color", Color("#e8c77d"))
	column.add_child(title)
	status_label = Label.new()
	status_label.text = "МОБИЛЬНАЯ СЦЕНА · GODOT 4"
	column.add_child(status_label)
	unit_label = Label.new()
	unit_label.text = "Выбери танк касанием или нажатием"
	layer.add_child(unit_label)
	unit_label.position = Vector2(24, 126)
	unit_label.add_theme_font_size_override("font_size", 19)

func _process(delta: float) -> void:
	# This loop runs only while auto-rotation is explicitly enabled.
	if paused or not auto_rotate:
		return
	yaw += delta * 0.22
	_update_camera()

func _input(event: InputEvent) -> void:
	if event is InputEventScreenTouch:
		if event.pressed:
			drag_active = true
			_select_tank(event.position)
		else:
			drag_active = false
			_notify_parent({"type": "tree.view", "turn": rad_to_deg(yaw), "distance": distance})
	elif event is InputEventScreenDrag and drag_active:
		_rotate_camera(event.relative)
	elif event is InputEventMouseButton:
		if event.button_index == MOUSE_BUTTON_LEFT:
			drag_active = event.pressed
			if event.pressed:
				_select_tank(event.position)
			else:
				_notify_parent({"type": "tree.view", "turn": rad_to_deg(yaw), "distance": distance})
		elif event.pressed and event.button_index == MOUSE_BUTTON_WHEEL_UP:
			distance = maxf(8.0, distance - 0.8)
			_update_camera()
			_notify_parent({"type": "tree.view", "turn": rad_to_deg(yaw), "distance": distance})
		elif event.pressed and event.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			distance = minf(25.0, distance + 0.8)
			_update_camera()
			_notify_parent({"type": "tree.view", "turn": rad_to_deg(yaw), "distance": distance})
	elif event is InputEventMouseMotion and drag_active:
		_rotate_camera(event.relative)

func _rotate_camera(relative: Vector2) -> void:
	yaw -= relative.x * 0.005
	pitch = clampf(pitch - relative.y * 0.003, -0.65, 0.28)
	_update_camera()

func _setup_web_bridge() -> void:
	if not OS.has_feature("web"):
		return
	js_window = JavaScriptBridge.get_interface("window")
	message_callback = JavaScriptBridge.create_callback(_on_parent_message)
	js_window.addEventListener("message", message_callback)
	JavaScriptBridge.eval("window.parent.postMessage('godot-tree-ready', '*');")

func _on_parent_message(args: Array) -> void:
	if args.is_empty():
		return
	var event: JavaScriptObject = args[0]
	var payload = JSON.parse_string(str(event.data))
	if typeof(payload) != TYPE_DICTIONARY:
		return
	match str(payload.get("type", "")):
		"tree.rotate":
			yaw += float(payload.get("delta", 0.0))
			_update_camera()
		"tree.zoom":
			distance = clampf(float(payload.get("distance", distance)), 8.0, 25.0)
			_update_camera()
		"tree.reset":
			yaw = 0.0
			pitch = -0.16
			distance = 21.0
			_set_auto_rotate(false)
			_update_camera()
		"tree.auto":
			_set_auto_rotate(bool(payload.get("enabled", false)))
		"tree.theme":
			_apply_theme(str(payload.get("theme", "emerald")))
		"tree.ornaments":
			var ids: Array = payload.get("equipped", [])
			_apply_ornaments(ids)
		"tree.pause":
			_set_paused(bool(payload.get("paused", false)))
		"tank.fire":
			_fire_tank(int(payload.get("index", selected_tank)))

func _set_auto_rotate(enabled: bool) -> void:
	auto_rotate = enabled
	set_process(enabled and not paused)

func _set_paused(value: bool) -> void:
	paused = value
	set_process(auto_rotate and not paused)
	if is_instance_valid(snow_particles):
		snow_particles.emitting = not paused

func _notify_parent(payload: Dictionary) -> void:
	if not OS.has_feature("web"):
		return
	var encoded := JSON.stringify(JSON.stringify(payload))
	JavaScriptBridge.eval("window.parent.postMessage(" + encoded + ", '*');")

func _fire_tank(index: int) -> void:
	if index < 0 or index >= tank_turrets.size():
		return
	selected_tank = index
	var turret := tank_turrets[index]
	var flash := tank_flashes[index]
	flash.visible = true
	var recoil := create_tween()
	recoil.tween_property(turret, "rotation:x", -0.08, 0.045)
	recoil.tween_property(turret, "rotation:x", 0.0, 0.12)
	_notify_parent({"type": "tank.fired", "index": index, "name": TANK_NAMES[index]})
	await get_tree().create_timer(0.14).timeout
	if is_instance_valid(flash):
		flash.visible = false

func _apply_theme(theme: String) -> void:
	var colors: Array = TREE_PALETTES.get(theme, TREE_PALETTES["emerald"])
	if tree_batch == null or tree_batch.multimesh == null:
		return
	for i in range(7):
		tree_batch.multimesh.set_instance_color(i, colors[i % colors.size()])

func _apply_ornaments(ids: Array) -> void:
	if ornament_multimesh == null:
		return
	var selected := mini(ids.size(), 12)
	for i in range(ornament_multimesh.instance_count):
		var is_selected := i < selected
		var scale := 1.3 if is_selected else (1.25 if i % 5 == 0 else 1.0)
		var t := float(i) / 95.0
		var y := 2.0 + t * 7.0
		var radius := 3.45 * (1.0 - t) + 0.18
		var angle := t * TAU * 8.0
		var base := Transform3D(Basis().scaled(Vector3.ONE * scale), Vector3(cos(angle) * radius, y, sin(angle) * radius))
		ornament_multimesh.set_instance_transform(i, base)
		ornament_multimesh.set_instance_color(i, (Color("#fff0a8") if i % 2 == 0 else Color("#8feaff")) if is_selected else ORNAMENT_COLORS[i % ORNAMENT_COLORS.size()])

func _select_tank(screen_position: Vector2) -> void:
	var from := camera.project_ray_origin(screen_position)
	var direction := camera.project_ray_normal(screen_position)
	var query := PhysicsRayQueryParameters3D.create(from, from + direction * 40.0)
	var hit := get_world_3d().direct_space_state.intersect_ray(query)
	if hit.is_empty():
		return
	var collider: Object = hit.get("collider")
	if collider is Node:
		var node: Node = collider
		while node != null:
			if node.has_meta("tank_index"):
				selected_tank = int(node.get_meta("tank_index"))
				unit_label.text = "ВЫБРАНО: " + TANK_NAMES[selected_tank]
				_notify_parent({"type": "tank.selected", "index": selected_tank, "name": TANK_NAMES[selected_tank]})
				return
			node = node.get_parent()

func _update_camera() -> void:
	if pivot == null or camera == null:
		return
	pivot.rotation = Vector3(pitch, yaw, 0.0)
	camera.position = Vector3(0, 0, distance)
	camera.look_at_from_position(camera.position, Vector3.ZERO, Vector3.UP)

func _add_multimesh(mesh: Mesh, transforms: Array[Transform3D], colors: Array[Color]) -> void:
	var batch := MultiMesh.new()
	batch.transform_format = MultiMesh.TRANSFORM_3D
	batch.use_colors = true
	batch.mesh = mesh
	batch.instance_count = transforms.size()
	for i in range(transforms.size()):
		batch.set_instance_transform(i, transforms[i])
		batch.set_instance_color(i, colors[i])
	var instance := MultiMeshInstance3D.new()
	instance.multimesh = batch
	instance.material_override = _vertex_material(0.82)
	instance.visibility_range_end = 55.0
	add_child(instance)

func _vertex_material(roughness: float) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = Color.WHITE
	material.vertex_color_use_as_albedo = true
	material.roughness = roughness
	return material

func _material(color: Color, roughness: float = 0.7) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = color
	material.roughness = roughness
	return material

func _box(size: Vector3, color: Color, position: Vector3) -> MeshInstance3D:
	var mesh := MeshInstance3D.new()
	var shape := BoxMesh.new()
	shape.size = size
	mesh.mesh = shape
	mesh.position = position
	mesh.material_override = _material(color)
	return mesh

func _cylinder(radius: float, height: float, color: Color, position: Vector3) -> MeshInstance3D:
	var mesh := MeshInstance3D.new()
	var shape := CylinderMesh.new()
	shape.top_radius = radius
	shape.bottom_radius = radius
	shape.height = height
	shape.radial_segments = 10
	mesh.mesh = shape
	mesh.position = position
	mesh.material_override = _material(color)
	return mesh
