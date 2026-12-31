#!/usr/bin/env bash
set -euo pipefail
STAGE="${1:-godot4}"
GODOT_BIN="${GODOT_BIN:-godot}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="${RUNNER_TEMP:-${TMPDIR:-/tmp}}/bloodchaos-arcade-trio"
WWW="$ROOT/bloodchaos-ban/app/src/main/assets/www"
GAMES="$WWW/games"
LICENSES="$WWW/licenses/arcade-trio"
mkdir -p "$WORK" "$GAMES" "$LICENSES"
INV_REPO="https://github.com/macarronesc/invade.io.git"
INV_SHA="f33ff39b52b076cb9ab3b0fb0dfb659efd5be35d"
SURV_REPO="https://github.com/skytek-dotcom/godot-4-survivors-like-workbooks.git"
SURV_SHA="a1f3bca75eea5f4778e4854157c73aef79cb6891"
TARGET_REPO="https://github.com/teeeece/godot_open_target_shooter.git"
TARGET_SHA="f7c4f8f1dd27077441e0d39ec72e854d63ea68df"
clone_at() {
  local url="$1" sha="$2" dest="$3"
  rm -rf "$dest"
  git clone --quiet --filter=blob:none --no-checkout "$url" "$dest"
  git -C "$dest" checkout --quiet --detach "$sha"
  test "$(git -C "$dest" rev-parse HEAD)" = "$sha"
}
if [[ "$STAGE" == "godot4" ]]; then
  GODOT_VERSION="$("$GODOT_BIN" --version)"
  [[ "$GODOT_VERSION" == 4.7.2* ]] || { echo "Expected Godot 4.7.2, got $GODOT_VERSION" >&2; exit 1; }
  INV="$WORK/invade"; SURV="$WORK/survival"
  clone_at "$INV_REPO" "$INV_SHA" "$INV"
  clone_at "$SURV_REPO" "$SURV_SHA" "$SURV"
  python3 - "$INV" "$SURV" <<'PY'
from pathlib import Path
import re, shutil, sys
inv, surv = map(Path, sys.argv[1:])
p = inv / "project.godot"
p.write_text(p.read_text(encoding="utf-8").replace('config/name="invade.io"', 'config/name="BLOODCHAOS INVADE"'), encoding="utf-8")
p = inv / "scripts/autoload/telemetry.gd"
s = p.read_text(encoding="utf-8")
s = re.sub(r'const APTABASE_KEY := "[^"]*"', 'const APTABASE_KEY := ""', s)
s = re.sub(r'const SENTRY_DSN := "[^"]*"', 'const SENTRY_DSN := ""', s)
s = re.sub(r'const DONATE_URL := "[^"]*"', 'const DONATE_URL := ""', s)
p.write_text(s, encoding="utf-8")
shutil.rmtree(inv / "addons/sentry", ignore_errors=True)
p = surv / "workbook-2/projects/ch10/project.godot"
p.write_text(p.read_text(encoding="utf-8").replace('config/name="Survivors Workbook"', 'config/name="BLOODCHAOS SURVIVAL WARS"'), encoding="utf-8")
PY
  mkdir -p "$GAMES/invade" "$GAMES/survival" "$LICENSES/invade" "$LICENSES/survival"
  "$GODOT_BIN" --headless --editor --path "$INV" --import --quit
  "$GODOT_BIN" --headless --path "$INV" --export-release "Web" "$GAMES/invade/index.html"
  "$GODOT_BIN" --headless --editor --path "$SURV/workbook-2/projects/ch10" --import --quit
  "$GODOT_BIN" --headless --path "$SURV/workbook-2/projects/ch10" --export-release "Web" "$GAMES/survival/index.html"
  cp "$INV/LICENSE" "$LICENSES/invade/LICENSE-APACHE-2.0.txt"
  cp "$INV/NOTICE" "$LICENSES/invade/NOTICE.txt"
  cp "$INV/assets/legal/notices.txt" "$LICENSES/invade/THIRD-PARTY-NOTICES.txt"
  cp "$SURV/LICENSE" "$LICENSES/survival/LICENSE-MIT.txt"
  cp "$SURV/LICENSE-ART.md" "$LICENSES/survival/LICENSE-ART-CC0.md"
  printf '%s\n' "INVADE $INV_SHA" "SURVIVAL WARS $SURV_SHA" > "$LICENSES/SOURCE-REVISIONS.txt"
