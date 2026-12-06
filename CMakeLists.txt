cmake_minimum_required(VERSION 3.14 FATAL_ERROR)

if("${CMAKE_CURRENT_BINARY_DIR}" STREQUAL "${CMAKE_CURRENT_SOURCE_DIR}")
    message(FATAL_ERROR "In-source builds are blocked. Please build from a separate directory.")
endif()

# Set up CMAKE path
set(CMAKE_MODULE_PATH ${CMAKE_MODULE_PATH} "${CMAKE_SOURCE_DIR}/cmake/Modules/")

include(CMakeDependentOption)
include(CheckCXXCompilerFlag)

file(STRINGS src/version.h SRB2_VERSION)
string(REGEX MATCH "[0-9]+\\.[0-9.]+" SRB2_VERSION ${SRB2_VERSION})

project(SRB2
    VERSION ${SRB2_VERSION}
    LANGUAGES C CXX)

##### PACKAGE CONFIGURATION #####

set(SRB2_CPACK_GENERATOR "" CACHE STRING "Generator to use for making a package. E.g., ZIP, TGZ, DragNDrop (OSX only). Leave blank for default generator.")

if("${SRB2_CPACK_GENERATOR}" STREQUAL "")
    if("${CMAKE_SYSTEM_NAME}" MATCHES "Windows")
        set(SRB2_CPACK_GENERATOR "ZIP")
    elseif("${CMAKE_SYSTEM_NAME}" MATCHES "Linux")
        set(SRB2_CPACK_GENERATOR "TGZ")
    elseif("${CMAKE_SYSTEM_NAME}" MATCHES "Darwin")
        set(SRB2_CPACK_GENERATOR "TGZ")
    endif()
endif()

set(CPACK_GENERATOR ${SRB2_CPACK_GENERATOR})
set(CPACK_PACKAGE_DESCRIPTION_SUMMARY "Sonic Robo Blast 2" CACHE STRING "Program name for display purposes")
set(CPACK_PACKAGE_VENDOR "Sonic Team Jr." CACHE STRING "Vendor name for display purposes")
set(CPACK_RESOURCE_FILE_LICENSE "${CMAKE_CURRENT_SOURCE_DIR}/LICENSE")
set(CPACK_PACKAGE_VERSION_MAJOR ${SRB2_VERSION_MAJOR})
set(CPACK_PACKAGE_VERSION_MINOR ${SRB2_VERSION_MINOR})
set(CPACK_PACKAGE_VERSION_PATCH ${SRB2_VERSION_PATCH})
set(CPACK_PACKAGE_INSTALL_DIRECTORY "CMake ${CMAKE_VERSION_MAJOR}.${CMAKE_VERSION_MINOR}")
SET(CPACK_OUTPUT_FILE_PREFIX package)
include(CPack)

# Options
if("${CMAKE_SYSTEM_NAME}" MATCHES Windows)
    if(DEFINED VCPKG_TARGET_TRIPLET)
        set(SRB2_CONFIG_SYSTEM_LIBRARIES_DEFAULT ON)
    else()
        set(SRB2_CONFIG_SYSTEM_LIBRARIES_DEFAULT OFF)
    endif()
else()
    set(SRB2_CONFIG_SYSTEM_LIBRARIES_DEFAULT ON)
endif()

option(SRB2_CONFIG_ENABLE_CLANG_TIDY_C "Enable default clang-tidy check configuration for C" OFF)
option(SRB2_CONFIG_ENABLE_CLANG_TIDY_CXX "Enable default clang-tidy check configuration for C++" OFF)

# FIX: Force static stdlib OFF for Emscripten
if(EMSCRIPTEN)
    option(SRB2_CONFIG_STATIC_STDLIB "Link static version of standard library." OFF)
else()
    option(
        SRB2_CONFIG_STATIC_STDLIB
        "Link static version of standard library. All dependencies must also be static"
        ON
    )
endif()

option(SRB2_CONFIG_HWRENDER "Enable hardware render (OpenGL) support" OFF)
option(SRB2_CONFIG_USE_GME "Enable GME playback support" OFF)
option(SRB2_CONFIG_STATIC_OPENGL "Enable static linking GL (do not do this)" OFF)
option(SRB2_CONFIG_ERRORMODE "Compile C code with warnings treated as errors." OFF)
option(SRB2_CONFIG_DEBUGMODE "Compile with PARANOIA, ZDEBUG, RANGECHECK and PACKETDROP defined." OFF)
option(SRB2_CONFIG_MOBJCONSISTANCY "Compile with MOBJCONSISTANCY defined." OFF)
option(SRB2_CONFIG_PACKETDROP "Compile with PACKETDROP defined." OFF)
option(SRB2_CONFIG_EXECINFO "Enable stack trace dump support." ON)
option(SRB2_CONFIG_ZDEBUG "Compile with ZDEBUG defined." OFF)
option(SRB2_CONFIG_FORCE_NO_MS_BITFIELDS "Compile without -mno-ms-bitfields compiler flag" OFF)
option(SRB2_CONFIG_PROFILEMODE "Compile for profiling (GCC only)." OFF)
set(SRB2_CONFIG_ASSET_DIRECTORY "" CACHE PATH "Path to directory that contains all asset files for the installer.")

