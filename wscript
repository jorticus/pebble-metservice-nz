# Pebble plugin build script. Builds a pbw containing the plugin script and config page.
# The plugin script itself is bundled into dist/plugin/index.js by scripts/build-plugin.cjs.

top = '.'
out = 'build'


def options(ctx):
    ctx.load('pebble_sdk')


def configure(ctx):
    ctx.load('pebble_sdk')


def build(ctx):
    ctx.load('pebble_sdk')
    ctx.pbl_bundle(binaries=[])