fi
if [[ "$STAGE" == "godot3" ]]; then
  echo "Checking Godot 3 binary: $GODOT_BIN"
  GODOT_VERSION="$("$GODOT_BIN" --no-window --version)"
  echo "Godot 3 version: $GODOT_VERSION"
  [[ "$GODOT_VERSION" == 3.6.2* ]] || { echo "Expected Godot 3.6.2, got $GODOT_VERSION" >&2; exit 1; }
  TARGET="$WORK/open-target"
  echo "Cloning pinned Open Target source $TARGET_SHA"
  clone_at "$TARGET_REPO" "$TARGET_SHA" "$TARGET"
  python3 - "$TARGET" <<'PY'
from pathlib import Path
import sys
root = Path(sys.argv[1])
p = root / "project.godot"
p.write_text(p.read_text(encoding="utf-8").replace('config/name="open_target_shooter"', 'config/name="BLOODCHAOS OPEN TARGET"'), encoding="utf-8")
p = root / "src/actor/player/player.gd"
s = p.read_text(encoding="utf-8")
needle = '\t_hud.update_weapon_icon(current_weapon.icon)\n\t_reload_current_weapon()'
replacement = '\t_hud.update_weapon_icon(current_weapon.icon)\n\tif OS.has_touchscreen_ui_hint() or OS.get_name() == "HTML5":\n\t\tvar touch_controls = Control.new()\n\t\ttouch_controls.set_script(load("res://src/ui/touch_controls.gd"))\n\t\t_hud.add_child(touch_controls)\n\t_reload_current_weapon()'
if needle not in s: raise SystemExit("Open Target player initialization patch did not match")
p.write_text(s.replace(needle, replacement, 1), encoding="utf-8")
touch = r'''extends Control
func _ready() -> void:
    set_anchors_and_margins_preset(Control.PRESET_WIDE)
    mouse_filter = Control.MOUSE_FILTER_PASS
    _button("▲", "player_forward", false, 92, -202, 62, 58)
    _button("▼", "player_backward", false, 92, -74, 62, 58)
    _button("◀", "player_left", false, 24, -138, 62, 58)
    _button("▶", "player_right", false, 160, -138, 62, 58)
    _button("FIRE", "player_shoot", true, -104, -154, 88, 70)
    _button("AIM", "player_aim", true, -202, -154, 88, 70)
    _button("JUMP", "player_jump", true, -104, -76, 88, 58)
    _button("RELOAD", "player_reload", true, -202, -76, 88, 58)
    _button("RUN", "player_run", true, -104, -12, 88, 46)
    _button("WEAPON", "player_next_weapon", true, -202, -12, 88, 46)
func _button(label: String, action: String, right: bool, left: float, top: float, width: float, height: float) -> void:
    var button = Button.new()
    button.text = label
    button.focus_mode = Control.FOCUS_NONE
    button.mouse_filter = Control.MOUSE_FILTER_STOP
    button.anchor_left = 1.0 if right else 0.0
    button.anchor_right = 1.0 if right else 0.0
    button.anchor_top = 1.0
    button.anchor_bottom = 1.0
    button.margin_left = left
    button.margin_top = top
    button.margin_right = left + width
    button.margin_bottom = top + height
    button.add_color_override("font_color", Color(0.96, 0.91, 0.79, 1.0))
    button.add_color_override("font_color_hover", Color(1.0, 0.82, 0.43, 1.0))
    var normal = StyleBoxFlat.new()
    normal.bg_color = Color(0.025, 0.07, 0.13, 0.78)
    normal.border_color = Color(0.78, 0.62, 0.30, 0.9)
    normal.set_border_width_all(1)
    normal.set_corner_radius_all(10)
    button.add_stylebox_override("normal", normal)
    var pressed = StyleBoxFlat.new()
    pressed.bg_color = Color(0.36, 0.25, 0.10, 0.9)
    pressed.border_color = Color(1.0, 0.82, 0.43, 1.0)
    pressed.set_border_width_all(2)
    pressed.set_corner_radius_all(10)
    button.add_stylebox_override("pressed", pressed)
    button.connect("button_down", self, "_press", [action])
    button.connect("button_up", self, "_release", [action])
    add_child(button)
func _press(action: String) -> void:
    var event = InputEventAction.new()
    event.action = action
    event.pressed = true
    Input.parse_input_event(event)
func _release(action: String) -> void:
    var event = InputEventAction.new()
    event.action = action
    event.pressed = false
    Input.parse_input_event(event)
func _notification(what: int) -> void:
    if what == NOTIFICATION_PAUSED:
        for action in ["player_forward", "player_backward", "player_left", "player_right", "player_shoot", "player_aim", "player_jump", "player_roll", "player_run", "player_reload", "player_next_weapon"]:
            Input.action_release(action)
'''
(root / "src/ui/touch_controls.gd").write_text(touch, encoding="utf-8")
for name in ["follow_player.gd", "follow_player_aiming.gd"]:
    p = root / "src/camera_systems/level_camera/state_machine/states" / name
    s = p.read_text(encoding="utf-8")
    old = 'if event is InputEventMouseMotion && Input.get_mouse_mode() == Input.MOUSE_MODE_CAPTURED:\n\t\t_handle_input_mouse_motion(event)'
    new = 'if event is InputEventMouseMotion && Input.get_mouse_mode() == Input.MOUSE_MODE_CAPTURED:\n\t\t_handle_input_mouse_motion(event.relative)\n\telif event is InputEventScreenDrag:\n\t\t_handle_input_mouse_motion(event.relative)'
    if old not in s: raise SystemExit("Open Target camera input patch did not match " + name)
    s = s.replace(old, new, 1)
    s = s.replace('func _handle_input_mouse_motion(event: InputEventMouseMotion) -> void:\n\tvar last_mouse_motion := event.relative * 0.004 * UserPreferences.mouse_sensitivity',
                  'func _handle_input_mouse_motion(relative: Vector2) -> void:\n\tvar last_mouse_motion := relative * 0.004 * UserPreferences.mouse_sensitivity')
    p.write_text(s, encoding="utf-8")
