vcpkg_from_github(
    OUT_SOURCE_PATH SOURCE_PATH
    REPO libgme/game-music-emu
    REF 0.6.3
    SHA512 0 # Set to 0 temporarily to grab the correct hash from the error log if needed
)
# (Include standard build commands or copy from official port)