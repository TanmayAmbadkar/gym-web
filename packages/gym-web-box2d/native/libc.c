/* The few C library calls Box2D and the drawing code need. MIT, part of gym-web. */
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
extern unsigned char __heap_base;
static uintptr_t top;
static void *bins[32];
void *malloc(size_t n) {                          /* power-of-two blocks with an 8-byte header holding the size class */
  int k = 5; while (((size_t)1 << k) < n + 8) k++;
  if (bins[k]) { void *p = bins[k]; bins[k] = *(void **)p; return p; }
  if (!top) top = ((uintptr_t)&__heap_base + 15) & ~(uintptr_t)15;
  uintptr_t b = top; top += (size_t)1 << k;
  size_t have = __builtin_wasm_memory_size(0) << 16;
  if (top > have && __builtin_wasm_memory_grow(0, ((top - have) >> 16) + 16) == (size_t)-1) __builtin_trap();
  *(int *)b = k; return (void *)(b + 8);
}
void free(void *p) { if (!p) return; int k = *(int *)((uintptr_t)p - 8); *(void **)p = bins[k]; bins[k] = p; }
void *calloc(size_t a, size_t b) { void *p = malloc(a * b); memset(p, 0, a * b); return p; }
void *memcpy(void *d, const void *s, size_t n) { __builtin_memcpy(d, s, n); return d; }
void *memmove(void *d, const void *s, size_t n) { __builtin_memmove(d, s, n); return d; }
void *memset(void *d, int c, size_t n) { __builtin_memset(d, c, n); return d; }
void qsort(void *v, size_t n, size_t w, int (*f)(const void *, const void *)) {   /* ints only, short lists */
  int *a = v; (void)w;
  for (size_t i = 1; i < n; i++) { int t = a[i]; size_t j = i; for (; j && f(&a[j - 1], &t) > 0; j--) a[j] = a[j - 1]; a[j] = t; }
}
int __cxa_atexit(void (*f)(void *), void *a, void *d) { (void)f; (void)a; (void)d; return 0; }
void __cxa_pure_virtual(void) { __builtin_trap(); }
