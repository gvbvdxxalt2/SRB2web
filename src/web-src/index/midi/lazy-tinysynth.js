
var TinySynth = null;
var promise = null;

function getTinysynth() {
    return TinySynth;
}

async function importTinysynth() {
    TinySynth = await import("webaudio-tinysynth");
    TinySynth = TinySynth.default || TinySynth;
    return true;
}

function loadTinysynth() {
    if (!promise) {
        promise = importTinysynth();
    }
    return promise;
}

module.exports = {
    getTinysynth,
    loadTinysynth,
};