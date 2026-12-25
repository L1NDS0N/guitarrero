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

// Menu em árvore (tree.c): legendas e caminho de shared/menus.json
typedef struct { const char *name, *help; int8_t opens; } MenuItem;   // opens: a tela que ele abre, ou -1
#include "menus_gen.h"
extern const MenuItem menu_item[MN_COUNT];
int  menu_tree(void);                  // percorre os submenus e devolve o item que pede outra tela
const char *setting_value(int item);   // valor de um ajuste; 0 = o item não é um ajuste
void setting_change(int item, int dir);
void settings_store(void);             // grava no cartão, se algo mudou (main.c)

// Peças do menu: folha dos itens à esquerda, legenda à direita
#define MENU_Y   101
#define MENU_RED RGB(170, 110, 90)
#define MENU_DIM RGB(120, 104, 84)
void menu_logo(void);
void menu_purse(int x, int y);
void menu_bar(int y, int x0, int w);
void menu_line(int on, int y, const char *s, const char *value, int maxw);
void menu_title(const char *s);
void menu_legend(const char *help, const char *now);
void menu_help(const char *s);

// Escolha da música (menu.c): devolvem 0 quando a pessoa volta
int  song_select(int mode, int *sel);
int  career_select(int career, int *sel);              // *sel == nsongs: duelo final
int  song_setup(int sel, int career, Setup *su);       // tela da música: 1 = tocar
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
