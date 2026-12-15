// SPDX-License-Identifier: GPL-2.0-or-later
// Build an isolated, single-file DoomGeneric worker core. The vendor tarball
// stays untouched. This is the complete list of changes to the upstream port.
import { mkdtempSync, readFileSync, writeFileSync, rmSync, copyFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const path = name => fileURLToPath(new URL(name, import.meta.url));
export function compile() {
  const temp = mkdtempSync(join(tmpdir(), 'console-core-'));
  const cwd = join(temp, 'doomgeneric');
  const read = name => readFileSync(join(cwd, name), 'utf8');
  function edit(name, pattern, replacement) {
    const before = read(name);
    if (!pattern.test(before)) throw new Error('DoomGeneric source changed in ' + name);
    writeFileSync(join(cwd, name), before.replace(pattern, replacement));
  }
  try {
    execFileSync('tar', ['-xzf', path('doomgeneric.tar.gz'), '-C', temp]);
    copyFileSync(path('bridge.c'), join(cwd, 'bridge.c'));
    edit('d_main.c', /if \(gamestate != wipegamestate\)/, 'if (0) /* host handles transitions */');
    edit('g_game.c', /void\s+G_DoCompleted\s*\(void\)\s*\{/, '$&\n    extern int host_complete(void);\n    if (host_complete()) { gameaction = ga_nothing; return; }');
    edit('s_sound.c', /void S_StartSound\(void \*origin_p, int sfx_id\)\s*\{/, '$&\n    extern void host_cue(int);\n    host_cue(sfx_id);\n    return;');
    edit('s_sound.c', /void S_ChangeMusic\(int musicnum, int looping\)\s*\{/, '$&\n    extern void host_music(int);\n    host_music(musicnum);\n    return;');
    edit('p_switch.c', /if \(alphSwitchList\[i\]\.episode <= episode\)/,
      'if (alphSwitchList[i].episode <= episode && R_CheckTextureNumForName(alphSwitchList[i].name1) >= 0 && R_CheckTextureNumForName(alphSwitchList[i].name2) >= 0)');
    const files = read('Makefile').match(/^SRC_DOOM = (.+)$/m)[1].trim().split(/\s+/)
      .filter(f => f !== 'doomgeneric_xlib.o').map(f => f.replace(/\.o$/, '.c'));
    execFileSync('emcc', [...files, 'bridge.c',
      '-O2', '-I.', '-D_DEFAULT_SOURCE', '-DDOOMGENERIC_RESX=320', '-DDOOMGENERIC_RESY=200',
      '-Wno-unused-command-line-argument', '-Wno-deprecated-non-prototype',
      '-Wno-incompatible-function-pointer-types', '-Wno-pointer-sign',
      '-sMODULARIZE=1', '-sEXPORT_NAME=createDoomCore', '-sENVIRONMENT=worker,node',
      '-sSINGLE_FILE=1', '-sWASM_ASYNC_COMPILATION=0', '-sALLOW_MEMORY_GROWTH=1',
      '-sSTACK_SIZE=1MB', '-sMAXIMUM_MEMORY=192MB', '-sEXPORTED_RUNTIME_METHODS=FS,HEAPU8',
      '-sFORCE_FILESYSTEM=1', '-sEXIT_RUNTIME=0', '--no-entry', '-o', 'core.js'],
    { cwd, stdio: 'inherit' });
    return read('core.js');
  } finally { rmSync(temp, { recursive: true, force: true }); }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(process.argv[2] || 'core.cjs', compile());
}