# Dependencies
add_subdirectory(thirdparty)

if(SRB2_CONFIG_SHARED_INTERNAL_LIBRARIES)
    set(SRB2_INTERNAL_LIBRARY_TYPE SHARED)
    set(NOT_SRB2_CONFIG_SHARED_INTERNAL_LIBRARIES OFF)
else()
    set(SRB2_INTERNAL_LIBRARY_TYPE STATIC)
    set(NOT_SRB2_CONFIG_SHARED_INTERNAL_LIBRARIES ON)
endif()

# FIX: Do not find ZLIB/PNG/CURL packages for Emscripten
# if(NOT EMSCRIPTEN)
    find_package(ZLIB REQUIRED)
    find_package(PNG REQUIRED)
    # find_package(CURL REQUIRED)
# endif()

find_package(PkgConfig REQUIRED)
pkg_check_modules(OPENMPT REQUIRED libopenmpt)

if(OPENMPT_FOUND)
    if(NOT TARGET libopenmpt::libopenmpt)
        add_library(libopenmpt::libopenmpt INTERFACE IMPORTED)
        target_include_directories(libopenmpt::libopenmpt INTERFACE ${OPENMPT_INCLUDE_DIRS})
        target_link_directories(libopenmpt::libopenmpt INTERFACE ${OPENMPT_LIBRARY_DIRS})
        target_link_libraries(libopenmpt::libopenmpt INTERFACE ${OPENMPT_LIBRARIES})
        target_compile_options(libopenmpt::libopenmpt INTERFACE ${OPENMPT_CFLAGS_OTHER})
    endif()
endif()
if("${SRB2_CONFIG_USE_GME}")
    find_package(PkgConfig REQUIRED)
    pkg_check_modules(GME QUIET libgme)

    if(GME_FOUND)
        if(NOT TARGET gme::gme)
            add_library(gme::gme INTERFACE IMPORTED)
            target_include_directories(gme::gme INTERFACE ${GME_INCLUDE_DIRS})
            target_link_directories(gme::gme INTERFACE ${GME_LIBRARY_DIRS})
            target_link_libraries(gme::gme INTERFACE ${GME_LIBRARIES})
            target_compile_options(gme::gme INTERFACE ${GME_CFLAGS_OTHER})
        endif()
        message(STATUS "libgme Found via PkgConfig")
    else()
        message(STATUS "No libgme Found")
    endif()
endif()
find_package(miniupnpc QUIET)


if(${PROJECT_SOURCE_DIR} MATCHES ${PROJECT_BINARY_DIR})
    message(FATAL_ERROR "In-source builds will bring you a world of pain. Please make a separate directory.")
endif()

# bitness check
set(SRB2_SYSTEM_BITS 0)
if(CMAKE_SIZEOF_VOID_P EQUAL 8)
    message(STATUS "Target is 64-bit")
    set(SRB2_SYSTEM_BITS 64)
endif()
if(CMAKE_SIZEOF_VOID_P EQUAL 4)
    message(STATUS "Target is 32-bit")
    set(SRB2_SYSTEM_BITS 32)
endif()

set(CMAKE_RUNTIME_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/bin")
set(CMAKE_PDB_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/bin")

set(SRB2_SDL2_EXE_NAME "" CACHE STRING "Override executable binary output name")
set(SRB2_SDL2_EXE_SUFFIX "" CACHE STRING "Optional executable suffix")

include_directories(${CMAKE_CURRENT_BINARY_DIR}/src)

add_subdirectory(src)


set(GIT_EXECUTABLE "git" CACHE FILEPATH "Path to git binary")
include(GitUtilities)

if("${SRB2_SDL2_EXE_NAME}" STREQUAL "")
    get_git_dir(SRB2_GIT_DIR)
    configure_file("${SRB2_GIT_DIR}/HEAD" HEAD COPYONLY)
    git_current_branch(SRB2_GIT_REVISION)

    if("${SRB2_GIT_REVISION}" STREQUAL "")
        git_latest_commit(SRB2_GIT_REVISION)
    endif()

    if("${CMAKE_SYSTEM_NAME}" MATCHES "Windows")
        list(APPEND EXE_NAME_PARTS "srb2win")
    elseif("${CMAKE_SYSTEM_NAME}" MATCHES "Linux")
        list(APPEND EXE_NAME_PARTS "lsdlsrb2")
    elseif(EMSCRIPTEN) 
        list(APPEND EXE_NAME_PARTS "srb2")
    else()
        list(APPEND EXE_NAME_PARTS "srb2")
    endif()

    #if(NOT "${SRB2_GIT_REVISION}" STREQUAL "master")
    #    list(APPEND EXE_NAME_PARTS ${SRB2_GIT_REVISION})
    #endif()
else()
    list(APPEND EXE_NAME_PARTS ${SRB2_SDL2_EXE_NAME})
endif()

list(APPEND EXE_NAME_PARTS ${SRB2_SDL2_EXE_SUFFIX})
list(JOIN EXE_NAME_PARTS "_" EXE_NAME)
set_target_properties(SRB2SDL2 PROPERTIES OUTPUT_NAME ${EXE_NAME})