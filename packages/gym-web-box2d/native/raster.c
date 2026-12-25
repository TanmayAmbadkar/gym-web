/* The pygame drawing routines CarRacing's observation is made with, reduced to one 1000 x 800 surface of 0x00RRGGBB pixels.

   Adapted from pygame-ce 2.5.8 (src_c/draw.c, transform.c, simd_transform_sse2.c) and SDL_gfxPrimitives.c by A. Schiffler.
   MODIFIED for gym-web on 2026-12-22: other pixel formats, clipping rectangles and the SIMD instructions are removed.
   This library is free software; you can redistribute it and/or modify it under the terms of the GNU Lesser General Public
   License as published by the Free Software Foundation; either version 2.1 of the License, or (at your option) any later version. */
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#define API(name) __attribute__((export_name(#name)))
enum { W = 1000, H = 800, MAXP = 4096 };
typedef int16_t S16; typedef uint32_t U32; typedef uint8_t U8; typedef uint16_t U16;
static U32 surf[W * H], view[W * H];
static double pts[8 * MAXP]; static U32 colors[MAXP]; static U8 image[96 * 96 * 3], glyphs[16384];
API(pointsAt) double *pointsAt(void) { return pts; }
API(colorsAt) U32 *colorsAt(void) { return colors; }
API(imageAt) U8 *imageAt(void) { return image; }
API(glyphsAt) U8 *glyphsAt(void) { return glyphs; }
API(clear) void clear(void) { memset(surf, 0, sizeof surf); }