p = root / "src/camera_systems/level_camera/level_cam_sys.gd"
s = p.read_text(encoding="utf-8")
s = s.replace('if not Engine.editor_hint:\n\t\tInput.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)\n\t\tanchor_y_rotation_target = anchor_y.rotation',
              'if not Engine.editor_hint:\n\t\tif not OS.has_touchscreen_ui_hint():\n\t\t\tInput.set_mouse_mode(Input.MOUSE_MODE_CAPTURED)\n\t\tanchor_y_rotation_target = anchor_y.rotation')
p.write_text(s, encoding="utf-8")
PY
  cat > "$TARGET/export_presets.cfg" <<'PRESET'
[preset.0]

name="HTML5"
platform="HTML5"
runnable=true
custom_features=""
export_filter="all_resources"
include_filter=""
exclude_filter=""
export_path="builds/web/index.html"
script_export_mode=1

[preset.0.options]

vram_texture_compression/for_desktop=true
vram_texture_compression/for_mobile=false
html/custom_html_shell=""
html/head_include=""
html/canvas_resize_policy=2
html/experimental_virtual_keyboard=false
progressive_web_app/enabled=false
PRESET
  mkdir -p "$GAMES/open-target" "$LICENSES/open-target/assets"
  "$GODOT_BIN" --no-window --editor --path "$TARGET" --import --quit
  echo "Exporting Open Target HTML5 build"
  "$GODOT_BIN" --no-window --path "$TARGET" --export "HTML5" "$GAMES/open-target/index.html"
  cp "$TARGET/LICENSE" "$LICENSES/open-target/LICENSE-MIT.txt"
  : > "$LICENSES/open-target/ASSET-LICENSES.txt"
  find "$TARGET/raw_assets" -type f -name "LICENSE.txt" -print0 | while IFS= read -r -d '' license; do
    relative="${license#"$TARGET/raw_assets/"}"
    destination="$LICENSES/open-target/assets/$relative"
    mkdir -p "$(dirname "$destination")"
    cp "$license" "$destination"
    printf '\n--- %s ---\n' "$relative" >> "$LICENSES/open-target/ASSET-LICENSES.txt"
    cat "$license" >> "$LICENSES/open-target/ASSET-LICENSES.txt"
  done
  printf '%s\n' "OPEN TARGET $TARGET_SHA" >> "$LICENSES/SOURCE-REVISIONS.txt"
fi
cat > "$LICENSES/README.txt" <<'NOTICE'
BLOODCHAOS ARCADE TRIO — THIRD-PARTY LICENSES

INVADE
- Source code and project: Apache License 2.0.
- Original project copyright and notices are retained in invade/.
- Third-party notices are retained in invade/THIRD-PARTY-NOTICES.txt.
- The original project's Aptabase and Sentry telemetry keys are removed from this build.

SURVIVAL WARS
- Source code: MIT License.
- Art and sound: CC0 1.0.
- Both license texts are included in survival/.

OPEN TARGET
- Godot project code: MIT License.
- Each asset keeps its original license and attribution. All per-folder license files
  are copied into open-target/assets/.
- Some assets require attribution under CC BY 4.0; the included files identify
  the relevant authors and source URLs.

Pinned upstream commit IDs are recorded in SOURCE-REVISIONS.txt.
NOTICE
echo "BLOODCHAOS arcade trio exports built into $GAMES"
