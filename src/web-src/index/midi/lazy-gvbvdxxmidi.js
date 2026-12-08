
var GvbvdxxMidiSynth = null;
var promise = null;

function getGMidi() {
    return GvbvdxxMidiSynth;
}

function loadGMidi() {
    if (!promise) {
        promise = (async function () {
            GvbvdxxMidiSynth = await import("./gvbvdxx-midi");
            GvbvdxxMidiSynth = GvbvdxxMidiSynth.default || GvbvdxxMidiSynth;
            return true;
        })();
    }
    return promise;
}

module.exports = {
    getGMidi,
    loadGMidi,
};