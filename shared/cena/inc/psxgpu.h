#pragma once
#include <stdint.h>
typedef struct { int16_t vx, vy; } DVECTOR;
typedef struct { int16_t vx, vy, vz, pad; } SVECTOR;
typedef struct { int16_t m[3][3]; int32_t t[3]; } MATRIX;
typedef struct { int16_t x, y, w, h; uint8_t r, g, b; } TILE;
#define setTile(p) ((void) 0)
#define setXY0(p, X, Y) ((p)->x = (X), (p)->y = (Y))
#define setWH(p, W, H) ((p)->w = (W), (p)->h = (H))
#define setRGB0(p, R, G, B) ((p)->r = (R), (p)->g = (G), (p)->b = (B))
int isin(int a), icos(int a);
void gte_SetRotMatrix(const MATRIX *), gte_SetTransMatrix(const MATRIX *), gte_SetGeomOffset(int, int), gte_SetGeomScreen(int);
void gte_ldv0(const SVECTOR *), gte_rtps(void), gte_stsxy(DVECTOR *), gte_stsz(int32_t *);
