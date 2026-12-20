extends Node3D
## Web bridge v1: parent UI owns saved state; Godot only renders the received snapshot.
## Procedural first-pass scene. No legacy save data is read or written in this prototype.

const TANK_NAMES := ["СТАЛЬНОЙ ВОЛК", "ЛЕДЯНОЙ КЛЫК", "ПУСТЫННЫЙ ГРОМ"]
const TANK_COLORS := [Color("#53645d"), Color("#78939a"), Color("#9a7951")]
const ORNAMENT_COLORS := [Color("#d9ad57"), Color("#a92d43"), Color("#8fcbd8"), Color("#f0e5c7")]

var camera: Camera3D
var pivot: Node3D
var selected_tank := -1
var tank_turrets: Array[Node3D] = []
var tank_recoil: Array[float] = []
var tree_cones: Array[MeshInstance3D] = []
var ornament_multimesh: MultiMesh
var ornament_base_transforms: Array[Transform3D] = []
var snow_particles: GPUParticles3D
var auto_rotate := false
var js_window: JavaScriptObject
var message_callback: JavaScriptObject
var drag_active := false
var last_pointer := Vector2.ZERO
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
	environment.ambient_light_energy = 0.65
	environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	world.environment = environment
	add_child(world)

	var key := DirectionalLight3D.new()
	key.rotation_degrees = Vector3(-48.0, -28.0, 0.0)
	key.light_color = Color("#ffe1b0")
	key.light_energy = 1.15
	key.shadow_enabled = false
	add_child(key)

	var fill := OmniLight3D.new()
	fill.position = Vector3(0, 5, 5)
	fill.light_color = Color("#9bcbff")
	fill.light_energy = 2.0
	fill.omni_range = 18.0
	add_child(fill)

	var ground := MeshInstance3D.new()
	var plane := PlaneMesh.new()
	plane.size = Vector2(70, 70)
	ground.mesh = plane
	ground.position.y = -0.12
	ground.material_override = _material(Color("#d7e1ed"), 0.92)
	add_child(ground)

	pivot = Node3D.new()
	pivot.position = Vector3(0, 2.8, 0)
	add_child(pivot)
	camera = Camera3D.new()
	camera.current = true
	pivot.add_child(camera)

func _build_tree() -> void:
	var trunk := _cylinder(0.42, 3.2, Color("#49352c"), Vector3(0, 1.5, 0))
	add_child(trunk)
	for layer in range(7):
		var radius := 3.5 * (1.0 - float(layer) * 0.115)
		var height := 3.0
		var y := 2.2 + float(layer) * 1.12
		var cone := MeshInstance3D.new()
		var mesh := CylinderMesh.new()
		mesh.top_radius = 0.05
		mesh.bottom_radius = radius
		mesh.height = height
		mesh.radial_segments = 12
		cone.mesh = mesh
		cone.position.y = y
		cone.material_override = _material(Color("#123c35").lerp(Color("#24634b"), float(layer) / 8.0), 0.86)
		tree_cones.append(cone)
		add_child(cone)
		_add_garland_ring(radius * 0.76, y - 0.42, 32, layer)

	var ornament_batch := MultiMeshInstance3D.new()
	var ornament_mesh := SphereMesh.new()
	ornament_mesh.radius = 0.11
	ornament_mesh.height = 0.22
	ornament_mesh.radial_segments = 8
	ornament_mesh.rings = 6
	var ornament_material := _material(Color.WHITE, 0.42)
	ornament_material.vertex_color_use_as_albedo = true
	ornament_mesh.material = ornament_material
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
		var ornament_transform := Transform3D(Basis().scaled(Vector3.ONE * scale), Vector3(cos(angle) * local_radius, y, sin(angle) * local_radius))
		ornaments.set_instance_transform(i, ornament_transform)
		ornament_base_transforms.append(ornament_transform)
		ornaments.set_instance_color(i, ORNAMENT_COLORS[i % ORNAMENT_COLORS.size()])
	ornament_multimesh = ornaments
	ornament_batch.multimesh = ornaments
	add_child(ornament_batch)

	var star := _sphere(0.34, Color("#ffd978"), Vector3(0, 9.6, 0))
	add_child(star)
	var star_light := OmniLight3D.new()
	star_light.position = Vector3(0, 9.6, 0)
	star_light.light_color = Color("#ffd978")
	star_light.light_energy = 3.2
	star_light.omni_range = 7.0
	add_child(star_light)

