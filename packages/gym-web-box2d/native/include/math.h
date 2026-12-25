#pragma once
#ifdef __cplusplus
extern "C" {
#endif
float sinf(float); float cosf(float);
#define INFINITY __builtin_inff()
static inline float sqrtf(float x) { return __builtin_sqrtf(x); }
static inline float floorf(float x) { return __builtin_floorf(x); }
static inline float fabsf(float x) { return __builtin_fabsf(x); }
static inline double floor(double x) { return __builtin_floor(x); }
static inline double ceil(double x) { return __builtin_ceil(x); }
#ifdef __cplusplus
}
#endif
