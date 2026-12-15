// DoomBrowserConsole · Web Worker platform for DoomGeneric
// SPDX-License-Identifier: GPL-2.0-or-later
#include <emscripten.h>
#include "doomgeneric.h"
#include "doomstat.h"
#include "info.h"
#include "d_loop.h"
#include "sounds.h"
#include "m_menu.h"
#include "r_state.h"
#include "doomdata.h"
#include "m_bbox.h"
#include <stdio.h>

static uint32_t clock_ms = 1000;
static uint16_t keys[128];
static unsigned head, tail;
static int relay, cleared, cues;
static uint32_t rgba[320 * 200];
extern int showMessages;

void DG_Init(void) {}
void DG_SetWindowTitle(const char *title) { (void) title; }
void DG_SleepMs(uint32_t duration) { clock_ms += duration; }
uint32_t DG_GetTicksMs(void) { return clock_ms; }
void DG_DrawFrame(void) {}

EMSCRIPTEN_KEEPALIVE void host_key(int code, int down) {
    unsigned next = (tail + 1) % 128;
    if (next != head) {
        keys[tail] = (code & 255) | ((down != 0) << 8);
        tail = next;
    }
}

int DG_GetKey(int *pressed, unsigned char *key) {
    if (head == tail) return 0;
    *pressed = keys[head] >> 8;
    *key = keys[head] & 255;
    head = (head + 1) % 128;
    return 1;
}

// The original level transition and menu code still handles locally loaded IWADs.
int host_complete(void) { return cleared = relay; }

EM_JS(void, queue_sample, (const char *name), {
    const samples = Module.samples || (Module.samples = []);
    if (samples.length < 24) samples.push(UTF8ToString(name));
});
EM_JS(void, select_song, (const char *name), {
    Module.song = UTF8ToString(name);
});

void host_music(int id) {
    if (!relay && id > 0 && id < NUMMUSIC && S_music[id].name)
        select_song(S_music[id].name);
}

void host_cue(int id) {
    if (!relay) {
        if (id > 0 && id < NUMSFX) {
            sfxinfo_t *sound = &S_sfx[id];
            queue_sample(sound->link ? sound->link->name : sound->name);
        }
        return;
    }
    switch (id) {
        case sfx_pistol: cues |= 1; break;
        case sfx_firsht: cues |= 2; break;
        case sfx_firxpl: case sfx_barexp: cues |= 4; break;
        case sfx_doropn: case sfx_dorcls: cues |= 8; break;
        case sfx_itemup: case sfx_swtchn: cues |= 16; break;
        case sfx_plpain: case sfx_oof: cues |= 32; break;
        case sfx_bgdth1: case sfx_bgdth2: cues |= 64; break;
        default: break;
    }
}

EMSCRIPTEN_KEEPALIVE void host_init(int builtin, int episodic, int deck, int episode) {
    static char level[4], mission[4];
    static char *args[] = {
        "console", "-nosound", "-nomouse", "-nogui", "-config", "/console.cfg",
        "-iwad", "/doom2.wad", "-skill", "2", "-warp", level, mission, NULL
    };
    relay = builtin;
    singletics = true;
    if (relay) {
        screenblocks = 11;
        showMessages = 0;
        // Brief encounters suit the lower refresh rate of the Console.
        mobjinfo[MT_TROOP].spawnhealth = 25;
        args[9] = "1";
    }
    if (episodic) args[7] = "/doom.wad";
    snprintf(level, sizeof(level), "%d", episodic ? (episode > 0 ? episode : 1) : deck);
    snprintf(mission, sizeof(mission), "%d", deck);
    doomgeneric_Create(episodic ? 13 : 12, args);
}

// Only send the nearby walls already revealed by the engine's automap.
// Each line has two pairs of map coordinates and a material index.
EMSCRIPTEN_KEEPALIVE int16_t *host_radar(void) {
    static int16_t data[1 + 5 * 2048];
    mobj_t *actor = players[consoleplayer].mo;
    int count = 0;
    data[0] = 0;
    if (relay || gamestate != GS_LEVEL || !actor) return data;
    for (int i = 0; i < numlines && count < 2048; ++i) {
        line_t *line = &lines[i];
        if (!(line->flags & ML_MAPPED) || (line->flags & ML_DONTDRAW)) continue;
        if (line->bbox[BOXRIGHT] < actor->x - 1024 * FRACUNIT ||
            line->bbox[BOXLEFT] > actor->x + 1024 * FRACUNIT ||
            line->bbox[BOXTOP] < actor->y - 512 * FRACUNIT ||
            line->bbox[BOXBOTTOM] > actor->y + 512 * FRACUNIT) continue;
        int ink;
        if (!line->backsector || (line->flags & ML_SECRET)) ink = 0;
        else if (line->special) ink = 1;
        else if (line->backsector->floorheight != line->frontsector->floorheight ||
                 line->backsector->ceilingheight != line->frontsector->ceilingheight) ink = 2;
        else continue;
        int16_t *entry = data + 1 + 5 * count++;
        entry[0] = line->v1->x >> FRACBITS;
        entry[1] = line->v1->y >> FRACBITS;
        entry[2] = line->v2->x >> FRACBITS;
        entry[3] = line->v2->y >> FRACBITS;
        entry[4] = ink;
    }
    data[0] = count;
    return data;
}

EMSCRIPTEN_KEEPALIVE void host_tick(void) {
    if (cleared) return;
    clock_ms += 29;
    doomgeneric_Tick();
}

EMSCRIPTEN_KEEPALIVE uint32_t *host_frame(void) {
    for (int i = 0; i < 320 * 200; i++) {
        uint32_t px = DG_ScreenBuffer[i];
        rgba[i] = 0xff000000u | ((px >> 16) & 255) | (px & 0xff00) | ((px & 255) << 16);
    }
    return rgba;
}

EMSCRIPTEN_KEEPALIVE int host_stat(int field) {
    player_t *p = &players[consoleplayer];
    switch (field) {
        case 0: return p->health;
        case 1: return p->ammo[0];
        case 2: return p->cards[0];
        case 3: return p->killcount;
        case 4: return cleared;
        case 5: return p->mo ? p->mo->x >> 16 : 0;
        case 6: return p->mo ? p->mo->y >> 16 : 0;
        case 7: return p->mo ? p->mo->angle >> 16 : 0;
        case 8: { int bits = cues; cues = 0; return bits; }
        case 9: return gamemap;
        case 10: return automapactive;
        case 11: return gameepisode;
        case 12: return gamestate == GS_LEVEL;
        default: return 0;
    }
}