func _add_garland_ring(radius: float, y: float, count: int, layer: int) -> void:
	var ring := MultiMeshInstance3D.new()
	var bead_mesh := SphereMesh.new()
	bead_mesh.radius = 0.055
	bead_mesh.height = 0.11
	bead_mesh.radial_segments = 6
	bead_mesh.rings = 4
	var bead_material := _material(Color.WHITE, 0.5)
	bead_material.vertex_color_use_as_albedo = true
	bead_mesh.material = bead_material
	var beads := MultiMesh.new()
	beads.transform_format = MultiMesh.TRANSFORM_3D
	beads.use_colors = true
	beads.mesh = bead_mesh
	beads.instance_count = count
	for i in range(count):
		var a := TAU * float(i) / float(count)
		beads.set_instance_transform(i, Transform3D(Basis(), Vector3(cos(a) * radius, y + sin(a * 2.0) * 0.12, sin(a) * radius)))
		beads.set_instance_color(i, Color("#ffd36e") if (i + layer) % 3 == 0 else Color("#b83d4b"))
	ring.multimesh = beads
	add_child(ring)

func _build_tanks() -> void:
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
		var paint: Color = TANK_COLORS[i]
		var hull := _box(Vector3(2.5, 0.72, 3.5), paint, Vector3(0, 0.8, 0))
		root.add_child(hull)
		var turret := Node3D.new()
		turret.position = Vector3(0, 1.28, 0)
		root.add_child(turret)
		tank_turrets.append(turret)
		tank_recoil.append(0.0)
		var turret_mesh := _box(Vector3(1.65, 0.62, 1.7), paint.lightened(0.12), Vector3.ZERO)
		turret.add_child(turret_mesh)
		var barrel := _cylinder(0.12, 2.0, paint.darkened(0.25), Vector3(0, 0, -1.35))
		barrel.rotation.x = PI / 2.0
		turret.add_child(barrel)
		for side in [-1.0, 1.0]:
			var track := _box(Vector3(0.48, 0.78, 3.7), Color("#252a30"), Vector3(side * 1.35, 0.55, 0))
			root.add_child(track)
			for wheel_index in range(5):
				var wheel := _cylinder(0.34, 0.16, Color("#65717a"), Vector3(side * 1.59, 0.55, -1.35 + wheel_index * 0.67))
				wheel.rotation.z = PI / 2.0
				root.add_child(wheel)

func _build_snow() -> void:
	var particles := GPUParticles3D.new()
	snow_particles = particles
	particles.amount = 96
	particles.lifetime = 12.0
	particles.position = Vector3(0, 8, 0)
	particles.visibility_aabb = AABB(Vector3(-16, -3, -16), Vector3(32, 18, 32))
	var process := ParticleProcessMaterial.new()
	process.direction = Vector3(0.08, -1.0, 0.02)
	process.spread = 18.0
	process.initial_velocity_min = 0.35
	process.initial_velocity_max = 1.1
	process.gravity = Vector3(0, -0.08, 0)
	process.scale_min = 0.025
	process.scale_max = 0.07
	particles.process_material = process
	var draw := SphereMesh.new()
	draw.radius = 0.045
	draw.height = 0.09
	draw.material = _material(Color("#f4f8ff"), 0.35)
	particles.draw_pass_1 = draw
	add_child(particles)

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
	status_label.text = "ПРОТОТИП ЛОКАЦИИ · GODOT 4.3+"
	column.add_child(status_label)
	unit_label = Label.new()
	unit_label.text = "Выбери танк касанием или нажатием"
	layer.add_child(unit_label)
	unit_label.position = Vector2(24, 126)
	unit_label.add_theme_font_size_override("font_size", 19)

func _process(delta: float) -> void:
	if auto_rotate:
		yaw += delta * 0.22
		_update_camera()
	var clock := Time.get_ticks_msec() * 0.00035
	for index in range(tank_turrets.size()):
		tank_turrets[index].rotation.y = sin(clock + float(index) * 2.0) * 0.18
		if tank_recoil[index] > 0.0:
			tank_turrets[index].rotation.x = -tank_recoil[index] * 0.08
			tank_recoil[index] = maxf(0.0, tank_recoil[index] - delta * 4.5)
		else:
			tank_turrets[index].rotation.x = 0.0

