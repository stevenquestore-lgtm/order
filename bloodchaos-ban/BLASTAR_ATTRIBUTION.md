# BLOOD SPACE — upstream attribution

BLOOD SPACE integrates and adapts the Android game **Blastar Reborn** by Dylan O'Rear Burton:
https://github.com/dyoburon/blastar

- Upstream commit: `5b5ccecc450199ccf871f666fb614bf6d37299c2`
- Upstream license: MIT (full text is packaged at `app/src/main/assets/www/licenses/blastar-MIT.txt`)
- The upstream Java source is isolated under `com.bloodchaos.ban.blastar`.
- Game art is fetched at build time from the pinned upstream commit and checked against the Git blob SHA-1 and expected byte length before packaging.
- The upstream game music is not redistributed. The game uses the host application's audio environment.
- Native gameplay is launched as a separate non-exported Activity; game completion is returned to the WebView, where the existing authenticated BCoin arcade session is finished through the existing server RPC.

The original MIT copyright and permission notice must remain with all distributed copies or substantial portions of the upstream software.
