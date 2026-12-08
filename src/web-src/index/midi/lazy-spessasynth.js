
var SpessaSynth = null;
var promise = null;

function getSpessasynth() {
    return SpessaSynth;
}

async function importSpessasynth() {
    SpessaSynth = await import("spessasynth_core");
    SpessaSynth = SpessaSynth.default || SpessaSynth;
    return true;
}

function loadSpessasynth() {
    if (!promise) {
        promise = importSpessasynth();
    }
    return promise;
}

module.exports = {
    getSpessasynth,
    loadSpessasynth,
};