/* ---- SDL_gfx: anti-aliased outline and filled polygon ---- */
static void put(S16 x, S16 y, U32 c, U32 a) {
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  U32 *p = &surf[y * W + x], d = *p, R, G, B;
  if (a == 255) { *p = c; return; }
  R = ((d & 0xff0000) + (((((c & 0xff0000) - (d & 0xff0000)) >> 16) * a >> 8) << 16)) & 0xff0000;
  G = ((d & 0xff00) + (((((c & 0xff00) - (d & 0xff00)) >> 8) * a >> 8) << 8)) & 0xff00;
  B = ((d & 0xff) + (((c & 0xff) - (d & 0xff)) * a >> 8)) & 0xff;
  *p = R | G | B;
}
static void hline(S16 x1, S16 x2, S16 y, U32 c) {
  if (x1 > x2) { S16 t = x1; x1 = x2; x2 = t; }
  if (x2 < 0 || x1 > W - 1 || y < 0 || y > H - 1) return;
  if (x1 < 0) x1 = 0; if (x2 > W - 1) x2 = W - 1;
  for (U32 *p = &surf[y * W + x1], *e = &surf[y * W + x2]; p <= e; p++) *p = c;
}
static void vline(S16 x, S16 y1, S16 y2, U32 c) {
  if (y1 > y2) { S16 t = y1; y1 = y2; y2 = t; }
  if (x < 0 || x > W - 1 || y2 < 0 || y1 > H - 1) return;
  if (y1 < 0) y1 = 0; if (y2 > H - 1) y2 = H - 1;
  for (int y = y1; y <= y2; y++) surf[y * W + x] = c;
}
static int code(S16 x, S16 y) { int c = 0; if (x < 0) c |= 1; else if (x > W - 1) c |= 2; if (y < 0) c |= 8; else if (y > H - 1) c |= 4; return c; }
static int clipLine(S16 *x1, S16 *y1, S16 *x2, S16 *y2) {
  for (;;) {
    int a = code(*x1, *y1), b = code(*x2, *y2); float m;
    if (!(a | b)) return 1;
    if (a & b) return 0;
    if (!a) { S16 t = *x2; *x2 = *x1; *x1 = t; t = *y2; *y2 = *y1; *y1 = t; t = b; b = a; a = t; }
    m = *x2 != *x1 ? (float)(*y2 - *y1) / (float)(*x2 - *x1) : 1.0f;
    if (a & 1) { *y1 += (S16)((0 - *x1) * m); *x1 = 0; }
    else if (a & 2) { *y1 += (S16)((W - 1 - *x1) * m); *x1 = W - 1; }
    else if (a & 4) { if (*x2 != *x1) *x1 += (S16)((H - 1 - *y1) / m); *y1 = H - 1; }
    else if (a & 8) { if (*x2 != *x1) *x1 += (S16)((0 - *y1) / m); *y1 = 0; }
  }
}
static void aaline(S16 x1, S16 y1, S16 x2, S16 y2, U32 c) {       /* without its last pixel */
  if (!clipLine(&x1, &y1, &x2, &y2)) return;
  int xx0 = x1, yy0 = y1, xx1 = x2, yy1 = y2, t;
  if (yy0 > yy1) { t = yy0; yy0 = yy1; yy1 = t; t = xx0; xx0 = xx1; xx1 = t; }
  int dx = xx1 - xx0, dy = yy1 - yy0, xdir = 1;
  if (dx == 0) { if (dy > 0) vline(x1, yy0, yy0 + dy, c); else put(x1, y1, c, 255); return; }
  if (dy == 0) { hline(xx0, xx0 + dx, y1, c); return; }
  if (dx < 0) { xdir = -1; dx = -dx; }
  U32 acc = 0, adj, was, w;
  put(x1, y1, c, 255);
  if (dy > dx) {
    adj = (U32)((dx << 16) / dy) << 16; int xn = xx0 + xdir;
    while (--dy) { was = acc; acc += adj; if (acc <= was) { xx0 = xn; xn += xdir; } yy0++; w = acc >> 24; put(xx0, yy0, c, 255 * (255 - w) >> 8); put(xn, yy0, c, 255 * w >> 8); }
  } else {
    adj = (U32)((dy << 16) / dx) << 16; int yn = yy0 + 1;
    while (--dx) { was = acc; acc += adj; if (acc <= was) { yy0 = yn; yn++; } xx0 += xdir; w = acc >> 24; put(xx0, yy0, c, 255 * (255 - w) >> 8); put(xx0, yn, c, 255 * w >> 8); }
  }
}
static int cmp(const void *a, const void *b) { return *(const int *)a - *(const int *)b; }
static void filled(const S16 *vx, const S16 *vy, int n, U32 c) {
  int lo = vy[0], hi = vy[0], xs[16];
  for (int i = 1; i < n; i++) { if (vy[i] < lo) lo = vy[i]; else if (vy[i] > hi) hi = vy[i]; }
  for (int y = lo; y <= hi; y++) {
    int k = 0;
    if (y < 0 || y >= H) continue;                                 /* nothing would be drawn */
    for (int i = 0; i < n; i++) {
      int a = i ? i - 1 : n - 1, b = i, y1 = vy[a], y2 = vy[b], x1, x2;
      if (y1 < y2) { x1 = vx[a]; x2 = vx[b]; } else if (y1 > y2) { y2 = vy[a]; y1 = vy[b]; x2 = vx[a]; x1 = vx[b]; } else continue;
      if ((y >= y1 && y < y2) || (y == hi && y > y1 && y <= y2)) xs[k++] = (int)((U32)((65536 * (y - y1)) / (y2 - y1)) * (U32)(x2 - x1) + (U32)(65536 * x1));
    }
    qsort(xs, k, sizeof(int), cmp);
    for (int i = 0; i < k; i += 2) { int a = xs[i] + 1, b = xs[i + 1] - 1; hline((a >> 16) + ((a & 32768) >> 15), (b >> 16) + ((b & 32768) >> 15), y, c); }
  }
}
/* CarRacing._draw_colored_polygon for n quadrilaterals: rotate, zoom, move, skip if far off-screen */
API(quads) void quads(int n, double s, double c, double zoom, double tx, double ty, double margin) {
  for (int k = 0; k < n; k++) {
    S16 vx[4], vy[4]; int near = margin < 0;
    for (int i = 0; i < 4; i++) {
      double px = pts[8 * k + 2 * i], py = pts[8 * k + 2 * i + 1], x = (c * px - s * py) * zoom + tx, y = (s * px + c * py) * zoom + ty;
      near |= -margin <= x && x <= W + margin && -margin <= y && y <= H + margin;
      vx[i] = (S16)(int)x; vy[i] = (S16)(int)y;
    }
    if (!near) continue;
    for (int i = 0; i < 4; i++) aaline(vx[i], vy[i], vx[(i + 1) & 3], vy[(i + 1) & 3], colors[k]);
    filled(vx, vy, 4, colors[k]);
  }
}

