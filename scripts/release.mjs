import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream, existsSync, globSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { load } from 'js-yaml'

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const { owner, repo } = pkg.build.publish
const target = owner + '/' + repo
const source = new URL(pkg.repository.url).pathname.slice(1).replace(/\.git$/, '')
const tag = 'v' + pkg.version
const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim()
const mode = process.argv[2]
const local = /^\d+$/.test(mode)
assert(local || ['--check', '--draft', '--validate'].includes(mode), 'Indica el número de ejecución de GitHub Actions.')
const dir = local ? mkdtempSync(join(tmpdir(), 'umbria-release-')) : 'release'
const manifests = { win32: 'latest.yml', darwin: 'latest-mac.yml', linux: 'latest-linux.yml' }
const read = file => load(readFileSync(join(dir, file), 'utf8'))
const required = { win32: ['.exe'], darwin: ['-x64.zip', '-arm64.zip', '-x64.dmg', '-arm64.dmg'], linux: ['.AppImage', '.deb'] }
async function verify(platform) {
  const name = manifests[platform], manifest = read(name), assets = [name]
  assert.equal(manifest.version, pkg.version, name)
  for (const { url, size, sha512 } of manifest.files) {
    assert(/^umbria-desktop-[a-zA-Z0-9._-]+\.(?:AppImage|deb|exe|dmg|zip)$/.test(url), url)
    const file = join(dir, url), hash = createHash('sha512')
    assert.equal(statSync(file).size, size, url)
    for await (const chunk of createReadStream(file)) hash.update(chunk)
    assert.equal(hash.digest('base64'), sha512, url)
    assets.push(url)
    if (existsSync(file + '.blockmap')) assets.push(url + '.blockmap')
  }
  for (const suffix of required[platform]) assert(assets.some(file => file.endsWith(suffix)), 'Falta ' + suffix)
  console.log('Verificado', name, assets.length - 1, 'archivos')
  return assets
}
try {
  if (local) {
    const run = JSON.parse(gh('api', 'repos/' + source + '/actions/runs/' + mode))
    assert.equal(run.conclusion, 'success')
    assert.equal(run.path, '.github/workflows/build.yml')
    assert.equal(run.head_sha, execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim())
    for (const os of ['ubuntu', 'windows', 'macos']) {
      gh('run', 'download', mode, '-R', source, '--name', 'umbria-' + os + '-latest', '--dir', dir)
    }
  }
  if (mode === '--check') {
    const channels = globSync('**/app-update.yml', { cwd: dir })
    assert(channels.length >= (process.platform === 'darwin' ? 2 : 1), 'Falta el canal integrado')
    for (const file of channels) {
      const feed = read(file)
      assert.equal(feed.provider, 'github')
      assert.equal(feed.owner + '/' + feed.repo, target)
      assert(!feed.private && !feed.token)
    }
    await verify(process.platform)
  } else {
    const files = (await Promise.all(Object.keys(manifests).map(verify))).flat()
    if (mode !== '--validate') {
      assert.equal(target, 'RicardoHS/umbria-desktop-releases')
      const notes = 'En Windows utiliza el instalador .exe. En Linux elige AppImage o .deb. En macOS usa el .dmg arm64 para Apple Silicon o x64 para Intel. Los archivos .yml, .zip y .blockmap se usan en las actualizaciones.'
      console.log(gh('release', 'create', tag, '-R', target, '--draft', '--title', 'Umbría Desktop ' + pkg.version, '--notes', notes, ...files.map(f => join(dir, f))))
    }
  }
} finally {
  if (local) rmSync(dir, { recursive: true, force: true })
}