func _input(event: InputEvent) -> void:
	if event is InputEventScreenTouch:
		if event.pressed:
			drag_active = true
			last_pointer = event.position
			_select_tank(event.position)
		else:
			drag_active = false
			_notify_parent({"type": "tree.view", "turn": rad_to_deg(yaw), "distance": distance})
	elif event is InputEventScreenDrag and drag_active:
		_rotate_camera(event.relative)
	elif event is InputEventMouseButton:
		if event.button_index == MOUSE_BUTTON_LEFT:
			drag_active = event.pressed
			last_pointer = event.position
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
			auto_rotate = false
			_update_camera()
		"tree.auto":
			auto_rotate = bool(payload.get("enabled", false))
		"tree.theme":
			_apply_theme(str(payload.get("theme", "emerald")))
		"tree.ornaments":
			var ids: Array = payload.get("equipped", [])
			_apply_ornaments(ids)
		"tree.pause":
			var paused := bool(payload.get("paused", false))
			set_process(not paused)
			if snow_particles:
				snow_particles.emitting = not paused
		"tank.fire":
			_fire_tank(int(payload.get("index", selected_tank)))

func _notify_parent(payload: Dictionary) -> void:
	if not OS.has_feature("web"):
		return
	var encoded := JSON.stringify(JSON.stringify(payload))
	JavaScriptBridge.eval("window.parent.postMessage(" + encoded + ", '*');")

func _fire_tank(index: int) -> void:
	if index < 0 or index >= tank_turrets.size():
		return
	selected_tank = index
	tank_recoil[index] = 1.0
	var flash := _sphere(0.2, Color("#ffe39a"), Vector3(0, 0, -2.48))
	var flash_material := flash.material_override as StandardMaterial3D
	if flash_material:
		flash_material.emission_enabled = true
		flash_material.emission = Color("#ffb64c")
		flash_material.emission_energy_multiplier = 2.4
	tank_turrets[index].add_child(flash)
	_notify_parent({"type": "tank.fired", "index": index, "name": TANK_NAMES[index]})
	await get_tree().create_timer(0.14).timeout
	if is_instance_valid(flash):
		flash.queue_free()

func _apply_theme(theme: String) -> void:
	var palettes := {
		"emerald": [Color("#123c35"), Color("#174b39"), Color("#1e5a42"), Color("#24634b")],
		"gold": [Color("#51421e"), Color("#77602a"), Color("#9b7b32"), Color("#665020")],
		"frost": [Color("#174052"), Color("#1e6177"), Color("#2d8198"), Color("#367f91")],
		"crimson": [Color("#451522"), Color("#6e1d30"), Color("#92263c"), Color("#59172b")],
		"neon": [Color("#123b39"), Color("#14615c"), Color("#16877c"), Color("#214d79")]
	}
	var colors: Array = palettes.get(theme, palettes["emerald"])
	for i in range(tree_cones.size()):
		var material := tree_cones[i].material_override as StandardMaterial3D
		if material:
			material.albedo_color = colors[i % colors.size()]

func _apply_ornaments(ids: Array) -> void:
	if ornament_multimesh == null:
		return
	var selected := mini(ids.size(), 12)
	for i in range(ornament_base_transforms.size()):
		var base: Transform3D = ornament_base_transforms[i]
		var is_selected := i < selected
		var scale := 1.3 if is_selected else 1.0
		ornament_multimesh.set_instance_transform(i, Transform3D(base.basis.scaled(Vector3.ONE * scale), base.origin))
		if is_selected:
			ornament_multimesh.set_instance_color(i, Color("#fff0a8") if i % 2 == 0 else Color("#8feaff"))
		else:
			ornament_multimesh.set_instance_color(i, ORNAMENT_COLORS[i % ORNAMENT_COLORS.size()])

func _select_tank(screen_position: Vector2) -> void:
	var from := camera.project_ray_origin(screen_position)
	var direction := camera.project_ray_normal(screen_position)
	var query := PhysicsRayQueryParameters3D.create(from, from + direction * 40.0)
	var space := get_world_3d().direct_space_state
	var hit := space.intersect_ray(query)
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
	mesh.set_meta("tank_index", -1)
	return mesh

func _cylinder(radius: float, height: float, color: Color, position: Vector3) -> MeshInstance3D:
	var mesh := MeshInstance3D.new()
	var shape := CylinderMesh.new()
	shape.top_radius = radius
	shape.bottom_radius = radius
	shape.height = height
	shape.radial_segments = 16
	mesh.mesh = shape
	mesh.position = position
	mesh.material_override = _material(color)
	return mesh

func _sphere(radius: float, color: Color, position: Vector3) -> MeshInstance3D:
	var mesh := MeshInstance3D.new()
	var shape := SphereMesh.new()
	shape.radius = radius
	shape.height = radius * 2.0
	shape.radial_segments = 12
	shape.rings = 8
	mesh.mesh = shape
	mesh.position = position
	mesh.material_override = _material(color, 0.35)
	return mesh
