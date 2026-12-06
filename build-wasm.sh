#!/bin/bash
source ./load-emsdk.sh
source ./vcpkg-setup.sh

ROOT_DIR=$(pwd)
EM_TOOLCHAIN="$ROOT_DIR/emsdk/upstream/emscripten/cmake/Modules/Platform/Emscripten.cmake"

export PKG_CONFIG_PATH="$ROOT_DIR/vcpkg_installed/wasm32-emscripten/lib/pkgconfig"

# rm -rf web-emscripten-wasm
mkdir -p web-emscripten-wasm
cd web-emscripten-wasm

emcmake cmake .. \
    --log-level=VERBOSE \
    -DEMSCRIPTEN=1 \
    -DCMAKE_TOOLCHAIN_FILE="$ROOT_DIR/libs/vcpkg/scripts/buildsystems/vcpkg.cmake" \
    -DVCPKG_CHAINLOAD_TOOLCHAIN_FILE="$EM_TOOLCHAIN" \
    -DVCPKG_TARGET_TRIPLET=wasm32-emscripten \
    -DCMAKE_C_COMPILER="$ROOT_DIR/emsdk/upstream/emscripten/emcc" \
    -DCMAKE_CXX_COMPILER="$ROOT_DIR/emsdk/upstream/emscripten/em++" \
    -DCMAKE_BUILD_TYPE=Release \
    -DUSE_GME=1 -DUSE_OPENMPT=1 -DUSE_UPNP=0 -DUSE_SDL2_NET=1 -DUSE_PHYSFS=0 -DUSE_ZLIB=1 -DUSE_LIBPNG=1 -DUSE_CURL=0 \
    -DSRB2_CONFIG_HAVE_CURL=OFF \
    -DSRB2_CONFIG_USE_GME=ON \
    -DSRB2_CONFIG_HWRENDER=ON \
    -DCMAKE_RUNTIME_OUTPUT_DIRECTORY="$ROOT_DIR/web-emscripten-wasm/bin" \
    -DCMAKE_EXECUTABLE_SUFFIX=".js" \
    "-DCMAKE_C_FLAGS=-I$ROOT_DIR/libs/gl4es/include -include $ROOT_DIR/libs/gl4es/include/GL/gl.h -DEMSCRIPTEN -DSTATIC_OPENGL -DHAVE_MIXERX -DGL_SHADERS -DHWRENDER -mbulk-memory -sASYNCIFY -s ASSERTIONS=0 -s STACK_OVERFLOW_CHECK=0 -s MALLOC=emmalloc -sDEFAULT_TO_CXX=1 -msimd128 -DMASTERSERVER -DHAVE_SDLNET -std=gnu17 -s USE_SDL=2 -s USE_SDL_MIXER=2 -s USE_SDL_IMAGE=2 -s USE_SDL_TTF=2 -s USE_SDL_NET=2 -s SDL2_MIXER_FORMATS=['ogg','wav'] -flto" \
    "-DCMAKE_CXX_FLAGS=-I$ROOT_DIR/libs/gl4es/include -include $ROOT_DIR/libs/gl4es/include/GL/gl.h -DEMSCRIPTEN -DSTATIC_OPENGL -DHAVE_MIXERX -DGL_SHADERS -DHWRENDER -mbulk-memory -sASYNCIFY -s ASSERTIONS=0 -s STACK_OVERFLOW_CHECK=0 -sDEFAULT_TO_CXX=1 -s MALLOC=emmalloc -O3 -fno-math-errno -fno-trapping-math -msimd128 -s USE_SDL=2 -s USE_SDL_MIXER=2 -s USE_SDL_IMAGE=2 -s USE_SDL_TTF=2 -s USE_SDL_NET=2 -s SDL2_MIXER_FORMATS=['ogg','wav']" \
    "-DCMAKE_EXE_LINKER_FLAGS=-DSTATIC_OPENGL -Wl,--whole-archive $ROOT_DIR/libs/gl4es/lib/libGL.a -Wl,--no-whole-archive -DHAVE_MIXERX -sFULL_ES2=1 -s GL_TESTING=1 -DGL_SHADERS -DHWRENDER -sMIN_WEBGL_VERSION=2 -sMAX_WEBGL_VERSION=2 -mbulk-memory -sASYNCIFY -sDEFAULT_TO_CXX=1 -s ASSERTIONS=0 -s STACK_OVERFLOW_CHECK=0 -s MALLOC=emmalloc -O3 -fno-math-errno -fno-trapping-math -msimd128 -sINITIAL_MEMORY=536870912 -sALLOW_MEMORY_GROWTH=1 -sMAXIMUM_MEMORY=2147483648 -flto -s EMBIND_STD_STRING_IS_UTF8=1 -DEMSCRIPTEN -DHAVE_SDLNET -s ASSERTIONS=2 -s STACK_SIZE=5242880 -s USE_SDL=2 -s USE_SDL_MIXER=2 -s USE_SDL_IMAGE=2 -s USE_SDL_TTF=2 -s USE_SDL_NET=2 -s SDL2_MIXER_FORMATS=['ogg','wav'] -s EXPORTED_FUNCTIONS=['_main','_free','_malloc'] -s EXPORTED_RUNTIME_METHODS=['ccall','cwrap','UTF8ToString','stringToUTF8','lengthBytesUTF8','intArrayFromString','FS','IDBFS','stackAlloc','callMain','wasmMemory','HEAPU8'] -s ENVIRONMENT=web,node -lidbfs.js"

emmake make -j$(nproc)