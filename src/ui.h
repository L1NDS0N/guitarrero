#pragma once
#include "game.h"

#define MAX_SONGS 98

extern const SongsHeader *songs_head;
extern SongEntry *songs;
extern int nsongs;
extern int frames_since;       // vblanks na tela atual

void screen_begin(const char *name);
void idle_frame(void);
int  auto_done(uint32_t mask); // botão, ou tempo esgotado no AUTOPLAY

// Menus (menu.c): devolvem 0 quando a pessoa volta
enum { MI_SOLO, MI_DUPLA, MI_QUICK, MI_COOP, MI_BATTLE, MI_SHOP, MI_COUNT };
int  main_menu(int *sel);
int  song_select(int mode, int *sel, Setup *su);
int  career_select(int career, int *sel, Setup *su);   // *sel == nsongs: duelo final
void shop(void);

// Regras da carreira
int  career_nights(void);
int  career_boss_open(int career);
int  career_song_open(int career, int s);
int  career_is_encore(int s);
uint8_t *song_stars(int s, int career);

// Fim de partida (result.c)
int  game_over(const Outcome *o);      // 1 = tentar de novo
void results(const SongEntry *s, const Setup *su, const Outcome *o, int contos);
void notice(const char *title, const char *line);
