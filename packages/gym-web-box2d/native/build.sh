#!/bin/sh
# Rebuilds src/box2d.wasm and src/raster.wasm. Needs clang and lld 15 or later, nothing else.
set -e; cd "$(dirname "$0")"; mkdir -p out
F="--target=wasm32 -O2 -ffp-contract=off -nostdlib -Iinclude -I. -mbulk-memory -fvisibility=hidden"
CC=${CC:-clang}; CXX=${CXX:-clang++}
$CC $F -fno-builtin-memcpy -fno-builtin-memset -c libc.c -o out/libc.o; $CC $F -c sincosf.c -o out/sincosf.o
O=""; for f in $(find Box2D -name '*.cpp' | sort) glue.cpp; do o=out/$(echo $f | tr / _).o; $CXX $F -std=c++14 -nostdinc++ -fno-exceptions -fno-rtti -fno-threadsafe-statics -w -c $f -o $o; O="$O $o"; done
wasm-ld --no-entry --gc-sections -z stack-size=262144 --strip-all -o ../src/box2d.wasm out/libc.o out/sincosf.o $O
[ -f raster.c ] && { $CC $F -w -c raster.c -o out/raster.o; wasm-ld --no-entry --gc-sections -z stack-size=65536 --strip-all -o ../src/raster.wasm out/libc.o out/raster.o; }
rm -rf out; ls -l ../src/*.wasm