/* ---- pygame.draw.polygon, width 0 ---- */
static void span(U32 c, int x1, int y, int x2) {
  if (y < 0 || y >= H) return;
  if (x2 < x1) { int t = x1; x1 = x2; x2 = t; }
  if (x1 < 0) x1 = 0; if (x2 > W - 1) x2 = W - 1;
  for (int x = x1; x <= x2; x++) surf[y * W + x] = c;
}
API(polygon) void polygon(int n, U32 color, double s, double c, double zoom, double tx, double ty) {
  int px[16], py[16], xs[16];
  for (int i = 0; i < n; i++) { double x = pts[2 * i], y = pts[2 * i + 1]; px[i] = (int)((c * x - s * y) * zoom + tx); py[i] = (int)((s * x + c * y) * zoom + ty); }
  int lo = py[0], hi = py[0];
  for (int i = 1; i < n; i++) { if (py[i] < lo) lo = py[i]; if (py[i] > hi) hi = py[i]; }
  if (lo == hi) { int a = px[0], b = px[0]; for (int i = 1; i < n; i++) { if (px[i] < a) a = px[i]; if (px[i] > b) b = px[i]; } span(color, a, lo, b); return; }
  for (int y = lo; y <= hi; y++) {
    int k = 0;
    for (int i = 0; i < n; i++) {
      int p = i ? i - 1 : n - 1, y1 = py[p], y2 = py[i], x1, x2;
      if (y1 < y2) { x1 = px[p]; x2 = px[i]; } else if (y1 > y2) { y2 = py[p]; y1 = py[i]; x2 = px[p]; x1 = px[i]; } else continue;
      if ((y >= y1 && y < y2) || (y == hi && y2 == hi)) {
        float f = (y - y1) * (x2 - x1) / (float)(y2 - y1);
        f = k % 2 == 0 ? (float)floor(f) : (float)ceil(f);
        xs[k++] = (int)f + x1;
      }
    }
    qsort(xs, k, sizeof(int), cmp);
    for (int i = 0; i < k; i += 2) span(color, xs[i], y, xs[i + 1]);
  }
  for (int i = 0; i < n; i++) { int p = i ? i - 1 : n - 1, y = py[i]; if (lo < y && py[p] == y && y < hi) span(color, px[i], y, px[p]); }
}

API(flip) void flip(void) { for (int y = 0; y < H / 2; y++) for (int x = 0; x < W; x++) { U32 *a = &surf[y * W + x], *b = &surf[(H - 1 - y) * W + x], t = *a; *a = *b; *b = t; } }
/* white on black text, one glyph at a time from its grey levels, columns first */
API(box) void box(int x, int y, int w, int h) { for (int j = 0; j < h; j++) span(0, x, y + j, x + w - 1); }
API(glyph) void glyph(int at, int x, int y, int w, int h, int maxw) {
  for (int i = 0; i < w && i < maxw; i++) for (int j = 0; j < h; j++) { U32 v = glyphs[at + i * h + j], *p = &surf[(y + j) * W + x + i]; if (v > (*p & 255)) *p = v * 0x010101; }
}

/* ---- pygame.transform.smoothscale to 96 x 96, with the rounding of its SSE2 version ---- */
API(shrink) void shrink(void) {
  static U8 mid[H][96][3];
  int space = 0x4000 * W / 96, recip = (U16)(0x40000000 / space);
  for (int y = 0; y < H; y++) {
    U16 acc[3] = {0, 0, 0}; int left = space, o = 0;
    for (int x = 0; x < W; x++) {
      U32 p = surf[y * W + x]; int v[3] = {p >> 16 & 255, p >> 8 & 255, p & 255};
      if (left > 0x4000) { for (int k = 0; k < 3; k++) acc[k] += v[k]; left -= 0x4000; }
      else {
        int rest = 0x4000 - left;
        for (int k = 0; k < 3; k++) { U16 d = ((U32)(v[k] << 2) * left >> 16) + acc[k]; U32 r = (U32)d * recip >> 16; acc[k] = (U32)(v[k] << 2) * rest >> 16; if (o < 96) mid[y][o][k] = r > 255 ? 255 : r; }
        o++; left = space - rest;
      }
    }
  }
  static U16 line[96 * 3]; memset(line, 0, sizeof line);
  space = 0x4000 * H / 96; recip = (U16)(0x40000000 / space); int left = space, o = 0;
  for (int y = 0; y < H; y++) {
    U8 *v = mid[y][0];
    if (left > 0x4000) { for (int i = 0; i < 288; i++) line[i] += v[i]; left -= 0x4000; }
    else {
      int rest = 0x4000 - left;
      for (int i = 0; i < 288; i++) { U16 d = ((U32)(v[i] << 2) * left >> 16) + line[i]; U32 r = (U32)d * recip >> 16; line[i] = (U32)(v[i] << 2) * rest >> 16; if (o < 96) image[o * 288 + i] = r > 255 ? 255 : r; }
      o++; left = space - rest;
    }
  }
}
/* The whole surface as RGBA, for showing on a canvas */
API(rgba) U32 *rgba(void) { for (int i = 0; i < W * H; i++) { U32 p = surf[i]; view[i] = 0xff000000 | (p & 255) << 16 | (p & 0xff00) | p >> 16; } return view; }
